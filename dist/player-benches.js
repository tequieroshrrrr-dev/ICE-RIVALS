import {heads,attach} from './bench-detail.js';
import * as THREE from './vendor/three.module.js';
import {clone} from './vendor/SkeletonUtils.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {RINK} from './rink.js';
import {PENALTY_BOX} from './penalty-box-layout.js';
import {fitSockAnkleVertex,skateAttachmentOffset} from './leg-boot-fit.js';
import {fitGoaliePad} from './goalie-leg-fit.js';
import {findBaseGarments} from './garment-selection.js';
import {getGrip} from './handedness.js';
import {setPlayerGroomDetail} from './hair-fibre-material.js';
import {solveClosedGrip} from './grip-fit.js';
import {BENCH_LAYOUT,benchFistHand,benchFistPalm} from './goal-celebration-layout.js';
export {BENCH_LAYOUT} from './goal-celebration-layout.js';

const UP=new THREE.Vector3(0,1,0),WAIT=()=>new Promise(r=>setTimeout(r,0));
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const texturePixels=new WeakMap();
function pixels(texture){
  if(!texture?.image||typeof document==='undefined')return null;
  if(texturePixels.has(texture))return texturePixels.get(texture);
  let record=null;
  try{const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(texture.image,0,0,128,128);record={data:ctx.getImageData(0,0,128,128).data,size:128,srgb:texture.colorSpace===THREE.SRGBColorSpace};}catch{}
  texturePixels.set(texture,record);return record;
}
function sampledColor(material,uv,out){
  out.copy(material.color||new THREE.Color(0xaaaaaa));const image=pixels(material.map);
  if(!image||!uv)return out;
  const x=Math.floor(((uv.x%1+1)%1)*(image.size-1)),y=Math.floor((1-(uv.y%1+1)%1)*(image.size-1)),i=(y*image.size+x)*4;
  const sample=new THREE.Color().setRGB(image.data[i]/255,image.data[i+1]/255,image.data[i+2]/255);
  if(image.srgb)sample.convertSRGBToLinear();return out.multiply(sample);
}
function counterpart(root,original,originalRoot){
  const indices=[];for(let o=original;o&&o!==originalRoot;o=o.parent)indices.push(o.parent.children.indexOf(o));
  let target=root;for(let i=indices.length-1;i>=0;i--)target=target.children[indices[i]];return target;
}
function poseSource(renderer,source,kind='seated',coach=false){
  const group=clone(source.group);group.visible=true;group.position.set(0,0,0);group.rotation.set(0,0,0);group.scale.setScalar(1);
  const retainStanding=kind==='vaultStand',h=source.human,root=counterpart(group,h.root,source.group),bones=new Map();root.traverse(o=>{if(o.isBone){bones.set(o.name,o);if(!retainStanding&&h.rest.has(o.name))o.quaternion.copy(h.rest.get(o.name));}});
  if(coach){
    root.traverse(o=>{if(o.userData.anatomicalGlove)o.visible=false;});
    let complete;renderer.refereeHumanTemplate?.traverse(o=>{if(o.isSkinnedMesh&&o.material?.name==='Skin')complete=o;});
    group.userData.benchCoachCompleteBody=!!complete;
    if(complete)root.traverse(o=>{if(!o.isSkinnedMesh||o.material?.name!=='Skin')return;const mapped=complete.skeleton.bones.map(b=>bones.get(b.name));if(mapped.some(b=>!b))throw new Error('Coach complete-body skeleton does not match player bones');o.geometry=complete.geometry.clone();o.userData.benchOwnGeometry=true;o.bind(new THREE.Skeleton(mapped,complete.skeleton.boneInverses.map(m=>m.clone())),complete.bindMatrix.clone());});
  }
  const rig={group,human:{root,bones,ikBendPlanes:new Map()}},local=name=>renderer._humanLocal(rig,name);
  // Bake the same bounded detail for seats, coaches and every vault pose.
  // SkeletonUtils clones lose function-valued userData; the shared controller
  // also discovers their named LOD nodes without touching the live source.
  setPlayerGroomDetail(rig,10,{quality:renderer.quality});
  const fist=kind==='benchFist',fistSide=benchFistHand(source.player),fistPalm=new THREE.Vector3(...benchFistPalm(source.player));
  const vault=kind.startsWith('vault'),standing=coach||vault,stage=kind==='vaultCenter'?1:kind==='vaultTrail'?2:0,hip=vault&&stage===1?1.0:standing?.93:.58;
  if(!retainStanding){
    root.position.set(0,hip-.979,fist?.22:0);root.rotation.set(0,0,0);
    bones.get('spine_01')?.rotateX(fist?.42:standing?.025:.08);bones.get('spine_02')?.rotateX(fist?.23:standing?.015:.04);bones.get('head')?.rotateX(fist?-.40:-.05);
    if(vault){root.position.x=(stage-1)*.07;bones.get('spine_02')?.rotateZ((1-stage)*.08);}
    for(const [name,bone]of bones)if(/^(index|middle|ring|pinky)_0[123]_/.test(name))bone.rotateX(.65);
  }
  group.updateMatrixWorld(true);
  for(const side of ['L','R']){
    const s=side==='L'?1:-1,suffix=side.toLowerCase();
    const vaultY=stage===1?(side==='L'?.64:.68):stage===0?(side==='L'?.92:.12):(side==='L'?.12:.90);
    const foot=new THREE.Vector3(s*.16,vault?vaultY:.12,vault?(side==='L'?.36:-.18):standing?.03:.43);
    if(!retainStanding)renderer._solveHumanLimb(rig,`thigh_${suffix}`,`calf_${suffix}`,`foot_${suffix}`,foot,new THREE.Vector3(s*.15,0,1));
    const hand=new THREE.Vector3(s*(vault?.38:.18),vault?1.18:standing?1.10:.78,vault?.25:standing?.16:.38);
    if(!retainStanding)renderer._solveHumanLimb(rig,`upperarm_${suffix}`,`lowerarm_${suffix}`,`hand_${suffix}`,hand,new THREE.Vector3(s,-1,0));
    if(coach){const ankle=local(`foot_${suffix}`),shoe=new THREE.Mesh(new THREE.SphereGeometry(1,10,6),new THREE.MeshStandardMaterial({color:0x11161c}));shoe.name='Coach closed shoe';shoe.position.copy(ankle).add(new THREE.Vector3(0,-.065,.055));shoe.scale.set(.087,.055,.155);shoe.userData.benchTemporaryMaterial=true;group.add(shoe);continue;}
    const knee=local(`calf_${suffix}`),ankle=local(`foot_${suffix}`),hipPoint=local(`thigh_${suffix}`);
    const skate=counterpart(group,h.gear.skates[side],source.group),shin=counterpart(group,h.gear.shins[side],source.group),glove=counterpart(group,h.gear.gloves[side],source.group);
    if(!retainStanding){skate.quaternion.identity();skate.position.copy(ankle).add(skateAttachmentOffset(skate,{}));}
    const axis=knee.clone().sub(ankle),length=axis.length();axis.normalize();shin.position.copy(knee).add(ankle).multiplyScalar(.5);shin.quaternion.setFromUnitVectors(UP,axis);shin.scale.setScalar(1);
    const bend=new THREE.Quaternion().setFromUnitVectors(UP,hipPoint.sub(knee).normalize().applyQuaternion(shin.quaternion.clone().invert()));
    shin.traverse(mesh=>{if(!mesh.isMesh)return;mesh.geometry=mesh.geometry.clone();const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,v=new THREE.Vector3(),normal=new THREE.Vector3(),pivot=new THREE.Vector3(0,length*.5,0),q=new THREE.Quaternion();
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const y=v.y;if(n)normal.fromBufferAttribute(n,i);if(skate.userData.fittedAsset)fitSockAnkleVertex(v,n?normal:null);v.y*=length;const t=clamp((y-.32)/.35);q.identity().slerp(bend,t*t*(3-2*t));v.sub(pivot).applyQuaternion(q).add(pivot);p.setXYZ(i,v.x,v.y,v.z);if(n){normal.y/=length;normal.applyQuaternion(q).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);}}
      mesh.userData.benchOwnGeometry=true;
    });
    let wrist=local(`hand_${suffix}`),forearm=local(`lowerarm_${suffix}`).sub(wrist).normalize();if(!retainStanding){glove.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),forearm);glove.position.copy(wrist).sub(new THREE.Vector3(...(glove.userData.wristAnchor||[0,0,-.08])).applyQuaternion(glove.quaternion));}
    if(fist&&side===fistSide){
      const original=h.goalGear?(side===getGrip(source.player).catcherHand?h.goalGear.catcher:h.goalGear.blocker):h.gear.gloves[side],contactGlove=counterpart(group,original,source.group),anchor=new THREE.Vector3(...(h.anatomicalGloves?.entries[side]?.calibration.wristAnchor||contactGlove.userData.wristAnchor||[0,0,-.08]));
      // Solve the padded palm centre, rather than placing a disconnected fist
      // on the rail. Wrist/cuff orientation and the real sleeve move together.
      const fitted=solveClosedGrip({glove:contactGlove,shaftDirection:UP,grip:fistPalm,wristDepth:-anchor.z,wristAlong:anchor.y,
        getElbow:()=>local(`lowerarm_${suffix}`),solveWrist:target=>renderer._solveHumanLimb(rig,`upperarm_${suffix}`,`lowerarm_${suffix}`,`hand_${suffix}`,target,new THREE.Vector3(s,-.4,-.1))});
      wrist=local(`hand_${suffix}`);forearm=local(`lowerarm_${suffix}`).sub(wrist).normalize();glove.quaternion.copy(fitted.quaternion);glove.position.copy(fistPalm).add(wrist.clone().sub(fitted.wrist));
      contactGlove.quaternion.copy(glove.quaternion);contactGlove.position.copy(glove.position);
      group.userData.benchFistAnchor=contactGlove.position.toArray();group.userData.benchFistError=contactGlove.position.distanceTo(fistPalm);group.userData.benchFistHand=fistSide;
    }
    if(h.goalGear){const pad=counterpart(group,h.goalGear.pads[side],source.group);fitGoaliePad(pad,knee,ankle,side);const grip=getGrip(source.player),original=side===grip.catcherHand?h.goalGear.catcher:h.goalGear.blocker,part=counterpart(group,original,source.group);if(fist&&side===fistSide){part.quaternion.copy(glove.quaternion);part.position.copy(glove.position);}else{part.rotation.set(0,0,0);part.position.copy(wrist).sub(new THREE.Vector3(...(part.userData.wristAnchor||[0,0,0])));}part.scale.x=grip.catcherHand==='R'?-Math.abs(part.scale.x):Math.abs(part.scale.x);}
    const anatomical=h.anatomicalGloves?.entries[side];
    if(anatomical&&!coach){
      const original=h.goalGear?(side===getGrip(source.player).catcherHand?h.goalGear.catcher:h.goalGear.blocker):h.gear.gloves[side],part=counterpart(group,original,source.group),handBone=bones.get(`hand_${suffix}`);
      group.updateMatrixWorld(true);
      const desired=part.getWorldQuaternion(new THREE.Quaternion()).multiply(anatomical.calibration.restToGloveQ),parent=handBone.parent.getWorldQuaternion(new THREE.Quaternion());handBone.quaternion.copy(parent.invert().multiply(desired));
      for(const digit of anatomical.digits)for(let n=0;n<3;n++){const bone=bones.get(digit.bones[n]?.name);if(bone&&digit.closed?.[n])bone.quaternion.copy(digit.closed[n]);}
      handBone.updateWorldMatrix(true,true);
    }
  }
  const head=local('head'),headQ=group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bones.get('head').getWorldQuaternion(new THREE.Quaternion())).multiply(h.headBind.clone().invert());
  group.userData.eye=head.clone().add(new THREE.Vector3(0,.031,.021));
  if(!standing&&bones.has('neck_01'))group.userData.benchNeck=local('neck_01');
  if(!coach)for(const original of [h.gear.helmet,h.goalGear?.helmet].filter(Boolean)){const helmet=counterpart(group,original,source.group);helmet.quaternion.copy(headQ);helmet.position.copy(head).add(new THREE.Vector3(...(helmet.userData.headOffset||[0,.052,.015])).applyQuaternion(headQ));}
  if(coach){for(const original of [h.gear.helmet,...Object.values(h.gear).filter(x=>x?.L).flatMap(x=>[x.L,x.R]),...Object.values(h.goalGear||{}).filter(o=>o?.isObject3D)])counterpart(group,original,source.group).visible=false;}
  // The live stick owns puck contact, so it is never moved into bench scenery.
  for(const original of [source.stick,source.blade,source.tape,source.paddle,source.goalieStick].filter(Boolean))counterpart(group,original,source.group).visible=false;
  group.updateMatrixWorld(true);root.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update();});
  if(fist){const bounds=new THREE.Box3(),point=new THREE.Vector3();root.traverse(o=>{if(!o.isMesh||!o.userData.anatomicalGlove||!o.name.includes(` ${fistSide} `))return;for(let n=0;n<o.geometry.attributes.position.count;n++){o.getVertexPosition(n,point);point.applyMatrix4(o.matrixWorld);bounds.expandByPoint(point);}});if(!bounds.isEmpty())group.userData.benchFistBounds={min:bounds.min.toArray(),max:bounds.max.toArray()};}
  return group;
}

