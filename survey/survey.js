{
const SB_URL='https://vrhxjbureynpkrohbnww.supabase.co',SB_KEY='sb_publishable_1GrmYyopoMB1bNIldUpI4w_wKQfw0_z';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gbp=n=>'£'+(+n).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const toast=m=>{const t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(t.h);t.h=setTimeout(()=>t.style.display='none',3500)};
const LS={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){toast('Phone storage is full')}}};
const uid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const unit=u=>String(u||'').replace('m2','m²').replace('m3','m³');
const sb=window.__sbClient||window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const need=r=>{if(r.error)throw new Error(r.error.message);return r.data};
const STAGES=['Clearance','Groundworks','Building and paving','Planting and lawns','Site costs'];
const STAGE_OF={Clearance:0,Earthworks:1,Drainage:1,Services:1,Bases:1,Irrigation:1,'Soft landscaping':3,Planting:3,Lawns:3,Site:4};
const ACTION={existing:'Existing',renovate:'Renovate',remove:'Remove'},COLOR={existing:'#2f7a3d',renovate:'#d08a00',remove:'#cc2222'};

let sess=null,owner=false,ctx=LS.get('sv_ctx',null),prices={},list=[],customers=LS.get('sv_customers',[]);
let projects=LS.get('sv_projects',[]),queue=LS.get('sv_queue',[]),P=null,sel=null,draw=null,design=false,map,group,ppm=null,issued=[],sheets=[],ready=false,signedOut=false;
// Prices are for the owner, plus staff if the owner has switched them on. The database enforces this too.
const see=()=>!!ctx&&ctx.seePrices&&!signedOut;
const STEPS=['20','21','84','85','86'];
// Manual tree prices never go into the survey the team shares.
const noPrices=p=>({...p,items:p.items.map(({treePrice,...i})=>i)}),treePrices=p=>Object.fromEntries(p.items.filter(i=>i.treePrice).map(i=>[i.id,i.treePrice]));

// ---------- save and share (works offline, sends when back in signal)
function save(){LS.set('sv_projects',projects);if(P&&!queue.includes(P.id))queue.push(P.id);LS.set('sv_queue',queue);clearTimeout(save.t);save.t=setTimeout(()=>(ready?flush():sess&&navigator.onLine?load():Promise.resolve()).catch(()=>{}),1200)}
let sending=false;
async function flush(){if(sending||!ready||!navigator.onLine)return;sending=true;
 try{while(queue.length){const id=queue[0],p=projects.find(x=>x.id===id),sent=JSON.stringify(p);
  if(p&&owner)need(await sb.from('survey_private').upsert({project_id:id,data:treePrices(p)},{onConflict:'owner_id,project_id'}));
  if(p)need(await sb.from('survey_projects').upsert({id,data:noPrices(p),deleted:!!p.deleted,updated_by:sess.user.email},{onConflict:'owner_id,id'}));
  if(JSON.stringify(p)===sent)queue.shift();LS.set('sv_queue',queue)}}finally{sending=false}}
