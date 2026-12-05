{
const SB_URL='https://vrhxjbureynpkrohbnww.supabase.co',SB_KEY='sb_publishable_1GrmYyopoMB1bNIldUpI4w_wKQfw0_z';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gbp=n=>'£'+(+n).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const toast=m=>{const t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(t.h);t.h=setTimeout(()=>t.style.display='none',3500)};
const LS={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){toast('Phone storage is full')}}};
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const unit=u=>String(u||'').replace('m2','m²').replace('m3','m³');
const sb=window.__sbClient||window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,lock:window.signInLock}});
const need=r=>{if(r.error)throw new Error(r.error.message);return r.data};
// Plain words instead of raw error text. On site, no signal is the usual cause.
const NOSIG='Offline – using the copy on this phone. It will sync when you’re back in signal.';
const plain=x=>{const m=String(x&&x.message||x||'');if(!navigator.onLine||/failed to fetch|networkerror|load failed|network request|fetch|abort|timed? ?out|timeout/i.test(m))return 'no signal. Try again when you’re back in signal';
 if(/jwt|refresh token|not signed|session/i.test(m))return 'you’re signed out. Open the main app to sign in';if(/row-level|policy|permission denied|not allowed/i.test(m))return 'your login isn’t allowed to do this';
 return /^(type|reference|syntax|range)error|undefined|null\b|is not a function/i.test(m)?'something went wrong. Try again':m};
const STAGES=['Clearance','Groundworks','Building and paving','Planting and lawns','Site costs','Maintenance'];
const STAGE_OF={Maintenance:5,Clearance:0,Earthworks:1,Drainage:1,Services:1,Bases:1,Irrigation:1,'Soft landscaping':3,Planting:3,Lawns:3,Site:4,'Borders and planting':3,'Clearance and removal':0,'Drainage, irrigation, lighting and services':1,'Site costs':4};
const ACTION={existing:'Existing',renovate:'Renovate',remove:'Remove'},COLOR={existing:'#1fa845',renovate:'#f59f00',remove:'#e02020'};

let sess=null,owner=false,ctx=LS.get('sv_ctx',null),prices={},list=[],customers=LS.get('sv_customers',[]);
let projects=LS.get('sv_projects',[]),queue=LS.get('sv_queue',[]),P=null,sel=null,draw=null,design=false,map,group,ppm=null,issued=[],sheets=[],ready=false,signedOut=false,wtype='';
// Prices are for the owner, plus staff if the owner has switched them on. The database enforces this too.
const see=()=>!!ctx&&ctx.seePrices&&!signedOut;
const STEPS=['20','21','84','85','86'];
// Manual tree prices never go into the survey the team shares.
const noPrices=p=>({...p,items:p.items.map(({treePrice,...i})=>i)}),treePrices=p=>Object.fromEntries(p.items.filter(i=>i.treePrice).map(i=>[i.id,i.treePrice]));

// ---------- save and share (works offline, sends when back in signal)
const follows=()=>{if(P&&!draw)P.items.forEach(w=>{if(!w.from)return;const s=P.items.find(i=>i.id===w.from);if(s)w.pts=s.pts.map(p=>[...p]);else delete w.from})};
function save(){follows();remember();LS.set('sv_projects',projects);if(P&&!queue.includes(P.id))queue.push(P.id);LS.set('sv_queue',queue);clearTimeout(save.t);save.t=setTimeout(()=>(ready?flush():sess&&navigator.onLine?load():Promise.resolve()).catch(()=>{}),1200)}
let sending=false;
async function flush(){if(sending||!ready||!navigator.onLine)return;sending=true;
 try{while(queue.length){const id=queue[0],p=projects.find(x=>x.id===id),sent=JSON.stringify(p);
  if(p&&owner)need(await sb.from('survey_private').upsert({project_id:id,data:treePrices(p)},{onConflict:'owner_id,project_id'}));
  if(p)need(await sb.from('survey_projects').upsert({id,data:noPrices(p),deleted:!!p.deleted,updated_by:sess.user.email},{onConflict:'owner_id,id'}));
  if(JSON.stringify(p)===sent)queue.shift();LS.set('sv_queue',queue)}}finally{sending=false}}
async function load(){
 const [c,role,cust]=await Promise.all([sb.rpc('pricing_context'),sb.rpc('crew_context'),sb.rpc('garden_customers')]);
 ctx=need(c);LS.set('sv_ctx',ctx);owner=(need(role)||{}).role==='owner';LS.set('sv_owner',owner);customers=need(cust);LS.set('sv_customers',customers);ready=true;
 if(!see())Object.keys(localStorage).filter(k=>k.startsWith('sv_prices_')).forEach(k=>localStorage.removeItem(k));
 await flush();const rows=need(await sb.from('survey_projects').select('id,data,deleted').order('updated_at',{ascending:false}).limit(1000));
 const tree=Object.fromEntries((see()?need(await sb.from('survey_private').select('project_id,data')):[]).map(r=>[r.project_id,r.data]));
 const mine=projects.filter(p=>queue.includes(p.id)||(P&&p.id===P.id));
 projects=mine.concat(rows.filter(r=>!r.deleted&&!mine.some(p=>p.id===r.id)).map(r=>({...r.data,items:r.data.items.map(i=>i.kind==='plant'?{...i,treePrice:(tree[r.id]||{})[i.id]||''}:i)})));
 if(!see())projects.forEach(p=>p.items.forEach(i=>{if(i.kind==='plant')i.treePrice=''}));
 LS.set('sv_projects',projects);home();if(P){await getPrices();render()}}
async function getPrices(){const z=P.zone||'',k='sv_prices_'+z;
 if(sess&&navigator.onLine)LS.set(k,need(await sb.rpc('price_list',{p_zone:z||null})));
 list=LS.get(k,[]);prices=Object.fromEntries(list.map(p=>[p.code,p]))}
const tryPrices=()=>getPrices().catch(x=>toast('Prices not updated: '+plain(x)));

// ---------- list of surveys
function home(){placeCard();$('projects').innerHTML=projects.filter(p=>!p.deleted).map(p=>`<button class="item" type="button" data-id="${esc(p.id)}"><span><b>${esc(p.name)}</b><br><span class="note">${p.type==='business'?'Business':'Residential'} · ${p.items.filter(i=>!raw(i)).length} items</span></span><b>›</b></button>`).join('')||'<p class="note">No surveys yet.</p>'}
const AREA={name:'Kendal',at:[351500,492700],r:4000};let saving='';
async function offline(){const b=$('offline'),n=sess?await LEVELS.missing(AREA.at,AREA.r).catch(()=>null):null;b.hidden=!n&&!saving;b.disabled=!!saving;b.textContent=saving||`Save ${AREA.name} for offline (about ${Math.max(1,Math.round((n||0)*.11))} MB)`}
$('offline').onclick=async()=>{if(!navigator.onLine)return toast('This needs signal');saving=`Saving ${AREA.name}…`;offline();let ok=false;
 try{const m=await LEVELS.saveArea(AREA.at,AREA.r,(d,t)=>{saving=`Saving ${AREA.name}: ${Math.round(d/t*100)}%. Keep this page open`;$('offline').textContent=saving});ok=!m;if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();toast(ok?`${AREA.name} is saved on this device`:`${m} pieces didn’t save. Tap the button again.`)}catch(x){toast('Not all saved: '+plain(x))}saving='';offline()};
$('projects').onclick=e=>{const b=e.target.closest('[data-id]');if(b)open(b.dataset.id)};
const dayName=()=>'Survey '+new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const blank=()=>({id:uid('sv'),name:dayName(),autoName:dayName(),client:'',type:'residential',zone:'',ground:'normal',days:1,vehicles:1,deliveries:0,drawing:'',postcode:'',site:null,items:[]});
const fresh=new Set(); // surveys started on this page: dropped when left with nothing in them
$('newBtn').onclick=()=>{P=blank();projects.unshift(P);fresh.add(P.id);save();open(P.id);startHere(P)};
// A new survey starts where the phone is (GPS works with no signal). With signal, it's named by the nearest postcode.
function startHere(p){if(!navigator.geolocation)return;navigator.geolocation.getCurrentPosition(async q=>{if(p.site||p.drawing||p.deleted)return;p.site=[q.coords.latitude,q.coords.longitude];const z=ctx&&CALC.zoneAt(p.site,ctx.zones);if(z&&!p.zone)p.zone=z.id;
 if(P===p&&map&&!p.drawing)map.setView(p.site,19);
 if(navigator.onLine)try{const r=await (await fetch(`https://api.postcodes.io/postcodes?lon=${p.site[1]}&lat=${p.site[0]}&limit=1`)).json(),pc=r.result&&r.result[0]&&r.result[0].postcode;if(pc&&!p.postcode){p.postcode=pc;if(p.name===p.autoName){p.name=p.autoName=pc;if(P===p)$('title').textContent=pc}}}catch(e){}
 save();if(P===p){if(z)await tryPrices();render()}},()=>{},{enableHighAccuracy:true,timeout:15000,maximumAge:60000})}
const empty=p=>!p.items.some(i=>!raw(i))&&!p.drawing&&!p.client;
$('back').onclick=()=>{cancelDraw();gpsOff();me=false;topoOn=false;
 if(P&&!P.deleted){if(fresh.has(P.id)&&empty(P)){P.deleted=true;save();toast('Empty survey not kept')}else if(P.name===P.autoName&&P.postcode&&P.name!==P.postcode.trim().toUpperCase()){P.name=P.autoName=P.postcode.trim().toUpperCase();save()}}
 P=null;$('work').hidden=true;$('home').hidden=false;$('back').hidden=true;$('title').textContent='Site Survey';home()};
$('goMain').onclick=()=>{try{localStorage.setItem('lg_return',location.pathname)}catch(e){}location.href='../index.html'};
async function open(id,then){P=projects.find(p=>p.id===id);sel=null;issued=[];check=acc=null;$('home').hidden=true;$('work').hidden=false;$('back').hidden=false;
 sheet(1);tab('site');past={id,now:snapshot(),undo:[],redo:[],t:0};undoButtons();if(sess)PLANTS.load(sb);await base();plan(false);if(then)then();await tryPrices();render();checkAsk().catch(()=>{});
 if(sess&&owner&&navigator.onLine){const r=await sb.from('issued_quotes').select('id,issued_at,data').eq('project_id',id).order('issued_at',{ascending:false});if(!r.error&&P&&P.id===id){issued=r.data;renderQuote()}}}

// ---------- map or drawing underneath (drawings come from Site Pack's storage on this device, read only)
const kv=k=>new Promise(res=>{try{const r=indexedDB.open('sitepack',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=()=>res(null);
 r.onsuccess=()=>{const q=r.result.transaction('kv','readonly').objectStore('kv').get(k);q.onsuccess=()=>{res(q.result);r.result.close()};q.onerror=()=>res(null)}}catch(e){res(null)}});
async function picture(r){
 const cad=r.kind==='dwg'||r.kind==='dxf',v=cad?await kv('vec_'+r.id):null,b=cad?null:await kv('img_'+r.id);if(!v&&!b)return null;
 const src=v?DWGV.build(v):await createImageBitmap(b);if(/^topo-sheet/.test(r.file))['TREES','PLANTS','WORKS','SURFACES'].forEach(k=>{if(src.layers[k])src.layers[k].on=false}); // the survey draws these itself
 const w=v?src.w:src.width,h=v?src.h:src.height,fit=4000/Math.max(w,h),k=v?fit:Math.min(1,fit);
 const c=document.createElement('canvas');c.width=w*k;c.height=h*k;const g=c.getContext('2d');g.scale(k,k);
 if(v){DWGV.render(g,src,{s:k,x:0,y:0},c.width,c.height);g.setTransform(1,0,0,1,0,0);DWGV.renderText(g,src,{s:k,x:0,y:0},c.width,c.height);g.setTransform(k,0,0,k,0,0)}else g.drawImage(src,0,0);
 if(/^topo-sheet/.test(r.file)){g.strokeStyle='#1b1b1b';g.lineWidth=3/k;src.groups.forEach(q=>q.layer==='BUILDINGS'&&g.stroke(q.path))}
 // edits made in Site Pack
 g.strokeStyle=g.fillStyle='#d62f2f';g.lineWidth=2.5/k;((r.marks||{}).cad||[]).forEach(o=>{if(o.t==='text'){g.font=`600 ${o.h}px Arial`;g.fillText(o.text,o.pts[0][0],o.pts[0][1]);return}
  g.beginPath();o.pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));if(o.t==='cloud')g.closePath();g.stroke()});
 return {url:c.toDataURL('image/png'),w,h,doc:v&&{minX:v.minX,maxY:v.maxY,unitM:v.unitM,topo:LEVELS.readTopo(v)}}}
async function base(){gpsOff();me=false;if(map)map.remove();ppm=doc=fd=null;walls=[];lv=false;renderLevels.change=false;near.k='';$('hint').textContent='';
 src=tiles=null;houses=[];sheets=(await kv('sheets'))||[];const rev=sheets.flatMap(s=>s.revs).find(r=>r.id===P.drawing),v=rev&&/^d(wg|xf)$/.test(rev.kind)?await kv('vec_'+rev.id):null;let d=null;
 if(v){src=DWGV.build(v);if(/^topo-sheet/.test(rev.file))['TREES','PLANTS','WORKS','SURFACES'].forEach(k=>{if(src.layers[k])src.layers[k].on=false}); // the survey draws these itself
  d={w:v.w,h:v.h,doc:{minX:v.minX,maxY:v.maxY,unitM:v.unitM,topo:LEVELS.readTopo(v)}}}else if(rev&&!/^d(wg|xf)$/.test(rev.kind))d=await picture(rev);if(d)doc=d.doc;overlay=null;
 if(P.drawing){map=L.map('map',{crs:L.CRS.Simple,minZoom:-14,maxZoom:8,zoomSnap:.25,attributionControl:false});
  if(d){const b=[[-d.h,0],[0,d.w]];tiles=src?drawingLayer(src,rev):L.imageOverlay(d.url,b);map.fitBounds(b);tiles.addTo(map);ppm=rev.ppm;if(!ppm)$('hint').textContent='This drawing has no scale. Set it in Site Pack (Scale), then come back.'}
  else{map.setView([0,0],0);$('hint').textContent='This drawing isn’t on this device yet. Open it once in Site Pack, then come back.'}}
 else{map=L.map('map').setView(P.site||[54.38,-2.91],P.site?19:13);tiles=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:22,attribution:'Imagery © Esri, Maxar, Earthstar Geographics'}).addTo(map);
  const pts=P.items.flatMap(i=>i.pts);if(pts.length)map.fitBounds(L.latLngBounds(pts),{maxZoom:20,padding:[40,40]})}
 baseOn();under=null;showSat();renderLayers();ghost=L.layerGroup().addTo(map);map.on('mousemove',follow);group=L.layerGroup().addTo(map);map.createPane('lv').style.cssText='z-index:450;pointer-events:none';lgroup=L.layerGroup().addTo(map);if(d&&P.sheet&&P.sheet.rev===P.drawing&&!$('hint').textContent)$('hint').textContent=treeNote();baseHint=$('hint').textContent;levels();showOver().catch(()=>{});map.on('click',tapMap);map.on('moveend',()=>{if(lv)levels()});map.on('zoomend moveend resize',tidy);const far=()=>map.getContainer().classList.toggle('far',pxPerM()<9);map.on('zoomend',far);far()}

// ---------- measuring (metres)
const flat=pts=>{if(P.drawing)return ppm?pts.map(p=>[p[1]/ppm,p[0]/ppm]):null;const R=6371008.8,r=Math.PI/180,c=Math.cos(pts[0][0]*r);return pts.map(p=>[R*p[1]*r*c,R*p[0]*r])};
const area=pts=>{const q=pts.length>2&&flat(pts),o=q&&q[0];return q?Math.abs(q.reduce((s,a,i)=>{const b=q[(i+1)%q.length];return s+(a[0]-o[0])*(b[1]-o[1])-(b[0]-o[0])*(a[1]-o[1])},0))/2:0};
const len=pts=>{const q=pts.length>1&&flat(pts);return q?q.slice(1).reduce((s,b,i)=>s+Math.hypot(b[0]-q[i][0],b[1]-q[i][1]),0):0};
const FITS={area:['area','volume','weight'],line:['length','length_x_height'],point:['each','fixed']};
const shape=i=>i.shape||Object.keys(FITS).find(k=>prices[i.code]&&FITS[k].includes(prices[i.code].measure_type))||'area';
const size=i=>({area:[CALC.p2(area(i.pts)),'m²'],line:[CALC.p2(len(i.pts)),'m'],point:[i.pts.length,i.pts.length===1?'point':'points']}[shape(i)]),measured=i=>size(i).join(' ');

