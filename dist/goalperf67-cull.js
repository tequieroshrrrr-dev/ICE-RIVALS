import * as T from './vendor/three.module.js';

// Only the specific skinned outfit created by match-rig48.bindClothes is
// eligible. Constrain the actual animated points, not just the player's feet.
const rest=new WeakMap(),identity=new T.Matrix4(),local=new T.Box3(),world=new T.Box3();
const center=new T.Vector3(),extent=new T.Vector3(),point=new T.Vector3();
const pose=new T.Matrix4(),rootMatrix=new T.Matrix4(),projection=new T.Matrix4();
const primary=new T.Frustum(),mirror=new T.Frustum(),broad=new T.Sphere(new T.Vector3(),4);
const cameraCopy=new T.PerspectiveCamera();
function bounds(mesh,count){
  const g=mesh.geometry,{position:p,skinIndex:ids,skinWeight:w}=g.attributes;
  if(!p||!ids||!w||g.morphAttributes.position?.length||p.itemSize!==3||
     ids.itemSize!==4||w.itemSize!==4||p.count!==w.count||p.count!==ids.count||
     p.isInterleavedBufferAttribute||w.isInterleavedBufferAttribute||ids.isInterleavedBufferAttribute)return null;
  let prev=rest.get(g);
  if(!prev||prev.count!==count||prev.ids!==ids||prev.w!==w||prev.iv!==ids.version||prev.wv!==w.version){
    for(let i=0;i<w.count;i++){
      let sum=0;
      for(let j=0;j<4;j++){
        const index=ids.getComponent(i,j),weight=w.getComponent(i,j);
        if(!Number.isInteger(index)||index<0||index>=count||!(weight>=0))return null;
        sum+=weight;
      }
      if(!(Math.abs(sum-1)<1e-5))return null;
    }
    prev={count,ids,w,iv:ids.version,wv:w.version,box:new T.Box3()};
    rest.set(g,prev);
  }
  // The sleeve solver increments position.version on every update.
  if(prev.p!==p||prev.pv!==p.version){
    prev.box.setFromBufferAttribute(p);
    prev.p=p;prev.pv=p.version;
  }
  return prev.box;
}

function outside(actor){
  const root=actor.mesh,kit=actor.kitFit.root,skin=kit.children[0]?.skeleton;
  if(!skin||kit.parent!==root||!root.matrixAutoUpdate||!root.matrixWorldAutoUpdate)return false;
  local.makeEmpty();
  for(const mesh of kit.children){
    const m=mesh.material;
    if(!mesh.isSkinnedMesh||mesh.skeleton!==skin||mesh.children.length||
       mesh.bindMode!==T.AttachedBindMode||!mesh.bindMatrix.equals(identity)||
       !m?.isMeshStandardMaterial||m.displacementMap||m.onBeforeCompile!==T.Material.prototype.onBeforeCompile||
       mesh.onBeforeRender!==T.Object3D.prototype.onBeforeRender)return false;
    const box=bounds(mesh,skin.bones.length);
    if(!box)return false;
    local.union(box);
  }
  return outsideHull(root,skin);
}