async function load(){
 const [c,role,cust]=await Promise.all([sb.rpc('pricing_context'),sb.rpc('crew_context'),sb.rpc('garden_customers')]);
 ctx=need(c);LS.set('sv_ctx',ctx);owner=(need(role)||{}).role==='owner';customers=need(cust);LS.set('sv_customers',customers);ready=true;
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
const tryPrices=()=>getPrices().catch(x=>toast('Prices not updated: '+x.message));

// ---------- list of surveys
function home(){$('projects').innerHTML=projects.filter(p=>!p.deleted).map(p=>`<button class="item" type="button" data-id="${esc(p.id)}"><span><b>${esc(p.name)}</b><br><span class="note">${p.type==='business'?'Business':'Residential'} · ${p.items.length} items</span></span><b>›</b></button>`).join('')||'<p class="note">No surveys yet.</p>'}
$('projects').onclick=e=>{const b=e.target.closest('[data-id]');if(b)open(b.dataset.id)};
$('newBtn').onclick=()=>{P={id:uid('sv'),name:'New survey',client:'',type:'residential',zone:'',ground:'normal',days:1,vehicles:1,deliveries:0,drawing:'',postcode:'',site:null,items:[]};projects.unshift(P);save();open(P.id)};
$('back').onclick=()=>{cancelDraw();P=null;$('work').hidden=true;$('home').hidden=false;$('back').hidden=true;$('title').textContent='Site Survey';home()};
$('goMain').onclick=()=>{try{localStorage.setItem('lg_return',location.pathname)}catch(e){}location.href='../index.html'};
async function open(id){P=projects.find(p=>p.id===id);sel=null;issued=[];$('home').hidden=true;$('work').hidden=false;$('back').hidden=false;
 tab('site');await base();await tryPrices();render();
 if(sess&&owner&&navigator.onLine){const r=await sb.from('issued_quotes').select('id,issued_at,data').eq('project_id',id).order('issued_at',{ascending:false});if(!r.error&&P&&P.id===id){issued=r.data;renderQuote()}}}

// ---------- map or drawing underneath (drawings come from Site Pack's storage on this device, read only)
const kv=k=>new Promise(res=>{try{const r=indexedDB.open('sitepack',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onerror=()=>res(null);
 r.onsuccess=()=>{const q=r.result.transaction('kv','readonly').objectStore('kv').get(k);q.onsuccess=()=>{res(q.result);r.result.close()};q.onerror=()=>res(null)}}catch(e){res(null)}});
async function picture(r){
 const cad=r.kind==='dwg'||r.kind==='dxf',v=cad?await kv('vec_'+r.id):null,b=cad?null:await kv('img_'+r.id);if(!v&&!b)return null;
 const src=v?DWGV.build(v):await createImageBitmap(b),w=v?src.w:src.width,h=v?src.h:src.height,fit=4000/Math.max(w,h),k=v?fit:Math.min(1,fit);
 const c=document.createElement('canvas');c.width=w*k;c.height=h*k;const g=c.getContext('2d');g.scale(k,k);
 if(v){DWGV.render(g,src,{s:k,x:0,y:0},c.width,c.height);g.setTransform(1,0,0,1,0,0);DWGV.renderText(g,src,{s:k,x:0,y:0},c.width,c.height);g.setTransform(k,0,0,k,0,0)}else g.drawImage(src,0,0);
 // edits made in Site Pack
 g.strokeStyle=g.fillStyle='#d62f2f';g.lineWidth=2.5/k;((r.marks||{}).cad||[]).forEach(o=>{if(o.t==='text'){g.font=`600 ${o.h}px Arial`;g.fillText(o.text,o.pts[0][0],o.pts[0][1]);return}
  g.beginPath();o.pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));if(o.t==='cloud')g.closePath();g.stroke()});
 return {url:c.toDataURL('image/png'),w,h}}
async function base(){if(map)map.remove();ppm=null;$('hint').textContent='';
 sheets=(await kv('sheets'))||[];const rev=sheets.flatMap(s=>s.revs).find(r=>r.id===P.drawing),d=rev&&await picture(rev);
 if(P.drawing){map=L.map('map',{crs:L.CRS.Simple,minZoom:-14,maxZoom:8,zoomSnap:.25,attributionControl:false});
  if(d){const b=[[-d.h,0],[0,d.w]];L.imageOverlay(d.url,b).addTo(map);map.fitBounds(b);ppm=rev.ppm;if(!ppm)$('hint').textContent='This drawing has no scale. Set it in Site Pack (Scale), then come back.'}
  else{map.setView([0,0],0);$('hint').textContent='This drawing isn’t on this device yet. Open it once in Site Pack, then come back.'}}
 else{map=L.map('map').setView(P.site||[54.38,-2.91],P.site?19:13);L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:22,attribution:'Imagery © Esri, Maxar, Earthstar Geographics'}).addTo(map);
  const pts=P.items.flatMap(i=>i.pts);if(pts.length)map.fitBounds(L.latLngBounds(pts),{maxZoom:20,padding:[40,40]})}
 group=L.layerGroup().addTo(map);map.on('click',tapMap)}

// ---------- measuring (metres)
const flat=pts=>{if(P.drawing)return ppm?pts.map(p=>[p[1]/ppm,p[0]/ppm]):null;const R=6371008.8,r=Math.PI/180,c=Math.cos(pts[0][0]*r);return pts.map(p=>[R*p[1]*r*c,R*p[0]*r])};
const area=pts=>{const q=pts.length>2&&flat(pts),o=q&&q[0];return q?Math.abs(q.reduce((s,a,i)=>{const b=q[(i+1)%q.length];return s+(a[0]-o[0])*(b[1]-o[1])-(b[0]-o[0])*(a[1]-o[1])},0))/2:0};
const len=pts=>{const q=pts.length>1&&flat(pts);return q?q.slice(1).reduce((s,b,i)=>s+Math.hypot(b[0]-q[i][0],b[1]-q[i][1]),0):0};
const shapeOf=it=>({length:'line',length_x_height:'line',each:'pins',fixed:'none'}[it.measure_type]||'area');

