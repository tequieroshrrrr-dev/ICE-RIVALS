import * as T from './vendor/three.module.js';

// Extend the shipped character in place. Original bones, joint attachments,
// geometry, UVs and animation channels remain the source of its movement.
export const ADDED_RIG_BONES=Object.freeze(['l','r'].flatMap(side=>[
 'scapula_'+side,'upperarm_twist_01_'+side,'upperarm_twist_02_'+side,
 'lowerarm_twist_01_'+side,'lowerarm_twist_02_'+side
]));
const clamp=T.MathUtils.clamp,wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));

function makeDefinitions(h){
 const definitions=[];
 for(const side of ['l','r']){
  const clavicle=h.bones.get('clavicle_'+side),upper=h.bones.get('upperarm_'+side);
  if(!clavicle||!upper)throw Error('Native arm rig is missing '+side);
  definitions.push({name:'scapula_'+side,driver:clavicle,kind:'scapula',side,offset:upper.position.clone().multiplyScalar(.55).add(new T.Vector3(0,-.015,-.015)),upper});
  for(const [part,childName]of [['upperarm','lowerarm'],['lowerarm','hand']]){
   const driver=h.bones.get(part+'_'+side),child=h.bones.get(childName+'_'+side);
   if(!driver||!child||child.parent!==driver)throw Error('Expected the original native arm hierarchy: '+part+'_'+side);
   const axis=child.position.clone().normalize();
   for(const [index,position,fraction]of [[1,.25,0],[2,.65,.5]])definitions.push({name:part+'_twist_0'+index+'_'+side,driver,kind:'twist',side,offset:child.position.clone().multiplyScalar(position),axis,twistFraction:fraction});
  }
 }
 return definitions;
}

function extendMesh(mesh,definitions){
 const source=mesh.skeleton,index=mesh.geometry.attributes.skinIndex,weight=mesh.geometry.attributes.skinWeight,position=mesh.geometry.attributes.position;
 if(!source||!index||!weight||!position)return null;
 const byName=new Map(source.bones.map((b,i)=>[b.name,i])),drivers=new Map();
 for(const definition of definitions){const i=byName.get(definition.driver.name);if(i===undefined)continue;const row=drivers.get(i)||[];row.push(definition);drivers.set(i,row);}
 if(!drivers.size)return null;
 const oldSlots=new Map(),newIndex=new Uint16Array(index.count*4),newWeight=new Float32Array(weight.count*4),stats={mesh:mesh.name,vertices:position.count,changedVertices:0,influences:Object.fromEntries(definitions.map(d=>[d.name,0]))};
 const point=new T.Vector3(),local=new T.Vector3(),helperIndex=new Map(definitions.map((d,i)=>[d.name,source.bones.length+i]));
 for(let vertex=0;vertex<position.count;vertex++){
  oldSlots.clear();for(let j=0;j<4;j++){const amount=weight.getComponent(vertex,j),bone=index.getComponent(vertex,j);if(amount>0)oldSlots.set(bone,(oldSlots.get(bone)||0)+amount);}
  // Preserve every source influence group. Leave four-slot blends and the
  // shoulder/elbow seams alone; only a small interior share goes to a helper.
  const candidates=[...oldSlots].filter(([bone])=>drivers.has(bone)).sort((a,b)=>Math.abs(b[1]-a[1])<1e-7?a[0]-b[0]:b[1]-a[1]);
  let replacement;
  if(candidates.length){
   const [driverIndex,amount]=candidates[0],rows=drivers.get(driverIndex);
   if(rows[0].kind==='scapula'){
    if(oldSlots.size<4)replacement=[[driverIndex,amount*.8],[helperIndex.get(rows[0].name),amount*.2]];
   }else{
    point.fromBufferAttribute(position,vertex).applyMatrix4(mesh.bindMatrix);local.copy(point).applyMatrix4(source.boneInverses[driverIndex]);
    const length=rows[0].offset.length()/.25,t=clamp(Math.round(local.dot(rows[0].axis)/length*1e6)/1e6,0,1),ids=[helperIndex.get(rows[0].name),helperIndex.get(rows[1].name),driverIndex],section=t<.5?0:1,u=section===0?t*2:(t-.5)*2;
    const radial=local.clone().addScaledVector(rows[0].axis,-local.dot(rows[0].axis)).length(),upper=rows[0].driver.name.startsWith('upperarm_'),radialWeight=1-T.MathUtils.smoothstep(radial,upper?.065:.055,upper?.10:.08);
    const share=.25*T.MathUtils.smoothstep(t,.12,.30)*(1-T.MathUtils.smoothstep(t,.70,.95))*radialWeight,selected=t<.48?ids[0]:ids[1];
    if(oldSlots.size<4&&share>1e-8)replacement=[[driverIndex,amount*(1-share)],[selected,amount*share]];
   }
   if(replacement){oldSlots.delete(driverIndex);for(const [bone,amount]of replacement)if(amount>0)oldSlots.set(bone,(oldSlots.get(bone)||0)+amount);stats.changedVertices++;}
  }
  let slot=0;for(const [bone,amount]of oldSlots){if(slot>=4)throw Error('Native rig extension exceeded four skin influences');newIndex[vertex*4+slot]=bone;newWeight[vertex*4+slot]=amount;if(bone>=source.bones.length)stats.influences[definitions[bone-source.bones.length].name]++;slot++;}
 }
 if(!stats.changedVertices)return null;
 const inverses=source.boneInverses.map(m=>m.clone());
 for(const definition of definitions){const driverIndex=byName.get(definition.driver.name);if(driverIndex===undefined)throw Error('Native mesh lacks a required arm inverse bind');inverses.push(new T.Matrix4().makeTranslation(-definition.offset.x,-definition.offset.y,-definition.offset.z).multiply(source.boneInverses[driverIndex]));}
 mesh.geometry=mesh.geometry.clone();mesh.geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(newIndex,4));mesh.geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(newWeight,4));
 const skeleton=new T.Skeleton([...source.bones,...definitions.map(d=>d.bone)],inverses);mesh.bind(skeleton,mesh.bindMatrix.clone());
 mesh.userData.nativeRigExtension={sourceBones:source.bones.length,addedBones:definitions.length};return stats;
}

