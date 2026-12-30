// Derived data for a garment whose pose-space edits affect a fixed vertex set.
// These helpers do not change skinning, positions, contact margins or topology.
export function createPartialNormalUpdater(geometry, movingIds) {
  const position=geometry.attributes.position,normal=geometry.attributes.normal;
  if(position.isInterleavedBufferAttribute||normal?.isInterleavedBufferAttribute||position.itemSize!==3||normal?.itemSize!==3)
    return {update:()=>geometry.computeVertexNormals(),triangleCount:(geometry.index?.count||position.count)/3};
  geometry.computeVertexNormals();
  const normals=geometry.attributes.normal,base=normals.array.slice(),points=position.array,index=geometry.index?.array;
  const moving=new Uint8Array(position.count),touched=new Uint8Array(position.count),count=index?index.length:position.count;
  for(const id of movingIds)moving[id]=1;
  for(let i=0;i<count;i+=3){
    const a=index?index[i]:i,b=index?index[i+1]:i+1,c=index?index[i+2]:i+2;
    if(moving[a]||moving[b]||moving[c])touched[a]=touched[b]=touched[c]=1;
  }
  // Include the stationary fringe triangles as well: an affected vertex's
  // normal needs every incident face, in the same order as Three.js.
  const triangles=[],offsets=[];
  for(let i=0;i<position.count;i++)if(touched[i])offsets.push(i*3);
  for(let i=0;i<count;i+=3){
    const a=index?index[i]:i,b=index?index[i+1]:i+1,c=index?index[i+2]:i+2;
    if(touched[a]||touched[b]||touched[c])triangles.push(a*3,b*3,c*3);
  }
  const faces=new Uint32Array(triangles),affected=new Uint32Array(offsets),out=normals.array;
  return {triangleCount:faces.length/3,vertexCount:affected.length,update(){
    // Restore raw stationary normals too. Seam smoothing performed by the
    // caller must not accumulate across frames.
    out.set(base);
    for(const a of affected)out[a]=out[a+1]=out[a+2]=0;
    for(let i=0;i<faces.length;i+=3){
      const a=faces[i],b=faces[i+1],c=faces[i+2];
      const cbx=points[c]-points[b],cby=points[c+1]-points[b+1],cbz=points[c+2]-points[b+2];
      const abx=points[a]-points[b],aby=points[a+1]-points[b+1],abz=points[a+2]-points[b+2];
      const x=cby*abz-cbz*aby,y=cbz*abx-cbx*abz,z=cbx*aby-cby*abx;
      for(let k=0;k<3;k++){const o=faces[i+k];if(touched[o/3]){out[o]+=x;out[o+1]+=y;out[o+2]+=z;}}
    }
    for(const a of affected){const x=out[a],y=out[a+1],z=out[a+2],scale=1/(Math.sqrt(x*x+y*y+z*z)||1);out[a]=x*scale;out[a+1]=y*scale;out[a+2]=z*scale;}
    normals.needsUpdate=true;
  }};
}

// A rectangular cross-section needs edge/plane intersections only. Shared
// triangle edges contribute identical extrema and can be visited once.
export function createSectionEdges(triangles) {
  const seen=new Set(),edges=[];
  for(let i=0;i<triangles.length;i+=3)for(let k=0;k<3;k++){
    const a=triangles[i+k],b=triangles[i+(k+1)%3],key=a<b?`${a},${b}`:`${b},${a}`;
    if(!seen.has(key)){seen.add(key);edges.push(a,b);}
  }
  return new Uint32Array(edges);
}

export function updateRectangularSections(points,edges,minY,step,centerX,centerZ,boundsX,boundsZ) {
  const rows=boundsX.length;boundsX.fill(0);boundsZ.fill(0);
  for(let i=0;i<edges.length;i+=2){
    const a=edges[i],b=edges[i+1],ay=points[a+1],by=points[b+1],dy=by-ay;
    if(Math.abs(dy)<1e-7)continue;
    const first=Math.max(0,Math.ceil((Math.min(ay,by)-minY)/step)),last=Math.min(rows-1,Math.floor((Math.max(ay,by)-minY)/step));
    for(let r=first;r<=last;r++){
      const t=(minY+r*step-ay)/dy;if(t<0||t>1)continue;
      const x=Math.abs(points[a]+(points[b]-points[a])*t-centerX),z=Math.abs(points[a+2]+(points[b+2]-points[a+2])*t-centerZ);
      boundsX[r]=Math.max(boundsX[r],x);boundsZ[r]=Math.max(boundsZ[r],z);
    }
  }
}