// ---------- price for each item (ex VAT). amount null = something still needed
function cost(i){const own=STAGES.indexOf(i.stage);
 if(i.kind==='plant'){const c=prices['9'],spec={remove:'Remove, including roots, and dispose of off site.',renovate:'Renovation prune and keep.',existing:'Keep and protect.'}[i.action];
  return{stage:own<0?0:own,name:`${ACTION[i.action]}: ${i.name||'plant'}`,qty:1,unit:'plant',amount:!see()?0:c||i.action==='existing'?CALC.plant(i.action,i.band,c?c.price:0,ctx,i.treePrice):null,dug:0,spec:`${CALC.BANDS[i.band].label}. ${spec}`}}
 const it=prices[i.code];if(!it)return{stage:4,name:'Item '+i.code,qty:0,unit:'',amount:null,dug:0,spec:''};
 const bulk=['volume','weight'].includes(it.measure_type)||it.code==='88',q={area:area(i.pts),length:len(i.pts),height:i.height,depthMm:i.depthMm,count:i.pts.length||1};
 if(i.amount!==''&&i.amount!=null){const a=+i.amount;if(bulk&&i.amountUnit==='t')q.tonnes=a;else if(bulk&&i.amountUnit==='m3')q.m3=a;else q.area=q.length=q.count=a}
 const qty=CALC.quantity(it,q,ctx),step=STEPS.includes(it.code);
 const amount=step?CALC.steps(it,{treadArea:qty,riserMm:i.riserMm||170,width:i.width,risers:i.risers}):CALC.p2(qty*it.price);
 const digs=CALC.digs(it),dug=!digs?0:it.measure_type==='volume'?qty:it.measure_type==='area'?qty*(+i.digMm||0)/1000:+i.digM3||0;
 return{stage:own<0?STAGE_OF[it.category]??2:own,name:it.name,qty:CALC.p2(qty),unit:unit(it.unit),price:step?null:it.price,amount:qty>0?amount:null,dug,spec:it.specification,digs,covered:it.includes_skip_disposal}}
const all=()=>P.items.map(i=>({id:i.id,...cost(i)}));
const vat=()=>P.type==='residential'&&ctx.vatRegistered?1+ctx.vatPct/100:1;
const seen=a=>see()?gbp(CALC.p2(a*vat())):'';
function build(){const L=all(),out=L.filter(l=>l.amount);const z=ctx.zones.find(x=>x.id===P.zone);
 (z?z.charges:[]).forEach(h=>{const n=h.per==='delivery'?+P.deliveries||0:(+P.days||0)*(+P.vehicles||0);if(n)out.push({stage:4,name:h.name,qty:n,unit:h.per==='delivery'?'deliveries':'vehicle days',price:h.amount,amount:CALC.p2(n*h.amount),spec:'',dug:0})});
 const q=CALC.quote(out,P.type,ctx);q.lines.forEach(l=>l.rate=l.price==null?null:CALC.p2(l.price*vat()));
 return{...q,missing:L.filter(l=>l.amount==null).length,skips:CALC.skips(L.reduce((s,l)=>s+l.dug,0),P.ground,ctx)}}

// ---------- drawing on the map
function cancelDraw(){draw=null;$('undo').hidden=$('finish').hidden=true;$('hint').textContent=''}
function startDraw(i,msg){sel=i.id;draw=i;$('finish').hidden=$('undo').hidden=false;$('hint').textContent=msg}
$('addPlant').onclick=()=>{cancelDraw();$('hint').textContent='Tap the plant’s position.';draw={kind:'newplant'}};
$('addWork').onclick=()=>{cancelDraw();sel='new';tab('items');renderItems()};
$('finish').onclick=()=>{cancelDraw();save();render()};
$('undo').onclick=()=>{if(draw&&draw.pts){draw.pts.pop();save();render()}};
$('mode').onclick=()=>{design=!design;$('mode').textContent=design?'Show survey':'Show design';if(ctx)paint()};
function tapMap(e){if(!draw)return;const p=[e.latlng.lat,e.latlng.lng];
 if(draw.kind==='newplant'){const i={id:uid('p'),kind:'plant',pts:[p],name:'',band:'medium',action:'existing',treePrice:'',spread:5,stage:''};P.items.push(i);cancelDraw();sel=i.id;tab('items')}
 else if(draw.kind==='move'){P.items.find(x=>x.id===draw.id).pts=[p];cancelDraw()}
 else draw.pts.push(p);
 save();render()}
