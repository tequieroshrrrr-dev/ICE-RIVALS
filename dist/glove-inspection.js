import * as T from './vendor/three.module.js';

// The inspection uses the same authored meshes and local finger rotations as
// the player, with its own bind-pose bones. An animated player's forearm must
// not twist a standalone product preview into the current skating pose.
export function createGloveInspection(entry){
  const model=entry.model,source=entry.shell.skeleton,root=new T.Group(),bones=source.bones.map(b=>{const n=new T.Bone();n.name=b.name;return n;}),ids=new Map(source.bones.map((b,i)=>[b,i])),restWorld=source.boneInverses.map(m=>m.clone().invert());
  source.bones.forEach((b,i)=>{
    const parent=ids.get(b.parent),local=parent===undefined?restWorld[i]:source.boneInverses[parent].clone().multiply(restWorld[i]);local.decompose(bones[i].position,bones[i].quaternion,bones[i].scale);(parent===undefined?root:bones[parent]).add(bones[i]);
  });
  const group=new T.Group();group.name='Anatomical player glove inspection';
  const sources=[entry.shell,entry.pads].filter(Boolean),temporary=sources.map(sourceMesh=>{
    const skeleton=new T.Skeleton(bones,source.boneInverses.map(m=>m.clone())),mesh=new T.SkinnedMesh(sourceMesh.geometry,sourceMesh.material);mesh.bind(skeleton,model.sourceBindMatrix.clone());root.add(mesh);
    const geometry=sourceMesh.geometry.clone();geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');group.add(new T.Mesh(geometry,sourceMesh.material));return mesh;
  });
  let previous=-1;
  function update(curl){
    curl=T.MathUtils.clamp(curl,0,1);if(curl===previous)return;previous=curl;
    for(const digit of entry.digits)for(let i=0;i<3;i++){const id=ids.get(digit.bones[i]);if(id===undefined)continue;bones[id].quaternion.copy(digit.rest[i]);if(digit.closed)bones[id].quaternion.slerp(digit.closed[i],curl);}
    root.updateMatrixWorld(true);
    const matrix=model.frame.clone().invert().multiply(model.sourceBindMatrix),point=new T.Vector3();
    temporary.forEach((sourceMesh,i)=>{sourceMesh.skeleton.update();const geometry=group.children[i].geometry,p=geometry.attributes.position;
      for(let vertex=0;vertex<p.count;vertex++){sourceMesh.getVertexPosition(vertex,point);point.applyMatrix4(matrix);p.setXYZ(vertex,point.x,point.y,point.z);}
      p.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();
    });
  }
  update(0);
  return{group,update,dispose(){for(const mesh of group.children)mesh.geometry.dispose();for(const mesh of temporary)mesh.skeleton.dispose();group.removeFromParent();}};
}
