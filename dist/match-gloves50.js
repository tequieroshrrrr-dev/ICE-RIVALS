// Shared R55 glove and wrist rig for both shooting sides. Distances in millimetres inside the generators, metres on the rig.
import {replaceShaft} from './shaft55.js';
import {gripSections,gripLining} from './grip-contact57.js';
import {gripSeat74} from './grip-seat74.js';
import * as T from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
const V=(...p)=>new T.Vector3(...p), M=(x,y,z)=>new T.Matrix4().makeBasis(x,y,z);
const {PI,sin,cos,sqrt,pow,abs}=Math,TAU=2*PI;
const lerp=T.MathUtils.lerp,sat=x=>Math.max(0,Math.min(1,x));
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const stock=new WeakMap();
function grain(){
 const n=256,rough=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4),height=new Float32Array(n*n);
 let seed=417;
 const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const at=(i,j)=>height[((i+n)%n)+n*((j+n)%n)];
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=TAU*i/n,y=TAU*j/n;
  height[j*n+i]=.36*noise()+.24*cos(39*x+1.6*sin(y*20)+sin(7*x+17*y))+.18*sin(55*y+1.2*cos(41*x+3*y))+.1*sin(90*x+42*y);
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const d=4*(i+n*j),v=226+22*at(i,j);
  rough.set([v,v,v,255],d);
  const p=V(at(i-1,j)-at(i+1,j),at(i,j-1)-at(i,j+1),2.7).normalize();
  normal.set([128+127*p.x,128+127*p.y,128+127*p.z,255],d);
 }
 function map(bytes){
  const t=new T.DataTexture(bytes,n,n);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;t.needsUpdate=true;
  return t;
 }
 return {normalMap:map(normal),map:map(rough)};
}
function transfer(number){
 const c=document.createElement('canvas');c.width=512;c.height=128;
 const ctx=c.getContext('2d');ctx.scale(2/3,2/3);ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.save();ctx.translate(295,99);ctx.transform(1.26,0,-.21,1,0,0);
 ctx.font='1000 182px Arial';
 ctx.lineWidth=11;ctx.strokeStyle='#772439';ctx.strokeText('CCM',0,3);
 ctx.lineWidth=5;ctx.strokeStyle='#f5f6fe';ctx.strokeText('CCM',0,0);
 ctx.fillStyle='white';ctx.fillText('CCM',0,0);ctx.restore();
 ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(621,17);ctx.lineTo(626,17);ctx.lineTo(587,174);ctx.lineTo(582,174);ctx.fill();
 ctx.font='italic 1000 119px Arial';ctx.fillText(String(number),690,105);
 ctx.globalCompositeOperation='source-atop';
 ctx.fillStyle='#505c731c';for(let i=-192;i<c.width;i+=5){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+168,192);ctx.lineTo(i+170,192);ctx.lineTo(i+2,0);ctx.fill()}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
 return new T.MeshStandardMaterial({name:'Cuff print '+number,map:t,alphaTest:.4,roughness:.46,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1.5,polygonOffsetUnits:-2});
}
function materials(can=false){
 const texture=grain();
 const coat=(name,color,roughness,strength=.56)=>new T.MeshStandardMaterial({name,color,roughness,metalness:0,side:T.DoubleSide,...texture,normalScale:new T.Vector2(strength,strength)});
 return {
  shell:coat('Leather',can?0x151823:0xc10b1d,.44),
  scarlet:coat('Knuckle guards',can?0x292c36:0xdd1227,.46),
  red:coat('8 • red clarino',0xd21833,.42),
  deep:coat('Edge',can?0x141521:0x8f1426,.55),
  foam:coat('Gussets',can?0x0d0d14:0x710a16,.83,1.1),
  suede:coat('Suede',can?0x30323a:0xa41624,.91,1.1),
  piping:coat('Binding',can?0x262932:0xed2636,.46,.18),
  thread:coat('Seams',can?0x484952:0xff4c51,.73,.12),
  logo:transfer(can?97:8)
 };
}
async function shoulderBadge(){
 const url='assets/russia-kit/eagle-gold.png';
 const tex=await new T.TextureLoader().loadAsync(typeof window!=='undefined'&&window.rivalAsset?window.rivalAsset(url):'./'+url);
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
 return new T.MeshStandardMaterial({name:'8 • glove crest',map:tex,roughness:.49,metalness:.12,alphaTest:.36,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
}
function shape(fn,n,m,flip=false){
 const p=[],ix=[],uv=[];
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const x=fn(i/n,j/m);p.push(x.x,x.y,x.z);uv.push(i/n,j/m);
  const k=p.length/3-1;
  if(i&&j){const a=k-n-2,b=k-n-1,c=k,d=k-1;
   if(flip)ix.push(a,d,c,a,c,b);else ix.push(a,b,c,a,c,d);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();g.userData.grid=[n,m];return g;
}
// Minimum draw count by keeping contiguous patches of the same leather together.
function atelier(coarse=false){
 const buckets=new Map();
 let digit=null;
 const tag=name=>{digit=name};
 
 const add=(g,m)=>{
  if(digit)g.userData.digit=digit;
  if(!buckets.has(m))buckets.set(m,[]);
  if(coarse&&g.userData.grid)reducePatch(g);
  buckets.get(m).push(g);
 };
 const route=(fn,r,m,n=18,sides=6)=>{
  if(coarse){if(r<6)return;n=Math.max(5,Math.ceil(n*.63));sides=9}
  const pts=Array.from({length:Math.max(3,Math.round(n*.5))},(_,i)=>fn(i/(Math.max(3,Math.round(n*.5))-1)));
  add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),n,r,sides,false),m);
 };
 const seam=(pts,r,m,n=18,sides=6)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),n,r,sides,false),m);
 const stitch=(fn,n,m,r=.48)=>{
  if(coarse)return;
  for(let k=0;k<n;k++){
   const a=k/n,b=(k+.69)/n;
   const s=fn(a),e=fn(b),dir=e.clone().sub(s);
   const q=new T.Quaternion().setFromUnitVectors(Y,dir.clone().normalize());
   add(new T.CylinderGeometry(r,r,s.distanceTo(e),5,1,true).applyQuaternion(q).translate(...s.lerp(e,.5).toArray()),m);
  }
 };
 const oval=(r,p,m,frame=null,cap=false)=>{
  const g=new T.SphereGeometry(1,coarse&&cap?7:coarse?10:22,coarse&&cap?5:coarse?8:14).scale(...r);
  if(frame)g.applyMatrix4(frame);
  g.translate(...p.toArray());
  // Compress the palm against the handle, keeping the entire pad on
  // one side of its tangent plane. A radial push alone would leave a
  // closed ellipsoid spanning the shaft through its centre.
  const n=V(0,p.y,p.z).normalize(),v=V(),pos=g.attributes.position;
  for(let i=0;i<pos.count;i++){
   v.fromBufferAttribute(pos,i);
   const gap=v.dot(n)-19.5;
   if(gap<0){v.addScaledVector(n,-gap);pos.setXYZ(i,v.x,v.y,v.z)}
  }
  add(g,m);
 };
 function finish(name){
  const group=new T.Group();group.name=name;
  for(const [m,pieces] of buckets){
   const g=mergeGeometries(pieces);g.scale(.001,.001,.001);
   digitRanges(g,pieces);
   const part=new T.Mesh(g,m);part.name=name+' / '+m.name;part.castShadow=part.receiveShadow=true;
   group.add(part);
  }
  return group;
 }
 return {add,tag,seam,route,stitch,oval,finish};
}
// Keep the index spans available for geometry checks without introducing
// material groups, extra meshes or per-frame work on the skaters.
function digitRanges(geometry,parts){
 let base=0;
 const spans=[];
 for(const g of parts){
  const name=g.userData.digit,count=g.index.count;
  if(name){
   const prev=spans.at(-1);
   if(prev?.name===name&&prev.end===base)prev.end+=count;
   else spans.push({name,start:base,end:base+count});
  }else for(const {name,start,end} of g.userData.digits76||[])
   spans.push({name,start:base+start,end:base+end});
  base+=count;
 }
 if(spans.length)geometry.userData.digits76=spans;
}
const soft=(v,a=.54)=>Math.sign(v)*pow(abs(v),a);
function roll(studio,mid,basis,span,width,thick,mat,welt,thread,edge=false){
 // Each roll narrows toward the wrist, with an inset double seam.
 const skin=(u,t,extra=0)=>{
  const theta=TAU*u;
  const radius=Math.max(.066,pow(Math.max(0,1-pow(abs(t*2-1),5)),.43));
  const x=width*.5*soft(cos(theta),.5)*radius*(1-.08*t),y=span*(t-.5);
  const z=thick*.5*soft(sin(theta),.49)*radius+.9*sin(PI*t)-.42*cos(30*t+.17*x)*pow(t,4)+extra;
  return V(x,y,z).applyMatrix4(basis).add(mid);
 };
 studio.add(shape((u,t)=>skin(u,t),20,17,true),mat);
 for(const side of [1,-1]){
  const k=side===1?.078:.422;
  const f=t=>skin(k,.092+.815*t,.4);
  studio.route(f,1.05,welt,14);
  studio.stitch(t=>skin(k+side*.039,.11+.77*t,.38),Math.ceil(span/5),thread);
 }
 if(edge)studio.route(u=>skin(.062+u*.376,.886,.2),1.42,edge,15);
}
function glove(upper,m,coarse=false){
 const st=atelier(coarse),hand=upper?-1:1,ox=upper?12:4;
 const {shell,scarlet,red,deep,foam,suede,piping,thread}=m;
 // The protective rolls stay rigid. Their suede beds are fitted separately
 // to the actual tape and shaft as the hand rotates.
 for(let k=0;k<4;k++){
  st.tag(['little','ring','middle','index'][k]);
  const x=hand*[-42,-16.2,12.7,42.2][k],w=[24,26.3,28,27][k];
  const shift=[-.21,-.04,.023,.085][k],splay=[-.11,-.065,.02,.135][k]*hand;
  const bend=(a,r,dx=0)=>V(x+dx+sin(a)*splay*17,r*cos(a),r*sin(a));
  st.route(t=>bend(shift+.31+4.13*t,32),w*.5,foam,30,12);
  st.route(t=>bend(3.31+shift+1.24*t,31.2),w*.465,suede,14,10);
  st.oval([w*.45,11.5,11.8],bend(4.48+shift,31.75),suede,null,true);
  const bands=[[.24,1.14,58.5],[1.16,2.21,60.5],[2.24,3.12,55.5],[3.14,3.78,49.5]];
  for(const [j,[lo,hi,outer]] of bands.entries()){
   const face=(u,t,d=0)=>{
    const q=TAU*u;
    const round=Math.max(.094,pow(Math.max(0,1-pow(abs(t*2-1),5.1)),.38));
    const dx=soft(cos(q),.54)*w*.5*round*(1-.028*j-.049*t);
    const a=lerp(lo,hi,t)+shift+.04*dx/15*hand;
    const peak=outer+[-4,.4,1,-1.5][k];
    const da=soft(sin(q),.53)*round;
    const compression=pow(abs(t*2-1),2)*(.37*cos(t*22+.235*dx)+.26*sin(t*31+dx*.4));
    const r=lerp(31,peak,.5+.5*da)+compression+d;
    return bend(a,r,dx);
   };
   st.add(shape(face,18,14),j===0?scarlet:shell);
   const edge=(u,t)=>face(.084+.332*u,t,.35);
   st.route(u=>edge(u,.863),.79,foam,12);
   st.stitch(u=>edge(u,.798),5,thread,.46);
   if(j===2||(j===0&&k!==0)){
    st.route(u=>face(.055+u*.39,.226,.61),1.97,j===2?red:deep,12);
    st.route(u=>face(.084+u*.332,.304,1.05),.63,j===2?piping:red,12);
   }
   if(k===0||k===3){
    const sign=hand*(k===0?-1:1);
    const u=sign===1?.051:.449;
    st.route(t=>face(u,.091+t*.82,.93),2.05,red,14);
    st.stitch(t=>face(u+.038*sign,.11+t*.77,.52),6,thread,.49);
   }
  }
 }
 st.tag(null);
 // Segmented thumb shell with a soft web between the palm and base.
 st.oval([60,40,32],V(0,48,2),foam);
 st.oval([57,33,17],V(-3,34,-23),suede);


 // Oppose the thumb over the index and middle fingertips. Keep the web
 // inside the saddle, then lift the last phalanx over the distal pads.
 const thumb=t=>{
  const x=upper?39+19*sin(3.91*t)-10*t:37+17*sin(4.08*t)-5*t;
  const y=upper?72-110*t:69-111*t;
  const back=upper?11+25*sin(t*2.79):15+29*sin(t*2.52)+6*t;
  const closure=T.MathUtils.smoothstep(t,.285,.61);
  const pad=upper?62.8:62.2;
  const tip=T.MathUtils.smoothstep(t,.78,1);
  return V(hand*x,y+2*tip,-lerp(back,pad-.007*(y+8)**2-5*tip,closure));
 };

 st.oval([22,22,28],V(hand*45,41,-2),suede);
 st.route(t=>V(hand*(46+3*sin(PI*t)),34+12*sin(PI*t),23-48*t),15.3,foam,18,12);
 st.tag('thumb');
 st.route(thumb,upper?17.4:17.6,foam,31,14);
 st.route(upper?t=>thumb(.62+.38*t):t=>thumb(.58+.42*t),upper?16.6:17.9,suede,15,12);
 st.oval([16.9,16.6,16.8],thumb(.967),suede,null,true);
 for(const [a,b,color] of [[.035,.512,shell],[.517,.959,scarlet]]){
  const from=thumb(a),to=thumb(b),dir=to.clone().sub(from).normalize();
  const across=dir.clone().cross(upper?V(hand,0,-1):V(.32*hand,-.28,-1)).normalize(),n=across.clone().cross(dir).normalize();
  roll(st,from.clone().lerp(to,.49).addScaledVector(n,upper?(a>.5?9:6):10),M(across,dir,n),from.distanceTo(to)+(upper?4:6),upper?35:36,upper?27:24,color,foam,thread,piping);
 }


 st.tag(null);
 // Layer the large backhand pads above the finger rolls.
 const toward=upper?V(.33,.884,-.307).normalize():V(.174,.958,-.205).normalize();
 const cross=toward.clone().cross(Z).normalize(),out=cross.clone().cross(toward).normalize();
 st.oval(upper?[61,62,46]:[58,62,36],toward.clone().multiplyScalar(69),upper?shell:suede,M(cross,toward,out));
 for(let j=-1;j<=1;j++){
  const y=V(upper?.408:.175,1,upper?-.245:-.094).normalize();
  const x0=y.clone().cross(Z).normalize().addScaledVector(Z,-.174*j).normalize();
  const n=x0.clone().cross(y).normalize(),x=y.clone().cross(n).normalize();
  const frame=M(x,y,n);
  const center=V(ox,53,upper?30:39).addScaledVector(x,j*38);
  roll(st,center,frame,upper?50:60,39,33,scarlet,foam,thread);
  const at=(v,t,f)=>V(v,t,f).applyMatrix4(frame).add(center);
  if(!j){
   // Small stitched team patch follows the raised centre of the middle roll.
   st.add(shape((u,v)=>{
    const x=(u-.5)*26,y=(v-.5)*24;
    const z=18.29-1.45*pow(abs(x/13),3.8)-.66*pow(abs(y/12),4);
    return at(x,y,z);
   },16,12),m.badge);
   st.route(t=>at(26*t-13,16,14+2.6*sin(t*PI)),1.74,red,15);
  }else{
   st.route(t=>at(31*t-15.5,9-5*sin(t*PI),13+3.8*sin(t*PI)),4.2,red,20);
   st.route(t=>at(30*t-15,3-5*sin(t*PI),14.8+3.6*sin(t*PI)),1.17,piping,17);
  }
 }
 const group=st.finish(upper?'OV8 / top glove':'OV8 / lower glove');
 // The bore is along local X. Size the inner leather for the carbon
 // section, handle tape and knob separately without widening the rolls.
 for(const mesh of group.children){
  const g=mesh.geometry,pos=g.attributes.position;
  let moved=false;
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),r=Math.hypot(y,z);
   const clearance=upper?(x>.046?.0217:.0192):.0185;
   if(r<clearance&&r>1e-7){pos.setXYZ(i,x,y*clearance/r,z*clearance/r);moved=true}
  }
  if(moved)g.computeVertexNormals();
 }
 return group;
}