function paint(){group.clearLayers();
 P.items.forEach(i=>{if(!i.pts.length)return;let s;
  if(i.kind==='plant'){if(design&&i.action==='remove')return;
   const spread=i.band==='tree'?+i.spread||5:CALC.BANDS[i.band].spread,shrink=design&&i.action==='renovate'?1-ctx.shrinkPct[i.band]/100:1;
   s=L.circle(i.pts[0],{radius:spread/2*(P.drawing?ppm||1:1)*shrink,color:COLOR[i.action],weight:i.id===sel?4:2,dashArray:i.action==='remove'?'5 5':null,fillOpacity:i.action==='existing'?.08:.25});
   const t=design||i.action==='existing'?i.name:ACTION[i.action]+(i.name?': '+i.name:'');if(t)s.bindTooltip(esc(t),{permanent:true,direction:'center',className:'plabel'})}
  else{const it=prices[i.code],k=it?shapeOf(it):'area',o={color:'#1769aa',weight:i.id===sel?5:3,fillOpacity:.2},dots=()=>i.pts.map(p=>L.circleMarker(p,{...o,radius:6}));
   s=L.featureGroup(k==='pins'?dots():[k==='line'?L.polyline(i.pts,o):L.polygon(i.pts,o),...(draw===i?dots():[])])}
  s.on('click',e=>{if(draw)return;L.DomEvent.stop(e);sel=i.id;tab('items');render()});s.addTo(group)})}

// ---------- panels. Typing only updates the totals; menus redraw the panel.
function tab(n){document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===n));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+n))}
$('tabs').onclick=e=>{if(e.target.dataset.tab)tab(e.target.dataset.tab)};
const opt=(v,t,c)=>`<option value="${esc(v)}"${String(v)===String(c??'')?' selected':''}>${esc(t)}</option>`;
const N='type="number" step="any" min="0" inputmode="decimal"',field=(k,l,v,x='')=>`<div class="f"><label>${l}<input data-k="${k}" value="${esc(v)}" ${x}></label></div>`;
const pick=(k,l,o)=>`<div class="f"><label>${l}<select data-k="${k}">${o}</select></label></div>`;
function render(){if(!P)return;renderSite();if(!ctx){$('v-quote').innerHTML=$('v-items').innerHTML=$('v-sched').innerHTML='<p class="note">Sign in once with signal to load your prices.</p>';return}renderItems();renderQuote();paint()}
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
const light=()=>{if(!ctx)return;renderQuote();paint();const i=P.items.find(x=>x.id===sel);if(i&&$('amt'))$('amt').innerHTML=money(cost(i))};
$('v-site').oninput=e=>{const k=e.target.dataset.k;if(!k||e.target.tagName==='SELECT')return;P[k]=e.target.value;$('title').textContent=P.name;save();light()};
$('v-site').onchange=async e=>{const k=e.target.dataset.k;if(!k||e.target.tagName!=='SELECT')return;
 if(k==='drawing'&&P.items.some(i=>i.pts.length)){toast('Remove the plants and shapes first: their positions belong to the current map or drawing');return renderSite()}
 P[k]=e.target.value;save();if(k==='drawing'){cancelDraw();await base()}if(k==='zone')await tryPrices();render()};
let arm=0;
$('v-site').onclick=async e=>{
 if(e.target.id==='find'){let r;try{r=await (await fetch('https://api.postcodes.io/postcodes/'+encodeURIComponent(P.postcode.replace(/\s/g,'')))).json()}catch(x){return toast('Search needs signal')}
  if(!r.result||r.result.latitude==null)return toast('Postcode not found');
  P.site=[r.result.latitude,r.result.longitude];const z=ctx&&CALC.zoneAt(P.site,ctx.zones);if(z){P.zone=z.id;toast('Zone set to '+z.name);await tryPrices()}save();if(!P.drawing)map.setView(P.site,19);render()}
 if(e.target.id==='delP'){if(Date.now()-arm>3000){arm=Date.now();return toast('Tap Delete survey again to confirm')}P.deleted=true;save();$('back').click()}};

