import * as T from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// All millimetre dimensions below are in the match head's local socket space.
// One fixed mesh per finish keeps the fully modelled fasteners inexpensive.
const V=(...p)=>new T.Vector3(...p),P=Math.PI;
const smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp;
const oval=(a,t)=>Math.sign(a)*Math.abs(a)**t;
function finish(name,color,roughness=.45,metalness=.04,opacity=1){
 const m=new T.MeshStandardMaterial({color,roughness,metalness,opacity,transparent:opacity<1,
   depthWrite:opacity>=1,side:T.DoubleSide});
 m.name=name;return m;
}
function lacquer(canada){
 const m=canada?finish('Graphite · gloss',0x10131a,.211,.08):finish('Crimson · gloss',0xc61024,.239,.09);
 // Broad overhead soft boxes and side strips, in addition to the match lights.
 m.customProgramCacheKey=()=> 'ovi-shell-clearcoat-v1';
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
    vec3 R=reflect(-normalize(vViewPosition),normalize(normal));
    float facing=abs(dot(normalize(vViewPosition),normalize(normal)));
    float overhead=(1.-smoothstep(.024,.126,abs(R.y-.72+.14*R.x)))*
      (1.-smoothstep(.47,.64,abs(R.x+.08)))*smoothstep(.1,.32,R.z);
    float side=(1.-smoothstep(.014,.073,abs(abs(R.x)-.903)))*
      (1.-smoothstep(.115,.34,abs(R.y-.08)))*smoothstep(-.42,.03,R.z);
    float ice=pow(max(-R.y,0.),5.);
    gl_FragColor.rgb+=vec3(.9,.96,1.)*((.17+.23*(1.-facing))*overhead+
       side*.34+.022*ice+.065*pow(1.-facing,4.));
    #include <tonemapping_fragment>`);
 };
 return m;
}
// Fit the actual deformed Skin, not the dimensions from a roster card.
// Return dimensions in the same millimetre frame as the shell builder.
export function headLandmarks(head){
 const skin=head.children.find(o=>o.material?.name==='Skin');
 if(!skin?.geometry?.index)return null;
 const p=skin.geometry.attributes.position;
 const ears=[new T.Box3(),new T.Box3()];
 const tip=new T.Box3(),chin=new T.Box3(),dome=new T.Box3();
 const v=V();
 for(const i of new Set(skin.geometry.index.array)){
  v.fromBufferAttribute(p,i).multiplyScalar(1000);
  const x=Math.abs(v.x),y=v.y,z=v.z;
  if(x>72&&y>1488&&y<1580&&z>0&&z<80)ears[v.x<0?0:1].expandByPoint(v);
  if(y>1540)dome.expandByPoint(v);
  if(x<18&&z>100&&y>1420&&y<1460)chin.expandByPoint(v);
  if(x<9&&y>1500&&y<1540)tip.expandByPoint(v);
 }
 const iris=head.children.find(o=>o.material?.name==='Iris')?.geometry.attributes.position;
 if(!iris||[...ears,dome,chin,tip].some(b=>b.isEmpty()))return null;
 const eyes=new T.Box3().setFromBufferAttribute(iris).getCenter(V()).multiplyScalar(1000);
 return {ears:ears.map(b=>({center:b.getCenter(V()),span:b.getSize(V()),outside:Math.max(Math.abs(b.min.x),b.max.x)})),
   eyes:eyes.y,chin:chin.min.y,top:dome.max.y,nose:tip.max.z};
}
const teamShells=new Map();
const shirtDigits={
 0:[[2,1,1,2,1,10,2,11,6,11,7,10,7,2,6,1,2,1]],
 1:[[1,9,4.5,11,4.5,1],[1.5,1,7,1]],
 2:[[1,8.7,1,10,2,11,6,11,7,10,7,7.2,6,6.2,2,5.7,1,4.7,1,1,8,1]],
 3:[[0,11,6,11,7,10,7,7,6,6,7,5,7,2,6,1,0,1],[2,6,6,6]],
 4:[[6,0,6,11,5,11,1,5,1,4,8,4]],
 5:[[8,11,1,11,1,6.5,6,6.5,7,5.5,7,2,6,1,2,1,1,2,1,3.3]],
 6:[[7,9,7,10,6,11,2,11,1,10,1,2,2,1,6,1,7,2,7,5.4,6,6.4,1,6.4]],
 7:[[1,8.8,1,11,7,11,7,10,2,.35]],
 8:[[2,6,1,7,1,10,2,11,6,11,7,10,7,7,6,6,2,6,1,5,1,2,2,1,6,1,7,2,7,5,6,6]],
 9:[[1,3,1,2,2,1,6,1,7,2,7,10,6,11,2,11,1,10,1,6.6,2,5.6,7,5.6]]
};

