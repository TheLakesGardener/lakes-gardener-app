/* DWG/DXF vector compiler + renderer for Site Pack.
   Takes a LibreDWG database, flattens model space (blocks, arcs, bulges, text)
   into per-layer paths in "doc" coordinates (origin top-left, y down, drawing units). */
(function(root){
function hsv(h,s,v){const f=(n)=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1))};return '#'+[f(5),f(3),f(1)].map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join('')}
const ACI=(()=>{const t=['#000000','#e00000','#c8b400','#00a000','#00a0a0','#0000e0','#c000c0','#1b1b1b','#7a7a7a','#a8a8a8'];
 const vals=[1,1,.8,.8,.6,.6,.5,.5,.3,.3];
 for(let i=10;i<250;i++){const h=Math.floor((i-10)/10)*15,j=(i-10)%10;let v=vals[j];const s=j%2?0.5:1;if(v>.85&&s===1)v=.85;t[i]=hsv(h,s,v)}
 ['#333333','#505050','#696969','#828282','#9b9b9b','#2a2a2a'].forEach((c,k)=>t[250+k]=c);return t})();
const MUNITS={1:0.0254,2:0.3048,4:0.001,5:0.01,6:1,14:0.1};

function cleanMText(s){return String(s||'').replace(/\\P/g,'\n').replace(/\\[ACcFfHQTW][^;]*;/g,'').replace(/\\[LlOoKk]/g,'').replace(/\\S([^;]*);/g,'$1').replace(/[{}]/g,'').replace(/%%[cC]/g,'Ø').replace(/%%[dD]/g,'°').replace(/%%[pP]/g,'±')}