// Only suppress the draw for this skinned body. Child gear, faces and shadows
// must remain independent. The shader offsets vertices before skinning.
function outsideBody(a){
  const root=a.mesh,skin=root.skeleton,m=root.material,u=a.detail33?.value;
  if(!root.isSkinnedMesh||!root.matrixAutoUpdate||!root.matrixWorldAutoUpdate||
     root.layers.mask!==1||!skin||root.bindMode!==T.AttachedBindMode||
     !root.bindMatrix.equals(identity)||!m?.isMeshStandardMaterial||m.displacementMap||
     m.customProgramCacheKey()!=='match:equipment37'||!(Math.abs(u?.y)<=1&&Math.abs(u?.z)<=.15)||
     root.onBeforeRender!==T.Object3D.prototype.onBeforeRender)return false;
  const box=bounds(root,skin.bones.length);
  if(!box)return false;
  local.copy(box).expandByScalar(.20); // IR40 shaft recoil + garment flutter
  return outsideHull(root,skin);
}
function outsideHull(root,skin){
  if(local.isEmpty())return false;
  local.getCenter(center);local.getSize(extent).multiplyScalar(.5);
  rootMatrix.compose(root.position,root.quaternion,root.scale);
  world.makeEmpty();
  // Attached skinning cancels the garment's world matrix. A weighted vertex
  // is a convex combination of bone-transformed points. Bound every bone
  // against the union of the current garment boxes, including the sleeves.
  for(let i=0;i<skin.bones.length;i++){
    const bone=skin.bones[i];
    if(bone.parent!==root||bone.matrixAutoUpdate||!bone.matrixWorldAutoUpdate)return false;
    const e=pose.multiplyMatrices(rootMatrix,bone.matrix).multiply(skin.boneInverses[i]).elements;
    if(e[3]!==0||e[7]!==0||e[11]!==0||Math.abs(e[15]-1)>1e-8)return false;
    point.copy(center).applyMatrix4(pose);
    const x=Math.abs(e[0])*extent.x+Math.abs(e[4])*extent.y+Math.abs(e[8])*extent.z;
    const y=Math.abs(e[1])*extent.x+Math.abs(e[5])*extent.y+Math.abs(e[9])*extent.z;
    const z=Math.abs(e[2])*extent.x+Math.abs(e[6])*extent.y+Math.abs(e[10])*extent.z;
    if(!Number.isFinite(point.x+point.y+point.z+x+y+z))return false;
    world.min.x=Math.min(world.min.x,point.x-x);world.max.x=Math.max(world.max.x,point.x+x);
    world.min.y=Math.min(world.min.y,point.y-y);world.max.y=Math.max(world.max.y,point.y+y);
    world.min.z=Math.min(world.min.z,point.z-z);world.max.z=Math.max(world.max.z,point.z+z);
  }
  world.expandByScalar(.35); // generous margin for float32 skinning
  return !primary.intersectsBox(world)&&!mirror.intersectsBox(world);
}

// Collect first. The caller changes visibility only after all checks succeed.
export function offscreenGoalKits(r,players,shot,liveBodies=null){
  if((!liveBodies&&shot?.mode!=='goal-celebration')||!r.fast120||r.quality==='high'||
     r.renderer.shadowMap.enabled||r.renderer.xr?.isPresenting||!r.irActors||
     !r.camera.isPerspectiveCamera||r.camera.parent||!r.camera.matrixAutoUpdate||
     !r.scene.matrixWorldAutoUpdate||!r.scene.matrixWorld.equals(identity)||r.scene.parent||
     !r.scene.matrix.equals(identity)||r.scene.position.lengthSq()!==0||r.scene.quaternion.w!==1||
     r.scene.scale.x!==1||r.scene.scale.y!==1||r.scene.scale.z!==1)return null;
  const c=cameraCopy.copy(r.camera,false);
  c.updateMatrixWorld(true);
  primary.setFromProjectionMatrix(projection.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
  c.position.y=-c.position.y;c.up.set(0,-1,0);
  c.lookAt(r.cameraTarget.x,-r.cameraTarget.y,r.cameraTarget.z);c.updateMatrixWorld(true);
  mirror.setFromProjectionMatrix(projection.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
  const result=[];
  for(const p of players){
    const a=r.irActors.get(p.ir40),kit=a?.kitFit?.root;
    if(!a?.mesh.visible||a.mesh.parent!==r.scene)continue;
    broad.center.copy(a.mesh.position);broad.center.y+=1;
    if(primary.intersectsSphere(broad)||mirror.intersectsSphere(broad))continue;
    if(liveBodies&&outsideBody(a))liveBodies.push(a.mesh);
    if(!p.goalie&&kit?.visible&&outside(a))result.push(kit);
  }
  return result;
}