// ---------- price for each item (ex VAT). amount null = something still needed
const raw=i=>!!i.auto&&!i.name&&i.action==='existing'; // a tree found from LiDAR that nobody has confirmed yet: not part of the survey
const isTree=i=>i.band==='tree'||i.tall>=4&&!i.under; // trees never get an automatic price
const TREE='Tree surgery – enter price';
function cost(i){const own=STAGES.indexOf(i.stage);
 if(i.kind==='plant'){const c=prices['9'],spec={remove:'Remove, including roots, and dispose of off site.',renovate:'Renovation prune and keep.',existing:'Keep and protect.'}[i.action];
  const tr=isTree(i),band=tr?'tree':i.band,amount=!see()?0:c||tr||i.action==='existing'?CALC.plant(i.action,band,c?c.price:0,ctx,i.treePrice):null;
  return{stage:own<0?0:own,name:`${ACTION[i.action]}: ${i.name||(tr?'tree':'plant')}`,qty:1,unit:tr?'tree':'plant',amount,noTree:tr&&amount==null,dug:0,spec:`${CALC.BANDS[band].label}. ${spec}`}}
 const it=prices[i.code];if(!it)return{stage:own<0?2:own,name:i.code?'Work no longer on the price list':'Work: choose what it is',qty:size(i)[0],unit:size(i)[1],amount:null,dug:0,spec:''};
 const bulk=['volume','weight'].includes(it.measure_type)||it.code==='88',q={area:area(i.pts),length:len(i.pts),height:i.height,depthMm:i.depthMm,count:i.pts.length||1};
 if(i.amount!==''&&i.amount!=null){const a=+i.amount;if(bulk&&i.amountUnit==='t')q.tonnes=a;else if(bulk&&i.amountUnit==='m3')q.m3=a;else q.area=q.length=q.count=a}
 const qty=CALC.quantity(it,q,ctx),step=STEPS.includes(it.code);
 const amount=step?CALC.steps(it,{treadArea:qty,riserMm:i.riserMm||170,width:i.width,risers:i.risers}):CALC.p2(qty*it.price);
 if(isMaint(i)){const n=CALC.visits(i);return{stage:5,name:it.name,qty:CALC.p2(qty),unit:unit(it.unit),price:it.price,amount:qty>0&&n>0&&!(see()&&it.price==null)?amount:null,noPrice:see()&&it.price==null,dug:0,spec:[it.specification,planOf(i)].filter(Boolean).join(' '),maint:{n,plan:planOf(i),freq:i.freq,times:i.times,m1:i.m1,m2:i.m2}}}
 const digs=CALC.digs(it),dug=!digs?0:it.measure_type==='volume'?qty:it.measure_type==='area'?qty*(+i.digMm||0)/1000:+i.digM3||0;
 return{stage:own<0?STAGE_OF[it.category]??2:own,name:it.name,qty:CALC.p2(qty),unit:unit(it.unit),price:step?null:it.price,amount:qty>0&&!(see()&&it.price==null)?amount:null,noPrice:see()&&it.price==null,dug,spec:it.specification,digs,covered:it.includes_skip_disposal}}
// Maintenance is priced per visit and kept out of the one-off total
const isMaint=i=>!!prices[i.code]&&CALC.workType(prices[i.code])==='Maintenance',planOf=i=>{const n=CALC.visits(i);return`${i.freq==='custom'?'':CALC.FREQ[i.freq]+', '}${CALC.season(i)}: ${n} visit${n===1?'':'s'} a year.`.replace(/^./,c=>c.toUpperCase())};
const perYear=(a,n)=>{const shown=CALC.p2(a*vat()),year=CALC.p2(shown*n);return{shown,year,month:CALC.p2(year/12)}};
function upkeep(L){const l=L.filter(x=>x.maint&&x.amount).map(x=>({id:x.id,name:x.name,qty:x.qty,unit:x.unit,rate:x.price==null?null:CALC.p2(x.price*vat()),spec:x.spec,...x.maint,...perYear(x.amount,x.maint.n)}));if(!l.length)return null;
 const year=CALC.p2(l.reduce((a,x)=>a+x.year,0));return{lines:l,visit:CALC.p2(l.reduce((a,x)=>a+x.shown,0)),month:CALC.p2(year/12),year,tax:!ctx.vatRegistered?'':P.type==='residential'?' including VAT':' plus VAT'}}
const all=()=>P.items.filter(i=>i.kind!=='surface'&&!raw(i)).flatMap(i=>[{id:i.id,tall:i.tall,...cost(i)},...(rail(i)?[{id:i.id,...railCost(i)}]:[])]); // high decks bring their handrail
const vat=()=>P.type==='residential'&&ctx.vatRegistered?1+ctx.vatPct/100:1;
const seen=a=>see()?gbp(CALC.p2(a*vat())):'';
function build(){const L=all(),out=L.filter(l=>l.amount&&!l.maint);const z=ctx.zones.find(x=>x.id===P.zone);
 (z?z.charges:[]).forEach(h=>{const n=h.per==='delivery'?+P.deliveries||0:(+P.days||0)*(+P.vehicles||0);if(n)out.push({stage:4,name:h.name,qty:n,unit:h.per==='delivery'?'deliveries':'vehicle days',price:h.amount,amount:CALC.p2(n*h.amount),spec:'',dug:0})});
 const q=CALC.quote(out,P.type,ctx);q.lines.forEach(l=>l.rate=l.price==null?null:CALC.p2(l.price*vat()));
 return{...q,maint:upkeep(L),missing:L.filter(l=>l.amount==null).length,skips:CALC.skips(L.reduce((s,l)=>s+l.dug,0),P.ground,ctx)}}

// ---------- placing and drawing on the map
const MSG={area:'Tap round the edge',line:'Tap along the line',point:'Tap each spot'},MIN={area:3,line:2,point:1};
const spreadOf=i=>i.band==='tree'?+i.spread||5:+i.wide>0?+i.wide:CALC.BANDS[i.band].spread; // real diameter in metres
const pxPerM=()=>P.drawing?(ppm||1)*2**map.getZoom():256*2**map.getZoom()/(40075016.686*Math.cos(map.getCenter().lat*Math.PI/180));
const tracing=()=>!!draw&&!!draw.item&&draw.item.kind==='surface',clear=()=>{if(src&&tiles)tiles.redraw()}; // contours, levels and trees are hidden while tracing
function stopDraw(){const was=tracing();draw=null;if(!me)gpsOff();if(back0!=null){const n=back0;back0=null;sheet(Math.min(n,1))}if(was)clear();if(ghost)ghost.clearLayers();$('bar').hidden=true;$('tools').hidden=false;const m=map;setTimeout(()=>{if(!draw&&m===map&&m)m.doubleClickZoom.enable()},600)}
function startDraw(d,msg){cancelDraw();draw=d;back0=sheetAt;sheet(0);if(tracing())clear();if(d.kind==='shape')findHouses();map.doubleClickZoom.disable();$('barMsg').textContent=msg;$('undo').hidden=$('finish').hidden=d.kind!=='shape';$('bar').hidden=false;$('tools').hidden=true}
function cancelDraw(){if(!draw)return;const d=draw;stopDraw();if(d.stop)d.stop();if(d.kind!=='shape')return;
 if(d.isNew){P.items=P.items.filter(x=>x!==d.item);sel=null}else d.item.pts=d.before;save()}
$('addPlant').onclick=()=>startDraw({kind:'plant'},'Tap to place');
$('addWork').onclick=()=>{cancelDraw();sel='new';tab('items');renderItems();$('v-items').scrollTop=0};
$('cancel').onclick=()=>{cancelDraw();render()};
$('finish').onclick=()=>{const i=draw.item,n=MIN[shape(i)],done=draw.done;if(i.pts.length<n)return toast(`Tap at least ${n} point${n>1?'s':''} first`);stopDraw();if(done)return done();wtype='';save();tab('items');render()};
$('undo').onclick=()=>{draw.item.pts.pop();save();render()};
function plan(d){design=d;document.querySelectorAll('#views button').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.view==='design')===d));renderLayers();paint()}
$('views').onclick=e=>{if(e.target.dataset.view)plan(e.target.dataset.view==='design')};
let lastTap=null,sheetAt=1,back0=null,wide=null,shut=0; // the phone sheet: where it is, where it was before drawing
function tapMap(e){const p=[e.latlng.lat,e.latlng.lng];if(!draw){if(lv)probe(p);if(phone.matches&&sheetAt){clearTimeout(shut);shut=setTimeout(()=>sheet(0),320)}return}const t=Date.now();
 const twice=lastTap&&t-lastTap.t<400&&e.containerPoint.distanceTo(lastTap.p)<12;lastTap={t,p:e.containerPoint};if(twice)return; // a double tap counts once
 if(draw.kind==='at'){const go=draw.go;stopDraw();return go(p)}
 if(draw.kind==='shape'){draw.item.pts.push(snapTo(e.latlng)||p);save();return render()}
 let i=draw.item;if(draw.kind==='plant'){i={id:uid('p'),kind:'plant',pts:[p],name:'',band:'medium',action:'existing',treePrice:'',spread:5,stage:''};if(draw.put)draw.put(i);P.items.push(i)}else i.pts=[p];
 stopDraw();sel=i.id;tab('items');save();render();
 const px=spreadOf(i)*pxPerM();if(px<20)map.setView(p,Math.min(map.getMaxZoom(),Math.ceil(map.getZoom()+Math.log2(20/px))),{animate:false})} // too far out to see it
function paint(){if(!group||!P)return;group.clearLayers();
 if(phone.matches&&draw&&draw.kind==='shape'&&draw.item.pts.length>=MIN[shape(draw.item)])$('barMsg').textContent=measured(draw.item); // the panel is out of the way

 P.items.forEach(i=>{if(!i.pts.length)return;let s;const on=i.id===sel;if(!on&&off.has(layerOf(i)))return;
  if(raw(i)){if(tracing())return;s=L.featureGroup([L.circle(i.pts[0],{color:'#6f7772',weight:on?4:2,dashArray:'6 6',radius:spreadOf(i)/2*(P.drawing?ppm||1:1),fillOpacity:on?.3:.08})]);s.getLayers()[0].bindTooltip('Suggested – confirm',{permanent:true,direction:'center',className:'plabel sug'});
   s.on('click',e=>{if(draw)return;L.DomEvent.stop(e);sel=i.id;tab('items');render()});s.addTo(group);return}
  if(i.kind==='plant'){if(tracing()||design&&i.action==='remove')return;
   const shrink=design&&i.action==='renovate'?1-(ctx?ctx.shrinkPct[i.band]:30)/100:1,o={color:COLOR[i.action],weight:2};
   // same outline for every plant, so only the spread changes the size; the selected one is filled more strongly
   s=L.featureGroup([L.circle(i.pts[0],{...o,radius:spreadOf(i)/2*(P.drawing?ppm||1:1)*shrink,dashArray:i.action==='remove'?'6 5':null,fillOpacity:on?.5:.2}),L.circleMarker(i.pts[0],{...o,radius:2,fillOpacity:1})]);
   const t=design||i.action==='existing'?i.name:ACTION[i.action]+(i.name?': '+i.name:'');if(t&&!off.has('Names'))s.getLayers()[0].bindTooltip(esc(t),{permanent:true,direction:'bottom',className:'plabel'})}
  else if(i.kind==='surface'){const o={color:'#7b3fb0',weight:on?5:3,fillOpacity:.2,dashArray:i.guess?'8 7':null},now=draw&&draw.item===i;s=L.featureGroup([L.polygon(i.pts,o),...(now?i.pts.map(p=>L.circleMarker(p,{...o,radius:6,dashArray:null})):[])]);
   if(!now)s.getLayers()[0].bindTooltip(i.guess?'Suggested – confirm':`${i.surface||'Surface'} ${CALC.p2(area(i.pts))} m²`,{permanent:true,direction:'center',className:'plabel'})}
  else if(i.from&&!on&&!off.has('Surfaces'))return; // drawn as its surface
  else{const k=shape(i),o={color:'#1769aa',weight:on?5:3,fillOpacity:.2},dots=()=>i.pts.map(p=>L.circleMarker(p,{...o,radius:6}));
   s=L.featureGroup(k==='point'?dots():[k==='line'?L.polyline(i.pts,o):L.polygon(i.pts,o),...(draw&&draw.item===i?dots():[]),...(on&&i.deck&&!(draw&&draw.item===i)?corners(i):[])])}
  s._sel=on;s.on('click',e=>{if(draw)return;L.DomEvent.stop(e);sel=i.id;wtype='';tab('items');render()});s.addTo(group);if(on&&!draw&&fine.matches&&!i.from)grips(i,s)});
 if(P.sheet&&P.sheet.pts.length&&(!off.has('Boundary')||draw)){const o={color:'#d0021b',weight:2,dashArray:'8 5',fill:false,interactive:false};L.polygon(P.sheet.pts,o).addTo(group);if(draw&&draw.item===P.sheet)P.sheet.pts.forEach(p=>L.circleMarker(p,{...o,radius:6,dashArray:null}).addTo(group))}
 if(draw&&draw.kind==='at'&&walls.length){const c=map.getCenter(),o=back([c.lat,c.lng]);walls.forEach(b=>L.polygon(b.map(o),{color:'#fff',weight:2,dashArray:'5 4',fill:false,interactive:false}).addTo(group))}
 const spot=(p,t,c)=>L.marker(p,{icon:icon(t,c),interactive:false}).addTo(group);if(fd&&fd.door)spot(fd.door,'0.00','door');if(fd&&fd.shots)fd.shots.forEach((x,n)=>spot(x.p,n+1,''));tidy()}
// Names on the map: when two would overlap, or one would sit under a button, it moves above its plant or, failing that, hides.
// The selected plant's name always shows. Zoom in to see the rest.
function tidy(){cancelAnimationFrame(tidy.f);tidy.f=requestAnimationFrame(()=>{if(!map||!group)return;
 const kept=[...document.querySelectorAll('#views,#tools .btn,#dt button,#findMe,#bar,#hint,.leaflet-control-zoom,.leaflet-control-attribution')].filter(e=>e.offsetParent&&!e.hidden).map(e=>e.getBoundingClientRect()).filter(r=>r.width),
  hit=(a,b)=>a.left<b.right+3&&b.left<a.right+3&&a.top<b.bottom+1&&b.top<a.bottom+1,ls=[];
 group.eachLayer(s=>s.eachLayer&&s.eachLayer(l=>{const t=l.getTooltip&&l.getTooltip(),e=t&&t.getElement();if(e)ls.push([e,!!s._sel])}));
 ls.sort((a,b)=>b[1]-a[1]).forEach(([e,on])=>{e.style.visibility='';e.style.marginTop='';const r=e.getBoundingClientRect();
  const tries=[0].concat(e.classList.contains('leaflet-tooltip-bottom')?[-(r.height+14)]:[]),dy=tries.find(d=>!kept.some(k=>hit({left:r.left,right:r.right,top:r.top+d,bottom:r.bottom+d},k)));
  if(dy==null&&!on)return e.style.visibility='hidden';if(dy)e.style.marginTop=dy+'px';kept.push({left:r.left,right:r.right,top:r.top+(dy||0),bottom:r.bottom+(dy||0)})})})}

