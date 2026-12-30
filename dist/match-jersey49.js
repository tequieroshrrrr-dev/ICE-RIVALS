import {sockets as headFits} from './face-sockets.js';
import * as T from './vendor/three.module.js';
const V=(x,y,z)=>new T.Vector3(x,y,z),pi=Math.PI,TAU=pi*2,{sin,cos,exp,abs,min,max}=Math;
const clampRange=T.MathUtils.clamp;
const clamp=t=>max(0,min(1,t)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(x,a,b)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const gauss=(x,w)=>exp(-((x/w)**2));
// The hem follows one thigh, the inseam meets the opposite leg under the
// pelvis, and the upper shell follows the belt. Spread rotation over the
// whole panel, including its sewn-on badge. Ease in and out at the edges
// while keeping the transfer nearly uniform through the middle rings.
export function pelvisWeight(t,inside){
 const seat=smooth(inside,.23,.92);
 const u=clamp((t-.06)/(mix(.91,.64,seat)-.06)),r=.17;
 if(u<r)return u*u/(2*r*(1-r));
 if(u>1-r)return 1-(1-u)**2/(2*r*(1-r));
 return (u-r*.5)/(1-r);
}
const colors={red:'#d30e22',black:'#141821',white:'#f8f6f4',deep:'#840616',gold:'#e6b64f'};
function canvas(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const x=c.getContext('2d');draw(x,w,h);const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;m.anisotropy=8;return m;
}
const image=async src=>{let i=new Image();i.src=src;await i.decode();return i};
const thread=(c,x1,y1,x2,y2,w=2)=>{
 c.save();c.strokeStyle='rgba(87,2,12,.46)';c.lineWidth=w*1.6;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();
 c.strokeStyle='rgba(255,92,91,.74)';c.lineWidth=w*.6;c.setLineDash([w*1.9,w*.8]);c.stroke();c.restore()
};
function label(text,fill,edge,extra,wide=false){
 return canvas(wide?1024:512,512,(c,w,h)=>{
  c.font=wide?'405px RivalCond':'410px RivalVarsity';c.textAlign='center';c.textBaseline='alphabetic';
  const mt=c.measureText(text),height=mt.actualBoundingBoxAscent+mt.actualBoundingBoxDescent;
  c.translate(w/2,h/2);c.scale(.87*w/mt.width,.82*h/height);c.lineJoin='round';
  const y=(mt.actualBoundingBoxAscent-mt.actualBoundingBoxDescent)/2;
  if(extra){c.strokeStyle=extra;c.lineWidth=33;c.strokeText(text,0,y)}
  if(edge){c.strokeStyle=edge;c.lineWidth=18;c.strokeText(text,0,y)}
  c.fillStyle=fill;c.fillText(text,0,y);
 });
}
function interp(data,t){
 const i=Math.min(data.length-2,Math.max(0,data.findIndex((a,j)=>j<data.length-1&&t<=data[j+1][0])));
 const a=data[i],b=data[i+1],p=data[Math.max(0,i-1)],q=data[Math.min(data.length-1,i+2)],d=b[0]-a[0];
 const f=clamp((t-a[0])/d);
 return a.map((x,j)=>mix(x,b[j],f*f*(3-2*f))+f*(1-f)*d*((1-f)*(b[j]-p[j])/(b[0]-p[0])-f*(q[j]-a[j])/(q[0]-a[0])));
}
function surface(root,name,sample,mat,n=96,m=64){
 const pos=[],uv=[],ix=[];
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=i/n,v=j/m,k=j*(n+1)+i;
  pos.push(...sample(u,v).toArray());uv.push(u,v);
  if(j&&i)ix.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
 const o=new T.Mesh(g,mat);o.name=name;root.add(o);return o;
}
function line(root,name,fn,color,r=.0016,end=1){
 const path=new T.CatmullRomCurve3(Array.from({length:61},(_,i)=>fn(i/60*end)));
 const m=new T.Mesh(new T.TubeGeometry(path,84,r,6),new T.MeshStandardMaterial({color,roughness:.74}));m.name=name;root.add(m);
}
function bands(base,stops,seams=[]){
 return canvas(32,1536,(c,w,h)=>{
  c.fillStyle=base;c.fillRect(0,0,w,h);
  for(const [a,b,col] of stops){c.fillStyle=col;c.fillRect(0,h*(1-b),w,(b-a)*h+.5)}
  for(const v of seams)thread(c,0,(1-v)*h,w,(1-v)*h,2)
 });
}
function patch(root,name,map,sample,reduction=1){
 const mat=knit(map,1);mat.alphaTest=.36;mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-2;
 return surface(root,name,sample,mat,56/reduction,48/reduction);
}
// Work in the actual posed mesh coordinate system. Extend only the cut edge
// of the neck into the undershirt. The face, helmet and head scales stay fixed.
function collarFit(actor){
 const skin=actor.head.children.find(o=>o.material?.name==='Skin');
 actor.mesh.updateMatrixWorld(true);
 const local=actor.mesh.matrixWorld.clone().invert().multiply(skin.matrixWorld);
 const inv=local.clone().invert();
 const g=skin.geometry=skin.geometry.clone(),pos=g.attributes.position;
 const points=Array.from(new Set(g.index.array),i=>({i,v:V().fromBufferAttribute(pos,i).applyMatrix4(local)}));
 // Extend the existing cut of the body, without a separate cylinder.
 // Use the anatomical coordinates, not the skater's pitched world Y, to
 // distinguish the front neck edge from the underside of the chin.
 const ref=g.attributes.faceReferencePosition;
 const neck=points.filter(({i})=>ref.getY(i)<1.443&&ref.getZ(i)<.094);
 const bounds=new T.Box3().setFromPoints(neck.map(p=>p.v));
 const mid=bounds.getCenter(V());
 const rx=clampRange((bounds.max.x-bounds.min.x)*.5,.048,.06);
 const rz=clampRange((bounds.max.z-bounds.min.z)*.5,.046,.057);
 if(!neck.length||!Number.isFinite(mid.y))throw Error('Invalid neck fit');
 for(const {i,v} of points){
  const y=ref.getY(i),z=ref.getZ(i);
  if(y>1.471||z>.114)continue;
  const low=(1-smooth(y,1.435,1.471))*(1-smooth(z,.092,.114));
  if(!low)continue;
  const a=Math.atan2((v.x-mid.x)/rx,(v.z-mid.z)/rz);
  v.x=mix(v.x,mid.x+rx*.983*sin(a),low);
  v.z=mix(v.z,mid.z+rz*.912*cos(a)-.016,low);
  v.y-=.036*low;
  v.applyMatrix4(inv);pos.setXYZ(i,v.x,v.y,v.z);
 }
 pos.needsUpdate=true;g.computeBoundingSphere();
 const prior=g.attributes.normal.clone();g.computeVertexNormals();
 const n=g.attributes.normal;
 for(const {i} of points){
  const w=smooth(ref.getY(i),1.443,1.468);
  const d=V().fromBufferAttribute(n,i).lerp(V().fromBufferAttribute(prior,i),w).normalize();
  n.setXYZ(i,d.x,d.y,d.z);
 }
 // The UV break runs up the side of the neck. Rejoin the shading across
 // coincident vertices without touching either set of texture coordinates.
 const shared=new Map();
 for(const {i} of points){
  if(ref.getY(i)>1.48||ref.getZ(i)>.096)continue;
  const key=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(x=>Math.round(x*2000)).join(',');
  if(!shared.has(key))shared.set(key,[]);
  shared.get(key).push(i);
 }
 for(const indices of shared.values()){
  if(indices.length===1)continue;
  const normal=V();
  for(const i of indices)normal.add(V().fromBufferAttribute(n,i));
  if(normal.lengthSq()<.001)continue;
  normal.normalize();
  for(const i of indices)n.setXYZ(i,normal.x,normal.y,normal.z);
 }
 n.needsUpdate=true;
 return {x:mid.x,z:mid.z-.005,y:bounds.min.y-.007,rx,rz};
}

const {red,black,white,deep,gold}=colors;
let maps;
function weave(){
 const n=256, pixels=n*n, height=new Float32Array(pixels),normal=new Uint8Array(4*pixels),orm=normal.slice();
 const at=(i,j)=>height[(i+n)%n+((j+n)%n)*n];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=x+y*n,u=TAU*x/8,v=TAU*y/8;
  height[i]=.27*cos(v)+.24*cos(u+1.35*sin(v))+.16*cos(2*u-v)-.86*Math.pow(max(0,cos(u*.5)*cos(v*.5)),8);
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const idx=x+y*n,b=at(x,y);
  const vec=V(at(x-1,y)-at(x+1,y),at(x,y-1)-at(x,y+1),1.48).normalize();
  normal.set([128+vec.x*126,128+vec.y*126,128+vec.z*126,255],4*idx);
  orm.set([min(255,234+46*b),210+25*b,0,255],4*idx);
 }
 return [normal,orm].map(ar=>{
  const tex=new T.DataTexture(ar,n,n);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(23,19);
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;return tex;
 });
}
function knit(map,kind=0){
 const m=new T.MeshStandardMaterial({color:typeof map==='string'?map:0xffffff,map:typeof map==='string'?null:map,roughness:kind===1?.67:.88,metalness:.01,side:T.DoubleSide});
 if(kind===2){
  const [n,orm]=maps??=weave();m.normalMap=n;m.normalScale.set(.62,.62);m.roughnessMap=orm;m.aoMap=orm;m.aoMapIntensity=.86;
  m.name='Match knit';m.roughness=1;
 }
 return m;
}
function atlas(eagle,p,can){
 const ink=can?black:white,border=can?red:deep;
 const cap=label(p.captainLetter||'C',ink,border,gold).image,digit=label(String(p.number),ink,border,ink).image;
 const ru=label(can?'CANADA':'РОССИЯ',can?red:ink,border,null,true).image,name=label((p.lastName||p.name).toUpperCase(),ink,border,null,true).image;
 const size=p.ir40===8471214||p.ir40===8478402?2048:768;
 const width=String(p.number).length===1?510:923;
 return canvas(size,size,c=>{
  const w=4096,h=4096;
  c.scale(size/w,size/h);
  const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
  const badge=(img,x,y,width,height)=>{
   c.save();c.shadowColor='#16071898';c.shadowBlur=7;c.shadowOffsetY=5;
   c.drawImage(img,x-width/2,y-height/2,width,height);c.restore();
  };
  const yoke=i=>{
   const a=(i/w-.5)*TAU;
   return 2048*(.112+.03*sin(a)**2-.032*max(0,cos(a))**3);
  };
  rect(0,0,w,h,can?white:red);
  if(can){
   // The first UV edge of each sleeve starts at torso t=.85 (y=313
   // in the atlas). Keep the yoke inside that boundary. Give the front
   // a shallower cut and use this very same curve for the piping.
   c.fillStyle=black;c.beginPath();c.moveTo(0,0);c.lineTo(w,0);
   for(let i=w;i>=0;i-=8)c.lineTo(i,yoke(i));
   c.closePath();c.fill();
   for(const [y,col] of [[1770,red],[1860,black],[1950,red],[3200,red],[3330,black],[3460,red]])rect(0,y,w,77,col);
  }
  rect(0,0,w,120,can?black:"#c4091d");
  // The piping follows the garment UVs, including the relaxed shoulder
  // vertices. A separate tube cut through this seam when the chest flexed.
  rect(0,116,w,6,can?'#0e111a':'#9c091d');
  for(let x=0;x<w;x+=14)rect(x,111,9,2,can?'#343744':'#e72b3d');
  // The centre of the front is U=.50, the back print wraps the UV cut.
  for(let i=0;i<w;i++){
   const a=(i/w-.5)*TAU,d=abs(sin(a)),f=cos(a),k=can?Math.round(yoke(i)):Math.round(2048*(.207+.083*d*d-.018*Math.pow(max(f,0),3)));
   rect(i,k,1,3,'#b10b20');
   if(i%10<6)rect(i,k-6,1,2,'#ed3944');
  }
  for(const t of [.017,.026])thread(c,0,2048*(1-t),4096,2048*(1-t),2.5);
  for(const x of [997,1024,1051,3045,3072,3099])thread(c,x,650,x,2048,3);
  for(const x of [0,4096]){
   rect(x-509,501,1018,243,can?'#e7e9ee':'#c80d21');thread(c,x-509,507,x+509,507,3);thread(c,x-509,737,x+509,737,3);
   badge(name,x,624,957,186);badge(digit,x,1199,width,990);
  }
  badge(eagle,2048,971,692,748);
  badge(ru,2048,1450,705,175);
  if(p.ir40===8471214||p.captainLetter||p.captain)badge(cap,2429,628,142,205);
  // Sleeve panels run from shoulder to cuff. Keep the armpits red.
  for(let side=0;side<2;side++){
   const start=side*2048;
   for(let i=0;i<2048;i++){
    const q=TAU*i/2048-pi/4,b=smooth(sin(q),.305,.89)**.48;
    const k=2048+Math.round((.193+.071*sin(q))*2048*b);
    if(b>.035){rect(start+i,k,1,3,'#b10b20');if(i%10<6)rect(start+i,k-6,1,2,'#ed3944')}
   }
   for(const t of [.90,.91])thread(c,start,2048*(1+t),start+2048,2048*(1+t),2.5);
   c.save();c.translate(start+673,2048);if(side===0)c.scale(-1,1);
   badge(eagle,0,335,244,287);badge(digit,-12,756,width*.48,428);c.restore();
  }
 });
}
const I=()=>new T.Matrix4();
const tube=(f,u,u2,r,q)=>f.clone().addScaledVector(u,r*cos(q)).addScaledVector(u2,r*sin(q));
function frameFor(wrist,side,shoulder,ax,front,up,step=1){
 const elbow=wrist.elbow.clone();
 const end=wrist.center.clone().addScaledVector(wrist.axis,.006);
 const out=elbow.clone().sub(shoulder),len=out.length(),d2=end.distanceTo(elbow);
 const p1=shoulder.clone().addScaledVector(ax,.06).addScaledVector(up,.011);
 const guide=elbow.clone().addScaledVector(out,-.24);
 const fore=elbow.clone().lerp(end,.39);
 const c1=new T.CubicBezierCurve3(shoulder,p1,guide,elbow.clone().lerp(guide,.29).lerp(fore,.18));
 const c2=new T.CubicBezierCurve3(c1.v3,elbow.clone().lerp(fore,.53),end.clone().addScaledVector(wrist.axis,d2*.42),end);
 const path=t=>t<.52?c1.getPoint(clamp(t/.52)):c2.getPoint(clamp((t-.52)/.48));
 const frames=[];let f=front.clone();
 // In a tight windup a single pair of elbow guides can turn more than
 // 90 degrees. Spread that rotation across the elbow pad so blending
 // adjacent guides does not flatten the cloth. Keep the guide centres.
 const tangent=t=>path(t+.14).sub(path(t-.14)).normalize();
 const flex=step===8?smooth(-tangent(.5).dot(tangent(56/96)),-.34,-.05):0;
 const a=flex?tangent(40/96):null;
 const arc=flex?new T.Quaternion().setFromUnitVectors(a,tangent(64/96)):null;
 for(let i=0;i<=96;i+=step){
  const t=i/96,h=.14-.11*smooth(t,.63,1);
  const dir=path(t+h).sub(path(t-h)).normalize();
  if(i<22)dir.lerp(ax,.92*(1-smooth(t,0,.22))).normalize();
  if(i>82)dir.lerp(wrist.axis.clone().negate(),smooth(t,.85,1)).normalize();
  if(flex&&(i===48||i===56)){
   const q=new T.Quaternion().slerp(arc,(i-40)/24);
   dir.lerp(a.clone().applyQuaternion(q),flex).normalize();
  }
  f=f.clone().addScaledVector(dir,-f.dot(dir)).normalize();
  const u=f.clone().cross(dir).multiplyScalar(side).normalize();
  frames[i]={o:path(t),dir,f,u};
 }
 return frames;
}
function jersey(root,mat,body,arm,L,under=false){
 const n=128/L,m=80/L,J=28/L,R=4*J,K=96/L;
 const positions=[],coords=[],indices=[],stitches=[],smoothSet=new Set();
 function point(v,u,t){positions.push(v);coords.push(u,t);return positions.length-1}
 function quad(a,b,c,d,flip=false){if(flip)indices.push(a,d,c,a,c,b);else indices.push(a,b,c,a,c,d)}
 const grid=Array.from({length:m+1},(_,j)=>Array.from({length:n+1},(_,i)=>{
  const t=j/m;
  return point(body((i/n-.5)*TAU,t),i/n,.502+.496*t);
 }));
 for(let j=0;j<=m;j++)stitches.push([grid[j][0],grid[j][n]]);
 const low=40/L,high=low+J;
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){
  const sideDist=abs(abs(i+.5-n*.5)-n/4-(J%2)*.5);
  if(j>=low&&j<high&&sideDist<J/2)continue;
  quad(grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]);
  if(j>=low-4&&j<=high+4&&sideDist<J/2+5)smoothSet.add(grid[j][i]);
 }
 for(const s of [-1,1]){
  const a=n/2+s*Math.round(n/4-J/2);
  const boundary=[];
  for(let i=0;i<J;i++)boundary.push(grid[low+i][a]);
  for(let i=0;i<J;i++)boundary.push(grid[high][a+s*i]);
  for(let i=0;i<J;i++)boundary.push(grid[high-i][a+s*J]);
  for(let i=0;i<J;i++)boundary.push(grid[low][a+s*(J-i)]);
  const frames=arm[s];
  let last;
  for(let k=0;k<=K;k++){
   const t=k/K,row=[],{o,f,u}=frames[k*L];
   const r=interp([[0,.115],[.148,.105],[.297,.092],[.456,.088],[.553,.09],[.642,.083],[.81,.078],[.931,.071],[1,.059]],t)[1];
   for(let i=0;i<=R;i++){
    const q=i/R*TAU-pi/4;
    const b=boundary[i%R];
    const outer=sin(q),crease=gauss(t-.53,.19)*(1-.65*outer);
    const drape=(.0043*sin(61*t+3*sin(q+.6)+s)+.0026*sin(102*t+7*q))*(crease+.59*gauss(t-.84,.112))+.0033*sin(8*q+11*t)*sin(t*pi);
    const v=tube(o,f,u,under?r*(.67+.1*smooth(t,.7,1)):r+drape,q);
    if(t<.305){
     // Keep an underarm gusset instead of stretching the whole armhole to
     // the elbow. The top of the sleeve rolls over the shoulder pad.
     const start=positions[b],axilla=smooth(-outer,.18,.93);
     const seam=start.clone().addScaledVector(o.clone().sub(frames[0].o),.78-.44*axilla);
     seam.y+=.017*axilla*sin(pi*t/.305);
     v.lerp(seam,1-smooth(t,0,.305));
    }
    const j=point(v,(s>0?.501:.001)+i/R*.498,.498-.496*t);row.push(j);
    if(!k)stitches.push([b,j]);
    if(t<.25||abs(t-.525)<.115)smoothSet.add(j);
    if(k&&i)quad(last[i-1],last[i],j,row[i-1],s>0);
   }
   stitches.push([row[0],row[R]]);last=row;
  }
 }
 // Weld across UV cuts for relaxation and normal calculation.
 const ids=positions.map((_,i)=>i);
 for(const [a,b] of stitches)ids[b]=ids[a];
 const adj=new Map();
 for(const i of smoothSet)adj.set(ids[i],new Set());
 for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){
  const a=ids[indices[i+k]],b=ids[indices[i+(k+1)%3]];
  adj.get(a)?.add(b);adj.get(b)?.add(a);
 }
 for(let round=0;round<(L===1?12:4);round++){
  const temp=[];
  for(const [id,nb] of adj){
   if(!nb.size)continue;
   const v=V();for(const j of nb)v.add(positions[j]);
   temp.push([id,v.multiplyScalar(1/nb.size)]);
  }
  for(const [i,v] of temp)positions[i].lerp(v,.61);
 }
 const g=new T.BufferGeometry();
 const pos=new Float32Array(positions.length*3);
 ids.forEach((i,k)=>positions[i].toArray(pos,k*3));
 g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(coords,2));g.setIndex(indices);g.computeVertexNormals();
 const attr=g.getAttribute('normal');
 for(const [a,b] of stitches){
  const u=V().fromBufferAttribute(attr,a).add(V().fromBufferAttribute(attr,b)).normalize();
  attr.setXYZ(a,u.x,u.y,u.z);attr.setXYZ(b,u.x,u.y,u.z);
 }
 const mesh=new T.Mesh(g,mat);mesh.name='Match jersey';root.add(mesh);
 return mesh;
}

