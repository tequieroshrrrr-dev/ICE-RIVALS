import {overRail75} from './change75.js';
import {keeperKeys68} from './keeper68.js';
import {settleGrip55} from './grip55.js';
import {quickShot76} from './quick-shot76.js';
import {widenGrip57} from './wide-grip57.js';
import {skatingStick57} from './skating-stick57.js';
import {catchStick57} from './receive57.js';
import {pickupView73} from './pickup73.js';
import {boardStick74} from './board74.js';
import {contactRig75,transferContact75} from './contact-rig75.js';
import {stroke57,plantStroke57} from './release-contact57.js';
import {drawGrip56} from './faceoff-pose56.js';
import {applyFaceoffStance56} from './faceoff-stance56.js';
import {settleFaceoff56} from './faceoff-grip56.js';
import {finishGoalieMask56} from './goalie-mask56.js';
import {RUS_HOME} from './match-kits.js';
import {equipment33} from './ice-detail33.js';
import {posture33} from './posture33.js';
import {mountHead} from './match-head.js';
import * as T from './vendor/three.module.js';
import {profiles} from './assets/ir40/profiles.js';
import {cloth34} from './arena34.js';
import {step34} from './edges34.js';
import {fit34} from './fit34.js';
import {fit34 as fit47} from './fit47.js';
import {step47} from './live47.js';
import {enabled,pose40,twist40,blade40,backhandReturn} from './ir-motion.js';
export function decode40(buf,id){
 const [n,count]=new Uint32Array(buf,0,2);
 if(!profiles[id]||8+20*n+count*4+28*17*231*2!==buf.byteLength)throw Error('Incorrect rig '+id);
 const g=new T.BufferGeometry(),v=new Int16Array(buf,8,n*10),raw=new Uint8Array(buf,8,n*20),norm=new Int8Array(buf,8,n*20);
 const fabric=new Uint8Array(n);
 const pos=new Float32Array(n*3),normal=new Float32Array(n*3),color=new Float32Array(n*3),joints=new Uint8Array(n*4),weights=new Float32Array(n*4);
 for(let i=0;i<n;i++){
  const k=20*i;fabric[i]=raw[k+12]>>5;
  for(let j=0;j<3;j++){
   pos[3*i+j]=v[i*10+j]*.0001;normal[3*i+j]=norm[k+6+j]/127;color[3*i+j]=(raw[k+9+j]/255)**2.2;
  }
  for(let j=0;j<4;j++){joints[i*4+j]=raw[k+12+j]&31;weights[i*4+j]=raw[k+16+j]/255;}
 }
 for(const [name,data,size] of [['position',pos,3],['color',color,3],['normal',normal,3],['skinIndex',joints,4],['skinWeight',weights,4]])g.setAttribute(name,new T.BufferAttribute(data,size));
 g.setIndex(new T.BufferAttribute(new Uint32Array(buf,8+n*20,count),1));
 const mesh=new T.SkinnedMesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.04,side:T.DoubleSide}));
 const bones=Array.from({length:19},()=>new T.Bone());
 for(const bone of bones){mesh.add(bone);bone.matrixAutoUpdate=false;}
 mesh.normalizeSkinWeights();mesh.bind(new T.Skeleton(bones));mesh.frustumCulled=false;
 mesh.scale.fromArray(profiles[id].scale);mesh.castShadow=true;mesh.receiveShadow=true;mesh.name='IR40 '+profiles[id].key;
 const actor={mesh,bones,fabric,frames:new Int16Array(buf,8+20*n+count*4),profile:profiles[id]};
 dressTeam(actor);
 finishGoalieMask56(actor);
 return actor;
}
// The captured meshes contain separate dye masks and baked equipment colours.
function dressTeam(a){
 const rus=a.profile.stick_profile.team==='Russia',goalie=a.profile.stick_profile.goal;
 const {color,skinIndex}=a.mesh.geometry.attributes,red=new T.Color(RUS_HOME.body);
 a.kit=rus?'home':'away';
 const numbers=new T.Color(RUS_HOME.ink);
 const dark=new T.Color(RUS_HOME.pants),leather=new T.Color(RUS_HOME.gloves);
 for(let i=0;i<color.count;i++){
  const joint=skinIndex.getX(i);
  if(a.fabric[i]){const dye=(a.fabric[i]===1)===rus?red:numbers;color.setXYZ(i,dye.r,dye.g,dye.b);continue}
  if(!rus)continue;
  const r=color.getX(i),g=color.getY(i),b=color.getZ(i);
  // Keep metal, shadows, numbers, gold crests and skin. Only recolour the fabric and rigid pads.
  if(goalie&&[8,9,13,14,17].includes(joint)&&(Math.min(r,g,b)>.28||b>r*1.55&&b>.06))
   color.setXYZ(i,red.r*(.64+.34*r),red.g,red.b);
  else if(goalie&&joint===3&&(Math.min(r,g,b)>.67||b>r*1.8&&b>.08))
   color.setXYZ(i,dark.r,dark.g,dark.b);
  else if(!goalie&&(joint===8||joint===9)&&b>r*1.25&&b>g*1.12){
   // Native gloves have three dark blue leather tones. Keep their
   // contrast in red without tinting the neutral palms or white print.
   const shade=Math.min(1,b/.04);
   color.setXYZ(i,leather.r*shade,leather.g*shade,leather.b*shade);
  }
 }
}
// Reconstruct both boundary poses from this simulation sample. Never
// integrate a filter in render time: an arbitrary replay seek, frame skip
// or camera cut must show the same two grips against the recorded heel.
function backhandArc(actor,p){
 if(p.shotVariant!=='backhand'||p.action!=='shoot'||
    !p.motion47||p.goalie||!actor.reference||p.load33?.action!==p.action||
    !(p.actionContact>0)||(!p.actionReleased&&!p.load33.owned57))return null;
 const recovery=!!p.actionReleased;
 const t=recovery?backhandReturn(p):(p.actionDuration-p.actionTimer)/p.actionContact;
 if(!(t>0&&t<1))return null;
 const x=actor.profile.hand==='R'?.198981:-.198981;
 const top=()=>new T.Vector3(x,1.033184,.413663).applyMatrix4(actor.bones[10].matrix);
 const strike=p.actionDuration-p.actionContact;
 samplePose(actor,{...p,actionTimer:recovery?strike:p.actionDuration});
 const from=top();
 samplePose(actor,{...p,actionTimer:recovery?0:strike,actionReleased:true});
 return {from,to:top(),t,recovery};
}
// Key 227 is the last near-stationary pad on the way down. On recovery,
// the lead knee used to go from rest to full speed in a single frame.
// Round just that corner with a quadratic blend, matching both slopes.
// Keep the original drop and the exact physics pose near a live puck.
function recoveryLeg73(k,leg,room){
 const keys=keeperKeys68(k,leg);
 if(!room)return keys;
 const offset=keys[0][0]-227+keys[1][1];
 if(Math.abs(offset)>=.5)return keys;
 const d=.5*room*(.5-Math.abs(offset))**2;
 return [[226,Math.max(0,-offset)+d],[227,1-Math.abs(offset)-2*d],[228,Math.max(0,offset)+d]];
}
export function animate40(actor,p,puck){
 samplePose(actor,p,backhandArc(actor,p),puck);
}
function samplePose(actor,p,arc,puck){
 actor.drawGrip56=0;
 actor.backhandFollow=!!(p.motion47&&p.action==='shoot'&&p.shotVariant==='backhand'&&p.actionReleased);
 // A substitute can arrive between two simulation ticks. Seed only the
 // rendering copy so the first frame uses a resting stance, not an old clip.
 if(p.motion34&&!p.goalie&&!p.edge34){
  p={...p,clock33:p.clock33??0,vx:p.vx??0,vz:p.vz??0};
  step34(p,1/90,actor.profile);
  if(p.motion47)step47(p,1/90,actor.profile,null);
 }
 const {bones,frames,mesh,profile,fabric}=actor, samples=pose40(p);
 const stroke=stroke57(p);
 const moving=!p.goalie&&Math.hypot(p.vx||0,p.vz||0)>1.2&&['pass','shoot','slapshot','windup'].includes(p.action);
 const stride=p.goalie?samples:pose40(moving?{...p,action:'skate'}:p,false,true);
 const turn=twist40(p),cs=Math.cos(turn),sn=Math.sin(turn);
 mesh.position.set(p.x,.012+(p.goalie?-.00144:.083)*profile.scale[1],p.z);
 const keeper=p.goalie&&p.keeper68,side=profile.hand==='L'?1:-1;
 const room=keeper&&puck&&!p.saveCaught&&p.action!=='save'&&keeper.bendRate<0?
  T.MathUtils.smoothstep(Math.hypot(puck.x-p.x,puck.z-p.z),3,5)*
  T.MathUtils.smoothstep(keeper.up,0,.12)*T.MathUtils.smoothstep(-keeper.bendRate,0,1):0;
 const left=keeper&&recoveryLeg73(keeper,-side,room),right=keeper&&recoveryLeg73(keeper,side,room);
 mesh.rotation.y=Math.PI/2-(keeper?keeper.angle:p.heading||0);
 for(let i=0;i<19;i++){
  const bone=bones[i],e=bone.matrix.elements,keys=i>=11&&i<=16?(keeper?(i%2?left:right):stride):stroke&&(i===18||i>=8&&i<=10)?stroke:samples;
  for(let j=0;j<12;j++){
   let x=0;
   for(let a=0;a<keys.length;a++){const s=keys[a];x+=frames[s[0]*231+i*12+j]*s[1];}
   e[j+Math.floor(j/3)]=x/6000;
  }
  if(turn&&((i>=2&&i<=10)||i>=17)){
   const ratio=profile.scale[2]/profile.scale[0];
   for(let j=0;j<16;j+=4){
    const x=e[j],z=e[j+2];e[j]=cs*x+sn*z*ratio;e[j+2]=cs*z-sn*x/ratio;
   }
  }
  if(i===3&&p.goalie&&p.lookTarget){
   const f=p.lookTarget,dx=f.x-p.x,dz=f.z-p.z;
   const a=Math.atan2(dz,dx)-p.heading;
   const yaw=Math.max(-.42,Math.min(.42,-Math.atan2(Math.sin(a),Math.cos(a))));
   const pitch=Math.max(-.12,Math.min(.35,Math.atan2(1.43-(f.y||0),Math.max(1,Math.hypot(dx,dz)))));
   const joint=new T.Vector3(0,1.50,.176).applyMatrix4(bone.matrix);
   bone.matrix.premultiply(new T.Matrix4().makeTranslation(-joint.x,-joint.y,-joint.z))
    .premultiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(keeper?keeper.pitch:pitch,keeper?keeper.yaw:yaw,0)))
    .premultiply(new T.Matrix4().makeTranslation(joint.x,joint.y,joint.z));
  }
  bone.matrixWorldNeedsUpdate=true;
 }
 if(p.motion33){
  const step=p.motion34&&!p.goalie?p.edge34:null;
  // The opening shift poses the raw kit before mountHead fits the keeper
  // pads. Rebuild the grounding points once for the new position buffer,
  // so a preloaded goalie uses the same inner rails as the collision rig.
  if(p.goalie&&actor.floorAttribute73!==mesh.geometry.attributes.position){
   actor.floor33=null;
   actor.floorAttribute73=mesh.geometry.attributes.position;
  }
  // Retain catch, puck and arm clips, but key the weight transfer and
  // counter-rotation to the same phase as the newly resolved legs.
  posture33(actor,step?{...p,irStep:(step.cycle+(profile.hand==='R'?.5:0))%1,
   irReach:step.amp*.58,brake33:step.decel*.54,back33:0,cross33:0,
   drive33:step.lunge*.69,edge33:step.tilt*.42}:p);
 }
 let pocket;
 if(p.motion34&&!p.goalie&&p.edge34){
  const fit=p.edge34.weight47?fit47:fit34;
  pocket=blade40(p,false);
  fit(actor,p,pocket,puck);
 }
 // Undo shaft compression in the return blend at the physical blade
 // pocket, just as on entry. The skate and contact keys stay untouched.
 if(stroke||arc?.recovery)plantStroke57(actor,p,stroke||samples,turn);
 if(p.catchYaw57||p.catchReach57)catchStick57(actor,p);
 if(p.motion47&&pocket){
  if(contactRig75(p)&&(!p.drawGrip56||p.action==='check')){
   transferContact75(actor,p,puck,pocket);
   boardStick74(actor,p,puck,pocket,true);
  }else boardStick74(actor,p,puck,pocket);
 }
 if(p.action==='slapshot')quickShot76(actor,p);
 if(!p.goalie&&p.motion33)settleGrip55(actor,p,arc);
 if(p.drawGrip56){
  applyFaceoffStance56(actor,p);
  settleFaceoff56(actor,p);
 }
 if(!p.goalie){
  skatingStick57(actor,p);
  widenGrip57(actor,p);
 }
}

