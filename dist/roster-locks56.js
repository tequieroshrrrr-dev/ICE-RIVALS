import {Vector3 as V} from './vendor/three.module.js';
import {SCALP_ORIGIN as origin} from './hair-groom-shapes.js';

// Uncompressed locks specified by the player's visible silhouette in the
// portrait. These are grown from the fitted scalp, never from a plane.
const waves={
 'rus-8479410':[1.13,1.9,.72],
 'rus-panarin':[.6,1.05,.43],
 'rus-8482177':[1.18,2.25,1],
 'rus-vasilevskiy':[.61,1.2,1.15],
 'rus-8478048':[1.12,1.6,.93],
 'can-8479542':[.96,1.76,.88],
 'can-8484801':[.82,1.22,.8]
};
const spikes=new Set(['can-8480069','can-8482093']);
export const looseCuts56=[...Object.keys(waves),...spikes,'rus-kucherov','rus-8483525','rus-malkin'];
const point=(x,y,z)=>new V(x,y,z).multiplyScalar(.001);
export function looseLocks56({id,sampler,rand,positions,indices,put,color}){
 const wave=waves[id],spike=spikes.has(id);
 if(!wave&&!spike&&id!=='rus-8483525'&&id!=='rus-malkin')return;
 const pick=(x,y,z)=>sampler.project(origin.clone().add(point(x,y,z)),null)?.point;
 const pi=Math.PI,noise=()=>rand()*2-1;
 function clump(base,curve,hairs,steps,spread,shade){
  if(!base)return;
  for(let strand=0;strand<hairs;strand++){
   const offset=point(noise(),noise(),noise()).multiplyScalar(spread);
   const tint=shade*(.5+rand()*.88),length=.86+.17*rand();
   const width=.00021+.00071*rand(),phase=rand()*pi*2;
   let previous=null;
   for(let j=0;j<=steps;j++){
    const t=j/steps,f=t*length;
    const p=base.clone().add(curve(f)).addScaledVector(offset,.66+.45*Math.sin(f*pi)-.31*f);
    p.x+=.00071*Math.sin(t*pi*2+phase);
    const n=p.clone().sub(origin).normalize();
    const tangent=previous?p.clone().sub(previous):curve(.04).sub(curve(0));
    const cross=new V().crossVectors(tangent,n).normalize();
    previous=p;
    const radius=width*(1-t**2.8);
    for(const side of [-1,1]){
     const norm=n.clone().addScaledVector(cross,side*.28).normalize();
     put(p.clone().addScaledVector(cross,side*radius),norm,color,tint*(.61+.53*Math.sin(t*pi)));
    }
    const k=positions.length/3-2;
    if(j)indices.push(k-2,k-1,k,k-1,k+1,k);
   }
  }
 }
 if(wave){
  const [volume,loops,length]=wave;
  for(const side of [-1,1])for(let i=0;i<57;i++){
   const cur=2*pi*rand(),front=rand(),high=rand(),base=pick(73*side,18+high*49,-40+front*97);
   const bend=(6+5*rand())*volume,drop=(28+21*rand())*length+high*11;
   const direction=noise()>.1?1:-1;
   clump(base,t=>{
    const phase=cur+t*loops*pi*direction,w=Math.sin(t*pi*.77);
    return point(side*(t*(4+17*high)+w*(9*volume+bend*Math.sin(phase))),
     -t*drop+w*(6+8*Math.cos(phase)),-t*(9+7*front)+w*11*Math.cos(phase));
   },13,11,3.8,1.01);
  }
 }
 if(spike){
  for(let i=0;i<94;i++){
   const x=noise()*53,z=rand()*83-9;
   const lift=(13+13*rand())*(1-.38*Math.abs(x/53));
   const off=noise()*12+(id==='can-8480069'?-5:0);
   const base=pick(x,85,z),lean=rand()*23+3;
   clump(base,t=>point(t*(off+.24*x)+4*Math.sin(t*pi),t*lift+6*Math.sin(t*pi),-t*lean+3*Math.sin(t*pi)),12,7,3.6,i%5===1?1.54:1.02);
  }
 }
 if(id==='rus-8483525'||id==='rus-malkin'){
  const long=id==='rus-8483525';
  for(let i=0;i<30;i++){
   const x=rand()*27-4,base=pick(x,69,86),depth=rand()*6,drop=long?22:4;
   clump(base,t=>point(-t*(long?35+x*.7:24+x*.4),-t*drop+(5+depth)*Math.sin(t*pi*1.45),
     t*7+(10+depth)*Math.sin(t*pi*.87)),15,10,3.5,.98);
  }
 }
 if(id==='rus-panarin'){
  for(let i=0;i<8;i++){
   const base=pick(24+rand()*9,72,88),w=rand()*7,drop=37+rand()*9;
   clump(base,t=>point((31+w)*t+2*Math.sin(2*pi*t),-drop*t+5*Math.sin(1.72*pi*t),
    -3*t+10*Math.sin(pi*t)),9,12,2.5,1.15);
  }
 }
}
