import {BufferAttribute} from './vendor/three.module.js';
import {padEdge71} from './pad-edge71.js';

// Rebuild only the flexible strips of the IR40 match sweater and shorts.
// Original indices (including the mask sockets) stay stable. New midpoints
// are shared on both incident faces. No per-frame tessellation or uploads.
const done=new WeakSet();
function fade(x,a,b){
 const w=Math.min(1,Math.max(0,(x-a)/(b-a)));
 return w*w*(3-2*w);
}
export function knit69(g){
 if(done.has(g))return;
 const a=g.attributes,P=a.position,J=a.skinIndex,W=a.skinWeight,ix=g.index.array;
 const side=J.array.findIndex((j,n)=>n%4===0&&j===4);
 if(side<0)return;
 const hand=P.getX(side/4)<0?1:-1;
 const first=P.count,mid=new Map(),edges=[],faces=[];
 function flexible(i){
  const j=J.getX(i);
  return j===1||j===2||j>=4&&j<=7||j===11||j===12;
 }
 function edge(i,j){
  if(!flexible(i)||!flexible(j))return -1;
  const u=Math.min(i,j),v=Math.max(i,j),key=u*first+v;
  const x=P.getX(i),y=P.getY(i),z=P.getZ(i);
  if(y>1.47||P.getY(j)>1.47)return -1;
  const len=(x-P.getX(j))**2+(y-P.getY(j))**2+(z-P.getZ(j))**2;
  if(len<.024**2||len>.14**2)return -1;
  if(J.getX(i)===J.getX(j)&&W.getX(i)>.997&&W.getX(j)>.997&&
   !(len>.031**2&&Math.abs(x)>.16&&y>1.01&&y<1.38))return -1;
  if(mid.has(key))return mid.get(key);
  const at=first+edges.length;
  edges.push([u,v]);mid.set(key,at);return at;
 }
 function pair(a,b,c,ab,bc){
  faces.push(a,ab,c,ab,b,bc,ab,bc,c);
 }
 for(let i=0;i<ix.length;i+=3){
  const a=ix[i],b=ix[i+1],c=ix[i+2];
  const u=edge(a,b),v=edge(b,c),w=edge(c,a);
  if(u>=0&&v>=0&&w>=0)faces.push(a,u,w,u,b,v,w,v,c,u,v,w);
  else if(u>=0&&v>=0)pair(a,b,c,u,v);
  else if(v>=0&&w>=0)pair(b,c,a,v,w);
  else if(w>=0&&u>=0)pair(c,a,b,w,u);
  else if(u>=0)faces.push(a,u,c,u,b,c);
  else if(v>=0)faces.push(b,v,a,v,c,a);
  else if(w>=0)faces.push(c,w,b,w,a,b);
  else faces.push(a,b,c);
 }
 for(const [name,attr] of Object.entries(a)){
  const src=attr.array,d=attr.itemSize,dst=new src.constructor((first+edges.length)*d);
  dst.set(src);
  for(let n=0;n<edges.length;n++){
   const [u,v]=edges[n];
   for(let j=0;j<d;j++)dst[(first+n)*d+j]=name==='skinIndex'||name==='skinWeight'?src[u*d+j]:(src[u*d+j]+src[v*d+j])*.5;
  }
  g.setAttribute(name,new BufferAttribute(dst,d,attr.normalized));
 }
 const pos=a.position,bones=a.skinIndex,weights=a.skinWeight;
 function bind(i,j,w,l,t,m=0,r=0,n=0,s=0){
  // The fabric shader relies on the dominant joint in slot zero.
  if(t>w){[w,t]=[t,w];[j,l]=[l,j]}
  if(r>w){[w,r]=[r,w];[j,m]=[m,j]}
  if(s>w){[w,s]=[s,w];[j,n]=[n,j]}
  bones.setXYZW(i,j,l,m,n);
  weights.setXYZW(i,w,t,r,s);
 }
 for(let i=0;i<pos.count;i++){
  const j=bones.getX(i),x=pos.getX(i)*hand,y=pos.getY(i),w=Math.abs(x);
  if(j===11||j===12||j===1&&y<.93){
   const leg=1-fade(y,.695,.934),left=fade(x,-.099,.099);
   bind(i,1,1-leg,11,leg*(1-left),12,leg*left);
  }else if(j===1||j===2||j>=4&&j<=7){
   if(y>1.53)continue;
   const junction=fade(w,.148,.367)*(1-fade(y,1.34,1.53));
   const blend=fade(y,1.045,1.162);
   const arm=(j>=4?1-blend:0)+blend*junction;
   const forearm=1-fade(y,1.046,1.255);
   const torso=fade(y,.941,1.176),upper=x<0?4:6;
   bind(i,2,(1-arm)*torso,1,(1-arm)*(1-torso),upper,arm*(1-forearm),upper+1,arm*forearm);
  }
 }
 g.setIndex(faces);
 padEdge71(g,hand);
 done.add(g);
}
