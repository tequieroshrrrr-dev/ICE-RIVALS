import * as T from './vendor/three.module.js';
import {cuts56} from './cuts56.js';
import {hairlines56} from './hairlines56.js';
import {looseLocks56} from './roster-locks56.js';
import {createScalpSampler,SCALP_ORIGIN as center} from './hair-groom-shapes.js';

const {smoothstep:s,clamp,lerp:mix}=T.MathUtils;
const V=(...v)=>new T.Vector3(...v),pi=Math.PI;
const steel=new T.Color('#bdb9ad');
const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.69,metalness:0});
material.name='Individual hair';
const seedOf=id=>Array.from(id).reduce((seed,c)=>Math.imul(seed^c.charCodeAt(0),16777619),31745);
const unitNormal=p=>p.clone().sub(center).multiply(V(1.37,1,1)).normalize();
function boundary(p,h,line,helmet){
 const x=p.x,a=Math.abs(x),z=p.z;
 const sign=x<0?-1:1;
 const high=line.mid+((sign<0?line.left:line.right)-line.mid)*s(a,.001,.036);
 const angle=s(a,.020,.052);
 const peak=1.55+.001*(high+h.recession*.77*angle);
 const forehead=mix(1.546,peak,s(z,.063,.115-.012*angle));
 const rear=1.518-.011*s(h.back,10,70);
 let cut=mix(rear,forehead,s(z,-.024,.053));
 cut+=.00142*Math.sin(x*531+z*241)+.00081*Math.sin(z*431-x*73)+.0014*Math.sin(x*218+z*56);
 const ear=(1-Math.hypot((p.y-1.534)/.033,(z-.038)/.027))*-.023;
 const side=s(a,.05,.065);
 const d=Math.min(p.y-cut,mix(.05,ear,side),p.y-1.498);
 if(!helmet)return d;
 // Only expose the temples, the patch behind the ear and the nape.
 const mask=Math.max(Math.min(1.559-p.y,z-.062,.082-z,a-.053),Math.min(1.564-p.y,-z-.009));
 return Math.min(d,mask);
}
function sampleVertex(tri,i){
 return {r:tri.rest[i],p:tri.points[i],n:tri.normals[i]};
}
function between(x,y,t){return {r:x.r.clone().lerp(y.r,t),p:x.p.clone().lerp(y.p,t),n:x.n.clone().lerp(y.n,t).normalize()}}
function shape(cut,h){
 const len=cut.length,curly=cut.style==='curls',wave=cut.style==='wave'||cut.style==='flow';
 return {curly,wave,volume:clamp(.36*(h.height-107)+.084*len+(curly?4:0),len<9?.65:3,22),
  part:cut.part*.066,swirl:curly?4:wave?1.75:cut.style==='crop'?1.2:.68};
}
// The entire haircut is local to one head. Compressed and uncovered grooms
// use the same seed, colours and part. No change to the actual skin buffer.
export function hairGeometry56(skin,id,helmet=false){
 const cut=cuts56[id],line=hairlines56[id];
 if(!cut||cut.style==='bald'||!line)return null;
 const sampler=createScalpSampler(skin,{naturalShortGroom:true});
 const color=new T.Color(cut.color).multiplyScalar(.82),{curly,wave,volume,part,swirl}=shape(cut,line);
 const buzz=cut.style==='buzz',silverSides=cut.grey>.3;
 const grain=p=>.5+.5*Math.sin(p.x*279+p.z*76+3*Math.sin(102*p.z+p.y*137));
 const silverAmount=(x,y)=>cut.grey*(.065+.81*s(Math.abs(x),.035,.069)*(1-s(y,1.55,1.638)));
 const pigment=(p,v)=>color.clone().lerp(steel,silverAmount(p.x,p.y)*v);
 const faded=new T.Color('#9a7061');
 let seed=seedOf(id);
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const positions=[],normals=[],colors=[],indices=[],roots=[];
 function put(p,n,c,k){
  positions.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);
  colors.push(Math.min(1,c.r*k),Math.min(1,c.g*k),Math.min(1,c.b*k));
 }
 const valid=p=>boundary(p,cut,line,helmet);
 let area=0;
 // A clipped underlayer follows the deformed head, including the hairline
 // and the space above the ear. Keep the exact surface for strand roots.
 function clip(v,depth){
  const poly=[];
  if(depth&&v.some(a=>valid(a.r)<0)&&v.some(a=>valid(a.r)>=0)){
   const [a,b,c]=v,ab=between(a,b,.5),bc=between(b,c,.5),ca=between(c,a,.5);
   for(const group of [[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]])clip(group,depth-1);
   return;
  }
  for(let j=0;j<3;j++){
   const a=v[j],b=v[(j+1)%3],da=valid(a.r),db=valid(b.r);
   if(da>=0)poly.push(a);
   if((da>=0)!==(db>=0))poly.push(between(a,b,da/(da-db)));
  }
  if(poly.length<3)return;
  const first=positions.length/3;
  for(const {r,p} of poly){
   const n=unitNormal(p);
   const edge=s(valid(r),0,buzz?.014:.006);
   const base=pigment(r,.87);
   if(buzz){
    const thin=s(r.z,.03,.11)*s(Math.abs(r.x),.009,.047);
    base.lerp(faded,clamp((.18+.71*(1-edge))*(.45+.55*s(r.z,.033,.107))+thin*.52,0,1));
   }
   put(p.clone().addScaledVector(n,mix(-.00054,.00082,edge)),n,base,.6+.13*grain(r));
  }
  for(let j=1;j+1<poly.length;j++){
   const group=[poly[0],poly[j],poly[j+1]];
   const size=new T.Triangle(...group.map(v=>v.p)).getArea();
   if(size<1e-10)continue;
   area+=size;
   roots.push({area,group});
   indices.push(first,first+j,first+j+1);
  }
 }
 for(const tri of sampler.surfaceTriangles)clip([0,1,2].map(i=>sampleVertex(tri,i)),helmet?0:2);
 if(!roots.length)return null;
 const N=helmet?(cut.back>15?300:156):buzz?6400:silverSides?6200:3980;
 const segments=helmet?5:buzz?3:curly?10:cut.length<27?5:8;
 const loose=cut.style==='flow';
 for(let k=0;k<N;k++){
  const t=rand()*area;
  let start=0,end=roots.length-1;
  while(start<end){const mid=(start+end)>>1;if(t<=roots[mid].area)end=mid;else start=mid+1}
  const [a,b,c]=roots[start].group;
  const root=between(a,between(b,c,rand()),Math.sqrt(rand()));
  const r=root.r,x=r.x,z=r.z,side=Math.sign(x)||1;
  const n=r.clone().sub(center).normalize();
  const crown=s(n.y,.23,.78),fore=s(z,.014,.115),back=s(-z,.001,.042)*(1-crown);
  const hairline=s(valid(r),0,.008);
  const silver=rand()<cut.grey*(.28+1.42*(1-crown)*s(Math.abs(x),.032,.067));
  const tint=pigment(r,.68+.57*rand()).lerp(steel,silver?.12+.30*rand():0);
  const brightness=(.48+.93*rand()**2)*(.82+.34*grain(r))*(.87+.13*crown);
  const length=mix(cut.side,cut.length,crown)*(.82+rand()*.33);
  const parted=cut.part!==0;
  const split=part+.005*Math.sin(z*39)+.0014*Math.sin(z*236);
  const direction=parted?(x<split?-1:1):Math.sign(cut.sweep);
  const div=parted?Math.abs(x-part):.1;
  const partFade=s(div,.0003,.0065);
  const steep=fore*s(n.y,.18,.49);
  const sideFlow=direction*(parted?.55+Math.abs(cut.sweep)*.83:Math.abs(cut.sweep)*1.4);
  const forward=cut.style==='crop'&&id!=='can-8480069';
  const flow=V(sideFlow*(crown*.92+steep*.65)+side*(.07+.21*loose),
    -.87*(1-crown)+.32*steep,forward&&fore>.7?.81:-.67-crown*.65);
  if(id==='rus-malkin'&&fore>.7)flow.z+=1.7*s(n.y,.42,.65);
  if(id==='rus-8483525'&&fore>.65&&x<.025)flow.z+=1.57;
  if(id==='rus-panarin'&&x>.024&&x<.056&&z>.097)flow.z+=1.8;
  if(id==='can-8480069'||id==='can-8482093')flow.x+=.61*Math.sin(365*x+173*z);
  flow.x+=.13*(rand()-.5);flow.z+=.17*(rand()-.5);
  flow.addScaledVector(n,-flow.dot(n)).normalize();
  const across=V().crossVectors(flow,n).normalize();
  const fine=rand()<.42||silver&&rand()<.32;
  const spread=helmet?.00081:buzz?.00042:silverSides?.00066:.00111;
  const width=spread*(fine?.15:.64+.59*rand())*(.3+.7*hairline)*
   (buzz?1-.89*s(Math.abs(x),.009,.042)*s(z,.03,.11):1);
  const travelled=helmet?.001*Math.min(length,back?28:8):.001*Math.min(95,length);
  const fringe=helmet?0:cut.style==='buzz'?.4:1;
  const phase=rand()*.97+Math.sin(x*221+z*136)*3.5;
  const baseLift=helmet?.00095:.001*(mix(Math.min(17,cut.side*.25+1),volume,crown)+steep*1.3);
  const lift=baseLift*(.71+.29*rand()+.21*grain(r))*(.62+.38*partFade)*(.71+.29*hairline);
  const begin=positions.length/3;
  let last=null;
  for(let j=0;j<=segments;j++){
   const f=j/segments;
   const wav=fringe*(curly?.0018:wave?.003:.0037)*swirl*Math.sin(phase+f*pi*(curly?3.6:wave?2.3:1.1))*Math.sin(f*2.4)*Math.min(1,length/38);
   const path=r.clone().addScaledVector(flow,travelled*f).addScaledVector(across,wav);
   const projected=j?sampler.project(path,{point:root.p,normal:n}):{point:root.p,normal:n};
   const N=unitNormal(projected.point);
   const drop=back*.00043*cut.back*s(f,.21,1);
   const bulge=lift*(.14*f+Math.sin(f*2.73))+.0009+(curly&&!helmet?.0058*Math.sin(phase+f*9.3)*Math.sin(f*pi):0);
   // Keep the long side-swept locks on the hair side of the forehead.
   const below=projected.rest&&projected.rest.z>.088&&!forward?-valid(projected.rest):0;
   const p=projected.point.clone().addScaledVector(N,bulge*(1-s(below,.0005,.004))-.003*s(below,.002,.005));
   p.y-=drop;p.z-=drop*.18;
   if((loose||curly)&&x*x>.0016&&z<.032){
    const tail=s(f,.35,1)*(1-crown);
    p.y-=.00024*cut.back*tail;
    p.z-=.007*tail;
    p.x+=side*(.003+drop*.13)*tail*Math.sin(phase+f*3);
   }
   // Keep a guide from leaping across the ear cut or a hole in the scalp.
   if(last&&p.distanceTo(last)>.023)p.sub(last).setLength(.014).add(last);
   last=p.clone();
   const axis=V().crossVectors(flow,N).normalize();
   const half=width*(.95+.22*Math.sin(f*pi))*(1-.98*f**2);
   const l=brightness*(.55+.69*Math.sin(f*pi*.87));
   for(const sign of [-1,1]){
    const q=p.clone().addScaledVector(axis,sign*half);
    const normal=N.clone().addScaledVector(axis,.19*sign).normalize();
    put(q,normal,tint,l*(sign===1?1.15:.82));
   }
   if(j){const i=begin+2*j;indices.push(i-2,i-1,i,i-1,i+1,i)}
  }
 }
 // Long cuts continue over the collar. A continuous strip beneath the locks
 // keeps the centre of the nape covered when the tips curl away from the neck.
 if(cut.back>=24){
  const steps=helmet?6:11,columns=helmet?44:88,layers=helmet?112:650;
  const curl=curly?1.5:loose?.95:.63;
  const tail=(u,f,fluff)=>{
   const theta=u*1.49,d=Math.cos(theta),a=Math.sin(theta);
   const length=.001*cut.back*(.88+.17*d+.09*Math.sin(14*theta));
   const root=helmet?1.545:1.568;
   const end=1.514+.017*(1-d)-length;
   const turn=.001*cut.side*(.14+.24*curl)*(1-d);
   const fan=s(f,.26,.97);
   const flick=.004*curl*Math.sin(theta*11+f*6.5)*fan;
   const x=a*(.061+.007*s(f,0,.38)+turn*fan+.006*Math.sin(f*pi)+fluff+flick);
   const z=.016-(.061+.018*s(f,0,.42)+fluff-.004*fan)*d+.009*fan+flick;
   return V(x,mix(root,end,f)+.004*fan*Math.sin(u*15),z);
  };
  for(let i=0;i<=columns;i++){
   const u=(2*i/columns-1)*.97,normal=V(Math.sin(1.49*u),0,-Math.cos(1.49*u));
   for(let j=0;j<=steps;j++){
    const t=j/steps,f=t*(.79+.045*Math.sin(u*29));
    put(tail(u,f,-.002),normal,color,.46+.16*Math.sin(pi*t));
    const v=positions.length/3-1;
    if(i&&j)indices.push(v-steps-2,v-1,v-steps-1,v-1,v,v-steps-1);
   }
  }
  for(let i=0;i<layers;i++){
   const u=rand()*2-1,phase=rand()*6.28,reach=.82+.2*rand();
   const depth=rand()*.008,width=(helmet?.0042:.0018)*(.22+.87*rand()),light=.46+.73*rand();
   for(let j=0;j<=steps;j++){
    const t=j/steps,f=t*reach,ang=u+.048*curl*Math.sin(u*12+f*5+phase*.35)*t;
    const p=tail(ang,f,depth*Math.sin(2.2*f)+.002*Math.sin(phase+6*f)*t);
    for(const side of [-1,1]){
     const yaw=ang*1.49,axis=V(Math.cos(yaw),0,Math.sin(yaw));
     const n=V(Math.sin(yaw),.12*Math.cos(f*5),-Math.cos(yaw)).addScaledVector(axis,.22*side).normalize();
     put(p.clone().addScaledVector(axis,side*width*(1-t**3)),n,color,light*(.68+.36*Math.sin(t*pi)));
    }
    const v=positions.length/3-2;
    if(j)indices.push(v-2,v-1,v,v-1,v+1,v);
   }
  }
 }
 if(!helmet)looseLocks56({id,sampler,rand,positions,indices,put,color});
 const g=new T.BufferGeometry();
 for(const [key,data] of [['position',positions],['color',colors],['normal',normals]])
  g.setAttribute(key,new T.Float32BufferAttribute(data,3));
 g.setIndex(indices);g.computeBoundingSphere();
 return g;
}
export function setHair56(head,id,helmet=true){
 if(!head||!cuts56[id])return;
 const key=helmet?'scalp-game56':'scalp-full56';
 const hair=head.children.find(o=>o.name===key);
 for(const o of head.children)if(o.name.startsWith('scalp-'))o.visible=o===hair;
 if(hair||cuts56[id].style==='bald')return hair;
 const skin=head.children.find(o=>o.material?.name==='Skin');
 if(!skin)return;
 const geometry=hairGeometry56(skin,id,helmet);
 if(!geometry)return;
 const obj=new T.Mesh(geometry,material);obj.name=key;obj.userData.sharedFace=true;head.add(obj);return obj;
}
