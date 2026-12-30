// Keep the inner knitted upper edge beneath the pants on the fitted source rig.
// Apply once to the private gaiter mesh after its UVs are authored. Source assets,
// triangle topology, UVs and all skin influences remain unchanged.
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function fitGaiterUnderPants(mesh,sourcePosition){
  if(mesh.userData.gaiterUnderlap)return mesh.userData.gaiterUnderlap;
  const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal;
  if(!p||!n||!sourcePosition||p.count!==sourcePosition.count)throw Error('Gaiter underlap requires matching source vertices');
  let affected=0;
  for(const id of new Set(g.index.array)){
    const x=p.getX(id),y=p.getY(id),z=p.getZ(id);
    const region=(1-smooth(.055,.09,Math.abs(x)))*smooth(-.02,.005,z);
    const distance=.006*smooth(.58,.64,sourcePosition.getY(id))*region;
    if(distance===0)continue;
    p.setXYZ(id,x-n.getX(id)*distance,y-n.getY(id)*distance,z-n.getZ(id)*distance);affected++;
  }
  p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
  return mesh.userData.gaiterUnderlap={affected,inset:.006};
}