const money=c=>`<p class="total">${c.amount==null?`<span class="need">Needs a size${see()?' or price':''}</span>`:seen(c.amount)}</p><p class="note r">${esc(c.qty)} ${esc(c.unit)}${!see()?'':vat()>1?', including VAT':', ex VAT'}</p>`;
function renderItems(){if(!ctx)return;const i=P.items.find(x=>x.id===sel);
 if(sel==='new'){$('v-items').innerHTML='<button class="btn" type="button" data-do="list">‹ All items</button><label>Find the work<input id="wq" placeholder="e.g. Indian stone"></label><div id="wl"></div>';
  const show=()=>{const q=$('wq').value.toLowerCase();$('wl').innerHTML=list.filter(p=>(p.code+' '+p.name+' '+p.category).toLowerCase().includes(q)).map(p=>`<button class="item" type="button" data-code="${esc(p.code)}"><span>${esc(p.name)}<br><span class="note">${esc(p.category)}</span></span><b>${see()?seen(p.price)+'/':''}${esc(unit(p.unit))}</b></button>`).join('')||'<p class="note">Nothing found. Sign in with signal if the list is empty.</p>'};$('wq').oninput=show;show();return}
 if(!i){$('v-items').innerHTML=all().map(l=>`<button class="item" type="button" data-id="${esc(l.id)}"><span>${esc(l.name)}<br><span class="note">${esc(l.qty)} ${esc(l.unit)} · ${STAGES[l.stage]}</span></span><b class="${l.amount==null?'need':''}">${l.amount==null?'To finish':seen(l.amount)}</b></button>`).join('')||'<p class="note">Use <b>+ Plant</b> or <b>+ Work</b> on the map.</p>';return}
 const c=cost(i);let h='<button class="btn" type="button" data-do="list">‹ All items</button>';
 if(i.kind==='plant')h+=field('name','Plant name',i.name)+'<label>Identify from a photo<input type="file" accept="image/*" id="pid"></label><div id="pres"></div>'+
  pick('band','Size (spread)',Object.entries(CALC.BANDS).map(([k,b])=>opt(k,b.label,i.band)).join(''))+
  (i.band==='tree'?`<div class="row">${field('spread','Spread (m)',i.spread,N)}${i.action==='existing'||!owner?'':field('treePrice','Removal price, ex VAT (£)',i.treePrice,N)}</div>`:'')+
  `<div class="seg">${Object.entries(ACTION).map(([k,t])=>`<button class="btn ${i.action===k?'on':''}" type="button" data-act="${k}">${t}</button>`).join('')}</div>`;
 else{const it=prices[i.code]||{measure_type:'',name:'Item '+i.code},m=it.measure_type,vol=m==='volume'||m==='weight',bag=it.code==='88',digs=prices[i.code]&&CALC.digs(it);
  h+=`<h3>${esc(it.name)}</h3><div class="row">`+(m==='length_x_height'?field('height','Height (m)',i.height,N):'')+(vol?field('depthMm','Depth (mm)',i.depthMm,N):'')+
  field('amount',vol?'Or type the amount':m==='length'||m==='length_x_height'?'Or type the length (m)':m==='area'?'Or type the area (m²)':`How many (${esc(unit(it.unit))})`,i.amount,N)+
  (vol||bag?pick('amountUnit','In',(bag?opt('','bags',i.amountUnit):'')+opt('m3','m³',i.amountUnit)+(vol?opt('t','tonnes',i.amountUnit):'')):'')+
  (STEPS.includes(it.code)?field('risers','Number of risers',i.risers,N)+field('riserMm','Riser height (mm)',i.riserMm,N)+field('width','Step width (m)',i.width,N):'')+
  (digs&&m==='area'?field('digMm','Dig depth, for skips (mm)',i.digMm,N):'')+(digs&&m!=='area'&&m!=='volume'?field('digM3','Soil dug out, for skips (m³)',i.digM3,N):'')+'</div>'+
  (bag?`<p class="note">${c.qty} bags = ${CALC.p2(CALC.bagsToM3(c.qty,ctx))} m³</p>`:'')}
 h+=pick('stage','Stage',opt('','Automatic ('+STAGES[cost({...i,stage:''}).stage]+')',i.stage)+STAGES.map(s=>opt(s,s,i.stage)).join(''))+
 `<div id="amt">${money(c)}</div><div class="row"><button class="btn" type="button" data-do="move">${i.kind==='plant'?'Move':'Redraw'}</button><button class="btn warn" type="button" data-do="del">Delete</button></div>`;
 $('v-items').innerHTML=h}