function cuff(upper,m,coarse=false){
 const st=atelier(coarse),{foam,scarlet,shell,red,deep,piping,thread,logo}=m;
 function P(a,l,d=0){
  const side=upper?-1:1,k=a*side;
  const ease=sat((l+29)/62);
  const shift=14*sin(k)*(.9-ease)+3.9*sin(k*2)*ease+3.5*cos(k);
  const tension=pow(abs(sin(a)),4)*(.75*cos(6*a+1.4*sin(l*.19))+.5*cos(10*a+l*.37));
  const rib=(.36*cos(a*21+l*.24)+.2*sin(a*41+l*.61))*pow(abs(2*ease-1),2);
  const pad=d+rib+tension;
  return V((78.7+l*.258+pad)*sin(a),l+shift,(74+l*.32+pad)*cos(a));
 }
 const band=(m,rows,from=-PI,to=PI,n=72,twist=0)=>{
  const pos=[],ix=[],uv=[];
  for(let j=0;j<rows.length;j++){
   const [l,d]=rows[j];
   for(let i=0;i<=n;i++){
    const u=i/n,v=j/(rows.length-1);
    pos.push(...P(lerp(from,to,u)+twist*(v-.5),l,d).toArray());uv.push(u,v);
    const k=pos.length/3-1;if(i&&j)ix.push(k-n-2,k-n-1,k,k-n-2,k,k-1);
   }
  }
  const g=new T.BufferGeometry();g.userData.grid=[n,rows.length-1];g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();st.add(g,m);
 };
 band(foam,[[-69,-34],[-57,-15],[-43,-8],[-22,-6],[.5,-4],[29,-3],[35,-7],[34,-13],[15,-14],[4,-18],[-27,-21],[-51,-32]]);
 band(shell,[[-60,-24],[-56,-9],[-49,-2],[-40,4],[-34,4.5],[-27,2],[-25,-1]]);
 band(scarlet,[[-45,2],[-43,5],[-39,5.5],[-33,5],[-30,3],[-28,1]]);
 band(piping,[[-33.5,5.4],[-31,4.6]]);
 band(deep,[[-30,1],[-25,3],[-21,4],[17,4],[24,2],[29,0]]);
 band(scarlet,[[21,0],[23,4],[27,5],[30,4.4],[33,2],[34,-3],[34,-9]]);
 band(piping,[[24.8,5.1],[27.4,5.6]]);
 // Raised segmented band interrupts the otherwise rigid cuff at six creases.
 for(const [start,end,twist] of [[-.993,.993,0],[1.019,1.64,.1],[-1.64,-1.019,-.1],[1.676,2.34,.12],[-2.34,-1.676,-.12],[2.378,TAU-2.378,0]]){
  band(red,[[-27,2],[-25,4.6],[-21,5.3],[-2,6],[17,5.9],[20,5.3],[23,2.3]],start,end,36,twist);
  for(const y of [17.5,-21.8]){
   const f=t=>P(lerp(start+.02,end-.02,t)+twist*y/48,y,y<0?5.7:6.3);
   st.route(f,.69,deep,32);
   st.stitch(t=>P(lerp(start+.029,end-.029,t)+twist*y/48,y+(y<0?2.3:-2.3),y<0?5.95:6.56),Math.max(8,Math.round((end-start)*15)),thread,.47);
  }
 }
 band(logo,[[-17,6.9],[-11,7.1],[-3,7.4],[5,7.3],[13,7.1]],-.797,.797,56);
 for(const sign of [-1,1]){
  const d=sign*.23;
  band(shell,[[-29,.6],[-22,7],[-14,8],[15,9],[22,3]],1.25*sign-.199,1.25*sign+.199,15,d);
  for(const j of [-1,1]){
   st.route(t=>P(1.25*sign+j*.177+d*(t-.5)*.55,-19+32*t,8.86+.56*t),1.28,piping,17);
   st.stitch(t=>P(1.25*sign+j*.128+d*(t-.5)*.55,-19+32*t,8.3+t),7,thread,.49);
  }
  band(scarlet,[[-44,3],[-41,7],[-31,9],[-25,6]],1.58*sign-.51,1.58*sign+.51,19);
  for(const a of [1.74,2.49]){
   st.route(t=>P(sign*(a+.18*t),-24+44*t,6.2),1.8,scarlet);
   st.route(t=>P(sign*(a+.046+.18*t),-24+44*t,6.4),.94,piping);
  }
 }
 // A closed elastic liner fills the cuff down to the carpal pad.
 // It moves with the forearm and overlaps the palm at every wrist angle.
 st.add(new T.CylinderGeometry(50,38,69,coarse?12:32,2).translate(0,-25,0),shell);
 st.add(new T.SphereGeometry(1,coarse?10:28,coarse?6:14).scale(43,28,43).translate(0,-46,0),scarlet);
 return st.finish(upper?'Top cuff':'Lower cuff');
}

