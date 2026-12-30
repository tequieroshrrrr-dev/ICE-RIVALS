import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {getGrip} from './handedness.js';
import {readShaftFingerAnatomy,solveShaftHand} from './shaft-finger-ik.js';
import {buildPlayerGloveModel} from './player-glove-model.js';
import {applyCubeGrasp,getCubeGrasp} from './cube-grip-solver.js';
import {bindNativeBareHand} from './bare-hand-model.js';
import {getBareShaftGrasp,applyBareShaftGrasp} from './bare-shaft-grip.js';

// A glove is worn by the existing anatomical hand. Its leather uses the actual
// hand's topology and weights, and each protective finger pad follows its own
// phalanx. Neither the body nor any body visibility flag is changed here.
const DIGITS=['index','middle','ring','pinky','thumb'];
const X=new THREE.Vector3(1,0,0),V=(...p)=>new THREE.Vector3(...p);
const clamp=n=>Math.max(0,Math.min(1,Number.isFinite(n)?n:0));
const gripCache=new WeakMap();
const skinMaterial=o=>o?.isSkinnedMesh&&(Array.isArray(o.material)?o.material:o.material?[o.material]:[]).some(m=>m.name==='Skin');
function findSkin(root){let found=null;root?.traverse(o=>{if(!found&&skinMaterial(o))found=o;});return found;}
function restPoint(source,name,into=new THREE.Vector3()){
  const i=source.skeleton.bones.findIndex(b=>b.name===name);
  return i<0?null:into.setFromMatrixPosition(source.skeleton.boneInverses[i].clone().invert());
}

/** Maps the native wrist/MCP basis into the authored glove frame. No pose is
 * sampled: inverse bind matrices make calibration independent of current IK. */
export function getHandGloveCalibration(rig,side,{kind='field',sourceSkin}={}){
  const h=rig.human,suffix=side.toLowerCase(),hand=h.bones.get(`hand_${suffix}`),source=sourceSkin||findSkin(h.root);
  if(!hand||!source)return null;
  const i=source.skeleton.bones.findIndex(b=>b.name===hand.name);if(i<0)return null;
  const inverse=source.skeleton.boneInverses[i];
  const local=name=>restPoint(source,`${name}_01_${suffix}`)?.applyMatrix4(inverse);
  const middle=local('middle'),index=local('index'),pinky=local('pinky');if(!middle||!index||!pinky)return null;
  const forward=middle.clone().normalize(),across=index.sub(pinky).addScaledVector(forward,-index.dot(forward)).normalize();
  const normal=across.clone().cross(forward).normalize(),native=new THREE.Matrix4().makeBasis(across,forward,normal);
  // +Z is wrist -> knuckles for a shaft grip. On the mitt it is +Y, with the
  // anatomical dorsal surface behind the catching palm on either catching side.
  const targetAcross=kind==='catcher'?V(side==='L'?-1:1,0,0):V(0,-1,0);
  // The mitt's finger pocket slopes back behind its cupped catching surface;
  // a flat +Y hand pushes the fingertips through the 16 mm palm shell.
  const targetForward=kind==='catcher'?V(0,Math.cos(.35),-Math.sin(.35)):V((side==='L'?1:-1)*Math.sin(.22),0,Math.cos(.22));
  const targetNormal=targetAcross.clone().cross(targetForward),target=new THREE.Matrix4().makeBasis(targetAcross,targetForward,targetNormal);
  const restToGloveQ=new THREE.Quaternion().setFromRotationMatrix(target.multiply(native.invert()));
  return {restToGloveQ,forward,across,normal,targetForward,targetAcross,wristAnchor:kind==='catcher'?[0,-.076,-.034]:[0,0,kind==='field'?-.111:-.108]};
}