$('v-items').oninput=e=>{const i=P.items.find(x=>x.id===sel),k=e.target.dataset.k;if(!i||!k||e.target.tagName==='SELECT')return;i[k]=e.target.value;save();light()};
$('v-items').onchange=e=>{const i=P.items.find(x=>x.id===sel),k=e.target.dataset.k;if(!i)return;
 if(e.target.id==='pid')return identify(i,e.target.files[0]);
 if(k&&e.target.tagName==='SELECT'){i[k]=e.target.value;save();render()}};
$('v-items').onclick=e=>{const b=e.target.closest('button');if(!b)return;const i=P.items.find(x=>x.id===sel),D=b.dataset;
 if(D.id){sel=D.id;render()}
 else if(D.code){const it=prices[D.code],n={id:uid('w'),kind:'work',code:it.code,pts:[],height:'',depthMm:'',amount:'',amountUnit:it.code==='88'?'':'m3',risers:'',riserMm:170,width:'',digMm:'',digM3:'',stage:''};P.items.push(n);sel=n.id;save();drawShape(n);render()}
 else if(D.act){i.action=D.act;save();render()}
 else if(D.name!=null){i.name=D.name;save();render()}
 else if(D.do==='list'){cancelDraw();sel=null;render()}
 else if(D.do==='del'){cancelDraw();P.items=P.items.filter(x=>x!==i);sel=null;save();render()}
 else if(D.do==='move'){if(i.kind==='plant'){cancelDraw();draw={kind:'move',id:i.id};$('hint').textContent='Tap the new position.'}else{i.pts=[];save();drawShape(i);render()}}};