async function load(id){
 const res=await fetch(new URL('./assets/ir40/'+id+'.irb',import.meta.url));
 if(!res.ok)throw Error(res.status);
 const stream=res.body.pipeThrough(new DecompressionStream('gzip'));
 return decode40(await new Response(stream).arrayBuffer(),id);
}
export function begin40(renderer){
 if(renderer.irActors)for(const a of renderer.irActors.values())if(a)a.mesh.visible=false;
}
export function draw40(renderer,rig,p,state){
 if(!rig.group.visible||typeof DecompressionStream==='undefined')return false;
 // Keep enabled() unchanged for the engine. Only a dressed match actor
 // can play this draw. Previews and older rosters keep their own rigs.
 // The checking centre can still be finishing the losing rake. Retain
 // the return weights of that draw until the normal guard clock expires.
 const rake=(p.action==='check'||p.action==='hit')&&p.drawRole==='C'&&contactRig75(p);
 const draw=state&&p.drawRole==='C'&&renderer.irActors?.get(p.ir40)?.wrists&&
  drawGrip56(rake?{...p,stun:0,action:'skate'}:p,state);
 if(draw)p={...p,drawGrip56:draw};
 else if(!enabled(p)){
  const prepared=renderer.irActors?.get(p.ir40);
  if(!state||!contactRig75(p)||!prepared?.wrists||
     p.stick?.shootsCatches&&p.stick.shootsCatches!==prepared.profile.hand)return false;
 }
 if(p.carry57&&state?.puck?.owner===p.id)p={...p,carry57:0};
 const cache=renderer.irActors??=new Map(),id=p.ir40;
 if(!cache.has(id)){
  cache.set(id,null);
  load(id).then(a=>{a.mesh.visible=false;renderer.scene.add(a.mesh);cache.set(id,a);}).catch(e=>{console.warn('IR40',id,e);setTimeout(()=>cache.delete(id),30000);});
 }
 const actor=cache.get(id);if(!actor)return false;
 if(actor.faceSource!==rig.human||!actor.head){
  const head=mountHead(rig.human,p,actor.bones[3],actor.mesh.geometry,'ice');
  if(!head)return false;
  actor.head?.removeFromParent();actor.head=head;actor.faceSource=rig.human;
 }
 if(state&&!p.goalie)p=pickupView73(actor,p,state.puck);
 animate40(actor,p,state?.puck);
 if(p.shift75)overRail75(actor,p.shift75);
 if(p.motion33)equipment33(actor,p);if(p.motion34)cloth34(actor);
 if(actor.updateWear)actor.updateWear(renderer.camera?.position.distanceTo(actor.mesh.position));
 if(renderer.gameplayOptimizations&&actor.mesh.parent!==renderer.scene)renderer.scene.add(actor.mesh);
 actor.mesh.visible=true;rig.group.visible=false;
 rig.group.position.copy(actor.mesh.position);rig.group.rotation.y=actor.mesh.rotation.y;
 return true;
}

// Fetch only the opening shift while the two intro cards are on screen.
// Other lines keep the existing lazy cache. Failed fetches can retry in draw40.
export async function openingShift33(renderer,players){
 if(typeof DecompressionStream==='undefined')return;
 const cache=renderer.irActors??=new Map();
 const pending=players.filter(p=>p.motion33&&p.ir40&&!cache.has(p.ir40));
 async function worker(){
  while(pending.length){
   const p=pending.shift(),id=p.ir40;
   if(cache.has(id))continue;
   cache.set(id,null);
   try{
    const a=await load(id);
    animate40(a,p);equipment33(a,p);a.mesh.visible=false;
    renderer.scene.add(a.mesh);cache.set(id,a);
   }catch(error){cache.delete(id);console.warn('Opening shift',id,error)}
  }
 }
 await Promise.all([worker(),worker(),worker()]);
}