// ---------- site levels: heights from the EA's LiDAR (or a topo survey), shown from the finished floor level (0.00)
let lv=false,topoOn=false,fd=null,doc=null,walls=[],found=null,lgroup,baseHint='';
const HOW={est:['Estimated','Tap the back door on the map'],steps:['Steps','Count the steps up to the door, from photos or Street View'],client:['Client measured','Send the client a link with a picture'],drawn:['From drawings','Type the floor level from a planning drawing'],meas:['Measured','Measure from the ground up to the door step'],laser:['Laser-calibrated','The most accurate without a topo survey'],topo:['Topo','Use the spot levels on a DWG or DXF in Site Pack']};
const UNSURE=['est','steps','client'],unsure=()=>P.ffl&&UNSURE.includes(P.ffl.how)?'Levels to be confirmed on site':'';
const APPROX='Approximate – EA LiDAR, confirm on site. © Environment Agency',source=()=>P.ffl&&P.ffl.how==='topo'?'Levels from the topo survey.':APPROX;
const m2=v=>{v=Math.round(v*100)/100;return(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(2)+' m'},lim=k=>ctx&&ctx[k]!=null?+ctx[k]:{planningMm:300,guardingMm:600}[k];
// map position to grid metres, and back
const en=p=>!P.drawing?LEVELS.grid(p):doc?[(p[1]+doc.minX)*doc.unitM,(doc.maxY+p[0])*doc.unitM]:null;
const xy=p=>en(p)||(P.drawing&&ppm?[p[1]/ppm,p[0]/ppm]:null);
const back=at=>P.drawing?([e,n])=>[n/doc.unitM-doc.maxY,e/doc.unitM-doc.minX]:LEVELS.backFrom(at);
const height=(q,f)=>!q?null:f&&f.how==='topo'?LEVELS.topo(f.spots,q):LEVELS.isGrid(q)?LEVELS.ground(q):null,ground=(p,f=P.ffl)=>height(en(p),f);
// Where the floor is, on the same scale as the ground heights. null = something still needed
function levelOf(f){
 if(f.how==='drawn'||f.how==='topo')return f.value===''||f.value==null?null:+f.value;
 if(f.how==='laser'){if(f.zero==='')return null;const d=f.shots.filter(s=>s.v!=='').map(s=>[s,ground(s.p,f)]).filter(x=>x[1]!=null).map(([s,g])=>[s,g+(s.v-f.zero)/1000]);if(d.length<3)return null;
  const l=d.reduce((a,x)=>a+x[1],0)/d.length;f.err=Math.max(...d.map(([s,v])=>Math.abs(s.off=v-l)));return l}
 if(!f.at)return null;const g=ground(f.at,f),up=f.how==='steps'?f.steps*f.stepMm:f.up===''?NaN:+f.up*(f.side==='below'?-1:1);return g==null||isNaN(up)?null:g+up/1000}

// Fetches heights around the survey and keeps them on the phone
async function near(){if(!P)return;const id=P.id,q=[P.drawing?null:P.site,P.ffl&&P.ffl.at,P.ask&&P.ask.at,...P.items.flatMap(i=>i.pts)].filter(Boolean).map(en).filter(LEVELS.isGrid),k=id+[...new Set(q.map(p=>p.map(v=>Math.round(v/100))+''))];
 if(!q.length||k===near.k)return;near.k=k;await LEVELS.load(q);if(!P||P.id!==id)return;answered();const a=document.activeElement;a&&a.closest('.panel')&&/INPUT|SELECT/.test(a.tagName)?light():render()}
// Plant heights, and how high each deck stands. Kept in the survey, so they show on phones without the heights too.
function heights(){if(!P)return;let was=0;const put=(i,k,v)=>{if(JSON.stringify(i[k])!==JSON.stringify(v)){i[k]=v;was=1}};
 P.items.forEach(i=>{if(!i.pts.length||draw&&draw.item===i)return;
  if(i.kind==='plant'){const q=en(i.pts[0]),t=LEVELS.isGrid(q)?LEVELS.above(q,Math.max(1,spreadOf(i)/2)):null;if(t!=null)put(i,'tall',Math.round(t*10)/10);return}
  if(i.deckMm===''||i.deckMm==null||!P.ffl){if(i.deck){delete i.deck;was=1}return}
  const top=P.ffl.level+(i.deckSide==='above'?1:-1)*i.deckMm/1000;let high=-1e9,ok=true;
  const edges=i.pts.map((a,n)=>{const b=i.pts[(n+1)%i.pts.length],l=len([a,b]),c=Math.max(1,Math.ceil(l*2));let m=-1e9;
   for(let s=0;s<=c;s++){const g=ground([a[0]+(b[0]-a[0])*s/c,a[1]+(b[1]-a[1])*s/c]);if(g==null){ok=false;break}high=Math.max(high,g);m=Math.max(m,top-g)}return[CALC.p2(l),Math.round(m*1000)/1000]});
  if(ok)put(i,'deck',{at:i.pts.map(p=>Math.round((top-ground(p))*1000)/1000),edges,max:Math.max(...edges.map(e=>e[1])),plan:Math.round((top-high)*1000)/1000})});
 if(was)save()}
const isDeck=i=>i.kind==='work'&&prices[i.code]&&shape(i)==='area'&&CALC.workType(prices[i.code])==='Hard surfaces';
// Edges higher than the guarding limit get the handrail, unless they're against a wall
const guarded=(i,n)=>i.deck.edges[n][1]*1000>lim('guardingMm'),rail=i=>i.deck?CALC.p2(i.deck.edges.reduce((s,e,n)=>s+(guarded(i,n)&&!(i.wall||[]).includes(n)?e[0]:0),0)):0;
const railCost=i=>cost({kind:'work',code:'19',shape:'line',pts:[],amount:rail(i),stage:i.stage});
const abc=n=>String.fromCharCode(65+n%26)+(n>25?Math.floor(n/26):'');
function deckInfo(i){const d=i.deck,it=prices[i.code];if(i.deckMm===''||i.deckMm==null)return'';if(!d)return'<p class="need">The ground heights here haven’t loaded. They need signal once.</p>';
 const g=lim('guardingMm'),p=lim('planningMm'),over=d.edges.map((e,n)=>n).filter(n=>guarded(i,n)),c=rail(i)&&railCost(i);
 return`<p>Above the ground: ${d.at.map((h,n)=>`<b>${abc(n)}</b>&nbsp;${h.toFixed(2)}&nbsp;m`).join(', ')}. Highest ${d.max.toFixed(2)} m.${Math.min(...d.at)<0?' A minus means the ground is higher than the deck there.':''}</p>`+
 (over.length?`<p class="need">Over ${g} mm: guarding required (Approved Document K). ${c?`Handrail and spindles added: ${rail(i)} m${see()&&c.amount?', '+seen(c.amount):''}`:'No open edges, so no handrail added'}.</p>`+over.map(n=>`<button class="item" type="button" data-wall="${n}"><span>Edge ${abc(n)} to ${abc((n+1)%i.pts.length)}<br><span class="note">${d.edges[n][0]} m long, up to ${d.edges[n][1].toFixed(2)} m high</span></span><b>${(i.wall||[]).includes(n)?'Against a wall':'Handrail'} ⇄</b></button>`).join(''):'')+
 (d.max*1000>p?`<p class="need">Over ${p} mm: planning permission may be needed.</p><p class="note">Planning measures from the highest ground next to the deck. There it stands ${d.plan.toFixed(2)} m high. National Parks have extra limits, including at the side of a house, so check with the planning authority.</p>`:'')+
 (d.max>.6&&it&&/max\D{0,3}600/i.test(it.name+' '+it.specification)?'<p class="need">This decking rate only covers decks up to 600 mm high.</p>':'')+
 `<p class="note">${source()}</p>`}

// ---------- levels on the map
const icon=(t,c,at=[0,0])=>L.divIcon({className:'spot '+c,html:`<span>${t}</span>`,iconSize:[0,0],iconAnchor:at});
// Corner labels sit just outside the shape
const corners=i=>{const q=i.pts.map(p=>map.project(p)),c=L.bounds(q).getCenter();return i.pts.map((p,n)=>L.marker(p,{icon:icon(abc(n)+' '+i.deck.at[n].toFixed(2),'',[q[n].x<c.x?26:-26,q[n].y<c.y?12:-12]),interactive:false}))};
async function showLevels(){if(!map||!lgroup)return;const m=map;$('lvBtn').setAttribute('aria-pressed',lv);if(!lv){lgroup.clearLayers();$('hint').textContent=baseHint;return}
 const b=m.getBounds(),c=b.getCenter(),sw=en([b.getSouth(),b.getWest()]),ne=en([b.getNorth(),b.getEast()]),topo=P.ffl&&P.ffl.how==='topo';
 const say=t=>{lgroup.clearLayers();$('hint').textContent=t};
 if(!sw||!topo&&!LEVELS.isGrid(sw))return say('This drawing isn’t on the national grid, so it has no levels. Use the satellite map, or set the floor level from Topo.');
 if(Math.max(ne[0]-sw[0],ne[1]-sw[1])>900)return say('Zoom in to see the levels');
 if(!topo){$('hint').textContent='Loading levels…';const ok=await LEVELS.load([sw,ne,[sw[0],ne[1]],[ne[0],sw[1]]],5);if(m!==map||!lv)return;if(!ok&&height([(sw[0]+ne[0])/2,(sw[1]+ne[1])/2])==null)return say(navigator.onLine?'The heights didn’t load. Move the map to try again.':'No heights saved for this spot. They need signal once.')}
 const z=q=>height(q,P.ffl),zero=P.ffl?P.ffl.level:0,k=LEVELS.contours(sw,ne,z,zero,topo?50:140),out=back([c.lat,c.lng]),o={color:P.drawing?'#a34700':'#ffd54a',pane:'lv',interactive:false},lines=l=>l.map(s=>s.map(out));
 lgroup.clearLayers();L.polyline(lines(k.lines),{...o,weight:1,opacity:.8}).addTo(lgroup);L.polyline(lines(k.bold),{...o,weight:2.5}).addTo(lgroup);
 const s=m.getSize(),nx=Math.max(3,Math.round(s.x/110)),ny=Math.max(3,Math.round(s.y/90));
 for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){const p=m.containerPointToLatLng([s.x*(i+.5)/nx,s.y*(j+.5)/ny]),h=ground([p.lat,p.lng]);if(h!=null)L.marker(p,{icon:icon(P.ffl?m2(h-zero):h.toFixed(1),''),pane:'lv',interactive:false}).addTo(lgroup)}
 if(P.ffl&&P.ffl.door)L.marker(P.ffl.door,{icon:icon('0.00','door'),pane:'lv',interactive:false}).addTo(lgroup);
 $('hint').textContent=`${source().replace(/\.$/,'')}. Metres from ${P.ffl?'floor':'sea'} level, lines every ${k.every} m.`}
const levels=()=>{clearTimeout(levels.t);levels.t=setTimeout(()=>showLevels().catch(()=>{}),150)};
$('lvBtn').onclick=()=>{lv=!lv;levels()};
function probe(p){const h=ground(p);L.popup({closeButton:false}).setLatLng(p).setContent(h==null?'No height here':P.ffl?`<b>${m2(h-P.ffl.level)}</b> from floor level`:`<b>${h.toFixed(2)} m</b> above sea level`).openOn(map)}

// ---------- setting the floor level
const topoBtn='<h3>Whole site</h3><button class="btn wide" type="button" data-t="open">Make a topo sheet</button>';
const told=(f,l)=>l==null?'':`<p class="total">Floor = 0.00</p><p class="note r">${l.toFixed(2)} m ${f.how==='topo'?'on the survey':'above sea level'}</p>`;
const err=f=>`<p>The worst reading is ${Math.round(f.err*1000)} mm off the corrected levels.</p>${f.err>.15?'<p class="need">That’s a lot. Check the readings and where each spot is on the map.</p>':''}`,way=k=>big(`data-how="${k}"`,HOW[k][0],HOW[k][1]);
function renderLevels(){const v=$('v-levels'),f=fd,F=P.ffl;
 if(topoOn){v.innerHTML=sheetPanel();return}
 if(!f&&F&&!renderLevels.change){v.innerHTML=`<div class="card"><b>${HOW[F.how][0]}</b>${told(F,F.level)}${F.how==='laser'?err(F):''}${unsure()?`<p class="need">${unsure()}. A laser reading on the visit will firm it up.</p>`:''}</div>
  <button class="btn pri wide" type="button" data-l="edit">Edit this level</button><button class="btn wide" type="button" data-l="change">Set it another way</button>${asked()}${topoBtn}<p class="note">${source()}</p>`;return}
 if(!f){v.innerHTML=(F?'<button class="btn" type="button" data-l="keep">‹ Keep the level I have</button>':'')+'<p>Set the house’s finished floor level as 0.00. Every height is then measured from it.</p><h3>Before you visit</h3>'+['est','steps','client','drawn'].map(way).join('')+'<h3>On site</h3>'+['meas','laser'].map(way).join('')+'<h3>With a topographic survey</h3>'+way('topo')+asked()+topoBtn+`<p class="note">${source()}</p>`;return}
 const door=t=>`<button class="btn ${f.door?'':'pri'} wide" type="button" data-l="door">${f.door?'Marked on the map ✓ Tap to move it':t}</button>`,fl=(k,l)=>field(k,l,f[k],N);
 let h='<button class="btn" type="button" data-l="back">‹ Other ways</button>'+`<h3>${HOW[f.how][0]}</h3>`;
 if(f.how==='est')h+=door('Tap the back door on the map')+fl('up','Floor above the ground outside (mm)');
 if(f.how==='steps')h+=door('Tap the door on the map')+`<p>Steps up to the door</p><div class="stepper"><button class="btn" type="button" data-l="less" aria-label="One step fewer">−</button><b id="nsteps">${f.steps}</b><button class="btn" type="button" data-l="more" aria-label="One step more">+</button></div>`+fl('stepMm','Height of each step (mm)')+streetView();
 if(f.how==='meas')h+=door('Tap the door on the map')+fl('up','Floor to the ground outside (mm)')+pick('side','The floor is',opt('above','Higher than the ground',f.side)+opt('below','Lower than the ground',f.side));
 if(f.how==='drawn')h+=fl('value','Finished floor level on the drawing (m)')+'<p class="note">Look for “FFL” on the planning drawing, such as FFL 104.50. It needs to be in metres above sea level (AOD).</p>';
 if(f.how==='topo')h+=found===null?'<p>Looking for spot levels…</p>':!found?'<p class="need">No spot levels found here.</p><p class="note">Load the topographic survey (DWG or DXF) in <a href="../site-pack/index.html">Site Pack</a>, then come back. To use it on the satellite map, it needs to be on the national grid. Otherwise choose the drawing under Site, Survey on.</p>':`<p>${f.spots.length} spot levels found in ${esc(found.name)}.</p>`+fl('value','Finished floor level on that survey (m)');
 if(f.how==='laser')h+='<p>Set up the laser, then read the staff at the floor and at 3 to 5 spots on the ground. A bigger reading means lower ground.</p>'+door('Tap the 0.00 point on the map')+fl('zero','Staff reading at 0.00 (mm)')+f.shots.map((s,n)=>`<div class="row"><div class="f"><label>Spot ${n+1}: staff reading (mm)<input data-shot="${n}" value="${esc(s.v)}" ${N}></label></div><button class="btn warn" type="button" data-unshot="${n}">Remove</button></div><p class="note" data-off="${n}"></p>`).join('')+(f.shots.length<5?`<button class="btn ${f.door?'pri':''} wide" type="button" data-l="shot">+ Tap a spot on the map</button>`:'');
 if(f.how==='client')h+=door('Tap the door on the map')+(f.door&&!(P.ask&&P.ask.mm==null)?'<button class="btn pri wide" type="button" data-l="ask">Make the link</button>':'')+'<p class="note">The client sees a picture and types one number. You send the link yourself.</p>'+asked()+(f.door?fl('up','Or type what they told you (mm)'):'');
 v.innerHTML=h+(f.how==='client'&&!f.door||f.how==='topo'&&!found?'':'<div id="lres"></div><button class="btn pri wide" type="button" data-l="save" id="lsave">Save floor level</button>');result()}
const streetView=()=>{const p=fd.door||P.site;return p&&!P.drawing?`<a class="btn wide" target="_blank" rel="noopener" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${p[0].toFixed(5)},${p[1].toFixed(5)}">Open Street View</a>`:''};
function result(){if(!fd||!$('lres'))return;const l=levelOf(fd);let h=told(fd,l);
 if(l==null&&(fd.at&&fd.how!=='laser'&&ground(fd.at,fd)==null||fd.shots&&fd.shots.some(s=>ground(s.p,fd)==null)))h='<p class="need">The ground heights here haven’t loaded. They need signal once.</p>';
 if(l!=null&&fd.how==='laser'){h+=err(fd);fd.shots.forEach((s,n)=>{const e=document.querySelector(`[data-off="${n}"]`);if(e)e.textContent=s.off==null||s.v===''?'':`${Math.round(Math.abs(s.off)*1000)} mm off`})}
 if(l!=null&&fd.how==='drawn'){const c=map.getCenter(),g=ground(P.drawing||!P.site?[c.lat,c.lng]:P.site,fd);if(g!=null&&Math.abs(l-g)>10)h+=`<p class="need">The ground here is about ${g.toFixed(0)} m above sea level. This drawing may use its own levels, so check before relying on it.</p>`}
 $('lres').innerHTML=h;$('lsave').disabled=l==null}
// The client's answer
const link=()=>(window.Capacitor?'https://thelakesgardener.github.io/lakes-gardener-app/survey/':new URL('./',location.href).href)+'step.html?t='+P.ask.token;
function asked(){const a=P.ask;if(!a)return'';if(a.mm!=null)return`<div class="card">The client measured <b>${a.mm} mm</b> from the ground up to the door step.</div>`;
 const e=encodeURIComponent('Hello, could you measure the height of your door step for me? It only takes a minute: '+link());
 return`<div class="card"><b>Link for the client</b><div class="seg"><a class="btn" href="sms:?&body=${e}">Text</a><a class="btn" href="mailto:?subject=${encodeURIComponent('One quick measurement')}&body=${e}">Email</a><button class="btn" type="button" data-l="copy">Copy</button></div><p class="note">Their answer is filled in here next time you open this survey with signal.</p><button class="btn wide" type="button" data-l="check">Check for an answer</button></div>`}
async function checkAsk(){const p=P,a=p&&p.ask;if(!a||a.done||!sess||!navigator.onLine)return;
 if(a.mm==null){const r=need(await sb.from('step_requests').select('mm').eq('token',a.token).maybeSingle());if(!r||r.mm==null)return false;a.mm=r.mm;save()}
 if(P===p){fd=null;answered();render()}return true}
function answered(){const a=P.ask;if(!a||a.mm==null||a.done)return;if(P.ffl&&!UNSURE.includes(P.ffl.how)){a.done=1;return save()} // never replaces something more accurate
 const f={how:'client',door:a.door,at:a.at,up:a.mm,side:'above'},l=levelOf(f);if(l==null)return;P.ffl={...f,level:l};a.done=1;save();levels();toast(`The client measured ${a.mm} mm. Floor level set.`)}
async function findTopo(){const c=map.getCenter(),at=en([c.lat,c.lng]);let best=null;
 if(P.drawing){if(doc&&doc.topo.spots.length)best={...doc.topo,name:'this drawing'}}
 else for(const s of sheets){const r=s.revs[s.revs.length-1];if(r.kind!=='dwg'&&r.kind!=='dxf')continue;const v=await kv('vec_'+r.id),t=v&&LEVELS.readTopo(v);if(!t)continue;const n=t.spots.filter(p=>LEVELS.isGrid(p)&&Math.hypot(p[0]-at[0],p[1]-at[1])<200);if(n.length>4&&(!best||n.length>best.spots.length))best={floor:t.floor,spots:n,name:`${s.name} (Rev ${r.rev})`}}
 if(best){const d=a=>Math.hypot(a[0]-at[0],a[1]-at[1]);best.spots=best.spots.sort((a,b)=>d(a)-d(b)).slice(0,1500).map(s=>s.map(x=>Math.round(x*1000)/1000))}return best||false}
async function tapDoor(){const f=fd;startDraw({kind:'at',go:p=>{f.door=p;const q=en(p);f.at=LEVELS.isGrid(q)&&f.how!=='laser'?back(p)(LEVELS.outside(walls,q)):p;tab('levels');render();const a=en(f.at);if(LEVELS.isGrid(a))LEVELS.load([a]).then(result)}},f.how==='laser'?'Tap the 0.00 point':f.how==='est'?'Tap the back door':'Tap the door');
 const c=map.getCenter(),q=en([c.lat,c.lng]);if(LEVELS.isGrid(q)){walls=await LEVELS.buildings(q);paint()}}