function drawShape(i){const s=prices[i.code]?shapeOf(prices[i.code]):'area';if(s!=='none')startDraw(i,{area:'Tap round the edge, then Finish. Or type the size.',line:'Tap along the line, then Finish. Or type the length.',pins:'Tap each one, then Finish. Or type how many.'}[s])}
async function identify(i,f){if(!f)return;if(!sess||!navigator.onLine)return toast('Plant ID needs signal and a sign-in');$('pres').textContent='Identifying…';
 try{const im=await createImageBitmap(f),k=Math.min(1,1280/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  const r=await sb.functions.invoke('plant-id',{body:{images:[c.toDataURL('image/jpeg',.82)],organs:['auto']}});if(r.error)throw new Error('Plant ID didn’t answer, try again');if(sel!==i.id||!$('pres'))return;
  $('pres').innerHTML=((r.data.results||[]).map(x=>`<button class="item" type="button" data-name="${esc(x.name)}"><span><b>${esc(x.name)}</b><br><span class="note">${esc((x.common||[]).join(', '))}</span></span><b>${esc(x.score)}%</b></button>`).join('')||'<p>No confident match. Try a closer photo.</p>')+'<p class="note">Plant identification by Pl@ntNet.</p>'}
 catch(x){if($('pres'))$('pres').textContent=x.message}}

// ---------- quote and schedule of works
const byStage=(lines,row)=>STAGES.map((s,n)=>{const l=lines.filter(x=>x.stage===n);return l.length?row(s,l):''}).join('');
const schedule=L=>byStage(L,(s,l)=>`<h3>${s}</h3>`+l.map(x=>`<p><b>${esc(x.name)}</b> · ${esc(x.qty)} ${esc(x.unit)}<br><span class="note">${esc(x.spec)}</span></p>`).join(''));
function renderQuote(){if(!ctx||!P)return;const q=build(),L=all();
 document.querySelector('[data-tab=quote]').hidden=!see();
 $('v-quote').innerHTML=!see()?'':byStage(q.lines,(s,l)=>`<h3>${s} <span class="note">${gbp(l.reduce((a,x)=>a+x.shown,0))}</span></h3>`+l.map(x=>`<div class="item"><span>${esc(x.name)}<br><span class="note">${esc(x.qty)} ${esc(x.unit)}${x.rate==null?'':' @ '+gbp(x.rate)}</span></span><b>${gbp(x.shown)}</b></div>`).join(''))+
 (q.vat?`<p class="note r">Total ex VAT ${gbp(q.subtotal)} · VAT ${gbp(q.vat)}</p>`:'')+`<p class="total">${gbp(q.total)}</p><p class="note r">${q.includesVat||q.vat?'Including VAT':'No VAT'}</p>`+
 (q.missing?`<p class="need">${q.missing} item(s) still need a size or price.</p>`:'')+`<p class="note">${esc(CALC.footer(ctx))}</p>`+
 (owner?'<button class="btn pri" id="issue" type="button">Issue quote</button><p class="note">Saves this quote with today’s prices, so later changes never alter it. It isn’t emailed.</p>':'')+
 issued.map((r,n)=>`<button class="item" type="button" data-q="${n}"><span>Issued ${new Date(r.issued_at).toLocaleDateString('en-GB')}</span><b>${gbp(r.data.total)} · Print</b></button>`).join('');
 $('v-sched').innerHTML=`<div class="card"><b>Skips to order: ${q.skips.count}</b><br><span class="note">${q.skips.loose} m³ loose, ${esc(P.ground)} ground. ${L.some(l=>l.dug&&!l.covered)?'Some of these rates don’t include disposal, so check the skip cost.':see()?'Not added to the price: disposal is already in the rates.':''}</span></div>`+schedule(L)+'<button class="btn" id="printS" type="button">Print schedule</button>'}
const client=()=>(customers.find(c=>c.id===P.client)||{}).name||'';
const print=h=>{$('doc').innerHTML=h;window.print()};
$('v-sched').onclick=e=>{if(e.target.id==='printS')print(`<h2>Schedule of works</h2><p>${esc(P.name)}<br>${esc(client())}</p><p><b>Skips to order: ${build().skips.count}</b></p>${schedule(all())}`)};
function printQuote(r){const d=r.data;print(`<h2>Quote</h2><p>${esc(d.name)}<br>${esc(d.client)}<br>${new Date(r.issued_at).toLocaleDateString('en-GB')}</p><table>${byStage(d.lines,(s,l)=>`<tr><th colspan="3">${s}</th></tr>`+l.map(x=>`<tr><td><b>${esc(x.name)}</b><br>${esc(x.spec)}</td><td class="n">${esc(x.qty)} ${esc(x.unit)}${x.rate==null?'':'<br>@ '+gbp(x.rate)}</td><td class="n">${gbp(x.shown)}</td></tr>`).join(''))}</table>${d.vat?`<p class="n">Total ex VAT ${gbp(d.subtotal)}<br>VAT ${gbp(d.vat)}</p>`:''}<h2 class="n">Total ${gbp(d.total)}${d.includesVat?' including VAT':''}</h2><p>${esc(d.footer)}</p>`)}
$('v-quote').onclick=async e=>{const b=e.target.closest('[data-q]');if(b)return printQuote(issued[b.dataset.q]);
 if(e.target.id!=='issue')return;e.target.disabled=true;const id=P.id;
 try{if(!navigator.onLine)throw new Error('you need signal');ctx=need(await sb.rpc('pricing_context'));await getPrices();const q=build();
  if(q.missing)throw new Error('some items still need a size or price');if(!q.lines.length)throw new Error('nothing is priced yet');
  need(await sb.from('issued_quotes').insert({project_id:id,data:{...q,name:P.name,client:client(),type:P.type,footer:CALC.footer(ctx)}}));
  issued=need(await sb.from('issued_quotes').select('id,issued_at,data').eq('project_id',id).order('issued_at',{ascending:false}));toast('Quote issued')}
 catch(x){toast('Not issued: '+x.message)}renderQuote()};

// ---------- start
home();
sb.auth.getSession().then(({data,error})=>{sess=data.session;signedOut=!sess&&!error;
 if(sess&&LS.get('sv_user','')!==sess.user.id){if(LS.get('sv_user',''))ctx=null;Object.keys(localStorage).filter(k=>k==='sv_ctx'||k.startsWith('sv_prices_')).forEach(k=>localStorage.removeItem(k));LS.set('sv_user',sess.user.id)}$('signin').hidden=!!sess;if(sess)load().catch(x=>toast('Not up to date: '+x.message))});
addEventListener('online',()=>{if(sess)load().catch(()=>{})});
if('serviceWorker' in navigator&&location.protocol==='https:'&&!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()))navigator.serviceWorker.register('sw.js').catch(()=>{});
}