// Inputs in the IR40 rest frame were measured at the centre of the #8 shaft.
// Dorsal pads turn about that line so the wrist follows the skater's elbow.
const shaftBase=V(.198981,1.033184,.413663),shaft=V(.68968693,.71767463,-.09630714).normalize();
// Retain the endpoints and winding of the actual leather patches. The
// remaining vertices are sampled on the same surface, including the cuff
// aperture. Small stitches and piping are subpixel in the rink camera.
function reducePatch(g){
 const [nx,ny]=g.userData.grid, rev=g.index.array[1]!==1;
 const n=Math.min(nx,Math.max(6,Math.round(nx*.29))),m=Math.min(ny,Math.max(4,Math.round(ny*.34)));
 const index=[],points=[],uv=[],p=g.attributes.position,u=g.attributes.uv;
 for(let y=0;y<=m;y++)for(let x=0;x<=n;x++){
  const k=Math.round(y*ny/m)*(nx+1)+Math.round(x*nx/n);
  points.push(p.getX(k),p.getY(k),p.getZ(k));uv.push(u.getX(k),u.getY(k));
  if(x&&y){
   const d=y*(n+1)+x,a=d-n-2,b=a+1,c=d-1;
   if(rev)index.push(a,c,d,a,d,b);else index.push(a,b,d,a,d,c);
  }
 }
 g.setIndex(index);g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.deleteAttribute('normal');g.computeVertexNormals();
}
// Keep the hand and cuff independent even at TV distance. One vertex-colour
// draw per part; templates have no shared bones, matrices or visibility.
const patterns=new Map(),prints=new Map();
const farLeather=new T.MeshStandardMaterial({name:'Glove / distance',vertexColors:true,roughness:.59,side:T.DoubleSide});
function distant(group,kit){
 const items=[];
 for(const m of group.children){
  if(m.material===kit.logo||m.material===kit.badge&&kit.badge!==kit.red)continue;
  const g=m.geometry,c=m.material.color;
  const colors=new Float32Array(g.attributes.position.count*3);
  for(let k=0;k<colors.length;k+=3)c.toArray(colors,k);
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  items.push(g);
 }
 const far=new T.Group(),mesh=new T.Mesh(mergeGeometries(items),farLeather);
 digitRanges(mesh.geometry,items);
 mesh.name='Glove / rink';mesh.castShadow=mesh.receiveShadow=true;far.add(mesh);far.visible=false;
 return far;
}
function pattern(can,badge){
 if(patterns.has(can))return patterns.get(can);
 const m=materials(can);m.badge=can?m.red:badge;
 const build=upper=>{
  const hand=glove(upper,m),sleeve=cuff(upper,m);
  hand.add(distant(glove(upper,m,true),m));
  sleeve.add(distant(cuff(upper,m,true),m));
  return {hand,sleeve};
 };
 const design={top:build(true),bottom:build(false),logo:m.logo,suede:m.suede};
 patterns.set(can,design);return design;
}
function slot(actor,upper,pattern,number,sections){
 const index=upper?8:9,bone=actor.bones[index],arm=actor.bones[upper?5:7];
 const sign=actor.profile.hand==='R'?1:-1,side=upper?sign:-sign;
 const base=V(sign*shaftBase.x,shaftBase.y,shaftBase.z),line=V(sign*shaft.x,shaft.y,shaft.z);
 const bind=base.clone().addScaledVector(line,upper?0:-.4467);
 const fixed=upper?V(sign*.335,1.226,.132):V(-sign*.293,1.073,.265);
 const template=upper?pattern.top:pattern.bottom;
 const group=template.hand.clone(),brace=template.sleeve.clone();
 const gloveLOD=group.children.at(-1),cuffLOD=brace.children.at(-1);
 const liner=sections&&gripLining(sections,upper,pattern.suede,upper?sign:-sign);
 if(liner)group.add(liner.mesh);
 for(const mesh of brace.children)if(mesh.material===pattern.logo){
  if(!prints.has(number))prints.set(number,transfer(number));
  mesh.material=prints.get(number);
 }
 const parts=[...group.children,...brace.children].filter(m=>m.isMesh);
 let close=true;
 function detail(enabled){
  if(close===enabled)return;
  close=enabled;for(const part of parts)part.visible=close;
  if(close)fitLining();
  gloveLOD.visible=cuffLOD.visible=!close;
 }
 group.name=actor.profile.key+(upper?' / upper hand':' / lower hand');
 group.matrixAutoUpdate=brace.matrixAutoUpdate=false;group.add(brace);bone.add(group);
 const grip=V(),center=V(),axis=V(),right=V(),front=V(),elbow=V();
 const x=V(),y=V(),z=V(),origin=V(),pole=V(),across=V(),wrist=V(),normal=V();
 const handWorld=new T.Matrix4(),braceWorld=new T.Matrix4();
 const handAxis=V();
 function fitLining(){
  if(liner)liner.align(actor.bones[10].matrix,y,z,upper?normal.subVectors(grip,origin).dot(x):0,brace.matrix);
 }
 function update(top){
  const stickMat=actor.bones[10].matrix;
  x.copy(line).transformDirection(stickMat);origin.copy(base).applyMatrix4(stickMat);
  // Normally only the lower palm slides. At a draw the top hand also
  // chokes down the handle, returning to the knob as the skater rises.
  const slide=grip.copy(bind).applyMatrix4(bone.matrix).sub(origin).dot(x);
  if(upper)grip.copy(origin).addScaledVector(x,gripSeat74(actor,slide));
  else grip.copy(top).addScaledVector(x,actor.span57?-actor.span57:T.MathUtils.clamp(slide-top.clone().sub(origin).dot(x),-.455,-.355));
  pole.copy(fixed).applyMatrix4(arm.matrix);
  if(!upper)pole.z-=.42*(1-T.MathUtils.smoothstep(Math.abs(x.y),0,.45));
  const fit=actor.spineFit;
  if(fit){
   // First solve the upper arm and the elbow-to-grip chord. Split the
   // chord at the carpal joint without shortening either forearm.
   fit.solveArm(side,elbow.copy(pole),grip,.38,x);
   const joint=fit.arms[side],shoulder=joint.shoulder;
   if(!upper&&!actor.span57){
    const d=wrist.subVectors(shoulder,grip),along=d.dot(x);
    const travel=along-Math.sqrt(Math.max(0,.675**2-d.lengthSq()+along*along));
    grip.addScaledVector(x,Math.max(0,Math.min(travel,along,grip.distanceTo(top)-.355)));
    fit.solveArm(side,elbow.copy(pole),grip,.38,x);
   }
  }else elbow.copy(pole);
  wrist.subVectors(elbow,grip).normalize();
  const along=wrist.dot(x);
  across.copy(wrist).addScaledVector(x,-along);
  if(across.lengthSq()<1e-7)across.set(-sign*.718,.69,0).transformDirection(stickMat);
  across.normalize();
  // Wrist on the 118 mm grip cylinder, and on the elbow sphere.
  // This keeps the entire opening of the cuff clear of the shaft.
  const extent=.38*along,lateral=.38*sqrt(Math.max(0,1-along*along))-.118;
  const offset=extent-Math.sign(extent)*sqrt(Math.max(0,.262**2-lateral*lateral));
  center.copy(grip).addScaledVector(across,.118).addScaledVector(x,offset);
  if(fit)fit.arms[side].wrist=center;
  // Top hand retains its original overhand frame. The lower hand takes
  // the shaft from below. Supination reverses both the index direction
  // and the back of the hand, leaving the wrist on the elbow side.
  const roll=upper?.35:-.48-.08*(1-Math.abs(x.y))+.07*along;
  y.copy(across).applyAxisAngle(x,sign*roll);
  z.crossVectors(x,y).normalize();y.crossVectors(z,x).normalize();
  if(sign<0)z.negate();
  handAxis.copy(x);
  if(!upper){handAxis.negate();z.negate()}
  handWorld.makeBasis(handAxis,y,z).setPosition(grip);
  group.matrix.copy(bone.matrix).invert().multiply(handWorld);
  group.matrixWorldNeedsUpdate=true;
  axis.subVectors(elbow,center).normalize();
  normal.subVectors(center,grip).normalize();
  axis.lerp(normal,.14).normalize();
  right.crossVectors(axis,z);
  if(right.lengthSq()<1e-8)right.copy(x);
  right.normalize();front.crossVectors(right,axis).normalize();
  brace.matrix.copy(handWorld).invert().multiply(braceWorld.makeBasis(right,axis,front).setPosition(center));
  brace.matrixWorldNeedsUpdate=true;
  if(close)fitLining();
 }
 return {grip,center,axis,right,front,elbow,group,brace,bone,update,index,detail};
}
export function fitGloves(actor,p){
 if(stock.has(actor)){const prev=stock.get(actor);prev.update();return prev}
 if(+p.ir40!==8471214){
  const g=actor.mesh.geometry,idx=g.index.array,joints=g.attributes.skinIndex,kept=[];
  for(let j=0;j<idx.length;j+=3){
   const joint=joints.getX(idx[j]);
   if(joint!==8&&joint!==9)kept.push(idx[j],idx[j+1],idx[j+2]);
  }
  g.setIndex(kept);
  const can=actor.profile.stick_profile.team!=='Russia';
  const stick=replaceShaft(actor);
  if(!can&&!patterns.has(false))return shoulderBadge().then(badge=>connect(actor,pattern(false,badge),stick));
  return connect(actor,pattern(can),stick);
 }
 return fitOvechkinGloves(actor,p);
}
async function fitOvechkinGloves(actor,p){
 if(+p.ir40!==8471214)throw new Error('OV8 requires the #8 IR40 rig');
 const g=actor.mesh.geometry,index=g.index.array,kept=[];
 const distance=i=>shaft.dot(shaftBase)-shaft.x*g.attributes.position.getX(i)-shaft.y*g.attributes.position.getY(i)-shaft.z*g.attributes.position.getZ(i);
 for(let j=0;j<index.length;j+=3){
  const x=index[j],y=index[j+1],z=index[j+2];
  if(x>=6539&&x<=11933)continue;
  if(x>=44251&&x<44974&&Math.min(distance(x),distance(y),distance(z))<1.4)continue;
  kept.push(x,y,z);
 }
 g.setIndex(kept);
 return connect(actor,pattern(false,patterns.has(false)?null:await shoulderBadge()),carbon(actor));
}
function connect(actor,pattern,stick){
 const number=actor.profile.number;
 stick?.update();
 const sections=gripSections(actor,stick?.shell);
 actor.handleStop74=sections?{axis:sections.axis,start:sections.knob}:null;
 const upper=slot(actor,true,pattern,number,sections),lower=slot(actor,false,pattern,number,sections);
 const sockets={upper,lower,stick:stick?.shell,update(){upper.update();lower.update(upper.grip);stick?.update()},
  detail(close){upper.detail(close);lower.detail(close)}};
 sockets.update();stock.set(actor,sockets);return sockets;
}

