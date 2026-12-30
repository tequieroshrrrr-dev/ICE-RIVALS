import * as THREE from './vendor/three.module.js';
import {placeSkateFromAnkle} from './leg-boot-fit.js';
import {fixHumanEyeMaterials} from './eye-material-fix.js';
import {updateGameHelmetDetail} from './game-render-detail.js';

// Anatomical referee assembled from the project's MakeHuman rig, fitted
// garment, downloaded helmet and skates. Coordinates are metres, +Z forward.
// The old atmosphere limb meshes remain hidden animation targets only.
const clamp=THREE.MathUtils.clamp;
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

function filterTriangles(geometry,accept){
  const p=geometry.attributes.position,index=geometry.index,keep=[];
  for(let k=0;k<index.count;k+=3){const ids=[index.getX(k),index.getX(k+1),index.getX(k+2)];if(accept(ids,p))keep.push(...ids);}
  geometry.setIndex(keep);geometry.computeBoundingBox();geometry.computeBoundingSphere();
  return geometry;
}

function cloneMaterial(material){return Array.isArray(material)?material.map(m=>m.clone()):material.clone();}
function resetMorphs(mesh){mesh.geometry.morphAttributes={};mesh.morphTargetInfluences=[];mesh.morphTargetDictionary={};}

// Prints are evaluated in undeformed garment coordinates. They remain attached
// to the cloth when the referee bends or extends his arms to signal.
function decorateShirt(material,index){
  const back=document.createElement('canvas');back.width=512;back.height=512;
  const ctx=back.getContext('2d');ctx.clearRect(0,0,512,512);
  ctx.fillStyle='#12161b';ctx.fillRect(54,46,404,362);
  ctx.fillStyle='#f1f2ee';ctx.font='bold 305px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(28+index*13),256,247);
  const number=new THREE.CanvasTexture(back);number.colorSpace=THREE.SRGBColorSpace;number.name=`official-number-${index}`;
  material.onBeforeCompile=shader=>{
    shader.uniforms.officialNumber={value:number};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 refereeRest;\nvarying vec3 vRefereeRest;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRefereeRest=refereeRest;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRefereeRest;\nuniform sampler2D officialNumber;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 r=vRefereeRest;
      float arm=smoothstep(.20,.29,abs(r.x));
      // Vertical torso stripes become longitudinal sleeve stripes around the
      // upper/lower arm axis, instead of turning into horizontal zebra bands.
      vec3 elbow=vec3(sign(r.x)*.331,1.140,.020);
      vec3 shoulder=vec3(sign(r.x)*.170,1.320,.019);
      vec3 wrist=vec3(sign(r.x)*.453,1.016,.183);
      vec3 axis=normalize(mix(elbow-shoulder,wrist-elbow,smoothstep(.28,.36,abs(r.x))));
      vec3 origin=mix(shoulder,elbow,smoothstep(.28,.36,abs(r.x)));
      vec3 radial=r-origin-axis*dot(r-origin,axis);
      float sleeveAngle=atan(radial.z,radial.y);
      float stripe=mix(r.x/.044,sleeveAngle*1.91,arm);
      float wave=sin(stripe*3.14159265);
      float edge=max(fwidth(wave),.025);
      float white=smoothstep(-edge,edge,wave);
      diffuseColor.rgb=mix(vec3(.013,.017,.022),vec3(.84,.86,.85),white);
      // A seam and shallow zipper divide the two front panels.
      if(r.z>.085&&abs(r.x)<.010&&r.y>1.29)diffuseColor.rgb=vec3(.018,.023,.029);
      if(r.y<1.015)diffuseColor.rgb=vec3(.018,.022,.028);
      float armDistance=dot(r-shoulder,normalize(elbow-shoulder));
      ${index<2?'if(arm>.72&&armDistance>.090&&armDistance<.172)diffuseColor.rgb=vec3(.95,.19,.014);':''}
      float cuffDistance=length(wrist-elbow)-dot(r-elbow,normalize(wrist-elbow));
      if(abs(r.x)>.32&&cuffDistance<.035)diffuseColor.rgb=vec3(.018,.022,.028);
      vec2 uv=vec2((.15-r.x)/.30,(r.y-1.13)/.26);
      if(r.z<-.055&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){
        vec4 n=texture2D(officialNumber,uv);diffuseColor.rgb=mix(diffuseColor.rgb,n.rgb,n.a);
      }
    `);
  };
  material.customProgramCacheKey=()=>`referee-anatomical-shirt-v1-${index<2?'referee':'linesman'}`;
  material.userData.refereeNumberTexture=number;
}

function decoratePants(material){
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 refereeRest;\nvarying vec3 vRefereeRest;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRefereeRest=refereeRest;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRefereeRest;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 r=vRefereeRest;
      float seam=1.-smoothstep(.001,.0035,abs(r.z-.020));
      if(abs(r.x)>.16&&r.y>.25&&r.y<1.01)diffuseColor.rgb*=1.-.24*seam;
      if(r.y>.976)diffuseColor.rgb*=.72;
      float pocket=abs(r.y-(.96-(abs(r.x)-.10)*.56));
      if(abs(r.x)>.095&&abs(r.x)<.22&&r.z>.085&&pocket<.0025)diffuseColor.rgb*=.45;
    `);
  };
  material.customProgramCacheKey=()=> 'referee-anatomical-pants-v1';
}