function extractHand(source,side,thickness=.0035){
  const src=source.geometry,si=src.attributes.skinIndex,sw=src.attributes.skinWeight,p=src.attributes.position,n=src.attributes.normal;
  if(!si||!sw||!p||!n)return null;
  const pattern=new RegExp(`^(hand|${DIGITS.join('|')})_(?:0[123]_)?${side.toLowerCase()}$`),ids=new Set();
  source.skeleton.bones.forEach((bone,i)=>{if(pattern.test(bone.name))ids.add(i);});
  const selected=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){let weight=0;for(let j=0;j<4;j++)if(ids.has(si.array[i*4+j]))weight+=sw.array[i*4+j];selected[i]=weight>.24?1:0;}
  const oldIndices=src.index?.array||Array.from({length:p.count},(_,i)=>i),map=new Map(),indices=[];
  for(let i=0;i<oldIndices.length;i+=3){const a=oldIndices[i],b=oldIndices[i+1],c=oldIndices[i+2];if(!(selected[a]&&selected[b]&&selected[c]))continue;for(const old of[a,b,c]){if(!map.has(old))map.set(old,map.size);indices.push(map.get(old));}}
  if(!indices.length)return null;
  const out=new THREE.BufferGeometry(),position=[],normal=[],uv=[],skinIndex=[],skinWeight=[],sourceVertices=[];
  for(const [old]of map){sourceVertices.push(old);const pt=V(p.getX(old),p.getY(old),p.getZ(old)),nn=V(n.getX(old),n.getY(old),n.getZ(old)).normalize();position.push(...pt.addScaledVector(nn,thickness));normal.push(...nn);uv.push(src.attributes.uv?.getX(old)||0,src.attributes.uv?.getY(old)||0);for(let j=0;j<4;j++){skinIndex.push(si.array[old*4+j]);skinWeight.push(sw.array[old*4+j]);}}
  // Inner leather and a sewn wrist lip make an actual shell, not an open skin
  // decal. The inner face is 0.8 mm outside the hand's native surface.
  const count=map.size,edges=new Map();
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){const a=indices[i+j],b=indices[i+(j+1)%3],key=a<b?`${a},${b}`:`${b},${a}`;if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);}
  for(let i=0;i<count;i++){position.push(position[i*3]-normal[i*3]*(thickness-.0008),position[i*3+1]-normal[i*3+1]*(thickness-.0008),position[i*3+2]-normal[i*3+2]*(thickness-.0008));normal.push(-normal[i*3],-normal[i*3+1],-normal[i*3+2]);uv.push(uv[i*2],uv[i*2+1]);for(let j=0;j<4;j++){skinIndex.push(skinIndex[i*4+j]);skinWeight.push(skinWeight[i*4+j]);}}
  const outerCount=indices.length;for(let i=0;i<outerCount;i+=3)indices.push(indices[i]+count,indices[i+2]+count,indices[i+1]+count);
  for(const [a,b]of edges.values())indices.push(a,b,a+count,b,b+count,a+count);
  out.setAttribute('position',new THREE.Float32BufferAttribute(position,3));out.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));out.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));out.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));out.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));out.setIndex(indices);out.userData={sourceVertices,outerVertices:count,leatherThickness:thickness-.0008};
  return out;
}