$('v-levels').oninput=e=>{const D=e.target.dataset;if(topoOn){if(D.k&&D.k!=='over'){P.sheet[D.k]=e.target.value;save()}return}if(!fd)return;if(D.shot!=null)fd.shots[D.shot].v=e.target.value;else if(D.k)fd[D.k]=e.target.value;result()};
$('v-levels').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const D=b.dataset,l=D.l,f=fd;
 if(D.t)return sheetClick(D.t);
 if(D.how){cancelDraw();found=null;const F=P.ffl||{},a=P.ask||{};fd={how:D.how,up:D.how==='est'?150:'',side:'above',steps:1,stepMm:170,value:''};if(D.how==='laser')Object.assign(fd,{zero:'',shots:[]});else if(D.how!=='topo'&&F.how!=='topo')Object.assign(fd,{door:F.door||a.door,at:F.how==='laser'?null:F.at||a.at});if(!fd.at)delete fd.door;
  renderLevels();$('v-levels').scrollTop=0;if(D.how==='topo'){const t=await findTopo();found=t;if(fd&&fd.how==='topo'){if(t){fd.spots=t.spots;fd.value=t.floor??''}renderLevels()}}else if(!fd.door&&D.how!=='drawn')tapDoor()}
 else if(D.unshot){f.shots.splice(D.unshot,1);render()}
 else if(l==='back'){cancelDraw();fd=null;renderLevels.change=true;render()}
 else if(l==='change'){renderLevels.change=true;renderLevels()}
 else if(l==='keep'){renderLevels.change=false;renderLevels()}
 else if(l==='edit'){fd=JSON.parse(JSON.stringify(P.ffl));if(fd.how==='topo')found={name:'the topo survey'};render()}
 else if(l==='door')tapDoor()
 else if(l==='more'||l==='less'){f.steps=Math.max(0,+f.steps+(l==='more'?1:-1));$('nsteps').textContent=f.steps;result()}
 else if(l==='shot')startDraw({kind:'at',go:p=>{f.shots.push({p,v:''});tab('levels');render();const q=en(p),i=document.querySelector(`[data-shot="${f.shots.length-1}"]`);if(i)i.focus();if(LEVELS.isGrid(q))LEVELS.load([q]).then(result)}},'Tap where the staff is')
 else if(l==='save'){const level=levelOf(f);if(level==null)return;P.ffl={...f,level};fd=null;renderLevels.change=false;save();render();levels();toast('Floor level saved')}
 else if(l==='ask'){try{if(!sess||!navigator.onLine)throw new Error('it needs signal and a sign-in');const token=crypto.randomUUID();need(await sb.from('step_requests').insert({token}));P.ask={token,door:f.door,at:f.at};save();renderLevels();$('v-levels').scrollTop=1e4}catch(x){toast('Link not made: '+plain(x))}}
 else if(l==='copy')navigator.clipboard.writeText(link()).then(()=>toast('Link copied'),()=>toast('Copying didn’t work, use Text or Email'));
 else if(l==='check'){const r=await checkAsk().catch(()=>undefined);if(!r)toast(r===false?'No answer yet':'Checking needs signal and a sign-in')}};

// ---------- topo sheet: an indicative survey built from LiDAR and OS data, opened as a drawing in Site Pack
const PS=()=>P.sheet||={shape:'area',pts:[],buffer:10,gap:.25,every:5,check:.3},vecOf=id=>kv('vec_'+id),cads=()=>sheets.flatMap(s=>s.revs.slice(-1).filter(r=>(r.kind==='dwg'||r.kind==='dxf')&&!/^topo-sheet/.test(r.file)).map(r=>[r.id,`${s.name} (Rev ${r.rev})`]));
const turn=(T,[x,y])=>[T[0]*x-T[1]*y+T[2],T[1]*x+T[0]*y+T[3]],real=(v,x,y)=>[(x+v.minX)*v.unitM,(v.maxY-y)*v.unitM];
let busy='';
function sheetPanel(){const s=PS(),f=(k,l)=>field(k,l,s[k],N),o=P.over,b='<button class="btn" type="button" data-t="close">‹ Levels</button><h3>Topo sheet</h3>';
 if(!ctx||!ctx.topoSheets)return b+`<p>Topo sheets are part of the premium plan${ctx&&ctx.topoPrice?`, or ${gbp(ctx.topoPrice)} for one site`:''}.</p>`;
 if(busy)return b+`<p>${busy}</p>`;
 const A=s.pts.length>2,list=cads(),R=TOPO.ROAD;
 return b+'<p>Draw round the property and the app makes the survey drawing: contours, levels, buildings, trees and roads.</p>'+
 `<button class="btn ${A?'':'pri'} wide" type="button" data-t="draw">${A?`Boundary drawn ✓ ${CALC.p2(area(s.pts))} m². Tap to redraw`:'Draw the boundary on the map'}</button>`+
 (list.length&&!P.drawing?pick('over','Architect’s drawing to use with it',opt('','None',o&&o.rev)+list.map(([v,t])=>opt(v,t,o&&o.rev)).join(''))+(o?`<p class="note">${o.err==null?'On the national grid, so it’s placed exactly.':`Lined up from two points. Fit error ${Math.round(o.err*1000)} mm.`} Its levels are used before LiDAR.</p>${o.err==null?'':'<button class="btn" type="button" data-t="align">Line it up again</button>'}`:''):'')+
 `<div class="row">${f('buffer','Extra round the edge (m)')}${f('gap','Contours every (m)')}</div><div class="row">${f('every','Spot levels every (m)')}${f('check','Flag drawing and LiDAR differences over (m)')}</div>`+
 `<details><summary>Road widths</summary><p class="note">OS data only has the middle of each road, so its edges are drawn from these widths. Check them on the satellite underlay.</p><div class="row">${Object.keys(R).map(k=>field('w'+k,R[k][0]+' (m)',s['w'+k]??R[k][1],N)).join('')}</div></details>`+
 (P.ffl?'':'<p class="need">No floor level set yet, so heights will be in metres above sea level.</p>')+
 `<button class="btn pri wide" type="button" data-t="build"${A?'':' disabled'}>${s.rev?'Build it again':'Build the topo sheet'}</button>`+
 (s.rev?`<div class="card"><b>Topo sheet ready</b><p class="note">${esc(s.told||'')}</p><a class="btn pri wide" href="../site-pack/index.html">Open in Site Pack</a>${P.drawing===s.rev?'<button class="btn wide" type="button" data-t="map">Survey on the satellite map</button>':'<button class="btn wide" type="button" data-t="sheet">Survey on the sheet</button>'}<div class="row"><button class="btn f" type="button" data-t="pdf">PDF</button><button class="btn f" type="button" data-t="dxf">DXF</button></div><button class="btn wide" type="button" data-t="hard">Suggest hard surfaces (experimental)</button></div>`:'')+
 `<p class="note">${TOPO.NOTE} ${TOPO.CREDIT}</p>`}
// Plants and works as they are now
function liveShapes(shown){const out=[],h=.6;P.items.forEach(i=>{if(!i.pts.length||raw(i)||shown&&off.has(layerOf(i)))return;const q=i.pts.map(xy);if(!q[0])return;
 if(i.kind==='plant'){if(shown&&design&&i.action==='remove')return;const small=shown&&design&&i.action==='renovate'?1-(ctx?ctx.shrinkPct[i.band]:30)/100:1;const l=isTree(i)&&!i.name&&i.action==='existing'?'TREES':'PLANTS',t=(i.action==='existing'||shown&&design?'':ACTION[i.action]+': ')+(i.name||(i.tall?i.tall+' m':'')),o=l==='PLANTS'&&i.action!=='existing'?{colour:COLOR[i.action]}:{};
  out.push({l,p:TOPO.circle(q[0],spreadOf(i)/2*small),c:true,...o},{l,p:TOPO.circle(q[0],.15,6),c:true,...o});if(t)out.push({l,t,at:[q[0][0]+.3,q[0][1]-.8],h,...o});return}
 if(i.kind==='surface'){if(i.guess||q.length<3)return;const m=[0,1].map(k=>q.reduce((s,p)=>s+p[k],0)/q.length);out.push({l:'SURFACES',p:q,c:true,w:true},{l:'SURFACES',t:`${i.surface||'Surface'} ${size(i).join(' ')}`,at:[m[0]-2,m[1]],h});return}
 const k=shape(i),c=cost(i);(k==='point'?q.map(p=>({l:'WORKS',p:TOPO.circle(p,.3,8),c:true})):[{l:'WORKS',p:q,c:k==='area',w:true}]).forEach(s=>out.push(s));out.push({l:'WORKS',t:`${c.name} ${size(i).join(' ')}`,at:q[0],h})});return out}
async function compute(trees){const s=PS(),o=P.over,v=o&&await vecOf(o.rev);let spots=P.ffl&&P.ffl.how==='topo'?P.ffl.spots:null,lines=null;const local=!!spots;
 if(v){const t=LEVELS.readTopo(v).spots.map(p=>[...turn(o.T,p),p[2]]);if(t.length)spots=t;lines=v.groups.filter(g=>v.layers[g.layer]&&v.layers[g.layer].on).flatMap(g=>g.lines.map(l=>{const q=[];for(let i=0;i<l.length;i+=2)q.push(turn(o.T,real(v,l[i],l[i+1])));return q}))}
 const num=(k,d,lo)=>Math.max(lo,+s[k]||d);
 return TOPO.build({pts:s.pts.map(en),buffer:s.buffer===''?10:Math.min(100,+s.buffer),gap:num('gap',.25,.05),every:num('every',5,1),check:num('check',.3,.01),zero:P.ffl?P.ffl.level:null,local,spots,lines,trees,road:k=>Math.min(30,+s['w'+k]||TOPO.ROAD[k][1])})}