/**
 * Required: game.refereeHumanTemplate is a SkeletonUtils clone of the raw body
 * before the player pipeline removes hands. game.humanTemplate supplies jersey.
 * update(ref,dt) is called AFTER atmosphere poseRef updates its hidden targets.
 * The returned group must be a child of ref.root; never clone it with Object3D
 * clone alone (use game.cloneHuman for an independent review skeleton).
 */
export function createRefereeModel(game,index=0){
  if(!game.refereeHumanTemplate||!game.humanTemplate||!game.cloneHuman)return null;
  const group=new THREE.Group();group.name=`Anatomical referee ${index+1}`;
  group.userData.characterRole='referee';group.userData.assetVersion='layered-referee-v1';
  const root=game.cloneHuman(game.refereeHumanTemplate);root.name='Official anatomical human';
  root.scale.setScalar(1.08);root.position.y=.075;group.add(root);
  const bones=new Map(),rest=new Map(),ownedGeometry=new Set(),ownedMaterial=new Set();
  let body;
  root.traverse(o=>{
    if(o.isBone){bones.set(o.name,o);rest.set(o.name,o.quaternion.clone());}
    if(!o.isMesh)return;
    o.geometry=o.geometry.clone();ownedGeometry.add(o.geometry);resetMorphs(o);
    o.material=cloneMaterial(o.material);for(const m of [].concat(o.material))ownedMaterial.add(m);
    o.frustumCulled=false;o.castShadow=true;o.receiveShadow=true;
    if(o.isSkinnedMesh&&o.material.name==='Skin')body=o;
  });
  if(!body)throw new Error('Referee requires the complete anatomical Skin mesh');
  fixHumanEyeMaterials(root,THREE);
  const rawGeometry=body.geometry.clone(),skin=body.skeleton;
  const shaderFabric=kind=>{
    const mat=new THREE.MeshStandardMaterial({color:kind==='pants'?0x1a2027:0xffffff,roughness:.88,metalness:0});
    game.freeEquipment?.cloth(mat,kind==='pants'?'shorts':'jersey');
    if(mat.normalScale)mat.normalScale.setScalar(.13);
    ownedMaterial.add(mat);return mat;
  };
  const attachSkin=(geometry,material,name,skeleton=skin,bindMatrix=body.bindMatrix)=>{
    const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name=name;
    mesh.bind(skeleton,bindMatrix.clone());mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
    root.add(mesh);ownedGeometry.add(geometry);return mesh;
  };
  // Hidden body removal is deterministic, not a depth-bias trick: no torso or
  // legs can poke through cloth. Neck, anatomical palms and all fingers remain.
  const weights=rawGeometry.attributes.skinWeight,indices=rawGeometry.attributes.skinIndex;
  const exposed=new Uint8Array(rawGeometry.attributes.position.count);
  for(let i=0;i<exposed.length;i++){
    let hand=0;for(let j=0;j<4;j++){const name=skin.bones[indices.array[i*4+j]]?.name||'';if(/^(hand|index|middle|ring|pinky|thumb)_/.test(name))hand+=weights.array[i*4+j];}
    exposed[i]=hand>.08||rawGeometry.attributes.position.getY(i)>1.405?1:0;
  }
  filterTriangles(body.geometry,ids=>ids.some(i=>exposed[i]));
  body.geometry.deleteAttribute('color');body.material.vertexColors=false;
  body.material.roughness=.66;

  // Full length tailored trousers retain the source hip, knee and ankle weights.
  // Radial allowance is modest and reduced at the crotch; this is NOT a pair of
  // unweighted cylinders and is independent from the skater's padded shorts.
  const pantsGeometry=rawGeometry.clone();resetMorphs({geometry:pantsGeometry});
  // Rest-pose fingers lie below the waist. A height-only selection therefore
  // duplicated both hands as black trouser fabric, visibly creating gloves.
  // Select the anatomical lower-body domain as well as its vertical bounds.
  const trouserVertex=new Uint8Array(rawGeometry.attributes.position.count);
  for(let i=0;i<trouserVertex.length;i++){
    let upperBodyWeight=0;
    for(let j=0;j<4;j++){
      const name=skin.bones[indices.array[i*4+j]]?.name||'';
      if(/^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb|neck|head)/.test(name))upperBodyWeight+=weights.array[i*4+j];
    }
    trouserVertex[i]=upperBodyWeight<.00001?1:0;
  }
  filterTriangles(pantsGeometry,(ids,p)=>ids.every(i=>trouserVertex[i]&&p.getY(i)>.155&&p.getY(i)<1.035));
  pantsGeometry.deleteAttribute('color');
  const p=pantsGeometry.attributes.position,n=pantsGeometry.attributes.normal;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),inner=1-ease(.02,.09,Math.abs(x));
    const hip=ease(.66,.91,y),allowance=(.023+.014*hip)*(1-inner*.72*ease(.60,.83,y));
    const fold=.0028*Math.sin(y*48+Math.abs(x)*14)*Math.sin(y*22+z*16)*(1-ease(.88,1.02,y));
    p.setXYZ(i,x+n.getX(i)*(allowance+fold),y,z+n.getZ(i)*(allowance+fold));
  }
  pantsGeometry.setAttribute('refereeRest',p.clone());pantsGeometry.computeVertexNormals();
  const pantsMaterial=shaderFabric('pants');decoratePants(pantsMaterial);
  const pants=attachSkin(pantsGeometry,pantsMaterial,'Official tailored full-length trousers');pants.userData.refereeLayer='pants';

  let donor;game.humanTemplate.traverse(o=>{if(o.isSkinnedMesh&&o.userData.hockeyLayer==='jersey'&&!donor)donor=o;});
  if(!donor)throw new Error('Referee requires the fitted long sleeve jersey');
  const cloth=donor.geometry.clone();cloth.deleteAttribute('color');cloth.morphAttributes={};
  const cp=cloth.attributes.position;
  for(let i=0;i<cp.count;i++){
    let x=cp.getX(i),y=cp.getY(i),z=cp.getZ(i);
    const trunk=(1-ease(.19,.29,Math.abs(x)))*(1-ease(1.20,1.33,y));
    const tuck=(1-ease(.99,1.18,y))*trunk;
    x*=1-.13*tuck;z=.018+(z-.018)*(1-.18*tuck);
    // The waist blend stays continuous across side seams and the lowest sleeve
    // vertices. A hard x cutoff would tear the shirt outline at +/- 26 cm.
    y+=(1.005+(y-.82)*.32-y)*trunk*(1-ease(1.06,1.14,y));
    cp.setXYZ(i,x,y,z);
  }
  // The hockey donor stops 31-39mm before the wrist for a gauntlet. Bare-handed
  // officials need a symmetrical cuff ending just above the wrist instead.
  // Extend only the distal sleeve axially; do not inflate it or stretch fingers.
  for(const side of [-1,1]){
    const elbow=V(side*.33117,1.13956,.02006),wrist=V(side*.4531,1.01553,.18323);
    const axis=wrist.clone().sub(elbow).normalize(),vertices=[];
    let distal=-Infinity;
    for(let i=0;i<cp.count;i++){
      const point=V().fromBufferAttribute(cp,i),offset=point.clone().sub(wrist),along=offset.dot(axis);
      const radial=offset.addScaledVector(axis,-along).length();
      if(point.x*side>.35&&along>-.12&&radial<.10){vertices.push([i,point,along]);distal=Math.max(distal,along);}
    }
    if(Number.isFinite(distal))for(const [i,point,along]of vertices){point.addScaledVector(axis,(-.009-distal)*ease(-.12,distal,along));cp.setXYZ(i,point.x,point.y,point.z);}
  }
  cloth.setAttribute('refereeRest',cp.clone());cloth.computeVertexNormals();
  const jerseySkeleton=new THREE.Skeleton(donor.skeleton.bones.map(b=>bones.get(b.name)),donor.skeleton.boneInverses.map(m=>m.clone()));
  const shirtMaterial=shaderFabric('shirt');decorateShirt(shirtMaterial,index);
  const shirt=attachSkin(cloth,shirtMaterial,'Official striped referee jersey',jerseySkeleton,donor.bindMatrix);shirt.userData.refereeLayer='jersey';

  const black=new THREE.MeshStandardMaterial({color:0x11151b,roughness:.72});
  const metal=new THREE.MeshStandardMaterial({color:0x9ba2a7,metalness:.85,roughness:.29});
  ownedMaterial.add(black);ownedMaterial.add(metal);
  // Small real geometry details, bound to the same skeleton as the garment.
  const rigidSkin=(geometry,material,name,bone='spine_03')=>{
    const count=geometry.attributes.position.count,boneIndex=skin.bones.indexOf(bones.get(bone));
    const ids=new Uint16Array(count*4),ws=new Float32Array(count*4);
    for(let i=0;i<count;i++){ids[i*4]=boneIndex;ws[i*4]=1;}
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(ids,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(ws,4));
    return attachSkin(geometry,material,name);
  };
  // Collar ring hugs the neck; two modest lapels replace the old floating torus.
  const collar=new THREE.TorusGeometry(.066,.009,8,48,Math.PI*1.73);collar.rotateX(Math.PI/2);collar.rotateY(Math.PI);collar.scale(1,1,.94);collar.translate(0,1.424,.012);
  rigidSkin(collar,black,'Ribbed collar','neck_01');
  const zipper=new THREE.BoxGeometry(.012,.115,.004);zipper.translate(0,1.355,.122);rigidSkin(zipper,black,'Quarter zip placket');
  const zipPull=new THREE.BoxGeometry(.009,.017,.006);zipPull.translate(0,1.387,.126);rigidSkin(zipPull,metal,'Zipper pull');
  const neckCord=new THREE.CatmullRomCurve3([V(-.043,1.414,.074),V(-.035,1.34,.139),V(0,1.275,.151),V(.036,1.34,.139),V(.043,1.414,.074)]);
  rigidSkin(new THREE.TubeGeometry(neckCord,36,.0018,6,false),black,'Whistle lanyard');
  const whistle=new THREE.CylinderGeometry(.010,.010,.024,12);whistle.rotateX(Math.PI/2);whistle.translate(0,1.274,.157);rigidSkin(whistle,metal,'Referee whistle');
  const buckle=new THREE.BoxGeometry(.031,.025,.006);buckle.translate(0,1.006,.147);rigidSkin(buckle,metal,'Belt buckle','spine_01');

  const equipment=game.equipmentFactory({team:'CAN',number:28+index*13});
  const helmet=equipment.helmet,skates=equipment.skates;
  helmet.traverse(o=>{if(o.isMesh){
    o.material=cloneMaterial(o.material);for(const m of [].concat(o.material))ownedMaterial.add(m);
    if(/^HelmetShell_/.test(o.name)||(!o.material.transparent&&o.material.color)){
      o.material.color.setHex(0x15191d);o.material.roughness=.28;o.material.metalness=.08;
    }
  }});
  group.add(helmet,skates.L,skates.R);
  for(const skate of Object.values(skates))skate.traverse(o=>{if(o.isMesh){o.material=cloneMaterial(o.material);for(const m of [].concat(o.material))ownedMaterial.add(m);}});
  group.updateMatrixWorld(true);
  const headBind=group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bones.get('head').getWorldQuaternion(new THREE.Quaternion()));
  const human={root,bones,rest,gear:{...equipment,helmet,skates},skateContactPoints:{L:game._skateContactPoints(skates.L),R:game._skateContactPoints(skates.R)},footTargets:{}};
  const rig={group,human,goalie:false};
  const target=V(),pole=V(),localQuaternion=new THREE.Quaternion();
  const handAxes={};
  for(const side of ['l','r']){
    const hand=bones.get(`hand_${side}`),middle=bones.get(`middle_01_${side}`);
    handAxes[side]=middle.getWorldPosition(V()).sub(hand.getWorldPosition(V())).normalize().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()).invert());
  }

  function update(ref,dt=0){
    for(const [name,b]of bones)b.quaternion.copy(rest.get(name));
    root.position.set(0,.075+(ref.body?.position.y||0),0);root.rotation.set(0,0,0);
    const forward=ref.body?.rotation.x||0;
    bones.get('spine_01')?.rotateX(forward*.6);bones.get('spine_02')?.rotateX(forward*.4);
    bones.get('neck_01')?.rotateX(-forward*.65);bones.get('head')?.rotateX(-forward*.35);
    // A relaxed bare hand, not the fully clenched hockey glove pose.
    for(const [name,b]of bones)if(/^(index|middle|ring|pinky)_0[123]_/.test(name))b.rotateX(/_01_/.test(name)?.16:.22);
    group.updateMatrixWorld(true);
    for(const leg of ref.legs||[]){
      const side=leg.side>0?'L':'R',suffix=side.toLowerCase();
      const pose={yaw:leg.boot.rotation.y,pitch:0,roll:0};
      target.set(leg.boot.position.x,.12,leg.boot.position.z);
      game._groundedAnkleTarget(rig,side,target,pose);
      game._solveHumanLimb(rig,`thigh_${suffix}`,`calf_${suffix}`,`foot_${suffix}`,target,pole.set(0,0,1));
      const ankle=game._humanLocal(rig,`foot_${suffix}`);
      const toe=group.localToWorld(ankle.clone().add(V(0,-.045,.15).applyAxisAngle(V(0,1,0),pose.yaw)));
      game._aimBone(group,bones.get(`foot_${suffix}`),bones.get(`ball_${suffix}`),toe);
      placeSkateFromAnkle(skates[side],ankle,pose);
    }
    for(const arm of ref.arms||[]){
      const suffix=arm.side>0?'l':'r';
      target.copy(arm.hand.getWorldPosition(V()));group.worldToLocal(target);
      // Legacy target is palm center. The anatomical wrist sits ~70mm above it
      // in idle; extended signals keep their wrist on the same line as forearm.
      const lowerEnd=arm.lower.getWorldPosition(V());group.worldToLocal(lowerEnd);
      const fore=target.clone().sub(lowerEnd).normalize();target.addScaledVector(fore,-.055);
      game._solveHumanLimb(rig,`upperarm_${suffix}`,`lowerarm_${suffix}`,`hand_${suffix}`,target,pole.set(arm.side,-.1,-.25));
      // Orient fingers along the actual forearm and leave a slight natural curl.
      const hand=bones.get(`hand_${suffix}`),forearm=bones.get(`lowerarm_${suffix}`);
      const direction=hand.getWorldPosition(V()).sub(forearm.getWorldPosition(V())).normalize();
      const world=hand.getWorldQuaternion(new THREE.Quaternion());
      const current=handAxes[suffix].clone().applyQuaternion(world);
      world.premultiply(new THREE.Quaternion().setFromUnitVectors(current,direction));
      hand.quaternion.copy(hand.parent.getWorldQuaternion(localQuaternion).invert().multiply(world));
    }
    group.updateMatrixWorld(true);
    const head=game._humanLocal(rig,'head');
    const rotation=group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bones.get('head').getWorldQuaternion(new THREE.Quaternion())).multiply(headBind.clone().invert());
    helmet.quaternion.copy(rotation);helmet.position.copy(head).add(V(...(helmet.userData.headOffset||[0,.052,.015])).applyQuaternion(rotation));
    group.updateMatrixWorld(true);
    if(game.gameplayOptimizations){const distance=game.camera.position.distanceTo(group.getWorldPosition(target));game.freeEquipment?.updateLOD(group,distance,{performanceMode:game.fast120||game.quality==='low'});updateGameHelmetDetail(helmet,distance,{enabled:game.quality==='low'});}
  }
  const dispose=()=>{for(const g of ownedGeometry)g.dispose();for(const m of ownedMaterial){m.userData.refereeNumberTexture?.dispose();m.dispose();}rawGeometry.dispose();};
  group.userData.refereeModel={version:1,anatomical:true,bareHands:true,source:'MakeHuman CC0 + credited free equipment; fitted referee clothing'};
  return {group,update,dispose,rig};
}