// Vertex clustering is confined to stationary distant bench scenery. Retain
// color and normal discontinuities rather than dropping triangles or limbs.
export function clusterBenchGeometry(source,cell=.018,withMapping=false){
  const p=source.attributes.position,n=source.attributes.normal,c=source.attributes.color,index=source.index?.array||Array.from({length:p.count},(_,i)=>i),keys=new Map(),vertices=[],remap=new Int32Array(p.count).fill(-1);
  for(const id of new Set(index)){
    const color=c?[c.getX(id),c.getY(id),c.getZ(id)]:[.5,.5,.5],normal=n?[n.getX(id),n.getY(id),n.getZ(id)]:[0,1,0];
    const key=[Math.round(p.getX(id)/cell),Math.round(p.getY(id)/cell),Math.round(p.getZ(id)/cell),...normal.map(v=>Math.round(v)),...color.map(v=>Math.round(v*4))].join(':');
    let k=keys.get(key);if(k===undefined){k=vertices.length;keys.set(key,k);vertices.push({p:[0,0,0],n:[0,0,0],c:[0,0,0],count:0});}remap[id]=k;
    const v=vertices[k];v.p[0]+=p.getX(id);v.p[1]+=p.getY(id);v.p[2]+=p.getZ(id);for(let j=0;j<3;j++){v.n[j]+=normal[j];v.c[j]+=color[j];}v.count++;
  }
  const indices=[],seen=new Set();for(let i=0;i<index.length;i+=3){const a=remap[index[i]],b=remap[index[i+1]],c=remap[index[i+2]];if(a===b||a===c||b===c)continue;const key=[a,b,c].sort((x,y)=>x-y).join(':');if(seen.has(key))continue;seen.add(key);indices.push(a,b,c);}
  const position=[],normal=[],color=[];for(const v of vertices){position.push(...v.p.map(x=>x/v.count));const length=Math.hypot(...v.n)||1;normal.push(...v.n.map(x=>x/length));color.push(...v.c.map(x=>x/v.count));}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));g.setIndex(indices);g.computeBoundingSphere();
  if(withMapping)g.userData.benchClusterMapping={remap,counts:Uint32Array.from(vertices.map(v=>v.count))};return g;
}
function clusteredAttribute(attribute,mapping,normal=false){
  const sum=new Float64Array(mapping.counts.length*3),values=new Float32Array(sum.length);
  for(let i=0;i<mapping.remap.length;i++){const target=mapping.remap[i];if(target<0)continue;sum[target*3]+=attribute.getX(i);sum[target*3+1]+=attribute.getY(i);sum[target*3+2]+=attribute.getZ(i);}
  for(let i=0;i<mapping.counts.length;i++){const j=i*3,divisor=normal?(Math.hypot(sum[j],sum[j+1],sum[j+2])||1):mapping.counts[i];values[j]=sum[j]/divisor;values[j+1]=sum[j+1]/divisor;values[j+2]=sum[j+2]/divisor;}
  return new THREE.Float32BufferAttribute(values,3);
}
function boundedCluster(source,cell,limit,withMapping=false){
  let g;for(let pass=0;pass<7;pass++){g?.dispose();g=clusterBenchGeometry(source,cell,withMapping);if(g.index.count/3<=limit)break;cell*=1.35;}return g;
}
function cloneBakedMaterial(source){
  const material=source.clone();material.onBeforeCompile=source.onBeforeCompile;
  material.customProgramCacheKey=source.customProgramCacheKey.bind(source);material.needsUpdate=true;
  return material;
}
function bakeActor(posed,player,coach=false,cluster=true,cell=coach?.016:.021,budget=Infinity){
  const root=new THREE.Group();root.name=coach?`${player.team} coach`:`Bench ${player.lastName||player.name} #${player.number}`;root.userData={playerId:player.id,team:player.team,bakedBench:true,completeCoachBody:coach&&!!posed.userData.benchCoachCompleteBody};
  const chunks=[],jerseys=[],v=new THREE.Vector3(),uv=new THREE.Vector2(),color=new THREE.Color(),vertexTint=new THREE.Color(),physicalJersey=findBaseGarments(posed).jersey;
  posed.traverseVisible(mesh=>{
    if(!mesh.isMesh||!mesh.geometry?.attributes.position)return;
    if(/pants-double-sewn|stitch|sewing-thread|eyebrow|eyelash|teeth|tongue/i.test(mesh.name+' '+(mesh.material?.name||'')))return;
    if(!coach){for(let ancestor=mesh.parent;ancestor&&ancestor!==posed;ancestor=ancestor.parent)if(ancestor.name==='protection'||ancestor.userData.layer==='under-jersey')return;}
    const source=mesh.geometry,p=source.attributes.position,material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;
    let index=source.index?.array||Array.from({length:p.count},(_,i)=>i);
    if(!coach&&material.name==='Skin'){
      const si=source.attributes.skinIndex,sw=source.attributes.skinWeight,keepVertex=new Uint8Array(p.count);
      for(let i=0;i<p.count;i++){
        if(p.getY(i)>=1.40){keepVertex[i]=1;continue;}
        if(mesh.skeleton&&si&&sw)for(let j=0;j<4;j++){const name=mesh.skeleton.bones[si.array[i*4+j]]?.name||'';if(/hand|thumb|index|middle|ring|pinky/.test(name)&&sw.array[i*4+j]>.15){keepVertex[i]=1;break;}}
      }
      const visible=[];for(let i=0;i<index.length;i+=3)if(keepVertex[index[i]]||keepVertex[index[i+1]]||keepVertex[index[i+2]])visible.push(index[i],index[i+1],index[i+2]);index=visible;
    }
    if(material.transparent&&material.opacity<.7)return;
    const jersey=mesh===physicalJersey&&!coach,geometry=source.clone(),positions=geometry.attributes.position;
    for(let i=0;i<p.count;i++){mesh.getVertexPosition(i,v);v.applyMatrix4(mesh.matrixWorld);positions.setXYZ(i,v.x,v.y,v.z);}geometry.morphAttributes={};geometry.morphTargetsRelative=false;geometry.computeVertexNormals();
    if(jersey){
      const m=cloneBakedMaterial(material);
      const painted=new THREE.Mesh(geometry,m);painted.name='Baked uniform with original name and number';painted.frustumCulled=false;root.add(painted);jerseys.push(painted);return;
    }
    if((Array.isArray(mesh.material)?mesh.material:[mesh.material]).some(m=>m.name.startsWith('hair-fibre-'))){
      // Vertex-colour baking cannot represent strand alpha: merging these cards
      // into the opaque body would turn them into solid strips. Preserve UVs,
      // groups, colours and shader hooks on the small, already posed far groom.
      geometry.deleteAttribute('skinIndex');geometry.deleteAttribute('skinWeight');
      const materials=Array.isArray(mesh.material)?mesh.material.map(cloneBakedMaterial):cloneBakedMaterial(mesh.material);
      const groom=new THREE.Mesh(geometry,materials);groom.name='Baked groom '+mesh.name;
      groom.userData.benchGroom=true;groom.frustumCulled=false;root.add(groom);return;
    }
    const colors=new Float32Array(p.count*3),tex=source.attributes.uv;
    for(let i=0;i<p.count;i++){
      let coveredCoach=coach&&/jersey|shorts|gaiters/.test(mesh.userData.hockeyLayer||'');
      if(coach&&material.name==='Skin'&&p.getY(i)<1.39){let hand=0;const si=source.attributes.skinIndex,sw=source.attributes.skinWeight;if(mesh.skeleton&&si&&sw)for(let j=0;j<4;j++){const name=mesh.skeleton.bones[si.array[i*4+j]]?.name||'';if(/hand|thumb|index|middle|ring|pinky/.test(name))hand+=sw.array[i*4+j];}coveredCoach=hand<.25;}
      if(coveredCoach)color.setHex(mesh.userData.hockeyLayer==='jersey'?0x17212c:0x10151b);
      else{sampledColor(material,tex?uv.fromBufferAttribute(tex,i):null,color);if(material.vertexColors&&source.attributes.color)color.multiply(vertexTint.fromBufferAttribute(source.attributes.color,i));}
      colors.set([color.r,color.g,color.b],i*3);
    }
    for(const name of Object.keys(geometry.attributes))if(!['position','normal'].includes(name))geometry.deleteAttribute(name);geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(Array.from(index));chunks.push(geometry);
  });
  if(chunks.length){const merged=mergeGeometries(chunks),g=cluster?boundedCluster(merged,cell,budget):merged;if(cluster)merged.dispose();chunks.forEach(g=>g.dispose());const body=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,metalness:0}));body.name='Baked anatomical body and separate equipment';root.add(body);}
  posed.traverse(o=>{if(o.userData.benchOwnGeometry)o.geometry.dispose();if(o.userData.benchTemporaryMaterial){o.geometry.dispose();o.material.dispose();}});
  root.userData.eye=posed.userData.eye;root.userData.drawCalls=root.children.length;root.userData.triangles=root.children.reduce((s,o)=>s+(o.geometry.index?.count||o.geometry.attributes.position.count)/3,0);return {group:root,jerseys,neck:posed.userData.benchNeck};
}
function bakeSeatedActor(renderer,source,player){
  const seated=bakeActor(poseSource(renderer,source),player,false,false),posed=poseSource(renderer,source,'benchFist');
  const anchor=posed.userData.benchFistAnchor,error=posed.userData.benchFistError,bounds=posed.userData.benchFistBounds,fist=bakeActor(posed,player,false,false);
  for(let n=0;n<seated.group.children.length;n++){
    const mesh=seated.group.children[n],target=fist.group.children[n],original=mesh.geometry;
    if(mesh.name==='Baked anatomical body and separate equipment'){
      mesh.geometry=boundedCluster(original,renderer.quality==='low'?.04:.021,renderer.quality==='low'?6200:14000,true);original.dispose();
    }
    const geometry=mesh.geometry,mapping=geometry.userData.benchClusterMapping;
    for(const attribute of ['position','normal']){
      let values=target?.geometry.attributes[attribute];if(mapping&&values)values=clusteredAttribute(values,mapping,attribute==='normal');
      if(!values||values.count!==geometry.attributes[attribute].count)throw new Error('Seated celebration must retain the original actor topology');
      geometry.morphAttributes[attribute]=[values.clone()];
    }
    delete geometry.userData.benchClusterMapping;mesh.updateMorphTargets();mesh.morphTargetInfluences[0]=0;
  }
  fist.group.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m?.dispose();});
  seated.group.userData.celebrationFistAnchor=anchor;seated.group.userData.celebrationFistError=error;seated.group.userData.celebrationFistHand=benchFistHand(player);seated.group.userData.celebrationFistBounds=bounds;
  seated.group.userData.triangles=seated.group.children.reduce((s,o)=>s+(o.geometry.index?.count||o.geometry.attributes.position.count)/3,0);
  attach(seated,fist,renderer.benchHeads?.get(player.ir40),source.human,player);
  return seated;
}
// Behind the second seat row, reserve the last 70 cm for standing staff.
// The concrete plinth in the arena reaches 55 cm above the ice here.
const staffHeight=.56,staffInset=1.34;
function scenery(){
  const group=new THREE.Group();group.name='Team bench structures';const chunks=[];
  const box=(position,scale,color)=>{const g=new THREE.BoxGeometry(...scale);g.translate(...position);const c=new THREE.Color(color),colors=Float32Array.from({length:g.attributes.position.count*3},(_,i)=>[c.r,c.g,c.b][i%3]);g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));chunks.push(g);};
  for(const [team,layout]of Object.entries(BENCH_LAYOUT).filter(([,v])=>typeof v==='object')){
    const {x,z}=layout,accent=team==='RUS'?0xb8162f:0xd52630;
    // Shallow bolsters and the overhead rail are part of the same baked
    // geometry. Keep the existing gate and fist contact positions clear.
    const trim=team==='RUS'?0x1d365c:0x1b202c;
    const wall=z-1.72;
    box([x,-.05,z-.49],[10,.1,2.63],0x263442);
    box([x,staffHeight-.02,z-staffInset],[10,.04,.64],0x253244);
    box([x,1.22,wall],[10,2.25,.10],trim);
    for(let j=0;j<10;j++){
      const cx=x+j-4.5;
      box([cx,1.09,wall+.061],[.988,1.55,.022],0x344459);
      box([cx,2.075,wall+.064],[.994,.39,.025],accent);
      box([cx,1.94,wall+.08],[.994,.029,.012],0xf1f3f4);
      box([cx,2.284,wall+.08],[.994,.022,.014],0xd0deed);
    }
    box([x,2.355,wall+.05],[10.04,.07,.18],trim);
    box([x,2.324,wall+.144],[9.94,.024,.009],0xd4e7ff);
    for(const side of [-1,1]){
      const end=x+side*4.91;
      box([end,1.58,wall+.098],[.081,1.48,.081],0x8e9aa5);
      for(let n=0;n<3;n++)box([end,1.76+n*.16,wall+.149],[.089,.045,.024],accent);
    }
    for(const side of [-1,1]){
      const end=x+side*4.63;
      for(let j=0;j<4;j++){
        const sx=end+side*(j-2)*.124;
        box([sx,.88,z+.21],[.029,1.71,.023],0x172734);box([sx,1.69,z+.21],[.033,.18,.029],0xe9ecea);
        box([sx,.076,z+.315],[.023,.067,.25],0x111823);
      }
      box([end,1.05,z+.48],[.55,.09,.34],0x172533);
      for(let j=-1;j<2;j++){box([end+j*.142,1.21,z+.49],[.088,.23,.09],0x008877);box([end+j*.142,1.34,z+.49],[.072,.048,.07],0xef6621);}
      box([end,1,z+.67],[.29,.34,.036],0xf3f3ed);box([end,.88,z+.69],[.29,.028,.012],accent);
    }
    for(const row of [0,1]){box([x,BENCH_LAYOUT.seatHeight-.06,z-row*.75],[9.7,.12,.42],0x8e7254);for(const dx of [-4,-1.3,1.3,4])box([x+dx,.27,z-row*.75],[.07,.54,.30],0x43515c);}
    for(const dx of [-5,5])box([x+dx,.67,z-.30],[.08,1.3,2],0x566a7a);
    for(const dx of [-.58,.58])box([x+dx,.58,-RINK.halfWidth+.025],[.045,1.16,.06],0x93a2ad);
  }
  for(const team of ['RUS','CAN']){
    const {x,z}=PENALTY_BOX[team],color=team==='RUS'?0xd12c3d:0x284b82;
    box([x,-.05,z],[3.7,.10,2.0],0x263442);
    box([x,.58,z+.18],[3.35,.12,.48],0x8e7254);
    box([x,1.05,z+.91],[3.7,2.1,.08],0xdde5ea);
    box([x,1.82,z+.85],[3.7,.18,.08],color);
    for(const side of [-1,1])box([x+side*1.85,.65,z],[.08,1.3,1.9],0x6a7680);
  }
  const geometry=mergeGeometries(chunks);chunks.forEach(g=>g.dispose());group.add(new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85})));return group;
}