function fingerPads(source,side,calibration){
  const pieces=[],suffix=side.toLowerCase(),bones=source.skeleton.bones,handIndex=bones.findIndex(b=>b.name===`hand_${suffix}`),handRest=source.skeleton.boneInverses[handIndex].clone().invert();
  // Native Z has opposite anatomical meaning on the two mirrored hands.
  const dorsal=calibration.normal.clone().multiplyScalar(side==='L'?-1:1).transformDirection(handRest),meshInverse=source.bindMatrixInverse;
  const pad=(point,direction,length,width,depth,boneIndex,offset)=>{
    const geometry=new THREE.SphereGeometry(1,8,6),q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),direction);
    // Flattened, rounded rectangular protection, with a short flex gap at
    // each joint. Ellipsoid tips looked like separate balls on the fingers.
    const p=geometry.attributes.position;for(let i=0;i<p.count;i++)for(let axis=0;axis<3;axis++){const v=p.array[i*3+axis];p.array[i*3+axis]=Math.sign(v)*Math.pow(Math.abs(v),.48);}
    geometry.scale(width,length/2,depth);geometry.applyQuaternion(q);geometry.translate(...point.clone().addScaledVector(direction,length/2).addScaledVector(dorsal,offset));geometry.applyMatrix4(meshInverse);geometry.computeVertexNormals();
    const count=geometry.attributes.position.count,index=new Uint16Array(count*4),weight=new Float32Array(count*4);for(let i=0;i<count;i++){index[i*4]=boneIndex;weight[i*4]=1;}
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(index,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weight,4));pieces.push(geometry);
  };
  for(const digit of DIGITS)for(let segment=1;segment<=3;segment++){
    const name=`${digit}_0${segment}_${suffix}`,i=bones.findIndex(b=>b.name===name);if(i<0)continue;
    const matrix=source.skeleton.boneInverses[i].clone().invert(),point=V().setFromMatrixPosition(matrix),next=segment<3?restPoint(source,`${digit}_0${segment+1}_${suffix}`):null;
    const direction=next?next.clone().sub(point).normalize():V(0,1,0).transformDirection(matrix),length=next?next.distanceTo(point):digit==='thumb'?.025:.025;
    pad(point,direction,length*.79,digit==='thumb'?.012:.0095,.0042,i,.009);
    if(segment===1&&digit!=='thumb'){const wrist=V().setFromMatrixPosition(handRest),metacarpal=point.clone().lerp(wrist,.70),dir=point.clone().sub(metacarpal).normalize();pad(metacarpal,dir,point.distanceTo(metacarpal)*.93,.013,.009,handIndex,.018);}
  }
  const merged=mergeGeometries(pieces,false);for(const g of pieces)g.dispose();return merged;
}

function cloneLeather(part,kind){
  let source=null;part?.traverse(o=>{if(!source&&o.isMesh){const candidates=Array.isArray(o.material)?o.material:[o.material];source=candidates.find(m=>kind==='catcher'?/ivory|red-grained/.test(m.name):true)||candidates[0];}});
  const material=source?.clone()||new THREE.MeshStandardMaterial({color:0x333940,roughness:.8});material.name=`Anatomical ${kind} leather`;material.side=THREE.FrontSide;material.color=source?.color?.clone()||new THREE.Color(0x333940);material.normalMap=null;material.aoMap=null;material.metalness=0;material.roughness=Math.max(.6,material.roughness);return material;
}
function makeSkin(geometry,material,source,live,h,name){
  const mapped=source.skeleton.bones.map(b=>h.bones.get(b.name));if(mapped.some(b=>!b))throw new Error('Anatomical glove requires matching native skeleton bone names');
  const skeleton=new THREE.Skeleton(mapped,source.skeleton.boneInverses.map(m=>m.clone())),mesh=new THREE.SkinnedMesh(geometry,material);
  mesh.name=name;mesh.position.copy(live.position);mesh.quaternion.copy(live.quaternion);mesh.scale.copy(live.scale);mesh.bind(skeleton,source.bindMatrix.clone());mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
  mesh.userData={hockeyLayer:'gloves',anatomicalGlove:true};live.parent.add(mesh);return mesh;
}