function compile(db,opts){
 opts=opts||{};
 const layerTab={};(db.tables.LAYER.entries||[]).forEach(l=>layerTab[l.name]=l);
 const blocks={};(db.tables.BLOCK_RECORD.entries||[]).forEach(b=>blocks[b.name]=b);
 const model=(db.tables.BLOCK_RECORD.entries||[]).find(b=>(b.name||'').toUpperCase()==='*MODEL_SPACE');
 const ents=model?model.entities:db.entities;
 const groups=new Map(),texts=[],pts=[],verts=[];
 const layerUsed=new Set();
 function colorOf(e,layer,inh){let ci=e.colorIndex;if(ci===256||ci==null){const L=layerTab[layer];ci=L?Math.abs(L.colorIndex||7):7}else if(ci===0)ci=inh||7;return ACI[ci]||'#1b1b1b'}
 function grp(layer,color){const k=layer+'|'+color;let g=groups.get(k);if(!g){g={layer,color,lines:[]};groups.set(k,g)}layerUsed.add(layer);return g}
 const ap=(M,x,y)=>[M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]];
 const mul=(A,B)=>[A[0]*B[0]+A[2]*B[1],A[1]*B[0]+A[3]*B[1],A[0]*B[2]+A[2]*B[3],A[1]*B[2]+A[3]*B[3],A[0]*B[4]+A[2]*B[5]+A[4],A[1]*B[4]+A[3]*B[5]+A[5]];
 function arcPts(cx,cy,r,a0,a1){if(a1<a0)a1+=Math.PI*2;const n=Math.max(6,Math.ceil((a1-a0)/(Math.PI*2)*72));const o=[];for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;o.push(cx+r*Math.cos(a),cy+r*Math.sin(a))}return o}
 function bulgePts(vs,closed){const o=[];const n=vs.length;const last=closed?n:n-1;
  for(let i=0;i<last;i++){const p=vs[i],q=vs[(i+1)%n];if(i===0)o.push(p.x,p.y);const b=p.bulge||0;
   if(Math.abs(b)<1e-9){o.push(q.x,q.y);continue}
   const th=4*Math.atan(b),dx=q.x-p.x,dy=q.y-p.y,c=Math.hypot(dx,dy);if(c<1e-12){continue}
   const r=c/(2*Math.sin(Math.abs(th)/2)),mx=(p.x+q.x)/2,my=(p.y+q.y)/2,h=Math.sqrt(Math.max(0,r*r-c*c/4))*(Math.abs(th)>Math.PI?-1:1);
   const s=Math.sign(b),cx=mx-s*h*dy/c,cy=my+s*h*dx/c;let a0=Math.atan2(p.y-cy,p.x-cx),a1=Math.atan2(q.y-cy,q.x-cx);
   const seg=Math.max(4,Math.ceil(Math.abs(th)/(Math.PI*2)*72));
   if(s>0){while(a1<a0)a1+=Math.PI*2}else{while(a1>a0)a1-=Math.PI*2}
   for(let k=1;k<=seg;k++){const a=a0+(a1-a0)*k/seg;o.push(cx+r*Math.cos(a),cy+r*Math.sin(a))}}
  if(n===1&&vs[0])o.push(vs[0].x,vs[0].y);return o}
 function addLine(M,arr,layer,color,snapEnds){if(arr.length<4)return;const out=new Array(arr.length);for(let i=0;i<arr.length;i+=2){const p=ap(M,arr[i],arr[i+1]);out[i]=p[0];out[i+1]=p[1]}grp(layer,color).lines.push(out);
  if(snapEnds){for(let i=0;i<snapEnds.length;i+=2){const p=ap(M,snapEnds[i],snapEnds[i+1]);verts.push(p[0],p[1])}}}
 const scaleOf=M=>Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2]));
 const rotOf=M=>Math.atan2(M[1],M[0]);
 function addText(M,e,layer,color,txt,x,y,h,rot,attach){if(!txt)return;const p=ap(M,x,y);texts.push({x:p[0],y:p[1],h:h*scaleOf(M),r:(rot||0)+rotOf(M),t:txt,layer,color,attach:attach||7});layerUsed.add(layer)}
 function walk(list,M,inhLayer,inhColor,depth){
  if(depth>10)return;
  for(const e of list){if(e.isVisible===false)continue;
   let layer=e.layer||'0';if(layer==='0'&&inhLayer)layer=inhLayer;
   const L=layerTab[layer];
   const color=colorOf(e,layer,inhColor?ACI.indexOf(inhColor):7);
   try{switch(e.type){
    case'LINE':addLine(M,[e.startPoint.x,e.startPoint.y,e.endPoint.x,e.endPoint.y],layer,color,[e.startPoint.x,e.startPoint.y,e.endPoint.x,e.endPoint.y]);break;
    case'LWPOLYLINE':{const vs=e.vertices||[];const closed=!!(e.flag&1);addLine(M,bulgePts(vs,closed),layer,color,vs.flatMap(v=>[v.x,v.y]));break}
    case'POLYLINE2D':case'POLYLINE3D':case'POLYLINE':{const vs=(e.vertices||[]).filter(v=>!(v.flag&16));const closed=!!(e.flag&1);addLine(M,bulgePts(vs,closed),layer,color,vs.flatMap(v=>[v.x,v.y]));break}
    case'CIRCLE':addLine(M,arcPts(e.center.x,e.center.y,e.radius,0,Math.PI*2),layer,color,[e.center.x,e.center.y]);break;
    case'ARC':{const a=arcPts(e.center.x,e.center.y,e.radius,e.startAngle,e.endAngle);addLine(M,a,layer,color,[a[0],a[1],a[a.length-2],a[a.length-1],e.center.x,e.center.y]);break}
    case'ELLIPSE':{const c=e.center,mj=e.majorAxisEndPoint||e.majorAxis;if(!c||!mj)break;const ra=e.axisRatio||1,R=Math.hypot(mj.x,mj.y),ang=Math.atan2(mj.y,mj.x);let t0=e.startAngle||0,t1=e.endAngle||Math.PI*2;if(t1<=t0)t1+=Math.PI*2;const o=[];const n=Math.ceil((t1-t0)/(Math.PI*2)*72);for(let i=0;i<=n;i++){const t=t0+(t1-t0)*i/n,x=R*Math.cos(t),y=R*ra*Math.sin(t);o.push(c.x+x*Math.cos(ang)-y*Math.sin(ang),c.y+x*Math.sin(ang)+y*Math.cos(ang))}addLine(M,o,layer,color,[c.x,c.y]);break}
    case'SPLINE':{const P=(e.fitPoints&&e.fitPoints.length?e.fitPoints:e.controlPoints)||[];addLine(M,P.flatMap(p=>[p.x,p.y]),layer,color,null);break}
    case'SOLID':case'TRACE':case'3DFACE':{const c=[e.corner1||e.firstCorner,e.corner2||e.secondCorner,e.corner4||e.fourthCorner,e.corner3||e.thirdCorner].filter(Boolean);if(c.length>2)addLine(M,c.concat([c[0]]).flatMap(p=>[p.x,p.y]),layer,color,null);break}
    case'HATCH':{(e.boundaryPaths||[]).forEach(bp=>{if(bp.vertices&&bp.vertices.length)addLine(M,bulgePts(bp.vertices,true),layer,color,null);(bp.edges||[]).forEach(ed=>{if(ed.start&&ed.end)addLine(M,[ed.start.x,ed.start.y,ed.end.x,ed.end.y],layer,color,null);else if(ed.center&&ed.radius)addLine(M,arcPts(ed.center.x,ed.center.y,ed.radius,ed.startAngle||0,ed.endAngle||Math.PI*2),layer,color,null)})});break}
    case'POINT':{const p=ap(M,e.position.x,e.position.y);pts.push(p[0],p[1],layer,color);verts.push(p[0],p[1]);layerUsed.add(layer);break}
    case'TEXT':{const al=(e.halign||e.valign)&&e.endPoint&&(e.endPoint.x||e.endPoint.y);const p=al?e.endPoint:e.startPoint;const hmap={0:'l',1:'c',2:'r',4:'c'};addText(M,e,layer,color,e.text,p.x,p.y,e.textHeight||1,e.rotation,null);texts[texts.length-1]&&(texts[texts.length-1].h_al=al?(hmap[e.halign]||'l'):'l',texts[texts.length-1].v_al=al?e.valign:0);break}
    case'ATTRIB':{const t=e.text||{};if(!t.text||e.flags&1)break;addText(M,e,layer,color,t.text,(t.startPoint||{}).x||0,(t.startPoint||{}).y||0,t.textHeight||1,t.rotation,null);break}
    case'MTEXT':{const p=e.insertionPoint;let rot=e.rotation||0;if(e.direction&&(e.direction.x||e.direction.y))rot=Math.atan2(e.direction.y,e.direction.x);addText(M,e,layer,color,cleanMText(e.text),p.x,p.y,e.textHeight||1,rot,e.attachmentPoint||1);texts[texts.length-1]&&(texts[texts.length-1].m=1);break}
    case'INSERT':case'DIMENSION':{const b=blocks[e.name||e.blockName];if(!b||!b.entities)break;
     const base=b.basePoint||{x:0,y:0};const ip=e.insertionPoint||{x:0,y:0};
     const cols=Math.max(1,e.columnCount||1),rows=Math.max(1,e.rowCount||1);
     for(let ci=0;ci<cols;ci++)for(let ri=0;ri<rows;ri++){
      const r=e.rotation||0,sx=e.xScale||1,sy=e.yScale||1,c=Math.cos(r),s=Math.sin(r);
      const ox=ci*(e.columnSpacing||0),oy=ri*(e.rowSpacing||0);
      const T=[c*sx,s*sx,-s*sy,c*sy,0,0];
      const off=[T[0]*(ox-base.x)+T[2]*(oy-base.y)+ip.x,T[1]*(ox-base.x)+T[3]*(oy-base.y)+ip.y];
      const B=mul(M,[T[0],T[1],T[2],T[3],off[0],off[1]]);
      walk(b.entities,B,layer,color,depth+1)}
     (e.attribs||[]).forEach(a=>{const t=a.text||{};if(t.text)addText(M,a,layer,color,t.text,(t.startPoint||{}).x||0,(t.startPoint||{}).y||0,t.textHeight||1,t.rotation,null)});
     const p=ap(M,ip.x,ip.y);verts.push(p[0],p[1]);break}
   }}catch(err){}
  }}
 walk(ents,[1,0,0,1,0,0],null,null,0);
 // bounds, robust to stray objects
 const xs=[],ys=[];groups.forEach(g=>g.lines.forEach(l=>{for(let i=0;i<l.length;i+=2){xs.push(l[i]);ys.push(l[i+1])}}));
 for(let i=0;i<pts.length;i+=4){xs.push(pts[i]);ys.push(pts[i+1])}
 if(!xs.length)throw new Error('No drawable geometry found in model space');
 const q=(a,f)=>{const s=Float64Array.from(a).sort();return s[Math.min(s.length-1,Math.max(0,Math.floor(f*(s.length-1))))]};
 const lx=q(xs,.01),hx=q(xs,.99),ly=q(ys,.01),hy=q(ys,.99),sx=(hx-lx)||1,sy=(hy-ly)||1;
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(let i=0;i<xs.length;i++){const x=xs[i],y=ys[i];if(x<lx-5*sx||x>hx+5*sx||y<ly-5*sy||y>hy+5*sy)continue;if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y}
 const padX=(maxX-minX)*0.04||1,padY=(maxY-minY)*0.04||1;minX-=padX;maxX+=padX;minY-=padY;maxY+=padY;
 const X=x=>x-minX,Y=y=>maxY-y;
 const w=maxX-minX,h=maxY-minY;
 let unitM=opts.unitM;const ins=db.header&&db.header.INSUNITS;
 if(!unitM)unitM=MUNITS[ins]||(Math.max(w,h)>5000?0.001:1);
 const layers={};
 layerUsed.forEach(n=>{const L=layerTab[n];layers[n]={name:n,on:!(L&&(L.off||L.frozen||L.colorIndex<0)),color:L?(ACI[Math.abs(L.colorIndex||7)]||'#1b1b1b'):'#1b1b1b',count:0}});
 const G=[];groups.forEach(g=>{G.push({layer:g.layer,color:g.color,lines:g.lines.map(l=>{const f=new Float32Array(l.length);for(let i=0;i<l.length;i+=2){f[i]=X(l[i]);f[i+1]=Y(l[i+1])}return f})});layers[g.layer]&&(layers[g.layer].count+=g.lines.length)});
 texts.forEach(t=>{t.x=X(t.x);t.y=Y(t.y);layers[t.layer]&&layers[t.layer].count++});
 const P2=[];for(let i=0;i<pts.length;i+=4)P2.push({x:X(pts[i]),y:Y(pts[i+1]),layer:pts[i+2],color:pts[i+3]});
 const V=new Float32Array(verts.length);for(let i=0;i<verts.length;i+=2){V[i]=X(verts[i]);V[i+1]=Y(verts[i+1])}
 return build({format:'sitepack-vector-1',w,h,minX,maxY,unitM,insunits:ins||0,layers,groups:G,texts,points:P2,verts:V});
}
// Our own drawing format -> renderable object (Path2D per layer/colour + snap grid)
function build(data){
 const groups=data.groups.map(g=>{const P=new (root.Path2D)();g.lines.forEach(l=>{P.moveTo(l[0],l[1]);for(let i=2;i<l.length;i+=2)P.lineTo(l[i],l[i+1])});return {layer:g.layer,color:g.color,path:P,n:g.lines.length}});
 const V=data.verts,cell=Math.max(data.w,data.h)/200||1,grid=new Map();
 for(let i=0;i<V.length;i+=2){const k=Math.floor(V[i]/cell)+','+Math.floor(V[i+1]/cell);let a=grid.get(k);if(!a){a=[];grid.set(k,a)}a.push(i)}
 return {...data,groups,verts:V,grid,cell,data};
}
function snap(vec,x,y,r){const c=vec.cell,gx=Math.floor(x/c),gy=Math.floor(y/c),n=Math.ceil(r/c);let best=null,bd=r;
 for(let i=gx-n;i<=gx+n;i++)for(let j=gy-n;j<=gy+n;j++){const a=vec.grid.get(i+','+j);if(!a)continue;for(const k of a){const d=Math.hypot(vec.verts[k]-x,vec.verts[k+1]-y);if(d<bd){bd=d;best=[vec.verts[k],vec.verts[k+1]]}}}
 return best}
