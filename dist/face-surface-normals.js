const references=new WeakMap();
// Smooth only seams that were smooth in the source. Do not weld the geometry,
// change UVs, or smooth across the intentional inside/outside mouth edges.
export function recomputeFaceNormals(mesh,playerId,authoredNormals){
 const geometry=mesh.geometry;
 if(!authoredNormals&&playerId!=='rus-ovechkin'){geometry.computeVertexNormals();return;}
 let reference=authoredNormals||references.get(geometry);
 if(!reference){reference=geometry.attributes.normal.clone();references.set(geometry,reference);}
 geometry.computeVertexNormals();
 const normal=geometry.attributes.normal,position=geometry.attributes.scanBasePosition||geometry.attributes.faceReferencePosition||geometry.attributes.position,buckets=new Map();
 for(let i=0;i<position.count;i++)if(position.getY(i)>1.425){
  const key=[position.getX(i),position.getY(i),position.getZ(i)].map(v=>Math.round(v*1e6)).join(':');
  let list=buckets.get(key);if(!list){list=[];buckets.set(key,list);}list.push(i);
 }
 for(const list of buckets.values())if(list.length>1){
  const values=list.map(i=>[normal.getX(i),normal.getY(i),normal.getZ(i)]);
  list.forEach((i,k)=>{const sum=[...values[k]];for(let j=0;j<list.length;j++)if(j!==k){const b=list[j],dot=reference.getX(i)*reference.getX(b)+reference.getY(i)*reference.getY(b)+reference.getZ(i)*reference.getZ(b);if(dot>.999)for(let c=0;c<3;c++)sum[c]+=values[j][c];}
   const length=Math.hypot(...sum)||1;normal.setXYZ(i,...sum.map(v=>v/length));});
 }
 normal.needsUpdate=true;
}