function closedDigitPose(source,side,calibration,scale){
  let cache=gripCache.get(source);if(!cache){cache=new Map();gripCache.set(source,cache);}
  const key=`${side}:${scale.toFixed(5)}:${calibration.wristAnchor.join(',')}`;if(cache.has(key))return cache.get(key);
  const anatomy=readShaftFingerAnatomy(source,side,{restToGloveQ:calibration.restToGloveQ,wristAnchor:calibration.wristAnchor,scale}),field=calibration.wristAnchor[2]<-.110;
  // The field glove's inward suede is ~12 mm from the phalanx centre, not
  // the 20 mm dorsal foam thickness. The old 32/35 mm exclusion left distal
  // leather 8–10 mm away from the shaft. The thumb has a thicker contact pad.
  // These cached bounded joint solutions retain native wrist/MCP/bone lengths.
  // A field thumb closes over the index's blade-side flank. Returning its
  // distal elevation to the MCP plane drove the actual thumb sleeve through
  // the index even though both sleeves individually cleared the shaft. Keep
  // the native roots fixed and curl the thumb back around that outer flank.
  // The 32.2 mm source-space width is the two sewn sleeves (15 + 13 mm) plus
  // their bent joint/gusset envelope; scale it with the native finger roots.
  const thumbFlank=anatomy.chains.index.root[1]-anatomy.chains.thumb.root[1]-.0322*scale;
  const contact=field?{clearance:.024,targetRadius:.026,fingerOptions:{thumb:{clearance:.022,targetRadius:.0245,targetAngle:.7,
    elevationProfile:[-1,-.3,-.1],targetOffset:[0,thumbFlank,0],limits:[[-1.05,1.25],[-1.65,-.05],[-1.55,-.05],[.20,1.2]]}}}:{clearance:.028,targetRadius:.031};
  const solution=solveShaftHand(anatomy,contact),closed={};
  for(const [digit,finger]of Object.entries(solution.fingers)){
    let parent=calibration.restToGloveQ;closed[digit]=[];
    for(let i=0;i<3;i++){
      const restGlobal=new THREE.Quaternion().fromArray(anatomy.chains[digit].restQuaternions[i]),from=V(0,1,0).applyQuaternion(restGlobal).normalize(),to=V(...finger.directions[i]).normalize();
      const global=new THREE.Quaternion().setFromUnitVectors(from,to).multiply(restGlobal);closed[digit].push(parent.clone().invert().multiply(global).normalize());parent=global;
    }
  }
  const result={anatomy,solution,closed};cache.set(key,result);return result;
}

const hingeA=V(-.0594,-.06555,-.001),hingeB=V(.0189,.0608,-.04),hingeAxis=hingeB.clone().sub(hingeA).normalize();
const HINGE_GLSL=`
uniform float iceCatcherClosure;
uniform mat4 iceCatcherToRoot;
uniform mat4 iceCatcherFromRoot;
vec3 iceCatcherFold(vec3 p) {
  vec3 a=vec3(-.0594,-.06555,-.001), axis=normalize(vec3(.0783,.12635,-.039));
  vec3 rel=p-a;float across=dot(rel,normalize(vec3(-axis.y,axis.x,0.0)));
  float angle=-.70*iceCatcherClosure*tanh(across/.020)*smoothstep(-.112,-.055,p.y);
  return a+rel*cos(angle)+cross(axis,rel)*sin(angle)+axis*dot(axis,rel)*(1.0-cos(angle));
}
vec3 iceCatcherPosition(vec3 p){return (iceCatcherFromRoot*vec4(iceCatcherFold((iceCatcherToRoot*vec4(p,1.)).xyz),1.)).xyz;}
vec3 iceCatcherNormal(vec3 n,vec3 p){
  vec3 a=abs(n.z)<.85?vec3(0,0,1):vec3(1,0,0),t=normalize(cross(n,a)),b=cross(n,t);
  vec3 c=iceCatcherPosition(p),u=iceCatcherPosition(p+t*.0001)-c,v=iceCatcherPosition(p+b*.0001)-c;
  return normalize(cross(u,v));
}
`;