function render(ctx,vec,view,W,H){ // ctx already transformed to doc coords (translate+scale)
 const s=view.s;ctx.fillStyle='#fff';ctx.fillRect(0,0,vec.w,vec.h);
 ctx.lineWidth=1/s;ctx.lineJoin='round';
 for(const g of vec.groups){if(!vec.layers[g.layer]||!vec.layers[g.layer].on)continue;ctx.strokeStyle=g.color;ctx.stroke(g.path)}
 if(vec.points.length<30000){const d=1.6/s;for(const p of vec.points){if(!vec.layers[p.layer].on)continue;ctx.fillStyle=p.color;ctx.fillRect(p.x-d/2,p.y-d/2,d,d)}}
}
function renderText(ctx,vec,view,W,H,font){ // screen space
 for(const t of vec.texts){if(!vec.layers[t.layer]||!vec.layers[t.layer].on)continue;const px=t.h*view.s;if(px<3.5)continue;
  const sx=view.x+t.x*view.s,sy=view.y+t.y*view.s;if(sx<-2000||sy<-2000||sx>W+2000||sy>H+2000)continue;
  ctx.save();ctx.translate(sx,sy);ctx.rotate(-t.r);ctx.fillStyle=t.color;ctx.font=px.toFixed(1)+'px '+(font||'Arial, sans-serif');
  const lines=String(t.t).split('\n');
  if(t.m){const a=t.attach||1,col=(a-1)%3,row=Math.floor((a-1)/3);ctx.textAlign=['left','center','right'][col];ctx.textBaseline='top';const lh=px*1.35,tot=lh*lines.length;const y0=row===0?0:row===1?-tot/2:-tot;lines.forEach((l,i)=>ctx.fillText(l,0,y0+i*lh))}
  else{ctx.textAlign=t.h_al==='c'?'center':t.h_al==='r'?'right':'left';ctx.textBaseline=t.v_al===3?'top':t.v_al===2?'middle':'alphabetic';ctx.fillText(lines[0],0,0)}
  ctx.restore()}}
root.DWGV={compile,build,snap,render,renderText,MUNITS};
})(typeof window!=='undefined'?window:globalThis);