function createHelmet(number,fit,canada,compact){
 const model=new T.Group();model.name='R50 · '+number+' · Helmet';model.scale.setScalar(.001);
 model.userData.number=number;model.userData.team=canada?'CAN':'RUS';model.userData.compact=compact;
 const buckets=new Map(),openings=[];
 // Pivot the side pieces about the left and right ear separately.
 // The mouth of each liner is wider than the pinna, including the edge tape.
 const anchors=fit?.ears.map(e=>e.center)||[V(-78,1533,38),V(78,1533,38)];
 const fitPoint=(x,y,z)=>{
  if(!fit)return V(x,y,z);
  const j=x<0?0:1,ear=fit.ears[j],side=anchors[j];
  const q=smooth(Math.abs(x),0,60),center=anchors[0].clone().lerp(anchors[1],.5).lerp(side,q);
  const relative=y-1533;
  const brow=fit.eyes+39,capTop=fit.top+24;
  const yy=relative<0?center.y+relative*(center.y-(fit.chin-5.5))/(1533-1437.5):
    y<1598?center.y+relative*(brow-center.y)/65:brow+(y-1598)*(capTop-brow)/104;
  const zz=center.z+(z-38)*(z>38?(fit.nose+15-center.z)/142:.925);
  return V(x*(ear.outside+9.0)/95,yy,zz);
 };
 const project=(x,y,z)=>fitPoint(x,y,z).multiplyScalar(.001);
 model.userData.fit={openings,eyes:fit?.eyes,chin:fit?.chin,top:fit?.top};
 for(const s of [-1,1])openings.push(project(93*s,1533,38).toArray());
 function add(geometry,material){
  const g=geometry;
  if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
  if(!buckets.has(material))buckets.set(material,[]);
  buckets.get(material).push(g);
 }
 function patch(m,w,h,fn,cycle=false){
  const pos=[],uv=[],ix=[];
  for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
   pos.push(...fn(x/w,y/h).toArray());uv.push(x/w,y/h);
   if(x*y){const k=y*(w+1)+x,a=k-w-2;ix.push(a,a+1,k,a,k,k-1)}
  }
  const g=new T.BufferGeometry();
  g.setIndex(ix);g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
  if(cycle){
   const normal=g.attributes.normal;
   for(let i=0;i<=h;i++){
    const a=i*(w+1),b=a+w;
    const avg=V().fromBufferAttribute(normal,a).add(V().fromBufferAttribute(normal,b)).normalize();
    normal.setXYZ(a,avg.x,avg.y,avg.z);normal.setXYZ(b,avg.x,avg.y,avg.z);
   }
  }
  add(g,m);
 }
 function tube(m,r,pts,steps=20,closed=false,n=6){
  add(new T.TubeGeometry(new T.CatmullRomCurve3(pts,closed),steps>50?steps:Math.max(3,Math.round(.64*steps)),r,n,closed),m);
 }
 const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
 // Horizontal elliptical sections taper gradually towards the crown.
 const profile=[
  [1486,75,85,31],[1500,84,99,33],[1525,90,110,37],[1555,94,117,41],
  [1582,96,124,43],[1598,96,126,44],[1614,96.5,125,44],
  [1630,95,122,44],[1645,91,116,43],[1660,83,105,43],
  [1674,71,89,41],[1686,55,69,41],[1695,36,45,41],[1700,20,25,41],[1702,.05,.06,41]];
 function radii(y){
  let i=0;while(i<profile.length-2&&y>profile[i+1][0])i++;
  const l=profile[Math.max(i-1,0)],a=profile[i],b=profile[i+1],r=profile[Math.min(i+2,profile.length-1)];
  const len=b[0]-a[0],u=(y-a[0])/len,v=1-u;
  return [1,2,3].map(k=>a[k]*(1+2*u)*v*v+b[k]*(1+2*v)*u*u
     +(b[k]-l[k])/(b[0]-l[0])*len*u*v*v-(r[k]-a[k])/(r[0]-a[0])*len*u*u*v);
 }
 const base=q=>{
  const a=Math.acos(Math.cos(q));
  return 1598-6*smooth(a,.35,1.02)-22*smooth(a,.80,1.53)-65*smooth(a,1.78,2.15)-5*smooth(a,2.2,3.1);
 };
 function cap(q,y,r=0){
  const [rx,rz,z]=radii(y),s=oval(Math.sin(q),.946),c=oval(Math.cos(q),.946);
  const a=Math.acos(Math.cos(q));
  // Crown channels and horizontal visor brow are moulded into the base surface.
  const brow=(1-smooth(a,.64,1.51))*(1-smooth(y,1596,1607))*2.2;
  const cut=-1.32*Math.exp(-Math.pow(((y-1616)-3*Math.sin(q)**2)/2.3,2));
  const flute=-1.5*smooth(y,1630,1660)*(1-smooth(y,1695,1702))*
      Math.exp(-((Math.abs(rx*s)-30)**2)/6);
  const band=(1-smooth(Math.abs(y-1602),4,14))*.75;
  return V((rx+r+cut+band)*s,y+flute,(rz+r+brow+cut+band)*c+z);
 }
 const ring=(q,v)=>cap(q,base(q)+v*(1702-base(q)));
 if(compact)return compactShell();
 const shell=lacquer(canada),red=finish('Lower shell',canada?0x171a21:0xb51025,.31,.08),maroon=finish('Injection seams',canada?0x050608:0x5e0612,.39),
       groove=finish('Air intake',canada?0x030406:0x160f19,.73),liner=finish('Foam',0x151821,.92),rubber=finish('Rubber',0x202430,.57),
       strap=finish('Woven chinstrap',0x181b24,.85),metal=finish('Steel',0xc8d4dd,.24,.49),
       edge=finish('Dark zinc',0x727f8b,.26,.5),white=finish('Off white',0xfffbf2,.46);
 // The underside of the crown above both temples is lined with foam.
 // Without it the red interior shows through next to the eyebrow.
 patch(liner,80,14,(u,v)=>{const q=(2*u-1)*P;return cap(q,lerp(base(q),1669,v),-5.7)},true);
 patch(shell,100,66,(u,v)=>ring((u*2-1)*P,1-(1-v)**1.36),true);
 patch(maroon,100,1,(u,v)=>{const q=(2*u-1)*P;return cap(q,base(q)-3*v,-v*6)});
 patch(liner,100,2,(u,v)=>{const q=(2*u-1)*P;return cap(q,base(q)+10-17*v,-5-.7*v)});
 patch(rubber,100,2,(u,v)=>{const q=(2*u-1)*P;return cap(q,base(q)-6.8-v*1.1,-6-(10-6*smooth(Math.abs(q),.75,1.32))*v)});
 tube(red,1.15,line(104,u=>{const q=(2*u-1)*P;return cap(q,base(q)+.55,.05)}),128);
 tube(maroon,.67,line(96,u=>{const q=(2*u-1)*P;return cap(q,1616+3*Math.sin(q)**2,-.67)}),118);
 // Ribbed collision rails around recessed louvres. Ends have a rolled profile.
 function intake(q0,q1,y0,y1,h,lean=0){
  function shape(u,v,d){
   const q=lerp(q0,q1,u)+lean*(v-.5),y=lerp(y0,y1,u);
   const a=Math.max(0,Math.min(u,1-u)*12);
   const height=h*Math.sqrt(.015+1-(1-Math.min(1,a))**2);
   return cap(q,y+height*(v-.5),d);
  }
  patch(groove,16,2,(u,v)=>shape(u,v,.73));
  for(const i of [0,1]){
   tube(i?maroon:red,i?1.1:.88,line(16,u=>shape(u,i,1)),20);
   tube(shell,i?1.22:1.42,line(16,u=>shape(u,i?1+1.6/h:-1.6/h,.64)),20);
  }
  patch(maroon,16,1,(u,v)=>shape(u,.19*v,.82));
 }
 function boss(s,p,rad,depth,mat){
  const g=new T.CylinderGeometry(rad,rad,depth,16);
  g.rotateZ(P/2);g.translate(p.x,p.y,p.z);add(g,mat);
 }
 function bolt(s,x,y,z,r=4){
  const pos=V(s*x,y,z);
  boss(s,pos,r+1.4,2.3,rubber);boss(s,pos.add(V(s*1.4,0,0)),r,1.4,edge);
  boss(s,pos.add(V(s*.65,0,0)),r*.87,1.2,metal);
  for(const t of [.42,.42+P/2]){
   const d=V(0,r*.6*Math.sin(t),r*.6*Math.cos(t));
   const ctr=pos.clone().add(V(s*.64,0,0));
   tube(rubber,.42,[ctr.clone().sub(d),ctr,ctr.clone().add(d)],4);
  }
 }
 // Woven flat ribbon with piping along both finished edges.
 function belt(rows,width,axis){
  const c=new T.CatmullRomCurve3(rows);
  function pt(u,v){
   const t=c.getTangent(u),normal=axis.clone().cross(t).normalize();
   return c.getPoint(u).addScaledVector(normal,width*(v-.5));
  }
  patch(strap,16,1,pt);
  for(let i=0;i<2;i++)tube(rubber,.7,line(22,u=>pt(u,i)),24);
 }
 for(const s of [-1,1]){
  const q=(a,y,d)=>cap(s*a,y,d),v=(x,y,z)=>V(s*x,y,z);
  intake(.25*s,.87*s,1629,1630,8,s*.046);
  intake(.995*s,1.54*s,1630,1633,9,s*.056);
  intake(1.62*s,2.12*s,1633,1630,9,s*.043);
  intake(2.26*s,2.91*s,1628,1622,8,s*.04);
  intake(1.91*s,2.47*s,1602,1598,8,-s*.041);
  intake(2.29*s,2.72*s,1578,1575,9,-s*.069);
  intake(.69*s,1.35*s,1654,1667,7,s*.043);
  intake(1.65*s,2.38*s,1667,1650,7,s*.043);
  for(const [offset,sy,ey,rad] of [[.24,1643,1690,2.3],[.47,1645,1686,1.8]]){
   tube(shell,rad,line(22,u=>q(offset+.132*u,lerp(sy,ey,u),.2)),24);
   tube(maroon,.51,line(22,u=>q(offset-.022+.128*u,lerp(sy,ey,u),.68)),24);
  }
  for(const a of [2.37,2.75])tube(red,1.68,line(22,u=>q(a+.075*u,1518+47*u,.15)),24);
  // Hinged outer wing with an ear opening, rear locking clip and liner.
  function ear(a,r,d){
   const z=38+(21.75+15.25*r)*Math.cos(a)-1.5*Math.sin(a),y=1533+(33+9*r)*Math.sin(a);
   const x=95-.00127*(z-39)**2-.00108*(y-1534)**2-2*(1-r);
   return v(x+d,y,z);
  }
  patch(red,40,2,(u,w)=>ear(2*P*u,w,0),true);
  patch(maroon,40,1,(u,w)=>ear(2*P*u,1,-5*w),true);
  patch(liner,40,2,(u,w)=>ear(2*P*u,w,-5),true);
  patch(liner,40,1,(u,w)=>ear(2*P*u,0,-6*w));
  patch(liner,40,1,(u,w)=>ear(2*P*u,-.085*w,-4.5-5*w),true);
  patch(liner,40,2,(u,w)=>ear(2*P*u,lerp(-.085,.88,w),-9.5),true);
  patch(liner,40,1,(u,w)=>ear(2*P*u,.88,lerp(-9.5,-4,w)),true);
  tube(shell,1.65,line(52,u=>ear(2*P*u,.965,.3)),54);
  tube(maroon,.83,line(52,u=>ear(2*P*u,.058,.4)),54);
  function temple(u,w,d){
   const round=(1-smooth(w,0,.19))*smooth(u,.6,1);
   const z=57+34*u+4*w-5*round,y=1526+66*w-3*u+4*round;
   return v(94-.0012*(z-60)**2-3*(w-.5)**2+d,y,z);
  }
  patch(shell,10,10,(u,w)=>temple(u,w,0));
  patch(maroon,8,1,(u,w)=>temple(1,u,-5*w));
  patch(maroon,8,1,(u,w)=>temple(u,0,-5*w));
  patch(liner,10,10,(u,w)=>temple(u,w,-5));
  function rear(u,w,d){
   const z=-31+49*u+4*w,y=1513+64*w+8*u*u;
   return v(90-.003*(z-12)**2+3*w+d,y,z);
  }
  patch(red,8,4,(u,w)=>rear(u,w,0));
  patch(maroon,8,1,(u,w)=>rear(u,0,-w*5));
  patch(maroon,8,1,(u,w)=>rear(0,u,-w*5));
  tube(maroon,1,line(22,u=>rear(0,u,.6)));
  tube(red,.96,line(18,u=>rear(u,0,.32)));
  const clip=(u,w,d)=>rear(.087+.534*u,.38+.452*w,d);
  patch(rubber,6,1,(u,w)=>clip(u,0,1.2*w));
  patch(rubber,6,1,(u,w)=>clip(0,u,1.2*w));
  patch(rubber,6,1,(u,w)=>clip(1,u,1.2*w));
  for(const [mat,inset,d] of [[groove,0,1.2],[red,.082,2.6]]){
   patch(mat,6,3,(u,w)=>clip(lerp(inset,1-inset,u),lerp(inset,1-inset,w),d));
  }
  for(let j=0;j<4;j++)tube(shell,1.1,line(9,u=>clip(.2+.6*u,.25+j*.14,3.1)),10);
  bolt(s,89,1524,-16,3);
  // Attachment shoe spans both visor screws.
  const fixture=(u,w,d)=>v(96+Math.sin(P*u)+d,1552+43*w,81+(20-4*Math.pow(2*w-1,6))*(u-.5)-.8*w);
  patch(rubber,5,10,(u,w)=>fixture(u,w,0));
  for(const p of [0,1]){
   patch(liner,5,1,(u,w)=>fixture(p,u,-4.2*w));
   patch(rubber,5,1,(u,w)=>fixture(u,p,-4.2*w));
  }
  for(const y of [1561,1586])bolt(s,97.5,y,80.7,4.72);
  bolt(s,94,1534,75,3.95);bolt(s,85,1511,-17,3.5);
  // Forward and rear branches converge below the ear at a flat fastener.
  belt([v(93,1534,76),v(84,1518,77),v(73,1496,76),v(67,1484,73),v(64,1478,71)],14,V(s,0,0));
  belt([v(84,1511,-17),v(84,1496,-12),v(76,1484,12),v(69,1479,39),v(64,1478,71)],12,V(s,0,0));
  belt([v(64,1478,71),v(56,1465,81),v(44,1451,94),v(27,1441,105),v(13,1438,110),v(0,1437.5,111)],15,V(s,.8,0));
  boss(s,v(65.6,1478,71),8.6,5,rubber);bolt(s,68.4,1478,71,2.65);
 }
 // A soft padded saddle lies just under the chin, between the load straps.
 const saddle=new T.SphereGeometry(1,24,10);saddle.scale(30,4.1,14);saddle.translate(0,1439,111);
 add(saddle,rubber);
 tube(strap,1.25,line(24,u=>V((u-.5)*57,1437+3.5*(u*2-1)**2,120-4*(u*2-1)**2)),24);
 function visorGlass(){return new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,
  vertexShader:'varying vec2 vUv; varying vec3 N;void main(){vUv=uv;N=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 vUv; varying vec3 N;
   void main(){
    float u=vUv.x,v=vUv.y,gloss=1.-abs(normalize(N).z);
    float rail=1.-smoothstep(.0,.037,abs(v-.88+.056*cos(6.283*u)));
    float strip=1.-smoothstep(.0,.045,abs(u-.195-.065*v));
    float edge=1.-smoothstep(.0,.067,v);
    gl_FragColor=vec4(.74,.875,1.,.025+gloss*.16+rail*.057+strip*.144+edge*.174);
   }`
 })}
 const glass=visorGlass();
 glass.name='Optical polycarbonate';
 const clear=finish('Polished visor rim',0xd3eeff,.22,.08,.53);
 function visor(u,w){
  const a=2*u-1,q=a*1.539,x=94*Math.sin(q),c=Math.cos(q);
  const y=1524+6*Math.exp(-x*x/370)+22*Math.abs(a)**3;
  return V(x,lerp(y,1596-2*a*a,w),77+(103-6*w)*c);
 }
 // Keep one unscaled template per team. Only fitted positions and the
 // two numbers are unique to a player. The visor and shell follow the
 // same profiles as the close-up helmets, at a lower sampling density.
 function compactShell(){
  let kit=teamShells.get(canada);
  if(!kit){
   const paint=lacquer(canada),trim=finish('Liner and straps',0x11151d,.77);
   const steel=finish('Steel',0xbac5cd,.3,.44),glass=visorGlass();
   glass.name='Optical polycarbonate';
   patch(paint,48,17,(u,v)=>ring((2*u-1)*P,1-(1-v)**1.3),true);
   patch(trim,48,5,(u,v)=>{const q=(2*u-1)*P;return cap(q,lerp(base(q)-6,1669,v),-5.7)},true);
   patch(trim,48,1,(u,v)=>{const q=(2*u-1)*P;return cap(q,base(q)-6*v,-6*v)},true);
   function ribbon(points,width,axis){
    const curve=new T.CatmullRomCurve3(points);
    patch(trim,10,1,(u,v)=>curve.getPoint(u).addScaledVector(
     axis.clone().cross(curve.getTangent(u)).normalize(),width*(v-.5)));
   }
   for(const s of [-1,1]){
    const v=(x,y,z)=>V(s*x,y,z);
    for(const [a,b,y,dy] of [[.25,.87,1629,1],[1,1.54,1630,3],[1.62,2.12,1633,-3],
       [2.26,2.91,1628,-6],[1.91,2.47,1602,-4],[2.29,2.72,1578,-3],[.69,1.35,1654,13],[1.65,2.38,1667,-17]]){
     patch(trim,8,1,(t,w)=>cap(s*lerp(a,b,t),y+t*dy+(w-.5)*(8-6*Math.abs(2*t-1)**8),1.35));
    }
    const ear=(u,t,inset)=>{
     const a=2*P*u,z=38+(21.75+15.25*t)*Math.cos(a)-1.5*Math.sin(a),y=1533+(33+9*t)*Math.sin(a);
     return v(95-.00127*(z-39)**2-.00108*(y-1534)**2-2*(1-t)-inset,y,z);
    };
    patch(paint,24,2,(u,t)=>ear(u,t,0),true);
    patch(trim,24,1,(u,t)=>ear(u,0,t*8),true);
    patch(trim,24,1,(u,t)=>ear(u,t,7.5),true);
    patch(trim,5,4,(u,t)=>v(88-1.3*u,1525+67*t,57+34*u+4*t));
    patch(trim,24,1,(u,t)=>ear(u,1,t*5),true);
    patch(paint,5,4,(u,t)=>v(94-1.3*u,1525+67*t,57+34*u+4*t));
    patch(paint,5,4,(u,t)=>v(90-5*(1-u)**2+3*t,1513+64*t+8*u*u,-31+49*u+4*t));
    patch(trim,3,2,(u,t)=>v(96,1552+43*t,71+19*u));
    ribbon([v(93,1534,76),v(81,1511,78),v(64,1478,71)],14,V(s,0,0));
    ribbon([v(84,1511,-17),v(76,1484,12),v(64,1478,71)],12,V(s,0,0));
    ribbon([v(64,1478,71),v(44,1451,94),v(0,1437.5,111)],15,V(s,.8,0));
    patch(trim,8,2,(u,t)=>V(31*(u-.5),1437+1.5*(u-.5)**2,104+14*t));
    for(const [x,y,z,r] of [[97.5,1561,81,4],[97.5,1586,81,4],[94,1534,75,4],[88,1516,-17,3],[66,1478,71,4]]){
     patch(steel,8,1,(u,t)=>v(x+1-t,y+r*t*Math.sin(2*P*u),z+r*t*Math.cos(2*P*u)));
    }
   }
   patch(glass,28,3,visor);
   const parts=[...buckets].map(([material,pieces])=>({material,g:mergeGeometries(pieces)}));
   kit={parts,ink:finish('Helmet number',0xfffbf2,.46)};
   teamShells.set(canada,kit);buckets.clear();
  }
  // Geometric paint: bend the stroked digits over both surfaces. The
  // back is drawn on the opposite meridian so it reads left to right.
  const label=String(number);
  for(const rear of [false,true]){
   const bottom=rear?1527:1627,h=rear?43:27,w=rear?26:16;
   for(let i=0;i<label.length;i++)for(const path of shirtDigits[label[i]]){
    for(let j=2;j<path.length;j+=2){
     const x=path[j-2],y=path[j-1],dx=path[j]-x,dy=path[j+1]-y;
     const len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len;
     patch(kit.ink,Math.ceil(len/2),1,(u,v)=>{
      const t=u+(u-.5)*.92/len,d=(v-.5)*2.12;
      const X=((i-(label.length-1)*.5)*9.5+x+dx*t+nx*d-4)*w/8;
      const Y=bottom+(y+dy*t+ny*d)*h/12;
      return cap(Math.asin(oval(X/radii(Y)[0],1/.946))+(rear?P:0),Y,1.95);
     });
    }
   }
  }
  const digits=mergeGeometries(buckets.get(kit.ink));
  for(const {material,g} of [...kit.parts,{material:kit.ink,g:digits}]){
   const geometry=new T.BufferGeometry();
   geometry.setIndex(g.index);geometry.setAttribute('uv',g.attributes.uv);
   geometry.setAttribute('normal',g.attributes.normal);
   const pos=g.attributes.position.clone();geometry.setAttribute('position',pos);
   for(let i=0;i<pos.count;i++){
    const v=fitPoint(pos.getX(i),pos.getY(i),pos.getZ(i));
    pos.setXYZ(i,v.x,v.y,v.z);
   }
   geometry.computeBoundingBox();geometry.computeBoundingSphere();
   const obj=new T.Mesh(geometry,material);
   obj.name='Helmet · '+material.name;
   obj.castShadow=!material.transparent;obj.receiveShadow=true;
   if(material.transparent)obj.renderOrder=10;
   model.add(obj);
  }
  return model;
 }
 patch(glass,60,4,visor);
 tube(clear,.62,line(72,u=>visor(u,0)),76);
 for(const s of [0,1])tube(clear,.78,line(9,w=>visor(s,w)),10);
 // Geometric number and wordmark painted on the front and rear shell curves.
 function paintNumber(reverse){
  const y0=reverse?1527:1627,H=reverse?43:27,W=reverse?26:16;
  function xy(x,y){
   const Y=y0+H*y/12,dx=(x/8-.5)*W;
   const q=Math.asin(oval(dx/radii(Y)[0],1/.946))+(reverse?P:0);
   return cap(q,Y,1.56);
  }
  if(canada){
   // Each row is [height, left, right]. Conform both strokes of the 9
   // and the diagonal of the 7 to the shell, including on the reverse.
   function band(offset,rows){
    for(let i=1;i<rows.length;i++){
     const [y,a,b]=rows[i-1],[Y,A,B]=rows[i];
     patch(white,4,Math.max(1,Math.ceil(Y-y)),(u,v)=>
       xy(offset+lerp(lerp(a,A,v),lerp(b,B,v),u),lerp(y,Y,v)));
    }
   }
   const nine=-4.65,seven=4.65;
   band(nine,[[0,1.4,6.6],[1.4,0,8],[2.15,0,8]]);
   band(nine,[[2.15,0,2.25],[3.55,0,2.25]]);
   band(nine,[[2.15,5.75,8],[4.75,5.75,8]]);
   band(nine,[[4.75,1.4,8],[6.15,0,8],[6.9,0,8]]);
   band(nine,[[6.9,0,2.25],[9.85,0,2.25]]);
   band(nine,[[6.9,5.75,8],[9.85,5.75,8]]);
   band(nine,[[9.85,0,8],[10.6,0,8],[12,1.4,6.6]]);
   band(seven,[[0,1.05,3.65],[1.55,1.05,3.65],[9.85,5.4,8]]);
   band(seven,[[9.85,0,8],[12,0,8]]);
   band(seven,[[8.3,0,2.1],[9.85,0,2.1]]);
   return;
  }
  // Horizontal bands follow the crown curve; octagonal varsity counters.
  const rows=[[0,1.36,4],[1.03,0,1.95],[1.7,0,1.95],[2.05,0,2.33],
              [4.76,0,2.33],[5.12,0,1.95],[5.96,1.03,1.03],
              [6.8,0,1.95],[7.17,0,2.33],[9.96,0,2.33],
              [10.32,0,1.95],[10.96,0,1.95],[12,1.36,4]];
  for(let j=1;j<rows.length;j++){
   const [y0,x0,i0]=rows[j-1],[y1,x1,i1]=rows[j];
   const open=(j>=4&&j<=5)||(j>=9&&j<=10)||j===3||j===8;
   for(const side of [0,1]){
    patch(white,2,2,(u,v)=>{
     const y=lerp(y0,y1,v);
     const inside=open?lerp(i0,i1,v):4;
     const x=lerp(lerp(x0,x1,v),inside,u);return xy(side?8-x:x,y);
    });
   }
  }
 }
 paintNumber(false);paintNumber(true);
 function stroke(points){
  for(let i=1;i<points.length;i++){
   const [ax,ay]=points[i-1],[bx,by]=points[i];
   const l=Math.hypot(bx-ax,by-ay),nx=-(by-ay)/l*1.18,ny=(bx-ax)/l*1.18;
   patch(white,5,2,(u,w)=>{
    const y=lerp(ay,by,u)+(w-.5)*ny*2,x=lerp(ax,bx,u)+(w-.5)*nx*2;
    return cap((x+.25*y)/96,1601+y,1.4);
   });
  }
 }
 for(const x of [-17,-6])stroke([[x+9,9],[x+1,9],[x,8],[x,1],[x+1,0],[x+9,0]]);
 stroke([[5,0],[5,9],[10.7,2],[16,9],[16,0]]);
 for(const [m,items] of buckets){
  const geometry=mergeGeometries(items),obj=new T.Mesh(geometry,m);
  const pos=geometry.attributes.position;
  if(fit){
   for(let i=0;i<pos.count;i++){
    const v=fitPoint(pos.getX(i),pos.getY(i),pos.getZ(i));
    pos.setXYZ(i,v.x,v.y,v.z);
   }
   pos.needsUpdate=true;
   geometry.computeBoundingBox();geometry.computeBoundingSphere();
  }
  obj.name='Helmet · '+m.name;obj.castShadow=!m.transparent;obj.receiveShadow=true;
  if(m.transparent)obj.renderOrder=m===glass?10:11;
  model.add(obj);
 }
 return model;
}
export async function fitHelmet(actor,p){
 const profile=actor?.profile;
 if(!actor?.head||p.goalie||p.position==='G'||profile?.stick_profile?.goal)return;
 const number=Number(p.number??profile?.number);
 const team=p.team??(profile?.stick_profile?.team==='Canada'?'CAN':'RUS');
 if(!Number.isInteger(number)||number<1||number>99||actor.head.getObjectByName('R50 · '+number+' · Helmet'))return;
 const detailed=(+p.ir40===8471214&&team==='RUS'&&number===8)||
                (+p.ir40===8478402&&team==='CAN'&&number===97);
 actor.head.add(createHelmet(number,headLandmarks(actor.head),team==='CAN',!detailed));
}