/** Independent CPU reference for validation/exporters; runtime uses uniforms. */
export function deformCatcherPoint(point,closure){
  const rel=point.clone().sub(hingeA),across=rel.dot(V(-hingeAxis.y,hingeAxis.x,0).normalize()),t=clamp((point.y+.112)/.057),angle=-.70*clamp(closure)*Math.tanh(across/.020)*t*t*(3-2*t);
  return rel.applyAxisAngle(hingeAxis,angle).add(hingeA);
}
function bindCatcher(catcher,ownedMaterials){
  if(!catcher)return null;
  const previousAnchor=catcher.userData.wristAnchor,closure={value:0},replaced=[];catcher.userData.wristAnchor=[0,-.076,-.034];catcher.updateWorldMatrix(true,true);
  const rootInverse=catcher.matrixWorld.clone().invert();
  catcher.traverse(mesh=>{
    if(!mesh.isMesh)return;for(let o=mesh;o&&o!==catcher;o=o.parent)if(o.name==='open-wrist-cuff')return;
    const original=mesh.material,oldDepth=mesh.customDepthMaterial,oldDistance=mesh.customDistanceMaterial,toRoot=rootInverse.clone().multiply(mesh.matrixWorld),uniforms={iceCatcherClosure:closure,iceCatcherToRoot:{value:toRoot},iceCatcherFromRoot:{value:toRoot.clone().invert()}},wrap=source=>{
      const material=source.clone(),oldHook=source.onBeforeCompile,oldKey=source.customProgramCacheKey?.bind(source);
      material.onBeforeCompile=(shader,renderer)=>{oldHook?.call(material,shader,renderer);Object.assign(shader.uniforms,uniforms);shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+HINGE_GLSL).replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=iceCatcherNormal(objectNormal,position);').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=iceCatcherPosition(transformed);');};
      material.customProgramCacheKey=()=>`${oldKey?.()||''}|anatomical-catcher-hinge-v1`;ownedMaterials.add(material);return material;
    };
    mesh.material=Array.isArray(original)?original.map(wrap):wrap(original);
    const depthSource=oldDepth||new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}),distanceSource=oldDistance||new THREE.MeshDistanceMaterial();
    mesh.customDepthMaterial=wrap(depthSource);mesh.customDistanceMaterial=wrap(distanceSource);if(!oldDepth)depthSource.dispose();if(!oldDistance)distanceSource.dispose();
    replaced.push({mesh,original,oldDepth,oldDistance,frustumCulled:mesh.frustumCulled});mesh.frustumCulled=false;
  });
  return {update(value){closure.value=clamp(value);},dispose(){catcher.userData.wristAnchor=previousAnchor;for(const {mesh,original,oldDepth,oldDistance,frustumCulled}of replaced){mesh.material=original;mesh.customDepthMaterial=oldDepth;mesh.customDistanceMaterial=oldDistance;mesh.frustumCulled=frustumCulled;}},uniform:closure};
}