let FLOWN={};fetch('flown.json').then(r=>r.json()).then(j=>{FLOWN=j;if(P)render()}).catch(()=>{});
const treeNote=()=>{const q=P.sheet&&P.sheet.pts.length?en(P.sheet.pts[0]):null,y=q&&FLOWN[q.map(v=>Math.floor(v/5000)*5000).join('_')];return`Tree positions from LiDAR${y?' flown '+y:''} – may be out of date.`};
const datum=()=>P.ffl?`Levels are in metres from the finished floor level (0.00 = ${P.ffl.level.toFixed(2)} m ${P.ffl.how==='topo'?'on the topo survey':'above sea level'}). Floor level: ${HOW[P.ffl.how][0]}.${unsure()?' '+unsure()+'.':''}`:'Levels are in metres above sea level (approximate).';
const labels=()=>[`${P.name}. ${datum()}`,treeNote(),TOPO.NOTE,TOPO.CREDIT];
// Site Pack keeps its drawings on this phone, and shares them next time it's opened
async function addSheet(d){const shapes=[...d.shapes,...liveShapes()],full=[...shapes,...TOPO.notes(d,labels())],id='r'+Date.now(),vec=TOPO.toVec(full),blob=new Blob([TOPO.toDXF(full)],{type:'application/dxf'});
 await new Promise((ok,no)=>{const r=indexedDB.open('sitepack',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=()=>no(r.error);r.onsuccess=()=>{const t=r.result.transaction('kv','readwrite'),k=t.objectStore('kv'),g=k.get('sheets');
  g.onsuccess=()=>{const all=g.result||[],at=all.findIndex(x=>x.id===P.sheet.sp),s=at<0?{id:'s'+Date.now(),name:'Topo sheet: '+P.name,revs:[]}:all.splice(at,1)[0],n=s.revs.length;
   s.revs.push({id,rev:n<26?String.fromCharCode(65+n):'Z'+(n-25),date:new Date().toISOString(),file:'topo-sheet.dxf',kind:'dxf',unitOpt:'1',ppm:1,marks:{pins:[],lines:[],meas:[],cad:[]}});all.push(s);P.sheet.sp=s.id;k.put(vec,'vec_'+id);k.put(blob,'img_'+id);k.put(all,'sheets')};
  t.oncomplete=()=>{r.result.close();ok()};t.onerror=t.onabort=()=>{r.result.close();no(t.error||new Error('phone storage is full'))}}});
 P.sheet.rev=id;return id}
async function buildSheet(){busy='Building the sheet. This takes a few seconds…';renderLevels();const p=P;try{await new Promise(r=>setTimeout(r,50));const d=await compute(true);if(P!==p)return;
  P.items=P.items.filter(i=>!raw(i));const have=P.items.filter(i=>i.kind==='plant'&&i.pts.length).map(i=>[en(i.pts[0]),spreadOf(i)/2]),c=map.getCenter(),put=P.drawing?back():LEVELS.ungrid;let n=0;
  const gone=projects.flatMap(p=>p.gone||[]);
  d.trees.forEach(t=>{if(gone.some(q=>Math.hypot(q[0]-t.at[0],q[1]-t.at[1])<2.5)||have.some(([q,r])=>Math.hypot(q[0]-t.at[0],q[1]-t.at[1])<Math.max(2,r)))return;n++;P.items.push({id:uid('p'),kind:'plant',auto:1,pts:[put(t.at)],name:'',band:t.tall>=4||t.spread>=4?'tree':t.spread>2?'large':'medium',action:'existing',treePrice:'',spread:t.spread,tall:t.tall,stage:''})});
  P.sheet.told=`${n} suggested trees to confirm. ${treeNote()}`+(d.compared?` ${d.compared} levels on the drawing were compared with LiDAR: ${d.check} differ by more than ${P.sheet.check} m.`:'')+(d.off?` The drawing’s levels are ${Math.abs(d.off).toFixed(2)} m ${d.off>0?'above':'below'} sea level heights, so it uses its own datum.`:'');
  const id=await addSheet(d);save();busy='';if(!await moveBase(id))throw new Error('the sheet didn’t open');map.fitBounds(L.latLngBounds(P.sheet.pts).pad(.1),{animate:false});toast('Topo sheet ready')}
 catch(x){toast('Not built: '+plain(x))}busy='';if(P===p)render()}
async function saveSheet(kind){try{const d=await compute(false),shapes=[...d.shapes,...liveShapes()],name=(P.name.replace(/[^\w\- ]+/g,'')||'Site')+' topo sheet.'+kind;
  const b=kind==='dxf'?new Blob([TOPO.toDXF([...shapes,...TOPO.notes(d,labels())])],{type:'application/dxf'}):await TOPO.toPDF(shapes,d.box,{name:P.name,lines:[client(),P.postcode].filter(Boolean),datum:datum(),extra:[treeNote(),unsure()].filter(Boolean).join(' ')});
  await give(b,name)}catch(x){toast('Not saved: '+plain(x))}}
// Moves the whole survey between the satellite map and a drawing on the national grid. False if either isn't on the grid.
async function moveBase(id){const each=f=>{P.items.forEach(i=>i.pts=i.pts.map(p=>f(p)));[P.ffl,P.ask].forEach(o=>o&&['door','at'].forEach(k=>{if(o[k])o[k]=f(o[k])}));if(P.ffl&&P.ffl.shots)P.ffl.shots.forEach(s=>s.p=f(s.p));if(P.sheet)P.sheet.pts=P.sheet.pts.map(p=>f(p))};
 const v=id&&await vecOf(id),all=[];if(id&&(!v||!LEVELS.isGrid(real(v,0,0))))return false;each(p=>{all.push(en(p));return p});if(!all.every(LEVELS.isGrid))return false;
 cancelDraw();let n=0;each(()=>{const q=all[n++];return v?[q[1]/v.unitM-v.maxY,q[0]/v.unitM-v.minX]:LEVELS.ungrid(q)});P.drawing=id;save();await base();return true}

// An architect's drawing over the satellite map
let overlay=null;
async function showOver(){if(overlay){overlay.remove();overlay=null}const o=P.over,m=map;if(!o||P.drawing)return;const d=await vecOf(o.rev);if(!d||m!==map||P.over!==o)return;
 const v=DWGV.build(d),px=(x,y)=>L.CRS.EPSG3857.latLngToPoint(L.latLng(LEVELS.ungrid(turn(o.T,real(v,x,y)))),20),a=px(0,0),b=px(v.w,0),c=px(0,v.h),e=px(v.w,v.h),B=L.bounds([a,b,c,e]),z=B.getSize(),S=Math.min(1,3500/Math.max(z.x,z.y)),k=document.createElement('canvas');k.width=Math.ceil(z.x*S);k.height=Math.ceil(z.y*S);
 const g=k.getContext('2d'),M=[(b.x-a.x)/v.w*S,(b.y-a.y)/v.w*S,(c.x-a.x)/v.h*S,(c.y-a.y)/v.h*S,(a.x-B.min.x)*S,(a.y-B.min.y)*S];g.setTransform(...M);
 [['#000',3.2],['#fff',1.6]].forEach(([s,w])=>{g.strokeStyle=s;g.lineWidth=w/Math.hypot(M[0],M[1]);v.groups.forEach(q=>{if(v.layers[q.layer]&&v.layers[q.layer].on)g.stroke(q.path)})});
 const ll=p=>L.CRS.EPSG3857.pointToLatLng(p,20);overlay=L.imageOverlay(k.toDataURL(),L.latLngBounds(ll(B.min),ll(B.max)),{opacity:.8,interactive:false}).addTo(m);overlay.bringToBack()}
// Two matching points line up a drawing that isn't on the grid
async function align(rev){const v=await vecOf(rev),r=sheets.flatMap(s=>s.revs).find(x=>x.id===rev),pic=v&&await picture(r);if(!pic)return toast('Open this drawing once in Site Pack first');
 $('align').hidden=false;const am=L.map('amap',{crs:L.CRS.Simple,minZoom:-14,maxZoom:8,zoomSnap:.25,attributionControl:false}),b=[[-pic.h,0],[0,pic.w]];L.imageOverlay(pic.url,b).addTo(am);am.fitBounds(b);
 const ask=(onMap,msg)=>new Promise(ok=>{$('align').hidden=onMap;startDraw({kind:'at',go:ok,stop:()=>ok(null)},msg);if(!onMap)am.invalidateSize();if(!onMap)am.once('click',e=>{stopDraw();L.circleMarker(e.latlng,{radius:7,color:'#d0021b'}).addTo(am);ok([e.latlng.lat,e.latlng.lng])})});
 const D=[],G=[];for(const n of ['first','second']){const d=await ask(false,`Tap the ${n} point on the drawing, like a house corner`);if(!d)break;const m=await ask(true,'Now tap the same point on the map');if(!m)break;D.push(real(v,d[1],-d[0]));G.push(LEVELS.grid(m))}
 $('align').hidden=true;am.remove();if(G.length<2)return render();
 const d=[D[1][0]-D[0][0],D[1][1]-D[0][1]],g=[G[1][0]-G[0][0],G[1][1]-G[0][1]],dl=Math.hypot(...d),gl=Math.hypot(...g);if(dl<1||gl<1){toast('Those points are too close together, try again');return render()}
 const s=Math.abs(gl/dl-1)<.03?1:gl/dl,a=Math.atan2(g[1],g[0])-Math.atan2(d[1],d[0]),T=[s*Math.cos(a),s*Math.sin(a),0,0],c=turn(T,[(D[0][0]+D[1][0])/2,(D[0][1]+D[1][1])/2]);T[2]=(G[0][0]+G[1][0])/2-c[0];T[3]=(G[0][1]+G[1][1])/2-c[1]; // a drawing already at true size keeps it
 P.over={rev,T,err:s===1?Math.abs(gl-dl)/2:0,scale:s};save();showOver().catch(()=>{});render();toast(s===1?`Lined up. Fit error ${Math.round(P.over.err*1000)} mm.`:`Lined up and resized to ${Math.round(s*100)}%. Check the drawing’s units in Site Pack.`)}
async function useOver(id){delete P.over;if(id){const v=await vecOf(id);if(!v)return toast('Open this drawing once in Site Pack first');if(!LEVELS.isGrid(real(v,v.w/2,v.h/2))){renderLevels();return align(id)}
  P.over={rev:id,T:[1,0,0,0]};const p=LEVELS.ungrid(real(v,v.w/2,v.h/2));if(!P.site)P.site=p;map.fitBounds(L.latLngBounds([real(v,0,v.h),real(v,v.w,0)].map(LEVELS.ungrid)),{animate:false})}
 save();render();showOver().catch(()=>{})}
$('v-levels').addEventListener('change',e=>{if(e.target.dataset.k==='over')useOver(e.target.value)});
async function sheetClick(t){const s=PS();
 if(t==='open'){topoOn=true;cancelDraw();fd=null;renderLevels();$('v-levels').scrollTop=0}
 else if(t==='close'){topoOn=false;cancelDraw();render()}
 else if(t==='draw'){startDraw({kind:'shape',item:s,before:s.pts,done:()=>{save();tab('levels');render()}},MSG.area);s.pts=[];paint()}
 else if(t==='align')align(P.over.rev)
 else if(t==='build')buildSheet()
 else if(t==='hard')suggest().catch(x=>toast('Nothing suggested: '+plain(x)))
 else if(t==='map'||t==='sheet'){if(!await moveBase(t==='map'?'':s.rev))toast('This sheet isn’t on this device yet. Open it once in Site Pack.');render()}
 else saveSheet(t)}

// ---------- surfaces: traced over the satellite picture, then priced with + Work if wanted
const SURF=['Tarmac','Block paving','Flags','Gravel','Resin','Concrete','Decking'];
function trace(){if(onGrid()&&!sat)setSat(true);const i={id:uid('s'),kind:'surface',shape:'area',surface:'',pts:[],stage:''};startDraw({kind:'shape',item:i,isNew:true},'Tap round the surface');P.items.push(i);sel=i.id;tab('items');render()}
$('addSurf').onclick=trace;
function surfPanel(i){const back='<button class="btn" type="button" data-do="list">‹ All items</button>',size=`<p class="total">${measured(i)}</p>`;
 if(draw&&draw.item===i)return`<h3>Trace the surface</h3><p>Tap round the driveway, patio or path, then tap <b>Finish</b>.</p>${size}`;
 if(i.guess)return back+`<h3>Suggested – confirm</h3><p>This ground is flat and smooth, so it may be a hard surface. It could also be a lawn. Check it on the satellite picture.</p>${size}<button class="btn pri wide" type="button" data-do="yes">Yes, it’s a hard surface</button><button class="btn warn wide" type="button" data-do="del">No, remove it</button>`;
 const on=P.items.filter(w=>w.from===i.id);
 return back+`<h3>What is it made of?</h3><div class="seg">${SURF.map(t=>`<button class="btn ${i.surface===t?'on':''}" type="button" data-surf="${t}">${t}</button>`).join('')}</div>${size}<button class="btn pri wide" type="button" data-do="price">Price work on this</button><p class="note">Pressure washing, resurfacing and so on. It uses this area.</p>`+
 on.map(w=>{const c=cost(w);return`<button class="item" type="button" data-id="${esc(w.id)}"><span>${esc(c.name)}</span><b class="${c.amount==null?'need':''}">${c.amount==null?'To finish':seen(c.amount)}</b></button>`}).join('')+
 '<div class="row"><button class="btn" type="button" data-do="move">Redraw</button><button class="btn warn" type="button" data-do="del">Delete</button></div>'}
const surfList=()=>{const s=P.items.filter(i=>i.kind==='surface');return s.length?'<h3 style="margin-top:0">Surfaces</h3>'+s.map(i=>`<button class="item" type="button" data-id="${esc(i.id)}"><span>${esc(i.surface||'Surface')}<br><span class="note">${measured(i)}</span></span><b class="${i.guess?'need':''}">${i.guess?'Suggested – confirm':'›'}</b></button>`).join('')+'<h3>Plants and works</h3>':''};
const workItem=s=>({id:uid('w'),kind:'work',shape:s,code:'',pts:[],height:'',depthMm:'',amount:'',amountUnit:'m3',risers:'',riserMm:170,width:'',digMm:'',digM3:'',stage:''});
async function suggest(){const p=P,q=P.sheet.pts.map(en),b=[0,1].map(k=>(Math.min(...q.map(x=>x[k]))+Math.max(...q.map(x=>x[k])))/2),r=Math.max(...q.map(x=>Math.hypot(x[0]-b[0],x[1]-b[1])))+30;
 if(!await LEVELS.load(q,10))throw new Error('the ground heights need signal the first time');const list=await LEVELS.buildings(b,r);if(P!==p)return;
 const put=P.drawing?back():LEVELS.ungrid,mine=P.items.filter(i=>i.kind==='surface'&&!i.guess&&i.pts.length>2).map(i=>i.pts.map(en)),mid=s=>[0,1].map(k=>s.reduce((t,x)=>t+x[k],0)/s.length);
 const got=TOPO.hard(q,list).filter(s=>!mine.some(m=>LEVELS.inside(m,mid(s))||LEVELS.inside(s,mid(m))));
 P.items=P.items.filter(i=>!i.guess).concat(got.map(s=>({id:uid('s'),kind:'surface',shape:'area',surface:'',guess:1,pts:s.map(x=>put(x)),stage:''})));
 save();sel=null;if(got.length){if(onGrid()&&!sat)setSat(true);tab('items')}render();toast(got.length?`${got.length} suggested. Tap each one to confirm or remove it.`:'No likely hard surfaces found')}

// Satellite picture under a drawing that's on the national grid. Each piece is turned to fit the drawing.
let sat=LS.get('sv_sat',false),under=null;const onGrid=()=>!!src&&LEVELS.isGrid(real(src,0,src.h));
const pics=new Map(),pic=u=>{if(!pics.has(u)){pics.set(u,new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>{pics.delete(u);ok(null)};i.src=u}));if(pics.size>120)pics.delete(pics.keys().next().value)}return pics.get(u)};
const satLayer=v=>new (L.GridLayer.extend({createTile(c,done){const t=document.createElement('canvas'),S=2**c.z,k=Math.min(2,Math.ceil(devicePixelRatio||1));t.width=t.height=256*k;
 const ll=[[0,0],[1,0],[0,1]].map(([i,j])=>L.latLng(LEVELS.ungrid(real(v,(c.x+i)*256/S,(c.y+j)*256/S)))),z=Math.min(19,Math.round(Math.log2(156543*Math.cos(ll[0].lat*Math.PI/180)*S*k/v.unitM)));
 if(z<9){setTimeout(()=>done(null,t));return t}
 const [a,b,d]=ll.map(p=>L.CRS.EPSG3857.latLngToPoint(p,z)),ux=(b.x-a.x)/256,uy=(b.y-a.y)/256,vx=(d.x-a.x)/256,vy=(d.y-a.y)/256,D=ux*vy-vx*uy,e=L.point(b.x+d.x-a.x,b.y+d.y-a.y),B=L.bounds([a,b,d,e]),jobs=[];
 for(let x=Math.floor(B.min.x/256);x<=Math.floor(B.max.x/256);x++)for(let y=Math.floor(B.min.y/256);y<=Math.floor(B.max.y/256);y++)jobs.push(pic(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`).then(i=>[i,x*256-a.x,y*256-a.y]));
 Promise.all(jobs).then(l=>{const g=t.getContext('2d');g.setTransform(k*vy/D,-k*uy/D,-k*vx/D,k*ux/D,0,0);l.forEach(([i,x,y])=>i&&g.drawImage(i,x,y,256.6,256.6));done(null,t)});return t}}))({minZoom:-14,maxZoom:12,noWrap:true,keepBuffer:1,zIndex:0,opacity:.8,bounds:[[-v.h,0],[0,v.w]],attribution:'Imagery © Esri, Maxar, Earthstar Geographics'});
function showSat(){const ok=onGrid(),b=$('dSat');b.hidden=!ok;b.setAttribute('aria-pressed',sat);if(under){under.remove();under=null;if(map.attributionControl)map.attributionControl.remove()}
 if(ok&&sat){under=satLayer(src).addTo(map);L.control.attribution({prefix:false}).addTo(map)}if(src&&tiles)tiles.redraw()}
function setSat(v){sat=v;LS.set('sv_sat',v);showSat();renderLayers()}

// ---------- design mode: layers, snapping, undo and shortcuts. Same page as the phone; wider screens show more of it.
const fine=matchMedia('(pointer:fine)'),phone=matchMedia('(max-width:767px)'),desk=matchMedia('(min-width:1200px)');
let snapOn=LS.get('sv_snap',true),off=new Set(LS.get('sv_off',[])),src=null,tiles=null,ghost=null,houses=[],past={undo:[],redo:[]};
// Drawings are drawn in pieces, only the part on screen, so big ones stay sharp without filling the phone's memory
function drawingLayer(v,r){const topo=/^topo-sheet/.test(r.file),marks=(r.marks||{}).cad||[];
 const parts=v.data.groups.map(g=>({g,box:g.lines.map(l=>{let a=1e12,b=1e12,c=-1e12,d=-1e12;for(let i=0;i<l.length;i+=2){if(l[i]<a)a=l[i];if(l[i]>c)c=l[i];if(l[i+1]<b)b=l[i+1];if(l[i+1]>d)d=l[i+1]}return[a,b,c,d]})}));
 const shown=n=>v.layers[n]&&v.layers[n].on&&!off.has('L:'+n)&&!(topo&&tracing()&&/CONTOURS|LEVELS/.test(n));
 const paintTile=(t,k,c)=>{const S=2**c.z,x0=c.x*256/S,y0=c.y*256/S,w=256/S,m=4/S,g=t.getContext('2d');g.setTransform(k*S,0,0,k*S,-x0*S*k,-y0*S*k);if(!under){g.fillStyle='#fff';g.fillRect(0,0,v.w,v.h)}g.lineJoin='round';
  parts.forEach(({g:q,box})=>{if(!shown(q.layer))return;g.beginPath();let any=0;box.forEach((b,n)=>{if(b[0]>x0+w+m||b[2]<x0-m||b[1]>y0+w+m||b[3]<y0-m)return;any=1;const l=q.lines[n];g.moveTo(l[0],l[1]);for(let i=2;i<l.length;i+=2)g.lineTo(l[i],l[i+1])});
   if(any){g.strokeStyle=q.color;g.lineWidth=(topo&&q.layer==='BUILDINGS'?2.2:1.1)/S;g.stroke()}});
  const d=1.6/S;if(v.points.length<30000)v.points.forEach(p=>{if(p.x>x0-m&&p.x<x0+w+m&&p.y>y0-m&&p.y<y0+w+m&&shown(p.layer)){g.fillStyle=p.color;g.fillRect(p.x-d/2,p.y-d/2,d,d)}});
  // edits made in Site Pack
  g.strokeStyle=g.fillStyle='#d62f2f';g.lineWidth=2/S;marks.forEach(o=>{if(o.t==='text'){g.font=`600 ${o.h}px Arial`;g.fillText(o.text,o.pts[0][0],o.pts[0][1]);return}g.beginPath();o.pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));if(o.t==='cloud')g.closePath();g.stroke()});
  const texts=v.texts.filter(x=>{if(x.h*S<3.5||!shown(x.layer))return false;const e=x.h*Math.max(4,String(x.t).length*.75);return x.x>x0-e&&x.x<x0+w+e&&x.y>y0-e&&x.y<y0+w+e});
  g.setTransform(k,0,0,k,0,0);DWGV.renderText(g,{layers:v.layers,texts},{s:S,x:-x0*S,y:-y0*S},256,256)};
 return new (L.GridLayer.extend({createTile(c,done){const t=document.createElement('canvas'),k=Math.min(2,Math.ceil(devicePixelRatio||1));t.width=t.height=256*k;setTimeout(()=>{if(src===v)paintTile(t,k,c);done(null,t)});return t}}))({minZoom:-14,maxZoom:12,noWrap:true,keepBuffer:1,bounds:[[-v.h,0],[0,v.w]]})}

// Nearest corner of a shape, drawing line or building to the mouse
function snapTo(ll,not){if(!snapOn||!fine.matches)return null;const c=map.latLngToContainerPoint(ll),own=draw&&draw.item;let best=null,bd=13;
 const look=p=>{const d=map.latLngToContainerPoint(p).distanceTo(c);if(d<bd){bd=d;best=p}};
 P.items.forEach(i=>{if(i!==not&&i.kind!=='plant'&&!i.guess&&!i.from)(i===own?i.pts.slice(0,1):i.pts).forEach(look)});houses.forEach(look);if(P.sheet&&P.sheet!==own)P.sheet.pts.forEach(look);
 if(src){const q=DWGV.snap(src,ll.lng,-ll.lat,13/2**map.getZoom());if(q)look([-q[1],q[0]])}
 return best&&[best[0],best[1]]}
function follow(e){if(!ghost)return;ghost.clearLayers();if(!draw||draw.kind!=='shape'||!fine.matches)return;
 const q=snapTo(e.latlng),p=q||[e.latlng.lat,e.latlng.lng],a=draw.item.pts[draw.item.pts.length-1];
 if(q)L.circleMarker(q,{radius:7,color:'#d000a8',weight:3,fill:false,interactive:false}).addTo(ghost);
 if(a&&shape(draw.item)!=='point')L.polyline([a,p],{color:'#1769aa',dashArray:'6 5',weight:2,interactive:false}).bindTooltip(len([a,p]).toFixed(2)+' m',{permanent:true,direction:'center',className:'plabel'}).addTo(ghost)}
function findHouses(){houses=[];if(P.drawing||!fine.matches)return;const c=map.getCenter(),q=LEVELS.grid([c.lat,c.lng]),id=P.id;if(LEVELS.isGrid(q))LEVELS.buildings(q,120).then(l=>{if(P&&P.id===id)houses=l.flatMap(b=>b.map(LEVELS.ungrid))}).catch(()=>{})}
// Corners of the chosen item can be dragged with a mouse
function grips(i,s){const L0=s.getLayers();i.pts.forEach((p,n)=>L.marker(p,{draggable:true,icon:L.divIcon({className:'grip',iconSize:[14,14]})}).on('drag',e=>{const l=e.target.getLatLng();i.pts[n]=i.kind!=='plant'&&snapTo(l,i)||[l.lat,l.lng];
  if(i.kind==='plant')L0.forEach(x=>x.setLatLng(i.pts[0]));else if(shape(i)==='point')L0[n].setLatLng(i.pts[n]);else L0[0].setLatLngs(i.pts)}).on('dragend',()=>{delete i.auto;save();render()}).addTo(group))}

// Undo and redo. Heights the app works out for itself don't count as a change.
const snapshot=()=>({key:JSON.stringify(P,(k,v)=>k==='tall'||k==='deck'?undefined:v),full:JSON.stringify(P)});
function remember(){if(!P||draw)return;const s=snapshot();if(past.id!==P.id){past={id:P.id,now:s,undo:[],redo:[],t:0};return}if(s.key===past.now.key){past.now=s;return}
 const typing=/INPUT/.test((document.activeElement||{}).tagName||'')&&Date.now()-past.t<1500;past.t=Date.now();if(!typing||!past.undo.length)past.undo.push(past.now);if(past.undo.length>60)past.undo.shift();past.redo=[];past.now=s;undoButtons()}
const undoButtons=()=>{$('dUndo').disabled=!past.undo.length;$('dRedo').disabled=!past.redo.length};
async function step(from,to){if(draw){if(draw.kind==='shape'&&from===past.undo&&draw.item.pts.length)$('undo').click();return}if(!P||past.id!==P.id||!from.length)return;const s=from.pop(),was=P.drawing;to.push(past.now);past.now=s;
 Object.keys(P).forEach(k=>delete P[k]);Object.assign(P,JSON.parse(s.full));if(!P.items.some(i=>i.id===sel))sel=null;save();if(P.drawing!==was)await base();render();undoButtons()}
const undo=()=>step(past.undo,past.redo),redo=()=>step(past.redo,past.undo);

// Layers and exports
function renderLayers(){const tick=(k,t)=>`<label class="lay"><input type="checkbox" data-h="${esc(k)}"${off.has(k)?'':' checked'}>${esc(t)}</label>`,topo=src&&src.layers.CONTOURS&&src.layers['SPOT-LEVELS'];
 $('v-layers').innerHTML=tick('Base',P.drawing?'Drawing':'Satellite picture')+(onGrid()?`<label class="lay"><input type="checkbox" data-h="SAT"${sat?' checked':''}>Satellite underlay</label>`:'')+tick('Existing','Existing plants')+tick('Renovate','Plants to renovate')+tick('Remove','Plants to remove')+(P.items.some(raw)?tick('Suggested','Suggested trees'):'')+tick('Works','Works')+tick('Surfaces','Surfaces')+tick('Names','Plant names')+(P.sheet&&P.sheet.pts.length?tick('Boundary','Boundary'):'')+
 (src?'<h3>Drawing layers</h3>'+Object.values(src.layers).filter(l=>l.on).map(l=>tick('L:'+l.name,l.name)).join(''):'')+
 `<h3>Save this plan</h3><div class="row"><button class="btn f" type="button" data-x="pdf">PDF drawing</button><button class="btn f" type="button" data-x="dxf">DXF</button></div><p class="note">Saves the ${design?'design':'survey'} plan, as shown on the map.</p>`}
const baseOn=()=>{if(tiles)tiles.setOpacity(off.has('Base')?0:1)};
$('v-layers').onchange=e=>{const k=e.target.dataset.h;if(!k)return;if(k==='SAT')return setSat(e.target.checked);e.target.checked?off.delete(k):off.add(k);LS.set('sv_off',[...off]);if(k==='Base')baseOn();else if(k.startsWith('L:'))tiles.redraw();else paint()};
$('v-layers').onclick=e=>{if(e.target.dataset.x)savePlan(e.target.dataset.x)};
const layerOf=i=>raw(i)?'Suggested':i.kind==='plant'?ACTION[i.action]:i.kind==='surface'?'Surfaces':'Works';
async function savePlan(kind){const works=liveShapes(true).filter(s=>s.p||s.t);if(!works.length&&!src)return toast(ppm===null&&P.drawing?'This drawing has no scale yet. Set it in Site Pack.':'Nothing is drawn yet');
 try{let d,note='Check all sizes on site before ordering or building.',credit='';
  if(P.sheet&&P.sheet.pts.length>2&&ctx&&ctx.topoSheets){d=await compute(false);d.shapes=d.shapes.filter(s=>!off.has("L:"+s.l));note=credit=undefined}
  else{const pts=works.flatMap(s=>s.p||[s.at]),v=src,shapes=[];let b=pts.length?[0,1].map(k=>Math.min(...pts.map(p=>p[k]))-8).concat([0,1].map(k=>Math.max(...pts.map(p=>p[k]))+8)):null;if(v&&kind==='dxf')b=null;else if(b)b=TOPO.page(b);
   if(v){const m=v.unitM,at=(x,y)=>real(v,x,y);if(!b){const [x,y]=at(0,v.h),[X,Y]=at(v.w,0);b=[x,y,X,Y]}const inB=p=>p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3],ok=n=>v.layers[n]&&v.layers[n].on&&!off.has('L:'+n)&&!off.has('Base');
    v.data.groups.forEach(g=>{if(ok(g.layer))g.lines.forEach(l=>{const q=[];for(let i=0;i<l.length;i+=2)q.push(at(l[i],l[i+1]));const z=[0,1].map(k=>Math.min(...q.map(p=>p[k]))).concat([0,1].map(k=>Math.max(...q.map(p=>p[k]))));if(z[0]<b[2]&&z[2]>b[0]&&z[1]<b[3]&&z[3]>b[1])shapes.push({l:'DRAWING',p:q})})});
    v.texts.forEach(t=>{const p=at(t.x,t.y);if(ok(t.layer)&&inB(p)&&!t.r)shapes.push({l:'DRAWING',t:String(t.t).split('\n')[0],at:p,h:t.h*m})})}
   else if(!P.drawing&&LEVELS.isGrid(pts[0])){const c=[(b[0]+b[2])/2,(b[1]+b[3])/2];(await LEVELS.buildings(c,Math.max(b[2]-b[0],b[3]-b[1]))).forEach(q=>{if(q.some(p=>p[0]>b[0]&&p[0]<b[2]&&p[1]>b[1]&&p[1]<b[3]))shapes.push({l:'BUILDINGS',p:q,c:true,w:true})});if(shapes.length)credit='Contains OS data © Crown copyright and database right.'}
   else if(P.drawing)note+=' The PDF or photo underneath isn’t included.';
   d={shapes,box:b}}
  const name=(P.name.replace(/[^\w\- ]+/g,'')||'Site')+(design?' design plan.':' survey plan.')+kind,shapes=[...d.shapes,...works];
  await give(kind==='dxf'?new Blob([TOPO.toDXF(shapes)],{type:'application/dxf'}):await TOPO.toPDF(shapes,d.box,{name:P.name,kind:design?'Design plan':'Survey plan',lines:[client(),P.postcode].filter(Boolean),datum:note===undefined?datum():'',note,credit,extra:[note===undefined?treeNote():'',unsure()].filter(Boolean).join(' ')}),name)}
 catch(x){toast('Not saved: '+plain(x))}}
async function give(b,name){const f=new File([b],name,{type:b.type});if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]}))try{return await navigator.share({files:[f],title:name})}catch(x){if(x.name==='AbortError')return}
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}

// Buttons on the drawing, and keys
function fit(){const p=P.items.flatMap(i=>i.pts).concat(P.sheet?P.sheet.pts:[]);if(p.length)map.fitBounds(L.latLngBounds(p),{maxZoom:P.drawing?undefined:20,padding:[40,40]});else if(src)map.fitBounds([[-src.h,0],[0,src.w]])}
function setSnap(v){snapOn=v;LS.set('sv_snap',v);$('dSnap').setAttribute('aria-pressed',v);if(ghost)ghost.clearLayers()}
const panels=()=>{$('work').classList.toggle('full');map.invalidateSize()};
const newShape=s=>{tab('items');sel='new';renderItems();$('v-items').querySelector(`[data-shape=${s}]`).click()};
const KEYS={p:['Plant',()=>$('addPlant').click()],a:['Draw area',()=>newShape('area')],l:['Draw line',()=>newShape('line')],o:['Place points',()=>newShape('point')],t:['Trace a surface',()=>trace()],u:['Satellite underlay',()=>{if(onGrid())setSat(!sat)}],d:['Survey or design plan',()=>plan(!design)],s:['Snapping on or off',()=>{setSnap(!snapOn);toast('Snapping '+(snapOn?'on':'off'))}],f:['Fit to screen',()=>fit()],h:['Hide or show the panels',()=>panels()]};
$('dt').onclick=e=>{const b=e.target.closest('button');if(!b)return;({dUndo:undo,dRedo:redo,dFit:fit,dFull:panels,dSnap:()=>setSnap(!snapOn),dSat:()=>setSat(!sat),dKeys:()=>{$('keys').hidden=!$('keys').hidden}})[b.id]()};
$('keys').innerHTML='<b>Keys</b>'+Object.entries(KEYS).map(([k,v])=>`<span><kbd>${k.toUpperCase()}</kbd>${v[0]}</span>`).join('')+'<span><kbd>Enter</kbd>Finish</span><span><kbd>Esc</kbd>Cancel</span><span><kbd>Delete</kbd>Delete the chosen item</span><span><kbd>Ctrl Z</kbd>Undo</span><span><kbd>Ctrl Y</kbd>Redo</span><span>Scroll to zoom. Drag an item’s corners to change it.</span>';
$('keys').onclick=()=>{$('keys').hidden=true};
addEventListener('keydown',e=>{if(!P||$('work').hidden||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&e.target.type!=='checkbox')return;const k=e.key.toLowerCase();let go;
 if(e.ctrlKey||e.metaKey)go=k==='z'?(e.shiftKey?redo:undo):k==='y'?redo:null;
 else if(e.altKey)return;
 else if(k==='escape')go=()=>{$('keys').hidden=true;if(draw)$('cancel').click();else if(sel){sel=null;render()}};
 else if(k==='enter'&&draw&&draw.kind==='shape'&&!(e.target.tagName==='BUTTON'))go=()=>$('finish').click();
 else if(k==='backspace'&&draw&&draw.kind==='shape')go=()=>{if(draw.item.pts.length)$('undo').click()};
 else if(k==='delete'&&!draw&&P.items.some(i=>i.id===sel))go=()=>{bin(P.items.find(i=>i.id===sel));sel=null;save();render()};
 else if(KEYS[k]&&!e.repeat)go=KEYS[k][1];
 if(go){e.preventDefault();go()}});
const deskTab=()=>{const on=document.querySelector('#tabs .on');if(desk.matches&&on&&/quote|sched|layers/.test(on.dataset.tab))tab('items');if(map&&P)map.invalidateSize()};desk.addEventListener('change',deskTab);

// Chrome offers "Install app" itself; this is the same thing as a button
let installer=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();installer=e;$('install').hidden=false});addEventListener('appinstalled',()=>{$('install').hidden=true});
$('install').onclick=async()=>{if(!installer)return;installer.prompt();await installer.userChoice;installer=null;$('install').hidden=true};

// ---------- panels. Typing only updates the totals; menus redraw the panel.
function tab(n){document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===n));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+n));
 if(!phone.matches||draw)return;if(!sheetAt)sheet(1);
 const i=wide&&n==='items'&&P.items.find(x=>x.id===sel);if(i&&i.pts.length){const b=L.latLngBounds(i.pts);if(wide.intersects(b)&&!map.getBounds().pad(-.2).contains(b))map.fitBounds(b,{maxZoom:map.getZoom(),padding:[40,70],animate:false})}wide=null} // keep the item in view above the sheet
// Phones: the panel is a sheet you drag (0 tabs only, 1 half, 2 full). Wider screens ignore it.
function fitMap(){if(phone.matches&&map&&P)map.invalidateSize({animate:false,debounceMoveend:true})}
function sheet(n){clearTimeout(shut);const w=$('work'),was=sheetAt;if(phone.matches&&map&&P)wide=!was&&n?map.getBounds():n?wide:null;sheetAt=n;w.dataset.sheet=n;w.classList.remove('drag');w.style.removeProperty('--s');$('grab').setAttribute('aria-expanded',n>0);fitMap()}
$('grab').onclick=()=>sheet(sheetAt?sheetAt-1:1);
{const el=$('panel'),w=$('work');let g=null;
 el.addEventListener('pointerdown',e=>{if(phone.matches&&e.isPrimary&&e.target.closest('#grab,#tabs'))g={y:e.clientY,h:el.offsetHeight,id:e.pointerId,at:[[e.timeStamp,e.clientY]]}});
 addEventListener('pointermove',e=>{if(!g||e.pointerId!==g.id)return;if(!g.on){if(Math.abs(e.clientY-g.y)<8)return;g.on=true;el.setPointerCapture(g.id);w.classList.add('drag')}
  g.at=[...g.at.filter(a=>e.timeStamp-a[0]<100),[e.timeStamp,e.clientY]];g.now=Math.max(70,Math.min(w.clientHeight,g.h+g.y-e.clientY));w.style.setProperty('--s',g.now+'px');fitMap()});
 const end=e=>{if(!g||e.pointerId!==g.id)return;const d=g;g=null;if(!d.on)return;const H=w.clientHeight,[t,y]=d.at[0],v=e.type==='pointerup'&&e.timeStamp>t?(y-e.clientY)/(e.timeStamp-t):0,to=d.now+v*200;
  sheet([70,H-.45*innerHeight,H].reduce((b,s,n,a)=>Math.abs(s-to)<Math.abs(a[b]-to)?n:b,0))};
 addEventListener('pointerup',end);addEventListener('pointercancel',end)}
$('tabs').onclick=e=>{if(e.target.dataset.tab){tab(e.target.dataset.tab);if(!sheetAt)sheet(1)}};
const opt=(v,t,c)=>`<option value="${esc(v)}"${String(v)===String(c??'')?' selected':''}>${esc(t)}</option>`;
const N='type="number" step="any" min="0" inputmode="decimal"',field=(k,l,v,x='')=>`<div class="f"><label>${l}<input data-k="${k}" value="${esc(v)}" ${x}></label></div>`;
const pick=(k,l,o)=>`<div class="f"><label>${l}<select data-k="${k}">${o}</select></label></div>`;
function render(){if(!P)return;renderLayers();near().catch(()=>{});heights();renderSite();renderLevels();if(!ctx){$('v-quote').innerHTML=$('v-items').innerHTML=$('v-sched').innerHTML='<p class="note">Sign in once with signal to load your prices.</p>';paint();return}renderItems();renderQuote();paint()}
function renderSite(){$('title').textContent=P.name;const latest=sheets.map(s=>[s,s.revs[s.revs.length-1]]);
 $('v-site').innerHTML=field('name','Survey name',P.name)+pick('client','Client',opt('','Choose a client…',P.client)+customers.map(c=>opt(c.id,c.name,P.client)).join(''))+
 pick('type','Project type',opt('residential','Residential (prices include VAT)',P.type)+opt('business','Business (VAT added at the end)',P.type))+
 pick('drawing','Survey on',opt('','Satellite map',P.drawing)+latest.map(([s,r])=>opt(r.id,`${s.name} (Rev ${r.rev})`,P.drawing)).join('')+(P.drawing&&!latest.some(x=>x[1].id===P.drawing)?opt(P.drawing,'Drawing chosen earlier',P.drawing):''))+
 `<p class="note">Add or edit DWG, DXF and PDF drawings in <a href="../site-pack/index.html">Site Pack</a>.</p>
 <div class="row">${field('postcode','Postcode',P.postcode)}<button class="btn" id="find" type="button">Find</button></div>`+
 pick('zone','Zone',opt('','No zone',P.zone)+(ctx?ctx.zones:[]).map(z=>opt(z.id,z.name,P.zone)).join(''))+
 pick('ground','Ground conditions',opt('dry','Dry',P.ground)+opt('normal','Normal',P.ground)+opt('wet','Wet',P.ground))+
 `<div class="row">${field('days','Days on site',P.days,N)}${field('vehicles','Vehicles',P.vehicles,N)}${field('deliveries','Deliveries',P.deliveries,N)}</div>
 <div class="row"><button class="btn warn" id="delP" type="button">Delete survey</button></div>`}
const light=()=>{if(!ctx)return;heights();renderQuote();paint();result();const i=P.items.find(x=>x.id===sel);if(i&&$('amt'))$('amt').innerHTML=money(cost(i));if(i&&$('dk'))$('dk').innerHTML=deckInfo(i)};
$('v-site').oninput=e=>{const k=e.target.dataset.k;if(!k||e.target.tagName==='SELECT')return;P[k]=e.target.value;if(k==='name')delete P.autoName;$('title').textContent=P.name;save();light()};
$('v-site').onchange=async e=>{const k=e.target.dataset.k;if(!k||e.target.tagName!=='SELECT')return;
 if(k==='drawing'){if(await moveBase(e.target.value))return render();if(P.items.some(i=>i.pts.length)){toast('Remove the plants and shapes first: one of these isn’t on the national grid, so they can’t be moved across');return renderSite()}}
 P[k]=e.target.value;if(k==='drawing'){delete P.ffl;delete P.ask;delete P.sheet}save();if(k==='drawing'){cancelDraw();await base()}if(k==='zone')await tryPrices();render()};
let arm=0;
$('v-site').onclick=async e=>{
 if(e.target.id==='find'){let r;try{r=await (await fetch('https://api.postcodes.io/postcodes/'+encodeURIComponent(P.postcode.replace(/\s/g,'')))).json()}catch(x){return toast('Search needs signal')}
  if(!r.result||r.result.latitude==null)return toast('Postcode not found');
  P.site=[r.result.latitude,r.result.longitude];if(P.name===P.autoName){P.name=P.autoName=r.result.postcode||P.postcode.trim().toUpperCase();$('title').textContent=P.name}const z=ctx&&CALC.zoneAt(P.site,ctx.zones);if(z){P.zone=z.id;toast('Zone set to '+z.name);await tryPrices()}save();if(!P.drawing)map.setView(P.site,19);render()}
 if(e.target.id==='delP'){if(Date.now()-arm>3000){arm=Date.now();return toast('Tap Delete survey again to confirm')}P.deleted=true;save();$('back').click()}};

const money=c=>`<p class="total">${c.noTree?`<span class="need">${TREE}</span>`:c.noPrice?'<span class="need">Needs a price</span>':c.amount==null?`<span class="need">Needs a size${see()?' or price':''}</span>`:seen(c.amount)+(c.maint&&see()?' a visit':'')}</p>${c.maint&&c.amount&&see()?(y=>`<p class="r"><b>${gbp(y.month)} a month</b>, ${gbp(y.year)} a year</p>`)(perYear(c.amount,c.maint.n)):''}<p class="note r">${esc(c.qty)} ${esc(c.unit)}${!see()?'':vat()>1?', including VAT':', ex VAT'}</p>`;
let changing=''; // the work item whose type is being chosen again. It keeps its old item until a new one is picked.
// The owner can price their own items here. It's saved to the pricing page.
const priceBox=i=>`<div class="card"><label for="newPrice">Your price, ex VAT (£ per ${esc({m2:'m²',m:'metre',each:'one'}[prices[i.code].unit]||prices[i.code].unit)})</label><div class="row"><input id="newPrice" ${N} style="flex:1"><button class="btn pri" type="button" data-do="setPrice">Save price</button></div><p class="note">Saved to your pricing page and used in every survey.${P.zone?' This survey’s zone % is added on top.':''}</p></div>`;
async function setPrice(i,b){const v=+$('newPrice').value;if(!(v>0))return toast('Type a price first');if(!navigator.onLine)return toast('Saving a price needs signal');b.disabled=true;
 try{if(!need(await sb.from('custom_items').update({price:CALC.p2(v)}).eq('id',i.code.slice(2)).select('id')).length)throw new Error('this item isn’t on your pricing page any more');
  toast('Price saved')}catch(x){b.disabled=false;return toast('Not saved: '+plain(x))}
 await tryPrices();render()}
// + Work: 1 shape, 2 work type, 3 item
const big=(a,t,n='')=>`<button class="item" type="button" ${a}><span><b>${esc(t)}</b>${n?`<br><span class="note">${esc(n)}</span>`:''}</span><b>›</b></button>`;
function workSteps(i){const back=i&&changing?`<button class="btn" type="button" data-do="keep">‹ Keep ${esc((prices[i.code]||{name:'it as it is'}).name)}</button>`:'<button class="btn" type="button" data-do="list">‹ All items</button>';
 if(!i)return back+'<h3>1. Choose the shape</h3>'+big('data-shape="area"','Draw area','Paving, lawns, borders, clearance')+big('data-shape="line"','Draw line','Fences, walls, edging, drains')+big('data-shape="point"','Place point','Single plants, gates, lights, weekly costs');
 if(draw&&draw.item===i)return`<h3>1. Draw it on the map</h3><p>${MSG[i.shape]}, then tap <b>Finish</b>.</p><p class="total">${measured(i)}</p>`;
 const fits=list.filter(p=>FITS[i.shape].includes(p.measure_type)),types=Object.keys(CALC.WORK).filter(t=>fits.some(p=>CALC.workType(p)===t)),size=`<p class="total">${measured(i)}</p>`;
 if(!fits.length)return back+size+'<p class="need">The price list hasn’t loaded. Sign in with signal, then open this again. Your shape is saved.</p>';
 if(!wtype)return back+size+'<h3>2. Choose the work type</h3>'+types.map(t=>big(`data-type="${esc(t)}"`,t)).join('')+'<div class="row"><button class="btn warn" type="button" data-do="del">Delete shape</button></div>';
 return`<button class="btn" type="button" data-do="types">‹ Work types</button>${size}<h3>3. Choose the item</h3>`+fits.filter(p=>CALC.workType(p)===wtype).map(p=>`<button class="item" type="button" data-code="${esc(p.code)}"><span>${esc(p.name)}</span><b>${!see()?esc(unit(p.unit)):p.price==null?'<span class="need">No price yet</span>':seen(p.price)+'/'+esc(unit(p.unit))}</b></button>`).join('')}
// Trees found from LiDAR. Nothing happens with them until they're confirmed; "Not there" is remembered for the site.
const foundList=()=>{const s=P.items.filter(raw);return s.length?`<details><summary>${s.length} suggested tree${s.length>1?'s':''} to confirm</summary><p class="note">Not in the survey, quote or schedule yet. ${treeNote()}</p>${s.map(i=>`<button class="item" type="button" data-id="${esc(i.id)}"><span>Tree, about ${i.tall} m tall</span><b>Suggested</b></button>`).join('')}</details>`:''};
const foundPanel=i=>`<button class="btn" type="button" data-do="list">‹ All items</button><h3>Suggested – confirm</h3><p>LiDAR found something about <b>${i.tall} m</b> tall here. Is there a tree?</p><button class="btn pri wide" type="button" data-do="there">Confirm, it’s there</button><button class="btn warn wide" type="button" data-do="del">Not there</button><p class="note">${treeNote()}</p>`;
const bin=i=>{if(i&&raw(i)){const q=en(i.pts[0]);if(q)(P.gone||=[]).push(q.map(Math.round))}P.items=P.items.filter(x=>x!==i)};
function renderItems(){if(!ctx)return;const i=P.items.find(x=>x.id===sel);
 if(i&&raw(i)){$('v-items').innerHTML=foundPanel(i);return}
 if(i&&i.kind==='surface'){$('v-items').innerHTML=surfPanel(i);return}
 if(changing!==sel)changing='';
 if(sel==='new'||i&&i.kind==='work'&&(!i.code||changing)){$('v-items').innerHTML=workSteps(i);return}
 if(!i){$('v-items').innerHTML=surfList()+(all().map(l=>`<button class="item" type="button" data-id="${esc(l.id)}"><span>${esc(l.name)}<br><span class="note">${esc(l.qty)} ${esc(l.unit)} · ${STAGES[l.stage]}</span></span><b class="${l.amount==null?'need':''}">${l.noTree?TREE:l.amount==null?'To finish':seen(l.amount)+(l.maint&&see()?' a visit':'')}</b></button>`).join('')||'<p class="note">Use <b>+ Plant</b>, <b>+ Work</b> or <b>+ Surface</b> on the map.</p>')+foundList();return}
 const c=cost(i);let h='<button class="btn" type="button" data-do="list">‹ All items</button>';
 if(i.kind==='plant')h+='<div class="pname"><div class="f"><label>Plant name<input data-k="name" id="pname" value="'+esc(i.name)+'" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Start typing to search"></label><div class="drop" id="drop" hidden></div></div><label class="btn">Take photo<input type="file" accept="image/*" capture="environment" data-photo></label><label class="btn">Choose file<input type="file" accept="image/*" data-photo></label></div><div id="pres"></div>'+
  pick('band','Size (spread)',Object.entries(CALC.BANDS).map(([k,b])=>opt(k,b.label,i.band)).join(''))+
  ('wide' in i&&i.band!=='tree'?field('wide','Spread (m)',i.wide,N)+(i.wide?'':'<p class="need">No size in the plant library. Type how wide it is.</p>'):'')+
  (isTree(i)?`<div class="row">${i.band==='tree'?field('spread','Spread (m)',i.spread,N):''}${i.action==='existing'||!owner?'':field('treePrice','Tree surgery price to remove, ex VAT (£)',i.treePrice,N)}</div>${i.action==='renovate'&&owner?`<p class="note">Renovating is ${ctx.renovatePct}% of this price.</p>`:''}`:'')+
  (i.band!=='tree'&&i.tall>=4?`<button class="btn wide" type="button" data-do="under">${i.under?'It’s the tall tree: I’ll enter a price':'It’s a smaller plant, not the tall tree or building'}</button>`:'')+(i.tall?`<p>Tallest thing here: about <b>${i.tall} m</b>. <span class="note">${APPROX}</span></p>`:'')+
  `<div class="seg">${Object.entries(ACTION).map(([k,t])=>`<button class="btn ${i.action===k?'on':''}" type="button" data-act="${k}">${t}</button>`).join('')}</div>`;
 else{const it=prices[i.code]||{measure_type:'',name:'Item '+i.code},m=it.measure_type,vol=m==='volume'||m==='weight',bag=it.code==='88',digs=prices[i.code]&&CALC.digs(it);
  h+=`<h3>${esc(it.name)}</h3><div class="row">`+(m==='length_x_height'?field('height','Height (m)',i.height,N):'')+(vol?field('depthMm','Depth (mm)',i.depthMm,N):'')+
  field('amount',vol?'Or type the amount':m==='length'||m==='length_x_height'?'Or type the length (m)':m==='area'?'Or type the area (m²)':`How many (${esc(unit(it.unit))})`,i.amount,N)+
  (vol||bag?pick('amountUnit','In',(bag?opt('','bags',i.amountUnit):'')+opt('m3','m³',i.amountUnit)+(vol?opt('t','tonnes',i.amountUnit):'')):'')+
  (STEPS.includes(it.code)?field('risers','Number of risers',i.risers,N)+field('riserMm','Riser height (mm)',i.riserMm,N)+field('width','Step width (m)',i.width,N):'')+
  (digs&&m==='area'?field('digMm','Dig depth, for skips (mm)',i.digMm,N):'')+(digs&&m!=='area'&&m!=='volume'?field('digM3','Soil dug out, for skips (m³)',i.digM3,N):'')+'</div>'+
  (bag?`<p class="note">${c.qty} bags = ${CALC.p2(CALC.bagsToM3(c.qty,ctx))} m³</p>`:'');
  if(isDeck(i))h+='<h3>Raised above the ground?</h3>'+(P.ffl?`<div class="row">${field('deckMm','Finished level (mm)',i.deckMm,N)}${pick('deckSide','Measured',opt('below','Below the floor',i.deckSide)+opt('above','Above the floor',i.deckSide))}</div><div id="dk">${deckInfo(i)}</div>`:big('data-do="levels"','Set the floor level first','Then type the deck’s finished level here'))}
 h+=(i.kind==='work'&&isMaint(i)?`<div class="row">${pick('freq','How often',Object.entries(CALC.FREQ).map(([k,t])=>opt(k,t,i.freq)).join(''))}${i.freq==='custom'?field('times','Visits a year',i.times,N):''}</div><div class="row">${['m1','m2'].map((k,n)=>pick(k,n?'Last month':'First month',CALC.MONTHS.map((t,m)=>opt(m+1,t,i[k])).join(''))).join('')}</div>`:
 pick('stage','Stage',opt('','Automatic ('+STAGES[cost({...i,stage:''}).stage]+')',i.stage)+STAGES.slice(0,5).map(s=>opt(s,s,i.stage)).join('')))+
 `<div id="amt">${money(c)}</div>${c.noPrice&&owner&&i.code.startsWith('c:')?priceBox(i):''}<div class="row">${i.from?`<button class="btn" type="button" data-id="${esc(i.from)}">See the surface</button>`:`<button class="btn" type="button" data-do="move">${i.kind==='plant'?'Move':'Redraw'}</button>`}${i.kind==='work'?'<button class="btn" type="button" data-do="change">Change item</button>':''}<button class="btn warn" type="button" data-do="del">Delete</button></div>`;
 $('v-items').innerHTML=h}
$('v-items').oninput=e=>{const i=P.items.find(x=>x.id===sel),k=e.target.dataset.k;if(!i||!k||e.target.tagName==='SELECT')return;delete i.auto;i[k]=e.target.value;if(k==='name'){if(i.name!==i.lib)delete i.lib;drop(i.name)}
 if(k==='wide'&&+i.wide>0){const v=+i.wide;i.band=v<=1?'small':v<=2?'medium':v<=4?'large':'tree';if(v>4)i.spread=v;$('v-items').querySelector('[data-k=band]').value=i.band}save();light()};
// ---------- plant name: search the library, or identify from a photo
const plantRow=(p,right)=>`<button class="item" type="button" data-name="${esc(p.name)}"><span><b>${esc(p.name)}</b>${p.common?`<br><span class="note">${esc(p.common)}</span>`:''}</span>${right?`<b>${esc(right)}</b>`:''}</button>`;
function drop(t){const d=$('drop');if(!d)return;const m=PLANTS.search(t);d.innerHTML=m.map(p=>plantRow(p)).join('');d.hidden=!m.length;d.scrollTop=0}
function namePlant(i,name){const p=PLANTS.find(name);i.name=p?p.name:name;delete i.lib;if('wide' in i)i.wide=p&&p.spread&&!p.tree?p.spread:'';if(!p)return;i.lib=p.name;
 if(p.spread){i.band=p.tree?'tree':p.spread<=1?'small':p.spread<=2?'medium':'large';if(p.tree)i.spread=p.spread}}
// On a phone the panel covers the map while typing a name, so the matches aren't behind the keyboard.
$('v-items').addEventListener('focusin',e=>{if(e.target.id==='pname'){$('work').classList.add('typing');$('v-items').scrollTop=0}});
$('v-items').addEventListener('focusout',()=>setTimeout(()=>{const a=document.activeElement;if(a&&(a.id==='pname'||a.closest('#drop')))return;$('work').classList.remove('typing');if($('drop'))$('drop').hidden=true},300));
$('v-items').onchange=e=>{const i=P.items.find(x=>x.id===sel),k=e.target.dataset.k;if(!i)return;
 if('photo' in e.target.dataset){identify(i,e.target.files[0]);e.target.value='';return}
 if(k==='wide'&&i.band==='tree')setTimeout(()=>{if(sel===i.id)render()},300); // now a tree: ask for its price
 if(k&&e.target.tagName==='SELECT'){delete i.auto;i[k]=e.target.value;if(k==='band'&&'wide' in i)i.wide='';save();render()}};
$('v-items').onclick=e=>{const b=e.target.closest('button');if(!b)return;const i=P.items.find(x=>x.id===sel),D=b.dataset;
 if(D.id){cancelDraw();sel=D.id;wtype='';render()}
 else if(D.shape){const n=workItem(D.shape);startDraw({kind:'shape',item:n,isNew:true},MSG[D.shape]);P.items.push(n);sel=n.id;render()}
 else if(D.type){wtype=D.type;renderItems();$('v-items').scrollTop=0}
 else if(D.code){const was=prices[i.code];i.code=D.code;
  if(changing){changing='';i.stage='';if(!was||was.measure_type!==prices[i.code].measure_type)i.amount='';if(!isDeck(i)){i.deckMm='';delete i.deck;delete i.wall}} // keeps the shape; drops what only suited the old item
  i.amountUnit=D.code==='88'?'':'m3';if(isMaint(i))Object.assign(i,CALC.usually(prices[i.code].name));wtype='';save();render();$('v-items').scrollTop=0}
 else if(D.act){i.action=D.act;save();render()}
 else if(D.name!=null){namePlant(i,D.name);save();render()}
 else if(D.wall){const n=+D.wall,w=i.wall||[];i.wall=w.includes(n)?w.filter(x=>x!==n):[...w,n];save();render()}
 else if(D.surf){i.surface=D.surf;save();render()}
 else if(D.do==='yes'){delete i.guess;save();render()}
 else if(D.do==='price'){const n={...workItem('area'),from:i.id};P.items.push(n);sel=n.id;wtype='';save();render();$('v-items').scrollTop=0}
 else if(D.do==='levels')tab('levels');
 else if(D.do==='types'){wtype='';renderItems()}
 else if(D.do==='list'){cancelDraw();sel=null;render()}
 else if(D.do==='change'){changing=i.id;i.shape=shape(i);wtype='';renderItems();$('v-items').scrollTop=0}
 else if(D.do==='keep'){changing=wtype='';renderItems()}
 else if(D.do==='setPrice')setPrice(i,b)
 else if(D.do==='there'){delete i.auto;save();render();$('v-items').querySelector('[data-act]').scrollIntoView({block:'center'})}
 else if(D.do==='under'){i.under=!i.under;save();render()}
 else if(D.do==='del'){cancelDraw();bin(i);sel=null;save();render()}
 else if(D.do==='move'){if(i.kind==='plant')delete i.auto,startDraw({kind:'move',item:i},'Tap the new position');else{startDraw({kind:'shape',item:i,before:i.pts},MSG[shape(i)]);i.pts=[];delete i.deck;delete i.wall;render()}}};
async function identify(i,f){if(!f)return;if(!sess||!navigator.onLine)return toast('Plant ID needs signal and a sign-in');$('pres').textContent='Identifying…';await PLANTS.load(sb);
 try{const im=await createImageBitmap(f),k=Math.min(1,1280/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  const r=await sb.functions.invoke('plant-id',{body:{images:[c.toDataURL('image/jpeg',.82)],organs:['auto']}});if(r.error)throw new Error('Plant ID didn’t answer, try again');if(sel!==i.id||!$('pres'))return;
  $('pres').innerHTML=((r.data.results||[]).slice(0,3).map(x=>plantRow({name:x.name,common:(x.common||[]).join(', ')},x.score+'%')).join('')||'<p>No confident match. Try a closer photo.</p>')+'<p class="note">Plant identification by Pl@ntNet.</p>'}
 catch(x){if($('pres'))$('pres').textContent=plain(x).replace(/^./,c=>c.toUpperCase())}}

// ---------- quote and schedule of works
const byStage=(lines,row)=>STAGES.map((s,n)=>{const l=lines.filter(x=>x.stage===n);return l.length?row(s,l):''}).join('');
const schedule=L=>byStage(L,(s,l)=>`<h3>${s}</h3>`+l.map(x=>`<p><b>${esc(x.name)}</b> · ${esc(x.qty)} ${esc(x.unit)}<br><span class="note">${esc(x.spec)}${x.tall?` About ${x.tall} m tall (approximate).`:''}</span></p>`).join(''));
let check=null; // which earlier quote the design is being compared with
const diff=n=>(n>0?'+':n<0?'−':'')+gbp(Math.abs(n));
function compareCard(q){const r=issued[check],d=r.data,L=CALC.compare(d.lines,q.lines),yr=m=>m?m.lines.map(x=>({id:x.id,name:x.name,qty:x.qty,unit:`${x.unit}, ${x.n} visits a year`,rate:x.rate,shown:x.year})):[],U=CALC.compare(yr(d.maint),yr(q.maint)),row=l=>`<div class="item"><span>${esc(l.name)}<br><span class="note">${esc(l.why==='gone'?gone(l.id):l.why)}</span></span><b>${diff(l.diff)}</b></div>`,z=((ctx.zones.find(x=>x.id===P.zone)||{}).name)||'',gone=id=>{const i=id&&P.items.find(x=>x.id===id);return i&&i.kind==='plant'&&i.action==='existing'?'Now being kept':'No longer in the design'};
 return`<div class="card"><h3 style="margin-top:0">What changed</h3><label>Compared with<select id="checkWith">${issued.map((x,n)=>opt(n,`${new Date(x.issued_at).toLocaleDateString('en-GB')}, ${worth(x.data)}`,check)).join('')}</select></label>`+
 (d.type!==P.type?'<p class="need">The project type changed, so VAT is shown differently.</p>':'')+(d.zone!=null&&d.zone!==z?`<p class="need">Zone changed from ${esc(d.zone||'none')} to ${esc(z||'none')}.</p>`:'')+
 (L.map(row).join('')+(U.length?'<h3>Maintenance, over a year</h3>'+U.map(row).join('')+`<p class="note r">Was ${gbp(d.maint?d.maint.month:0)} a month, now ${gbp(q.maint?q.maint.month:0)}</p>`:'')||'<p>Nothing has changed.</p>')+
 `<p class="note r">Was ${gbp(d.total)}, now ${gbp(q.total)}</p><p class="total">${diff(CALC.p2(q.total-d.total))}</p><button class="btn pri wide" id="issue" type="button">Issue final quote</button><button class="btn wide" id="noCheck" type="button">Not yet</button></div>`}
const upkeepList=m=>!m?'':'<h3>Maintenance</h3>'+m.lines.map(x=>`<div class="item"><span>${esc(x.name)}<br><span class="note">${esc(x.qty)} ${esc(x.unit)}. ${esc(x.plan)}</span></span><span class="r" style="white-space:nowrap;flex:none"><b>${gbp(x.shown)} a visit</b><br><span class="note">${gbp(x.month)} a month<br>${gbp(x.year)} a year</span></span></div>`).join('')+`<p class="total">${gbp(m.month)} a month</p><p class="note r">${gbp(m.year)} a year${m.tax}. A visit with everything is ${gbp(m.visit)}.</p>`;
const worth=d=>[d.lines.length||!d.maint?gbp(d.total):'',d.maint?gbp(d.maint.month)+' a month':''].filter(Boolean).join(' + ');
// An accepted maintenance quote becomes visits in the main app's schedule for 12 months. They carry no prices: the customer's own price is charged.
let acc=null;const today=()=>new Date().toLocaleDateString('en-CA');
function jobs(m,first){const by={};m.lines.forEach(x=>CALC.jobDates(x,first).forEach(d=>(by[d]||=[]).push(`${x.name} (${x.qty} ${x.unit})`)));return by}
const jobId='mq_',future=async()=>need(await sb.from('schedule_items').select('id').like('id',jobId+P.id+'%')).map(r=>r.id).filter(id=>id.startsWith(jobId+P.id+'_')&&id.slice(-10)>today());
function acceptCard(){const r=issued[acc.n],m=r.data.maint,c=client(),f=(k,l,x)=>`<div class="f"><label>${l}<input data-a="${k}" value="${esc(acc[k])}" ${x}></label></div>`;
 return`<div class="card"><h3 style="margin-top:0">Add to the schedule</h3>${c?`<p>Adds visits for <b>${esc(c)}</b> for 12 months, all on the same weekday.</p>`:'<p class="need">Choose the client on the Site tab first.</p>'}<div class="row">${f('date','First visit','type="date"')}${f('start','Start time','type="time"')}${f('mins','Visit length (minutes)',N)}</div>
 <p class="note">The visits carry no price, so nothing is charged twice. To charge this quote, open the customer in the main app and set them to <b>Monthly contract, ${gbp(m.month)}${m.tax}</b>.</p><button class="btn pri wide" type="button" id="addJobs"${c?'':' disabled'}>Add the visits</button><button class="btn warn wide" type="button" id="noJobs">Take future visits off again</button><button class="btn wide" type="button" id="shut">Close</button></div>`}
async function addJobs(remove){if(!navigator.onLine)throw new Error('you need signal');const id=P.id,m=issued[acc.n].data.maint,old=await future();
 if(remove){if(old.length)need(await sb.from('schedule_items').delete().in('id',old));return`${old.length} future visits taken off`}
 if(!/^\d{4}-\d\d-\d\d$/.test(acc.date)||acc.date<today())throw new Error('choose a first visit from today onwards');
 const rows=Object.entries(jobs(m,acc.date)).map(([d,l])=>({id:jobId+id+'_'+d,data:{customerId:P.client,kind:'extra',date:d,start:acc.start||'',duration:Math.max(15,+acc.mins||60),notes:'Maintenance',items:l.map(name=>({name,qty:1,price:0}))}}));
 if(!rows.length)throw new Error('there are no visits in these months');const keep=new Set(rows.map(r=>r.id)),gone=old.filter(x=>!keep.has(x));
 need(await sb.from('schedule_items').upsert(rows,{onConflict:'owner_id,id'}));if(gone.length)need(await sb.from('schedule_items').delete().in('id',gone));return`${rows.length} visits added to the schedule`}
function renderQuote(){if(!ctx||!P)return;const q=build(),L=all();$('v-quote').hidden=!see();
 document.querySelector('[data-tab=quote]').hidden=!see();
 $('v-quote').innerHTML=!see()?'':(acc&&issued[acc.n]&&issued[acc.n].data.maint?acceptCard():'')+(check!=null&&issued[check]?compareCard(q):'')+byStage(q.lines,(s,l)=>`<h3>${s} <span class="note">${gbp(l.reduce((a,x)=>a+x.shown,0))}</span></h3>`+l.map(x=>`<div class="item"><span>${esc(x.name)}<br><span class="note">${esc(x.qty)} ${esc(x.unit)}${x.rate==null?'':' @ '+gbp(x.rate)}</span></span><b>${gbp(x.shown)}</b></div>`).join(''))+
 (q.vat?`<p class="note r">Total ex VAT ${gbp(q.subtotal)} · VAT ${gbp(q.vat)}</p>`:'')+(q.lines.length||!q.maint?`<p class="total">${gbp(q.total)}</p><p class="note r">${q.includesVat||q.vat?'Including VAT':'No VAT'}</p>`:'')+upkeepList(q.maint)+
 (q.missing?`<p class="need">${q.missing} item(s) still need a size or price:</p>`+L.filter(l=>l.amount==null).map(l=>`<button class="item" type="button" data-go="${esc(l.id)}"><span>${esc(l.name)}</span><b class="need">${l.noTree?TREE:'To finish'}</b></button>`).join(''):'')+(unsure()?`<p class="need">${unsure()}</p>`:'')+`<p class="note">${esc(CALC.footer(ctx))}</p>`+
 (check!=null&&issued[check]||!owner?'':issued.length?'<button class="btn pri" id="check" type="button">Final quote: see what changed</button><p class="note">Compares this design with an earlier quote before you issue it.</p>':'<button class="btn pri" id="issue" type="button">Issue quote</button><p class="note">Saves this quote with today’s prices, so later changes never alter it. It isn’t emailed.</p>')+
 issued.map((r,n)=>`<div class="item"><span>${r.data.final?'Final quote':'Quote'}, ${new Date(r.issued_at).toLocaleDateString('en-GB')}<br><b>${worth(r.data)}</b>${r.data.maint&&owner?`<br><button class="btn" type="button" data-acc="${n}">Accepted: add to schedule</button>`:''}</span><span><button class="btn" type="button" data-q="${n}">Print</button> <button class="btn" type="button" data-pdf="${n}">PDF</button></span></div>`).join('');
 $('v-sched').innerHTML=`<div class="card"><b>Skips to order: ${q.skips.count}</b><br><span class="note">${q.skips.loose} m³ loose, ${esc(P.ground)} ground. ${L.some(l=>l.dug&&!l.covered)?'Some of these rates don’t include disposal, so check the skip cost.':see()?'Not added to the price: disposal is already in the rates.':''}</span></div>`+schedule(L)+'<button class="btn" id="printS" type="button">Print schedule</button>'}
const client=()=>(customers.find(c=>c.id===P.client)||{}).name||'';
const print=h=>{$('doc').innerHTML=h;window.print()};
$('v-sched').onclick=e=>{if(e.target.id==='printS')print(`<h2>Schedule of works</h2><p>${esc(P.name)}<br>${esc(client())}</p><p><b>Skips to order: ${build().skips.count}</b></p>${schedule(all())}`)};
function printQuote(r){const d=r.data;print(`<h2>${d.final?'Final quote':'Quote'}</h2><p>${esc(d.name)}<br>${esc(d.client)}<br>${new Date(r.issued_at).toLocaleDateString('en-GB')}</p><table>${byStage(d.lines,(s,l)=>`<tr><th colspan="3">${s}</th></tr>`+l.map(x=>`<tr><td><b>${esc(x.name)}</b><br>${esc(x.spec)}</td><td class="n">${esc(x.qty)} ${esc(x.unit)}${x.rate==null?'':'<br>@ '+gbp(x.rate)}</td><td class="n">${gbp(x.shown)}</td></tr>`).join(''))}</table>${d.lines.length||!d.maint?`${d.vat?`<p class="n">Total ex VAT ${gbp(d.subtotal)}<br>VAT ${gbp(d.vat)}</p>`:''}<h2 class="n">Total ${gbp(d.total)}${d.includesVat?' including VAT':''}</h2>`:''}${d.maint?`<h2>Maintenance</h2><table><tr><th></th><th class="n">A visit</th><th class="n">A month</th><th class="n">A year</th></tr>${d.maint.lines.map(x=>`<tr><td><b>${esc(x.name)}</b> ${esc(x.qty)} ${esc(x.unit)}<br>${esc(x.spec)}</td><td class="n">${gbp(x.shown)}</td><td class="n">${gbp(x.month)}</td><td class="n">${gbp(x.year)}</td></tr>`).join('')}</table><h2 class="n">${gbp(d.maint.month)} a month${d.maint.tax}</h2><p class="n">${gbp(d.maint.year)} a year${d.maint.tax}</p>`:''}${d.levels?`<p><b>${esc(d.levels)}</b></p>`:''}<p>${esc(d.footer)}</p>`)}
$('v-quote').onclick=async e=>{const b=e.target.closest('[data-q]');if(b)return printQuote(issued[b.dataset.q]);const g=e.target.closest('[data-go]');if(g){cancelDraw();sel=g.dataset.go;tab('items');render();$('v-items').scrollTop=0;return}const pdf=e.target.dataset.pdf;
 const A=e.target.dataset.acc;if(A!=null){acc={n:+A,date:'',start:'',mins:60};renderQuote();$('v-quote').scrollTop=0;return}
 if(e.target.id==='shut'){acc=null;return renderQuote()}
 if(e.target.id==='addJobs'||e.target.id==='noJobs'){e.target.disabled=true;try{toast(await addJobs(e.target.id==='noJobs'));acc=null}catch(x){toast('Not changed: '+plain(x))}return renderQuote()}
 if(pdf){const r=issued[pdf];return give(await TOPO.quotePDF(r.data,new Date(r.issued_at).toLocaleDateString('en-GB'),STAGES),`${(r.data.name.replace(/[^\w\- ]+/g,'')||'Site')} quote.pdf`).catch(x=>toast('Not saved: '+plain(x)))}
 if(e.target.id==='noCheck'){check=null;return renderQuote()}
 if(e.target.id==='check'){e.target.disabled=true;try{if(navigator.onLine){ctx=need(await sb.rpc('pricing_context'));await getPrices()}}catch(x){toast('Using the prices already on this device')}check=0;renderQuote();$('v-quote').scrollTop=0;return}
 if(e.target.id!=='issue')return;e.target.disabled=true;const id=P.id;
 try{if(!navigator.onLine)throw new Error('you need signal');ctx=need(await sb.rpc('pricing_context'));await getPrices();const q=build();
  if(all().some(l=>l.noTree))throw new Error('enter the tree surgery price first');if(q.missing)throw new Error('some items still need a size or price');if(!q.lines.length&&!q.maint)throw new Error('nothing is priced yet');
  need(await sb.from('issued_quotes').insert({project_id:id,data:{...q,name:P.name,client:client(),type:P.type,footer:CALC.footer(ctx),levels:unsure(),zone:((ctx.zones.find(x=>x.id===P.zone)||{}).name)||'',final:issued.length>0}}));check=null;
  issued=need(await sb.from('issued_quotes').select('id,issued_at,data').eq('project_id',id).order('issued_at',{ascending:false}));toast('Quote issued')}
 catch(x){toast('Not issued: '+plain(x))}renderQuote()};

$('v-quote').oninput=e=>{const k=e.target.dataset.a;if(k&&acc)acc[k]=e.target.value};
$('v-quote').onchange=e=>{if(e.target.id==='checkWith'){check=+e.target.value;renderQuote()}};

// ---------- a plant identified on the Garden page, waiting to be placed on a plan (kept for 2 hours)
const waiting=()=>{const w=LS.get('lg_place',null);return w&&w.rec&&w.rec.name&&Date.now()-w.at<72e5?w:null};
function placeCard(){const w=waiting();$('place').hidden=!w;if(!w)return;const v=w.client||'',c=customers.find(x=>x.id===v),boss=owner||!ready&&LS.get('sv_owner',false);$('plName').textContent=w.rec.name;
 $('plClient').innerHTML=opt('','The site I’m surveying now',v)+customers.map(x=>opt(x.id,x.name,v)).join('');
 const L=projects.filter(p=>!p.deleted&&(p.client||'')===v).slice(0,8);
 $('plList').innerHTML=!L.length?(c?'<p class="note">No plan for this client yet.</p>':''):v&&!boss?'<p class="note">Changes to an existing client’s plan need the owner’s approval. Ask them to add this plant.</p>':L.map(p=>`<button class="item" type="button" data-put="${esc(p.id)}"><span><b>${esc(p.name)}</b><br><span class="note">${p.drawing?'On a drawing':'On the map'}</span></span><b>Place here ›</b></button>`).join('');
 const pc=c&&/[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}/i.exec(c.address||'');if($('plPost').dataset.c!==v){$('plPost').dataset.c=v;$('plPost').value=pc?pc[0].toUpperCase():''}}
$('plClient').onchange=e=>{const w=waiting();if(w)LS.set('lg_place',{...w,client:e.target.value});placeCard()};
$('plNo').onclick=()=>{localStorage.removeItem('lg_place');placeCard()};
$('plList').onclick=e=>{const b=e.target.closest('[data-put]');if(b)open(b.dataset.put,placing)};
$('plNew').onclick=async()=>{const w=waiting(),pc=$('plPost').value.trim().toUpperCase(),b=$('plNew');if(!w)return placeCard();let site=null;b.disabled=true;
 try{if(pc){let r;try{r=await (await fetch('https://api.postcodes.io/postcodes/'+encodeURIComponent(pc.replace(/\s/g,'')))).json()}catch(x){return toast('Postcode search needs signal. Leave it blank to use where you are.')}
   if(!r.result||r.result.latitude==null)return toast('Postcode not found');site=[r.result.latitude,r.result.longitude]}
  else{site=await new Promise(ok=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>ok([p.coords.latitude,p.coords.longitude]),()=>ok(null),{enableHighAccuracy:true,timeout:10000}):ok(null));if(!site)return toast('Couldn’t find where you are. Type the postcode instead.')}
 }finally{b.disabled=false}
 const c=customers.find(x=>x.id===w.client),z=ctx&&CALC.zoneAt(site,ctx.zones);P={...blank(),name:c?c.name:pc||'New site',client:c?c.id:'',postcode:pc,site,zone:z?z.id:''};projects.unshift(P);save();open(P.id,placing)};
function placing(){const w=waiting();if(!w)return;if(P.drawing&&!ppm)return toast($('hint').textContent||'This drawing has no scale yet');const name=w.rec.name;
 startDraw({kind:'plant',put:i=>{setTimeout(()=>{const a=$('v-items').querySelector('[data-act]');if(a&&sel===i.id)a.scrollIntoView({block:'center'})},60);i.wide='';namePlant(i,name);localStorage.removeItem('lg_place');if(P.client&&!P.drawing&&!P.items.length)gardenRecord(w.rec);
  if(!i.lib&&sess)PLANTS.load(sb).then(()=>{if(P&&P.items.includes(i)&&i.name===name&&!i.wide&&PLANTS.find(name)){namePlant(i,name);save();render()}})}},`Tap where it is: ${name}`);gpsOn()}
// First plant for a client with no plan: it goes in their Garden record too, with its care plan
function gardenRecord(rec){const c=customers.find(x=>x.id===P.client),p={...rec,customerId:P.client,customerName:c?c.name:P.name};LS.set('gp_cache',[p,...LS.get('gp_cache',[])]);LS.set('gp_queue',[...LS.get('gp_queue',[]),{op:'up',p}]);
 if(sess&&navigator.onLine)sb.from('garden_plants').upsert({id:p.id,customer_id:p.customerId,data:p,deleted:false,updated_by:p.by},{onConflict:'owner_id,id'}).then(r=>{if(!r.error)LS.set('gp_queue',LS.get('gp_queue',[]).filter(q=>!q.p||q.p.id!==p.id))},()=>{})}
// Where the phone thinks it is: a guide only, the plant goes exactly where it's tapped
let gw=null,gl=null,me=false;
// Find me: a blue dot where the phone is, and the map moves to it. GPS needs no signal.
$('findMe').onclick=()=>{if(!P||!map)return;if(!navigator.geolocation)return toast('This phone can’t share its location');const c=map.getCenter();
 if(P.drawing&&!LEVELS.isGrid(en([c.lat,c.lng])))return toast('This drawing isn’t on the national grid, so it can’t show where you are');
 me=true;gpsOn();toast('Finding where you are…');
 navigator.geolocation.getCurrentPosition(({coords:q})=>{if(!P||!map||!me)return;const ll=[q.latitude,q.longitude],p=P.drawing?back()(LEVELS.grid(ll)):ll;map.setView(p,P.drawing?map.getZoom():Math.max(map.getZoom(),19));$('toast').style.display='none'},
  e=>toast(e.code===1?'Location is blocked for this page. In Chrome, tap the icon left of the web address, then Permissions, and allow Location.':'Couldn’t find you yet. Move into the open, wait a moment, and tap Find me again.'),{enableHighAccuracy:true,timeout:20000,maximumAge:10000})};
function gpsOff(){if(gw!=null)navigator.geolocation.clearWatch(gw);if(gl)gl.remove();gw=gl=null}
function gpsOn(){gpsOff();if(!navigator.geolocation)return;const c=map.getCenter(),grid=!P.drawing||LEVELS.isGrid(en([c.lat,c.lng]));if(!grid)return;const g=gl=L.layerGroup().addTo(map);
 gw=navigator.geolocation.watchPosition(({coords:q})=>{if(gl!==g)return;const ll=[q.latitude,q.longitude],p=P.drawing?back()(LEVELS.grid(ll)):ll,o={color:'#1a73e8',interactive:false};g.clearLayers();
  L.circle(p,{...o,weight:1,fillOpacity:.12,radius:q.accuracy*(P.drawing?ppm:1)}).addTo(g);L.circleMarker(p,{...o,color:'#fff',weight:2,fillColor:'#1a73e8',fillOpacity:1,radius:7}).bindTooltip(`You, within about ${Math.ceil(q.accuracy)} m`,{permanent:true,direction:'top',className:'plabel'}).addTo(g)},()=>{},{enableHighAccuracy:true,maximumAge:5000})}

// ---------- start
home();
sb.auth.getSession().then(({data,error})=>{sess=data.session;signedOut=!sess&&!error;
 if(sess&&LS.get('sv_user','')!==sess.user.id){if(LS.get('sv_user',''))ctx=null;Object.keys(localStorage).filter(k=>k==='sv_ctx'||k.startsWith('sv_prices_')).forEach(k=>localStorage.removeItem(k));LS.set('sv_user',sess.user.id)}$('signin').hidden=!!sess;if(sess)PLANTS.load(sb);else if(signedOut)PLANTS.forget();LEVELS.start(sess?sb:null);if(sess)load().catch(x=>toast(/^no signal/.test(plain(x))?NOSIG:'Not up to date: '+plain(x)));offline()});
addEventListener('online',()=>{near.k='';near().catch(()=>{});if(sess)load().catch(()=>{})});
if('serviceWorker' in navigator&&location.protocol==='https:'&&!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()))navigator.serviceWorker.register('sw.js').catch(()=>{});
}