// R47 stores separate skin matrices for the torso and head. Reconstruct the
// cervical joint by anchoring the centre of the *skin rim* to the shoulder
// girdle. Preserve the clip rotation about that joint, including head turns.
export function spineSocket(actor,fit){
 const chest=actor.bones[2],head=actor.bones[3],chestBind=chest.matrix.clone().invert();
 const old=V(fit.x,fit.y,fit.z);
 const neckLocal=old.clone().applyMatrix4(head.matrix.clone().invert());
 const acromion=V(actor.profile.hand==='R'?-.017:.017,1.286,.163);
 const anchor=acromion.clone().add(V(0,.101,.058));
 // The head, helmet and visor all share the same rigid transform. Keep
 // the contact ring fixed when changing the scale of the entire group.
 const scale=actor.mesh.scale,unit=actor.profile.key==='Ovechkin'?1.046:clampRange(scale.y*1.026,.982,1.045);
 actor.spineFitScale=unit;
 fit.rx*=unit/scale.x;fit.rz*=unit/scale.z;
 const correction=I().makeScale(unit/scale.x,unit/scale.y,unit/scale.z);
 const rot=new T.Quaternion(),aligned=I();
 const inChest=anchor.clone().applyMatrix4(chestBind);
 function align(){
  const target=inChest.clone().applyMatrix4(chest.matrix);
  // Remove shear from linearly mixed captures and cancel the anisotropic
  // body sizing in world space. Eyes, ears, beard, chin strap and visor
  // all follow the same rigid rotation around the base of the skull.
  rot.setFromRotationMatrix(aligned.extractRotation(head.matrix)).normalize();
  head.matrix.multiplyMatrices(correction,aligned.makeRotationFromQuaternion(rot));
  head.matrix.setPosition(target.sub(neckLocal.clone().applyMatrix4(head.matrix)));
  head.matrixWorldNeedsUpdate=true;
 }
 align();actor.mesh.updateMatrixWorld(true);actor.mesh.skeleton.update();
 actor.reference[3]=head.matrix.clone().invert();
 const arms={};
 function solveArm(side,elbow,wrist,b=.262,shaft){
  const shift=I().multiplyMatrices(chest.matrix,chestBind);
  const shoulder=acromion.clone().add(V(.203*side,.008*side,.003)).applyMatrix4(shift);
  const dir=wrist.clone().sub(shoulder);
  const d=max(.0001,dir.length());dir.multiplyScalar(1/d);
  // Project the recorded pole onto the elbow plane and solve two bone
  // lengths. The hand stays at the stick, even at full extension.
  const a=.314,reach=min(a+b-.002,max(a-b+.002,d));
  const x=(a*a-b*b+reach*reach)/(2*reach);
  const bias=V(side*.64,-.78,-.52).normalize().transformDirection(shift);
  // A fast cross-body capture can put the recorded elbow above or
  // behind the pad. Keep it as a cue, not the entire bending plane.
  const draw=smooth(actor.drawGrip56||0,.08,.78);
  const recorded=elbow.clone().sub(shoulder);
  const pole=recorded.clone().clampLength(0,.26).addScaledVector(bias,.36);
  // A centre already has an elbow pole captured for the low sweep.
  if(draw)pole.lerp(recorded.addScaledVector(bias,.30),draw);
  pole.addScaledVector(dir,-pole.dot(dir));
  const top=side===(actor.profile.hand==='R'?1:-1);
  if(actor.shoulderLift57>0||top){
   // Transport a natural bent-elbow plane with the grip direction. Its
   // pole stays perpendicular to the reach even when the hand crosses
   // directly underneath the pad.
   const rest=V(0,-.86,.51).normalize();
   const carry=V(side*.55,-.51*.84,-.86*.84).normalize()
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(rest,dir));
   pole.lerp(carry,(1-draw)*(top?Math.max(.48,actor.shoulderLift57||0):actor.shoulderLift57));
   if(shaft&&top){
    // For a folded upper arm, the raw pole can pass through the
    // shaft radius. Bias the bend towards the handed tangent before
    // applying the existing forearm projection limit below.
    const normal=V().crossVectors(dir,shaft).multiplyScalar(-side);
    const span=normal.length();
    if(span>1e-6){
     normal.divideScalar(span);
     const turn=pole.dot(normal),w=(1-draw)*smooth(-dir.dot(shaft),.45,.72)*smooth(span,.05,.25);
     pole.addScaledVector(normal,w*(Math.hypot(turn,.12)-turn));
    }
   }
   if(shaft&&!top){
    // On a lifted stick the lower hand must keep the same underhand
    // grip. Resolve the choice of the two tangent directions before
    // enforcing cuff clearance, including at a parallel forearm.
    const normal=V().crossVectors(dir,shaft).multiplyScalar(side);
    const span=normal.length();
    if(span>1e-6){
     normal.divideScalar(span);
     const turn=pole.dot(normal),w=actor.shoulderLift57*smooth(span,.05,.25);
     pole.addScaledVector(normal,w*(Math.hypot(turn,.18)-turn));
    }
   }
  }
  if(pole.lengthSq()<1e-7)pole.crossVectors(dir,V(0,0,1));
  pole.normalize();
  const flex=Math.sqrt(max(0,a*a-x*x));
  elbow.copy(shoulder).addScaledVector(dir,x*d/reach).addScaledVector(pole,flex);
  if(shaft&&flex>.0001){
   const delta=elbow.clone().sub(wrist).dot(shaft);
   // Along the lower arm the shaft projection can change sign in one tick.
   // Fade the cuff correction into its existing high-reach allowance before
   // the radial component becomes singular. Do not move either palm.
   const alignment=shaft.dot(dir);
   // A folded lower arm sweeps a large arc for even a tiny change of
   // tangent. Introduce the same allowance sooner on this arc only.
   const folded=top?0:smooth(-alignment,.88,.95)*smooth(flex,.12,.19);
   const axial=top?0:Math.max(smooth(Math.abs(alignment),.953,.989),folded);
   const cap=.288+.068*Math.max(actor.shoulderLift57||0,axial);
   // Near the shaft axis the tangent has two solutions, 180 degrees
   // apart. Relax towards the measured cuff limit on the way out of
   // a backhand so the anatomical pole can carry through the crossing.
   const hard=actor.backhandFollow?mix(cap,.375,smooth(Math.abs(alignment),.75,.95)):cap;
   // Blend the positive projection into the cap with matching end slopes.
   // Both the grip and the existing maximum cuff projection are preserved.
   const margin=.016*folded;
   const limit=margin>0&&Math.abs(delta-hard)<margin
    ?delta-(delta-hard+margin)**2/(4*margin):hard;
   if(Math.abs(delta)>limit){
    // Roll the elbow around the shoulder-to-grip chord to prevent
    // a parallel forearm folding the glove back along the stick.
    const t=shaft.dot(dir);
    const radial=shaft.clone().addScaledVector(dir,-t);
    const radius=radial.length();
    if(radius>1e-6){
     radial.divideScalar(radius);
     const dot=pole.dot(radial),goal=clampRange(dot+(Math.sign(delta)*limit-delta)/(radius*flex),-1,1);
     const tangent=pole.clone().addScaledVector(radial,-dot);
     if(tangent.lengthSq()<1e-9)tangent.crossVectors(dir,radial);
     pole.copy(radial).multiplyScalar(goal).addScaledVector(tangent.normalize(),Math.sqrt(Math.max(0,1-goal*goal)));
     elbow.copy(shoulder).addScaledVector(dir,x*d/reach).addScaledVector(pole,flex);
    }
   }
  }
  arms[side]={shoulder,elbow,wrist};
 }
 actor.spineFit={align,old,anchor,acromion,neckLocal,inChest,solveArm,arms};
 Object.assign(fit,{x:anchor.x,y:anchor.y,z:anchor.z});
}
const kitMaps=new Map();
let insignia;
function assets(){
 return insignia??=Promise.all([image('./assets/russia-kit/eagle-gold.png'),image('./assets/canada-kit/hockey-canada.svg'),
  new FontFace('RivalVarsity','url(./assets/canada-kit/Graduate-Regular.ttf)').load().then(f=>document.fonts.add(f)),
  new FontFace('RivalCond','url(./assets/roboto-condensed-bold.ttf)').load().then(f=>document.fonts.add(f))]);
}
export async function fitKit(actor,sockets,p){
 const can=p.team==='CAN',hand=actor.profile.hand==='R'?1:-1;
 const eagle=(await assets())[can?1:0];
 const obj=actor.mesh,g=obj.geometry,idx=g.index.array,out=[];
 // The fitted head, helmet and neck replace all old head triangles.
 // Only skates, stick and the captured gloves remain on this mesh.
 const [eyeStart]=headFits[p.ir40].ice.ranges;
 const joints=g.attributes.skinIndex,points=g.attributes.position;
 const keep=i=>{
  const j=joints.getX(i);
  if(j===15||j===16)return points.getY(i)<.256;
  return j===10||j===18||((j===8||j===9)&&i>eyeStart);
 };
 for(let i=0;i<idx.length;i+=3)if(keep(idx[i])&&keep(idx[i+1])&&keep(idx[i+2]))out.push(idx[i],idx[i+1],idx[i+2]);
 g.setIndex(out);
 const root=new T.Group();root.name=p.team+' • '+p.number+' / Форма';obj.add(root);
 const fit=collarFit(actor);
 spineSocket(actor,fit);sockets.update();
 const cx=fit.x;
 const edge=can?black:deep;
 const orig=actor.bones.map(b=>b.matrix.clone().invert());
 if(!kitMaps.has(p.team))kitMaps.set(p.team,{
  stamp:canvas(512,512,(c,w,h)=>c.drawImage(eagle,0,0,w,h)),
  monogram:label('IR',white,null,null,true),trousers:{},
  sockMap:bands(can?white:'#d0152b',can?[[.39,.45,red],[.46,.54,black],[.55,.61,red]]:[],[.103,.112])
 });
 const {stamp,monogram,trousers,sockMap}=kitMaps.get(p.team),atlasMap=atlas(eagle,p,can);
 const rows=[
 [0,0,.828,-.032,.24,.181],[.082,-.003,.887,-.027,.232,.178],[.165,-.005,.95,-.013,.22,.169],
 [.25,-.01,1.014,.019,.212,.165],[.43,-.018,1.113,.079,.219,.171],[.59,-.026,1.21,.136,.229,.171],
 [.74,-.031,1.286,.17,.235,.161],[.81,-.032,1.329,.18,.234,.15],
 [.858,-.032,1.356,.189,.219,.143],[.904,-.032,1.377,.2,.179,.125],
 [.957,cx,1.384,.21,.123,.098],[1,cx,fit.y+.012,fit.z-.004,.082,.082]];
 let armsAt;
 function update(lod=1){
 root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});
 root.clear();
 const delta=actor.bones.map((b,i)=>I().multiplyMatrices(b.matrix,orig[i]));
 const place=(v,b)=>v.clone().applyMatrix4(delta[b]);
 const bend=(v,a,b,t)=>place(v,a).lerp(place(v,b),t);
 const rim=(a,t=0)=>place(V(cx+(fit.rx+.008-.025*t)*sin(a),fit.y+.019-.012*cos(a)-.015*t,fit.z-.002+(fit.rz+.012-.032*t)*cos(a)),3);
 const sternum=[[.59,.313],[.72,.338],[.805,.336],[.863,.319],[.92,.301],[.965,.28],[1,fit.z+.082]];
 const body=(a,t,push=0)=>{
  const [,rawX,y,z,rx,rz]=interp(rows,t),f=cos(a),l=sin(a);
  const x=mix(0,cx,smooth(t,.08,.72));
  const side=abs(l),front=max(0,f),neck=smooth(t,.815,1),waist=gauss(t-.23,.163);
  const creases=(.0041*sin(11*a+6*t)+.0028*sin(18*a-6*t))*(1-.84*neck);
  const drape=(.005*sin(53*t+5*l+2.8*sin(4*a))+.0028*sin(101*t+7*l))*waist;
  const r=push+(creases+drape+.0032*sin(12*a+18*t)*side)*(.19+.81*smooth(t,.08,.213))*(1-.72*front*gauss(t-.53,.22));
  const drop=(.026*exp(-abs(a)/.38)+.015*front)*smooth(t,.695,1);
  const tilt=l*t*(.008+.002*gauss(t-.83,.13))*(1-neck)+.006*l*l*gauss(t-.849,.103)-.006*neck*side*side;
  const fill=t>.59?(interp(sternum,t)[1]-z-rz)*smooth(t,.59,.73)*front**2:0;
  // Ease over the padded corners, tapering back to the waist above the
  // hem. The short centre-front arc clears a lifted thigh during a stride.
  const hem=1-smooth(t,0,.16),hip=4*l*l*f*f;
  const v=V(
   x+(rx+r+hem*(.007+.010*hip))*l,
   y-drop+tilt+.009*sin(4*a+.6)*(1-t)*(1-.65*hem)-.008*f*(1-neck)+hem*(.005*front+.045*front**5),
   z+(rz+r+hem*(.007+.015*hip+.008*front))*f+.012*l*(1-neck)*(1-hem)+fill
  );
  return bend(v,1,2,smooth(t,.035,.50));
 };
 armsAt=(chestDelta,step=1)=>{
 const arm={};
 for(const s of [-1,1]){
  const sh=V(cx+s*.207,1.273+s*.007,.155).applyMatrix4(chestDelta),axis=V(s,-.16,.0).transformDirection(chestDelta);
  const front=V(0,-.208,1).transformDirection(chestDelta);
  const up=front.clone().cross(axis).multiplyScalar(s);
  arm[s]=frameFor(s===hand?sockets.upper:sockets.lower,s,sh,axis,front,up,step);
 }
 return arm;
 };
 const arm=armsAt(delta[2]);
 const mat=knit(atlasMap,2);
  jersey(root,mat,body,arm,lod);


  line(root,'Низ',u=>body((u-.5)*TAU,.006,.0012),edge,.0021);
 surface(root,'Защита шеи',(u,v)=>{
  const a=TAU*(u-.5);return body(a,1).lerp(rim(a),v).add(V(.002*sin(a),0,.002*cos(a)).multiplyScalar(sin(pi*v)));
 },knit(can?black:'#a40a1a'),128/lod,10);
 surface(root,'Подкладка',(u,v)=>rim(u*TAU,v),knit(can?black:'#720614'),128/lod,6);
 line(root,'Шов защиты',u=>rim(u*TAU),edge,.00165);
 // Shape the seat around the pelvis, then release each padded leg below the
 // crotch. The centre seams share the same hip transform, even in a stride.
 const pantRings=[
  [0,   .193,.604,.173,.114,.132,.024],
  [.14, .184,.649,.153,.117,.140,.029],
  [.31, .166,.697,.111,.122,.152,.033],
  [.48, .144,.745,.056,.127,.166,.026],
  [.66, .114,.793,-.005,.134,.159,.011],
  [.81, .102,.838,-.028,.128,.147,.003],
  [1,   .094,.907,-.040,.113,.129,0]
 ];
 // Ring centres enter the skate below its laces. The ankle belongs to the boot,
 // the calf to the shin and the rounded top of the knee to the thigh.
 const shinRings=[
  [0,   .180,.077,.001,.036,.040],
  [.10, .178,.133,.001,.040,.046],
  [.19, .182,.181,.019,.054,.067],
  [.29, .190,.237,.050,.063,.078],
  [.49, .198,.348,.095,.076,.094],
  [.61, .203,.413,.131,.082,.099],
  [.74, .206,.487,.172,.083,.098],
  [.84, .208,.548,.193,.089,.104],
  [.91, .205,.596,.187,.090,.098],
  [1,   .193,.683,.133,.086,.090]
 ];
 for(const sign of [-1,1]){
  const thigh=sign===hand?11:12,shin=thigh+2,foot=thigh+4;
  function leg(a,t,d=0){
   const [,x,y,z,rx,rz,lift]=interp(pantRings,t),l=sin(a),f=cos(a),outside=l*sign;
   const seat=smooth(t,.26,.66),inside=smooth(-outside,.14,.94);
   const seam=seat*inside;
   const folds=.0022*sin(7*a+4*t)+.0014*sin(13*a-4*t)
     +(.0042*gauss(t-.45+.065*l,.055)-.0028*gauss(t-.51+.065*l,.028))*f*f
     +.0026*gauss(t-.14-.033*l,.045)*sin(4*a+.4);
   const flare=folds*(1-seam)+d;
   const half=x+(rx+flare)*outside;
   const xs=mix(half,max(-.001,half),seat);
   // Flatten each inseam against the opposite half, broaden the seat and
   // let the fabric hang lower behind the thigh than above the kneecap.
   // A continuous padded seat: increase rear depth over the upper thigh,
   // then bring the two halves together under the same pelvis weights.
   const back=smooth(-f,0,.84),glute=gauss(t-.621,.245);
   const zs=z+(rz+flare)*f*(1-.21*seat*outside)-back*glute*(.029+.013*inside);
   const ys=y+lift*f*(1-.64*seam)+.002*sin(5*a)*(1-seat);
   return bend(V(sign*xs,ys,zs),thigh,1,pelvisWeight(t,-outside));
  }
  const trouser=trousers[sign]??=canvas(768,512,(c,w,h)=>{
   c.fillStyle=can?black:'#c70d21';c.fillRect(0,0,w,h);
   const x=w*(sign<0?.25:.75);
   for(let i of [-36,36])thread(c,x+i,0,x+i,h,2);
   thread(c,0,488,w,488);thread(c,0,495,w,495);
  });
  surface(root,'Shorts '+sign,(u,v)=>leg(TAU*(u-.5),v),knit(trouser),72/lod,Math.ceil(54/lod));
  if(sign===-1)patch(root,'Thigh patch',stamp,(u,v)=>leg(-.08+.53*(u-.5),.244+.215*(v-.5),.003),lod);
  else patch(root,'Thigh monogram',monogram,(u,v)=>leg(.16+.48*(u-.5),.213+.117*(v-.5),.003),lod);
  line(root,'Binding',u=>leg(TAU*(u-.5),.007,.0009),edge,.0026);
  line(root,'Leg detail',u=>leg(sign*1.31,u,.001),'#b00919',.0019);
  const calf=(a,t)=>{
   const [,x,y,z,rx,rz]=interp(shinRings,t),l=sin(a),f=cos(a);
   // Individual diagonal folds gather at the boot and in the knee crease.
   // Keep the padded centre of the shin taut.
   const u=t+.027*l*sign+.01*sin(2*a);
   const r=.0013*sin(6*a+t*3)+.0011*sin(9*a-5*t)
      +.0041*gauss(u-.248,.027)-.0021*gauss(u-.285,.018)
      +.0032*gauss(t-.329-.039*l*sign,.024)
      +(.0034*gauss(u-.76,.033)-.0024*gauss(u-.806,.024))*(.75-.52*f);
   const v=V(x*sign+l*(rx+r),y+.007*f,z+f*(rz+r));
   return t<.46?bend(v,foot,shin,smooth(t,.078,.44)):bend(v,shin,thigh,smooth(t,.758,.96));
  };
  surface(root,'Sock '+sign,(u,v)=>calf(TAU*(u-.5),v),knit(sockMap),Math.ceil(58/lod),Math.ceil(90/lod));
 }

 return root;
 }
 return {update,root,arms:()=>armsAt(I().multiplyMatrices(actor.bones[2].matrix,orig[2]),8),neckBase:V(cx,fit.y,fit.z),atlasMap};
}