/** Call once after rig.human exists, using the uncut raw Skin source. */
export function bindAnatomicalGloves(rig,{sourceSkin}={}){
  const h=rig.human,source=sourceSkin||findSkin(h?.root),live=findSkin(h?.root);if(!h||!source||!live)return null;
  if(h.anatomicalGloves)return h.anatomicalGloves;
  const grip=getGrip(rig.player||{goalie:rig.goalie}),entries={},ownedMaterials=new Set(),hidden=[],meshes=[],bareHandMeshes=[],bareVisibility=new Map(),parentQ=new THREE.Quaternion(),desired=new THREE.Quaternion(),rotation=new THREE.Quaternion();let disposed=false,bareEnabled=false;
  const catcher=bindCatcher(h.goalGear?.catcher,ownedMaterials);
  for(const side of ['L','R']){
    const kind=h.goalGear?(side===grip.catcherHand?'catcher':'blocker'):'field',part=kind==='catcher'?h.goalGear.catcher:kind==='blocker'?h.goalGear.blocker.getObjectByName('blocker-grip-glove'):h.gear.gloves[side];
    const calibration=getHandGloveCalibration(rig,side,{kind,sourceSkin:source});if(!calibration)continue;
    let model,shell,pads,bareHand;
    if(kind==='field'){
      model=buildPlayerGloveModel(source,side,calibration,{team:rig.player?.team});
      for(const m of [...model.shellMaterials,...model.armorMaterials])ownedMaterials.add(m);
      shell=makeSkin(model.shell,model.shellMaterials,source,live,h,`Player glove ${side} sewn shell and suede palm`);
      pads=model.armor?makeSkin(model.armor,model.armorMaterials,source,live,h,`Player glove ${side} segmented protective packs`):null;
      bareHand=bindNativeBareHand(rig,source,live,side);if(bareHand){bareHandMeshes.push(bareHand);ownedMaterials.add(bareHand.material);}
    }else{
      const geometry=extractHand(source,side,kind==='catcher'?.0045:.0035);if(!geometry)continue;
      const material=cloneLeather(part,kind);ownedMaterials.add(material);shell=makeSkin(geometry,material,source,live,h,`Anatomical ${side} ${kind} leather shell`);pads=makeSkin(fingerPads(source,side,calibration),material,source,live,h,`Anatomical ${side} articulated finger protection`);
    }
    meshes.push(shell);if(pads)meshes.push(pads);
    if(kind!=='catcher')part.traverse(o=>{if(!o.isMesh)return;if(kind!=='field')for(let n=o;n&&n!==part;n=n.parent)if(n.name==='wrist-cuff'||n.name==='wrist-gusset')return;hidden.push([o,o.visible]);o.visible=false;});
    const hand=h.bones.get(`hand_${side.toLowerCase()}`),scale=hand.getWorldScale(new THREE.Vector3()).x,gripPose=kind==='catcher'?null:closedDigitPose(source,side,calibration,Math.abs(scale));
    const digits=DIGITS.map(digit=>({name:digit,bones:[1,2,3].map(n=>h.bones.get(`${digit}_0${n}_${side.toLowerCase()}`)),rest:[1,2,3].map(n=>h.rest.get(`${digit}_0${n}_${side.toLowerCase()}`)?.clone()),closed:gripPose?.closed[digit]}));
    entries[side]={kind,part,calibration,hand,digits,shell,pads,bareHand,gripPose,model,rigGroup:rig.group};
  }
  const binding={entries,meshes,bareHandMeshes,catcher,
    setBareHands(enabled){
      enabled=!!enabled;if(disposed)return;
      for(const entry of Object.values(entries))if(entry.bareHand){
        for(const part of [entry.part,entry.shell,entry.pads].filter(Boolean)){
          if(enabled){if(!bareEnabled)bareVisibility.set(part,part.visible);part.visible=false;}
          else if(bareEnabled&&bareVisibility.has(part))part.visible=bareVisibility.get(part);
        }
        if(enabled){entry.bareHand.material.color.copy(live.material.color);entry.bareHand.material.roughness=live.material.roughness;}
        entry.bareHand.visible=enabled;
      }
      if(!enabled)bareVisibility.clear();bareEnabled=enabled;
    },
    getObjectGrasp(side,options={}){const entry=entries[side];return entry?(options.kind==='shaft'?getBareShaftGrasp(entry,options):getCubeGrasp(entry,options)):null;},
    updateObjectGrasp(side,options={}){const entry=entries[side];return disposed||!entry?null:options.kind==='shaft'?applyBareShaftGrasp(entry,options):applyCubeGrasp(entry,options);},
    updateFingerPose(side,curl){
      if(disposed)return null;const e=entries[side];if(!e)return null;
      for(const digit of e.digits){const amount=clamp(typeof curl==='object'?curl[digit.name]??0:curl??(e.kind==='catcher'?.12:.65));for(let i=0;i<3;i++){const bone=digit.bones[i],rest=digit.rest[i];if(!bone||!rest)continue;if(digit.closed)bone.quaternion.copy(rest).slerp(digit.closed[i],clamp(amount/.65));else{const angles=digit.name==='thumb'?[.50,.70,.50]:[.70,.80,.55];bone.quaternion.copy(rest).multiply(rotation.setFromAxisAngle(X,angles[i]*amount));}}}
      e.hand.updateWorldMatrix(true,true);return e;
    },
    sync(side,gloveWorldQuaternion,{kind,curl}={}){
      if(disposed)return null;const e=entries[side];if(!e)return null;
      e.hand.parent.getWorldQuaternion(parentQ);desired.copy(gloveWorldQuaternion).multiply(e.calibration.restToGloveQ);e.hand.quaternion.copy(parentQ.invert().multiply(desired));
      return binding.updateFingerPose(side,curl);
    },
    updateCatcher(closure){catcher?.update(closure);},
    dispose(){if(disposed)return;binding.setBareHands(false);disposed=true;catcher?.dispose();for(const [mesh,visible]of hidden)mesh.visible=visible;for(const mesh of [...meshes,...bareHandMeshes]){mesh.removeFromParent();mesh.geometry.dispose();mesh.skeleton.dispose();}for(const m of ownedMaterials)m.dispose();if(h.anatomicalGloves===binding)delete h.anatomicalGloves;}
  };
  h.anatomicalGloves=binding;return binding;
}