export function extendNativeRig(h){
 if(h.rigExtension)return h.rigExtension;
 const originalBoneNames=[...h.bones.keys()],definitions=makeDefinitions(h),meshes=[];
 for(const definition of definitions){
  if(h.bones.has(definition.name))throw Error('Native rig already contains '+definition.name);
  const bone=new T.Bone();bone.name=definition.name;bone.position.copy(definition.offset);bone.userData={nativeRigHelper:true,sourceBone:definition.driver.name,helperKind:definition.kind,twistFraction:definition.twistFraction};
  definition.driver.add(bone);definition.bone=bone;definition.restDriver=h.rest.get(definition.driver.name).clone();
  h.bones.set(bone.name,bone);h.rest.set(bone.name,bone.quaternion.clone());
 }
 h.root.traverse(mesh=>{if(mesh.isSkinnedMesh)meshes.push(mesh);});
 const meshStats=meshes.map(mesh=>extendMesh(mesh,definitions)).filter(Boolean);
 const state={originalBoneNames,addedBoneNames:definitions.map(d=>d.name),definitions,meshStats,enabled:true,sourceBoneCount:originalBoneNames.length,boneCount:h.bones.size};
 h.rigExtension=state;h.root.updateMatrixWorld(true);return state;
}

export function updateNativeRigExtension(h,{enabled=h.rigExtension?.enabled??true}={}){
 const state=h.rigExtension;if(!state)return;
 state.enabled=enabled;const memory=h.ikBendPlanes||(h.ikBendPlanes=new Map()),twists=new Map();
 for(const definition of state.definitions){
  const {bone,driver}=definition;bone.quaternion.identity();if(!enabled)continue;
  if(definition.kind==='scapula'){
   const child=definition.upper,axis=child.children.find(o=>o.name==='lowerarm_'+definition.side)?.position;
   if(axis){const rest=h.rest.get(child.name),restDirection=axis.clone().normalize().applyQuaternion(rest),direction=axis.clone().normalize().applyQuaternion(child.quaternion),side=definition.side==='l'?1:-1;
    bone.quaternion.setFromEuler(new T.Euler(0,clamp((direction.z-restDirection.z)*.035,-.045,.045),side*clamp((direction.y-restDirection.y)*.045,-.055,.055)));
   }
   continue;
  }
  let angle=twists.get(driver.name);
  if(angle===undefined){
   const delta=definition.restDriver.clone().invert().multiply(driver.quaternion).normalize(),axis=definition.axis,dot=delta.x*axis.x+delta.y*axis.y+delta.z*axis.z,norm=Math.hypot(dot,delta.w),key='rig-extension:'+driver.name,previous=memory.get(key);
   if(norm<1e-7)angle=previous?.angle||0;
   else{const wrapped=wrap(2*Math.atan2(dot/norm,delta.w/norm));angle=previous?previous.angle+wrap(wrapped-previous.wrapped):wrapped;memory.set(key,{angle,wrapped});}
   twists.set(driver.name,angle);
  }
  // Existing weights were authored for a single arm bone. Limit the added
  // correction until a separately sculpted twist deformation is approved.
  bone.quaternion.setFromAxisAngle(definition.axis,-clamp(angle,-.35,.35)*(1-definition.twistFraction));
 }
}