// The legacy shaft was decimated separately on its four faces. Replace only
// the carbon section, leaving the original toe, heel, blade tape and top grip.
// Consistent cross-sections prevent adjacent faces from diverging under flex.
function shaftMaterial(){
 const c=document.createElement('canvas');c.width=4096;c.height=128;
 const ctx=c.getContext('2d');
 const gradient=ctx.createLinearGradient(0,0,c.width,0);
 for(const [x,c] of [[0,'#18212b'],[.1,'#37383a'],[.2,'#1e1f22'],[.49,'#0f1621'],[.64,'#202e43'],[.69,'#22252a'],[.8,'#774025'],[.94,'#bd6b25'],[1,'#1e2028']])gradient.addColorStop(x,c);
 ctx.fillStyle=gradient;ctx.fillRect(0,0,c.width,128);
 for(let j=0;j<24;j++)for(let i=-12;i<520;i++){
  ctx.fillStyle=(i+j)%2?'#f5f7fe0a':'#0409131c';ctx.fillRect(i*8+((j*3)%8),j*6,8,6);
 }
 for(let i=0;i<14;i++){
  ctx.fillStyle=i%3?'#ab142b':'#ff3539';ctx.beginPath();
  const t=310+i*25;ctx.moveTo(t,0);ctx.lineTo(t+14,0);ctx.lineTo(t+62,128);ctx.lineTo(t+48,128);ctx.fill();
 }
 const label=(s,x,sz,color)=>{
  ctx.font='italic 1000 '+sz+'px Arial';ctx.fillStyle=color;ctx.textBaseline='middle';ctx.fillText(s,x,69);
 };
 label('DRIVE',790,107,'#d8dbe0');label('100 FLEX',1185,60,'#ff4348');
 label('08',2440,85,'#f34c55');label('OVECHKIN',2576,62,'#fff');
 label('DRIVE',3540,109,'#f4f6f9');
 ctx.fillStyle='#ec2038';ctx.fillRect(0,0,4096,4);ctx.fillRect(0,124,4096,4);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 return new T.MeshStandardMaterial({name:'OV8 / DRIVE 100',map,side:T.DoubleSide,roughness:.37,metalness:.27});
}
function carbon(actor){
 const rings=46,segments=24;
 const u=V(-shaft.y,shaft.x,0).normalize(),v=shaft.clone().cross(u).normalize();
 const g=shape((r,t)=>V(r,t,0),segments,rings);
 const pos=g.attributes.position,uv=g.attributes.uv;
 const s=V(),a=V(),b=V(),vertex=V(),delta=V(),offset=V(),centres=[];
 const data=[];
 for(let k=0;k<=rings;k++){
  const t=k/rings,d=lerp(1.416,.133,t);
  const fade=sat((d-.72)/.96),mix=fade*fade*(3-2*fade);
  const thickness=lerp(11.62,7.3,fade),width=lerp(15.35,13.87,fade);
  const z=lerp(0,-.0016,fade);
  s.copy(shaftBase).addScaledVector(shaft,-d).addScaledVector(v,z);
  centres.push(s.clone());
  for(let i=0;i<=segments;i++){
   const theta=TAU*i/segments;
   const x=soft(cos(theta),.24),y=soft(sin(theta),.24);
   const q=s.clone().addScaledVector(u,.001*x*width).addScaledVector(v,.001*y*thickness);
   data.push({q,mix,d});
   uv.setXY(data.length-1,t,y>=0?.5+.5*x:.5-.5*x);
  }
 }
 const shell=new T.Mesh(g,shaftMaterial());shell.name='OV8 / graphite shaft';shell.castShadow=shell.receiveShadow=true;
 actor.mesh.add(shell);
 function update(){
  const m1=actor.bones[10].matrix,m2=actor.bones[18].matrix;
  const bend=actor.detail33?.value?.z||0;
  const drawWeight=actor.drawGrip56?1-(1-actor.drawGrip56)**8:0;
  // This custom mesh runs from heel to grip. Use the same centreline
  // constraint as the other sticks, retaining its original taper and flex.
  delta.copy(centres[0]).applyMatrix4(m2).sub(a.copy(centres[0]).applyMatrix4(m1));
  data.forEach(({q,mix,d},index)=>{
   vertex.copy(q);
   if(bend&&d>.56){const t=sat((q.y-.27)/.35);vertex.z-=bend*4*t*(1-t)*T.MathUtils.smoothstep(d,.72,.89)}
   const flex=drawWeight?mix*lerp(1,sat((d-1.376)/.04),drawWeight):mix;
   a.copy(vertex).applyMatrix4(m1);b.copy(vertex).applyMatrix4(m2);a.lerp(b,flex);
   if(flex){
    if(index%(segments+1)===0){
     const centre=centres[index/(segments+1)];
     offset.copy(centre).applyMatrix4(m1).sub(b.copy(centre).applyMatrix4(m2)).add(delta).multiplyScalar(flex);
    }
    a.add(offset);
   }
   pos.setXYZ(index,a.x,a.y,a.z);
  });
  pos.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
 }
 return {shell,update};
}