/** Build once after match-prewarm; no per-frame bench skeleton evaluation. */
// One rigid instanced draw per team. Only seating changes update the GPU buffers.
export function lightBenches(teams){
  const group=scenery(),sets=[],dummy=new THREE.Object3D();
  const cloth=new THREE.MeshLambertMaterial({vertexColors:true});
  for(const team of ['RUS','CAN']){
    const roster=teams[team].players,parts=[],red=0xc50d26,black=0x101622;
    const shirt=team==='RUS'?red:0xf5f6f7,trim=team==='RUS'?0xffffff:red;
    function piece(x,y,z,w,h,d,color,angle=0,round=false){
      const g=round?new THREE.SphereGeometry(.5,8,5):new THREE.BoxGeometry();
      g.scale(w,h,d);g.rotateX(angle);g.translate(x,y,z);
      const c=new THREE.Color(color),a=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<a.length;i+=3)c.toArray(a,i);
      g.setAttribute('color',new THREE.BufferAttribute(a,3));parts.push(g);
    }
    piece(0,.94,.06,.47,.59,.32,shirt,.14);
    piece(0,1.22,.1,.66,.23,.38,shirt,0,true);
    piece(0,1.38,.14,.215,.27,.23,0xcb9270,0,true);
    piece(0,1.49,.12,.28,.21,.31,team==='RUS'?red:black,0,true);
    piece(0,1.465,.23,.24,.036,.16,team==='RUS'?red:black);
    piece(0,.77,.03,.48,.05,.33,trim,.14);
    for(const side of [-1,1]){
      piece(side*.275,1,.16,.15,.4,.19,shirt,-.42);
      piece(side*.275,.94,.19,.16,.07,.2,trim,-.42);
      piece(side*.24,.89,.35,.16,.16,.3,shirt);
      piece(side*.215,.89,.53,.18,.18,.21,black,0,true);
      piece(side*.145,.68,.22,.24,.22,.59,black);
      piece(side*.16,.39,.45,.17,.48,.19,shirt);
      piece(side*.16,.42,.45,.18,.086,.2,trim);
      piece(side*.16,.13,.51,.18,.2,.34,black);
    }
    const mesh=new THREE.InstancedMesh(mergeGeometries(parts),cloth,roster.length);
    parts.forEach(g=>g.dispose());mesh.count=0;mesh.name=team+' reserves';group.add(mesh);
    sets.push({mesh,team,roster});
  }
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024;
  const ctx=canvas.getContext('2d');ctx.font='bold 84px Arial';ctx.textAlign='center';
  for(let n=0;n<100;n++){ctx.fillStyle='white';ctx.fillText(String(n),n%10*100+50,Math.floor(n/10)*100+80,95);}
  const map=new THREE.CanvasTexture(canvas),geo=new THREE.BufferGeometry();
  const pos=new THREE.Float32BufferAttribute(new Float32Array(60*18),3),uv=new THREE.Float32BufferAttribute(new Float32Array(60*12),2);
  geo.setAttribute('position',pos);geo.setAttribute('uv',uv);
  const labels=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map,alphaTest:.3,side:THREE.DoubleSide,color:0x565e72}));
  labels.frustumCulled=false;geo.setDrawRange(0,0);group.add(labels);
  let signature=null;
  function update(state){
    if(!state)return;
    const ids=state.players.map(p=>p.id),moving=(state.penaltyTransit||[]).map(p=>p.playerId),box=(state.penalties||[]).map(p=>p.playerId);
    // An outgoing skater is still visible on the rail until landing.
    for(const c of state.lineChanges||[])if(c.phase==='vault'&&state.phase==='playing')ids.push(c.playerOutId);
    const key=[ids.join(','),moving.join(','),box.join(',')].join('|');
    if(signature===key)return;
    signature=key;let v=0;
    for(const {mesh,team,roster} of sets){
      let seats=0,pen=0;mesh.count=0;mesh.userData.seatedIds=[];
      for(const p of roster){
        if(ids.includes(p.id)||moving.includes(p.id))continue;
        const b=box.includes(p.id),i=b?pen++:seats++,layout=b?PENALTY_BOX[team]:BENCH_LAYOUT[team];
        const x=layout.x+(b?i-1:i%11-5)*.78,z=layout.z-(b?0:Math.floor(i/11)*.75);
        dummy.position.set(x,0,z);dummy.rotation.y=b?Math.PI:0;dummy.updateMatrix();
        mesh.userData.seatedIds.push(p.id);mesh.setMatrixAt(mesh.count++,dummy.matrix);
        const n=Number(p.number)||0;
        for(const [u,w] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
          const y=.86+w*.25;
          pos.setXYZ(v,x+(b?1:-1)*(u-.5)*.26,y,z+(b?-1:1)*(.06+(y-.94)*.141-.168));
          uv.setXY(v++,(n%10+u)*100/1024,1-(Math.floor(n/10)+1-w)*100/1024);
        }
      }
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
    }
    geo.setDrawRange(0,v);pos.needsUpdate=uv.needsUpdate=true;
  }
  return {group,update,hiddenActiveIds:new Set(),dispose(){
    group.removeFromParent();map.dispose();group.traverse(o=>{o.geometry?.dispose();if(o.isInstancedMesh)o.dispose();});
    cloth.dispose();labels.material.dispose();group.children[0].material.dispose();
  }};
}
export async function createPlayerBenches(renderer,teams,onProgress){
  if(renderer.fast120)return lightBenches(teams);
  const group=new THREE.Group();group.name='Actual roster player benches';group.add(scenery());const actors=new Map(),coaches=[],vaults={},hiddenActiveIds=new Set(),roster=[];
  const ownedGeometries=new Set(),ownedMaterials=new Set();
  const own=root=>root.traverse(o=>{if(o.userData.sharedFace)return;if(o.geometry)ownedGeometries.add(o.geometry);for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])ownedMaterials.add(m);});
  const release=()=>{ownedGeometries.forEach(g=>g.dispose());ownedMaterials.forEach(m=>m.dispose());ownedGeometries.clear();ownedMaterials.clear();};
  own(group);
  for(const [team,data]of Object.entries(teams))for(const player of data.players||[])roster.push({team,player});
  try{
  if(roster.some(v=>v.player.ir40)&&!renderer.benchHeads&&typeof window!=='undefined')renderer.benchHeads=await heads().catch(e=>{console.warn('Bench',e);return null;});
  for(let i=0;i<roster.length;i++){
    const {team,player}=roster[i],source=renderer.skaterMeshes.get(player.id);if(!source?.human)continue;
    await source.human.customizationReady;
    const actor=bakeSeatedActor(renderer,source,{...player,team});actor.player=player;actor.team=team;actors.set(player.id,actor);group.add(actor.group);own(actor.group);
    if(!vaults[team]&&player.position!=='G'){
      // Cached skeleton poses share topology. Standing bookends avoid a
      // raised-foot pop when a vault hands back to the live skating model.
      const poses=['vaultStand','vaultLead','vaultCenter','vaultTrail'].map(kind=>bakeActor(poseSource(renderer,source,kind),{...player,team},false,false)),template=poses[0];
      for(let n=0;n<template.group.children.length;n++){
        const mesh=template.group.children[n],original=mesh.geometry;
        if(mesh.name==='Baked anatomical body and separate equipment'){mesh.geometry=boundedCluster(original,renderer.quality==='low'?.035:.021,renderer.quality==='low'?9500:18000,true);original.dispose();}
        const geometry=mesh.geometry,mapping=geometry.userData.benchClusterMapping;
        for(const attribute of ['position','normal'])geometry.morphAttributes[attribute]=poses.slice(1).map(p=>{let target=p.group.children[n]?.geometry.attributes[attribute];if(mapping&&target)target=clusteredAttribute(target,mapping,attribute==='normal');if(!target||target.count!==geometry.attributes[attribute].count)throw new Error('Vault poses must retain identical vertex topology');return target.clone();});
        delete geometry.userData.benchClusterMapping;
        mesh.updateMorphTargets();
      }
      for(const pose of poses.slice(1))pose.group.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m?.dispose();});
      own(template.group);
      vaults[team]=Array.from({length:4},()=>{const g=template.group.clone(true);g.visible=false;group.add(g);return g;});
      const coach=bakeActor(poseSource(renderer,source,'standing',true),{...player,team},true);coach.group.position.set(BENCH_LAYOUT[team].x+4.2,staffHeight,BENCH_LAYOUT[team].z-staffInset);group.add(coach.group);coaches.push(coach.group);
      if(player.ir40){
        const eye=coach.group.userData.eye;
        for(let i=0;i<3;i++){
          const staff=i?coach.group.clone():coach.group;
          if(i){staff.children.filter(m=>m.userData.staffDetail).forEach(m=>staff.remove(m));staff.name=team+(i===1?' assistant':' medic');staff.position.x-=i*.78;staff.scale.y=i===1?.96:1.027;group.add(staff);}
          staff.rotation.y=(team==='RUS'?1:-1)*(.13+.12*i);
          const part=(geo,color,x,y,z)=>{const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color}));m.position.set(x,y,z);m.userData.staffDetail=true;staff.add(m);return m;};
          part(new THREE.SphereGeometry(1,16,10,0,Math.PI*2,0,1.52),[0x716a61,0x2d1f1b,0x1b2f48][i],eye.x,eye.y+.052,eye.z-.017).scale.set(.112,.094,.125);
          part(new THREE.BoxGeometry(.046,.27,.023),i===2?0xe7efef:0x9a1820,0,eye.y-.295,.17);
          if(i===2){part(new THREE.BoxGeometry(.32,.23,.18),0xaa2330,.22,.74,.19);for(const d of [0,1])part(new THREE.BoxGeometry(d?.11:.038,d?.038:.11,.01),0xffffff,.22,.74,.286);}
          own(staff);
        }
      }
      own(coach.group);
    }
    onProgress?.({completed:i+1,total:roster.length,playerId:player.id});await WAIT();
  }
  if(renderer.renderer?.compileAsync){
    let completed=0;
    for(const actor of actors.values()){
      const template=vaults[actor.team]?.[0];if(!template)continue;
      const jerseyGeometry=template.children.filter(o=>o.name==='Baked uniform with original name and number');
      for(let j=0;j<actor.jerseys.length;j++)if(jerseyGeometry[j])await renderer.renderer.compileAsync(new THREE.Mesh(jerseyGeometry[j].geometry,actor.jerseys[j].material),renderer.camera,renderer.scene);
      onProgress?.({phase:'vaultShaders',completed:++completed,total:actors.size,playerId:actor.player.id});await WAIT();
    }
  }
  }catch(error){release();throw error;}
  group.traverse(o=>{o.updateMatrix();o.matrixAutoUpdate=false;});
  let disposed=false,seatingSignature=null;
  function update(state){
    if(disposed)return;group.visible=!!state;hiddenActiveIds.clear();if(!state)return;
    const active=new Set((state.players||[]).map(p=>p.id)),transiting=new Set((state.penaltyTransit||[]).map(p=>p.playerId)),penalties=new Set((state.penalties||[]).map(p=>p.playerId)),counts={RUS:0,CAN:0},boxCounts={RUS:0,CAN:0},signature=String(!!state.warmup)+(state.delayedPenalty?.team||'')+[...active].sort().join('|')+';'+[...penalties].sort().join('|')+';'+[...transiting].sort().join('|'),rearrange=signature!==seatingSignature;
    for(const [id,actor]of actors){
      const seat=actor.group;
      seat.visible=!active.has(id)&&!transiting.has(id);
      if(!seat.visible)continue;
      if(penalties.has(id)){
        const n=boxCounts[actor.team]++;
        if(rearrange){const layout=PENALTY_BOX[actor.team];seat.position.set(layout.x+(n-1)*.78,0,layout.z);seat.rotation.set(0,Math.PI,0);seat.updateMatrix();}
        continue;
      }
      const k=counts[actor.team]++,d=state.delayedPenalty;
      const arrival=state.warmup?.arrivals?.[id]??(d?.goalieId===id?d.seatedFor:1);
      if(!rearrange&&arrival>=1&&!seat.userData.sitting)continue;
      const row=Math.floor(k/BENCH_LAYOUT.columns),column=k%BENCH_LAYOUT.columns,layout=BENCH_LAYOUT[actor.team];
      let x=layout.x+(column-5)*BENCH_LAYOUT.spacing+(row%2)*.2;
      if(!row&&(state.warmup||d&&d.team!==actor.team)&&Math.abs(x-layout.x)<.4)x=layout.x-4.58;
      const u=Math.min(1,arrival/.84),v=u*u*(3-2*u);
      seat.userData.sitting=v<1;
      seat.position.set(layout.x+(x-layout.x)*v,.29*(1-v),-13.53+(layout.z-row*.75+13.53)*v);
      seat.rotation.set(0,Math.PI*(1-v),0);seat.updateMatrix();
    }
    seatingSignature=signature;
    for(const a of actors.values())if(a.head&&a.group.visible){
      const w=state.goalCelebration?.benchWeights?.[a.player.id]||0;
      a.head.position.copy(a.group.userData.eye).lerp(a.fistEye,w);
      a.head.rotation.y=Math.max(-.76,Math.min(.76,Math.atan2((state.puck?.x||0)-a.group.position.x,Math.max(1,(state.puck?.z||0)-a.group.position.z))))+.07*Math.sin((state.timeLeft||0)*2+a.player.number);
      a.head.rotation.x=.1+.055*Math.sin((state.timeLeft||0)*3+a.player.number);
      a.head.updateMatrix();
    }
    const celebration=state.goalCelebration;
    for(const [id,actor]of actors){const weight=celebration?.active?(celebration.benchWeights?.[id]||0):0;actor.group.userData.celebrationFistWeight=weight;for(const child of actor.group.children)if(child.morphTargetInfluences)child.morphTargetInfluences[0]=weight;}
    for(const slots of Object.values(vaults))for(const slot of slots)slot.visible=false;
    const used={RUS:0,CAN:0};
    for(const change of state.lineChanges||[]){
      if(celebration?.active)continue;
      if(change.phase!=='vault'||!vaults[change.team])continue;
      const p=clamp(change.progress||0),layout=BENCH_LAYOUT[change.team],gate=change.exitPosition||{x:layout.x,z:BENCH_LAYOUT.gateZ},landing=change.entryPosition||gate;
      for(const [id,outgoing]of [[change.playerOutId,true],[change.playerInId,false]]){
        const actor=actors.get(id),slot=vaults[change.team][used[change.team]++];if(!actor||!slot)continue;
        actor.group.visible=false;if(!outgoing)hiddenActiveIds.add(id);
        slot.visible=true;slot.userData.playerId=id;
        const local=smooth(p),from=outgoing?(landing.z??BENCH_LAYOUT.gateZ):layout.z,to=outgoing?layout.z:(landing.z??BENCH_LAYOUT.gateZ),fromX=outgoing?(landing.x??layout.x):(gate.x??layout.x)+.32,toX=outgoing?(gate.x??layout.x)-.32:(landing.x??layout.x);
        slot.position.set(fromX+(toX-fromX)*local,.015+.56*Math.sin(Math.PI*local),from+(to-from)*local);slot.rotation.set(0,outgoing?Math.PI:0,(outgoing?-.08:.08)*Math.sin(Math.PI*p));
        slot.updateMatrix();
        let jersey=0;for(const child of slot.children)if(child.name==='Baked uniform with original name and number')child.material=actor.jerseys[jersey++]?.material||child.material;
        const weights=[0,0,0];
        if(p<.18)weights[0]=smooth(p/.18);
        else if(p<.5){const t=smooth((p-.18)/.32);weights[0]=1-t;weights[1]=t;}
        else if(p<.82){const t=smooth((p-.5)/.32);weights[1]=1-t;weights[2]=t;}
        else weights[2]=1-smooth((p-.82)/.18);
        for(const child of slot.children)if(child.morphTargetInfluences)for(let j=0;j<3;j++)child.morphTargetInfluences[j]=weights[j];
      }
    }
  }
  update(null);
  function dispose(){if(disposed)return;disposed=true;group.removeFromParent();hiddenActiveIds.clear();release();}
  return {group,update,dispose,hiddenActiveIds,debug:{actors:actors.size,coaches:coaches.length,triangles:[...actors.values()].reduce((s,a)=>s+a.group.userData.triangles,0),get activeBenchPlayers(){return [...actors.values()].filter(a=>a.group.visible).length;},get hiddenActiveIds(){return [...hiddenActiveIds];},get celebrationFists(){return [...actors.entries()].filter(([,a])=>a.group.visible).map(([playerId,a])=>({playerId,team:a.team,weight:a.group.userData.celebrationFistWeight||0,localAnchor:a.group.userData.celebrationFistAnchor,error:a.group.userData.celebrationFistError,worldAnchor:a.group.localToWorld(new THREE.Vector3(...(a.group.userData.celebrationFistAnchor||[0,0,0]))).toArray()}));}}};
}
