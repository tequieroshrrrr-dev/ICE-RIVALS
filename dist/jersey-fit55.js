import {Matrix4,Vector3,DynamicDrawUsage} from './vendor/three.module.js';

function constrainEdges(xyz,edge,limitSq,flags,passes){
 for(let pass=0;pass<passes;pass++){
  for(let j=0;j<limitSq.length;j++){
   const a=edge[j*2],b=edge[j*2+1];
   const x=xyz[b]-xyz[a],y=xyz[b+1]-xyz[a+1],z=xyz[b+2]-xyz[a+2];
   const d=x*x+y*y+z*z;
   if(d<=limitSq[j])continue;
   // Each bit marks one movable endpoint. A pair shares the correction.
   const mask=flags[j],w=(1-Math.sqrt(limitSq[j]/d))*(mask===3 ? .59 : 1);
   if(mask&1){xyz[a]+=x*w;xyz[a+1]+=y*w;xyz[a+2]+=z*w;}
   if(mask&2){xyz[b]-=x*w;xyz[b+1]-=y*w;xyz[b+2]-=z*w;}
  }
 }
}

// Solve each strip of the actual sleeve, from the sewn armhole to its cuff.
// Rebuild from bind coordinates each time, including on a direct replay seek.
export function sleeveConstraints(mesh){
 const {position,uv,skinIndex,skinWeight}=mesh.geometry.attributes;
 // Reuse each guide transform for every vertex with identical weights.
 // Shoulder blends also include the chest as the third influence.
 const {bones,boneInverses}=mesh.skeleton,pose=bones.map(()=>new Matrix4());
 const rings=new Map(),rows=[],columns=new Map(),matrices=new Map(),lookup=[];
 for(let i=0;i<position.count;i++){
  const v=uv.getY(i);
  if(v>.5)continue;
  const u=uv.getX(i),side=u>.5,angle=(u-(side ? .501 : .001))/.498;
  // Weld the duplicate UV cut within each ring, keeping both UVs.
  const key=(side?1e6:0)+Math.round(angle*100000)%100000;
  if(!columns.has(key))columns.set(key,[]);
  const chain=columns.get(key),prev=chain.at(-1);
  if(prev&&v===prev.v){
   (prev.duplicates??=[]).push(i);lookup[i]=prev;continue;
  }
  const rest=new Vector3().fromBufferAttribute(position,i);
  const code=skinIndex.getX(i)+':'+skinWeight.getX(i)+':'+skinWeight.getY(i);
  if(!matrices.has(code))matrices.set(code,{i,m:new Matrix4()});
  const segment=prev?Math.max(.006,rest.distanceTo(prev.rest)):0;
  const circle=v+(side?1:0);
  if(!rings.has(circle))rings.set(circle,[]);
  const r={raw:new Vector3(),i,v,offset:rows.length*3,duplicates:null,rest,point:new Vector3(),m:matrices.get(code).m,
   length:(prev?.length||0)+segment,limit:1.16*segment,free:v<.497&&v>.045};
  rings.get(circle).push(r);rows.push(r);chain.push(r);lookup[i]=r;
 }
 const cross=Array.from(rings.values());
 const grids=Array.from(columns.values()),transforms=Array.from(matrices.values());
 const endpoints=[],limits=[],mobility=[],seen=new Set(),index=mesh.geometry.index.array;
 for(let k=0;k<index.length;k+=3)for(let j=0;j<3;j++){
  const a=lookup[index[k+j]],b=lookup[index[k+(j+1)%3]];
  if(!a||!b||a===b||(!a.free&&!b.free))continue;
  const code=Math.min(a.i,b.i)*position.count+Math.max(a.i,b.i);
  if(seen.has(code))continue;seen.add(code);
  const length=Math.max(.006,a.rest.distanceTo(b.rest))*1.18;
  endpoints.push(a.offset,b.offset);limits.push(length*length);
  mobility.push((a.free?1:0)|(b.free?2:0));
 }
 // Keep triangle order: each edge consumes the corrections from the previous
 // edge in the same pass. Preserve double precision until the final GPU write.
 const edge=Uint32Array.from(endpoints),limitSq=Float64Array.from(limits);
 const xyz=new Float64Array(rows.length*3),flags=Uint8Array.from(mobility);
 const delta=new Vector3(),end=new Vector3(),move=new Vector3();
 // The lower-detail model spans twice the fabric length between rings.
 // Start it closer to the limited strip, then use fewer edge sweeps.
 const fine=grids[0].length>32;
 position.setUsage(DynamicDrawUsage);
 return ()=>{
  for(let j=0;j<pose.length;j++)pose[j].multiplyMatrices(bones[j].matrix,boneInverses[j]);
  for(const {i,m} of transforms){
   const v=m.elements;v.fill(0);
   for(let j=4*i;j<4*i+4;j++){
    const w=skinWeight.array[j];if(!w)continue;
    const e=pose[skinIndex.array[j]].elements;
    for(let t=0;t<16;t++)v[t]+=e[t]*w;
   }
  }
  for(const r of rows)r.raw.copy(r.point.copy(r.rest).applyMatrix4(r.m));
  for(const chain of grids){
   // Propagate limited extension toward the cuff. Pay back any residual
   // along the whole strip by rest length so it cannot snap at the elbow.
   let k=1;
   for(;k<chain.length;k++){
    const {point:p,limit,free}=chain[k],q=chain[k-1].point;
    if(!free)end.copy(p);
    const d=delta.subVectors(p,q).lengthSq();
    if(d>limit*limit)p.copy(q).addScaledVector(delta,limit/Math.sqrt(d));
    if(!free)break;
   }
   const last=chain[k];
   delta.subVectors(end,last.point);
   for(let j=1;j<k;j++)chain[j].point.addScaledVector(delta,chain[j].length/last.length);
   last.point.copy(end);
  }
  // A free strip can cross the inside of a bent elbow. Preserve the
  // fitted cross section around the translated centre of each ring.
  for(const circle of cross){
   if(!circle[0].free)continue;
   end.set(0,0,0);
   for(const r of circle)end.add(r.point).sub(r.raw);
   end.divideScalar(circle.length);
   const k=.37+(fine ? .47 : .21)*Math.max(0,Math.min(1,(.378-circle[0].v)/.16));
   for(const r of circle)r.point.lerp(move.copy(r.raw).add(end),k);
  }
  for(const {point:p,offset:i} of rows){
   xyz[i]=p.x;xyz[i+1]=p.y;xyz[i+2]=p.z;
  }
  constrainEdges(xyz,edge,limitSq,flags,fine?6:4);
  // Return the solved points to bind space exactly once. Avoid a hard
  // per-vertex displacement cutoff: it opens holes in adjacent triangles.
  for(const {m} of transforms)m.invert();
  for(const r of rows)if(r.free){
   if(r.m.elements[15])move.fromArray(xyz,r.offset).applyMatrix4(r.m);
   else move.copy(r.rest);
   position.setXYZ(r.i,move.x,move.y,move.z);
   if(r.duplicates)for(const i of r.duplicates)position.setXYZ(i,move.x,move.y,move.z);
  }
  position.needsUpdate=true;
 };
}
