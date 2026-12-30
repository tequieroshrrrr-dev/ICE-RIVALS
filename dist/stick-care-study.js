import * as T from './vendor/three.module.js';
import {createStickObject,stepStickObject,createStickBladeCollider,stickObjectSupport} from './stick-care-dynamics.js';
import {createHockeyStick} from './equipment.js';

export const STICK_CARE_CLIP=Object.freeze({id:'stick-care-bare',name:'Голые руки · клюшка, шайба и яйцо',duration:34,loop:false,provenance:'Authored rigid-stick exercise with deterministic object dynamics; no learned movement or forced object attachment'});
const TABLE_Y=.86,LENGTH=1.55,START=.6,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),ease=n=>{const t=clamp(n,0,1);return t*t*t*(t*(t*6-15)+10);},mix=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*ease(u)),V=a=>new T.Vector3(...a);
export const STICK_CARE_LAYOUT=Object.freeze({shaftLength:LENGTH,table:{position:[.80,TABLE_Y-.0175,.45],size:[1,.035,.70],topY:TABLE_Y},phaseTimes:Object.freeze({reach:START,closeTop:2,firstLift:2.8,closeLower:3.6,extend:4.2,rotate:5.2,puck:8,egg:19,return:30,release:32,end:34}),eggShape:Object.freeze({radius:.022,halfHeight:.029,taper:.18})});
const defaults={bladeTiltDegrees:24,tossStrength:1,catchSoftness:1,friction:.35,shellEnergyJ:.006};
const homes={R:[-.33,1.05,.04],L:[.32,1.02,.04]},cache=new Map();
const bladeGeometries=new Map();
function bladeGeometry(handedness){if(!bladeGeometries.has(handedness))bladeGeometries.set(handedness,createHockeyStick({shootsCatches:handedness}).blade.geometry);return bladeGeometries.get(handedness);}

function poseKeys(options){const tilt=clamp(options.bladeTiltDegrees,0,55)*Math.PI/180;return[
 [0,[1,.867,.25],0],[2.8,[1,.867,.25],0],[3.6,[1,1.00,.25],0],[4.8,[1,1.14,.25],0],
 [6.2,[1,1.14,.25],0],[7.8,[1,.95,.25],0],[10.2,[1,.95,.25],0],
 [16.2,[1,.95,.25],0],[17.8,[1,.08,.25],0],[18.1,[1,.008,.25],tilt],[18.7,[.78,.008,.25],tilt],
 [19.7,[.95,.008,.25],tilt],[22.0,[1.10,.008,.25],tilt],[22.3,[1.10,.08,.25],0],[23.8,[1.10,.95,.25],0],[26.3,[1.10,.95,.25],0],
 [29.2,[1,.008,.25],tilt],[30,[.78,.008,.25],tilt],[31.5,[1,1.00,.25],0],[32.5,[1,.867,.25],0],[34,[1,.867,.25],0]
 ];}
function pulse(t,start,height,up=.10,down=.32){if(t<start||t>start+up+down)return 0;return t<start+up?height*ease((t-start)/up):height*(1-ease((t-start-up)/down));}
function rigidAt(time,handedness,options){
 const keys=poseKeys(options);let a=keys[0],b=keys.at(-1);for(let i=1;i<keys.length;i++)if(time<=keys[i][0]){a=keys[i-1];b=keys[i];break;}
 const u=(time-a[0])/Math.max(.001,b[0]-a[0]),heel=V(mix(a[1],b[1],u)),tilt=a[2]+(b[2]-a[2])*ease(u),left=handedness==='L';
 // The cupped +Z composite face is presented upwards for this care exercise.
 // On a left-shooting stick this is a backhand-up practice hold; every mesh
 // still receives this same rigid transform.
 const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0,0,-1),new T.Vector3(-1,0,0),new T.Vector3(0,1,0)));
 const camberCare=time<18.7?1:time<22.05?1-ease((time-18.7)/.5):ease((time-22.05)/.25);
 q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),(left?1:-1)*Math.atan(.074*.28/.305)*camberCare));
 q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-tilt));
 if(time>=5.2&&time<=7.0)q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.18*Math.sin((time-5.2)/1.8*Math.PI*2)**3));
 if(time>=10.4&&time<16)for(const at of [10.5,12.1,13.7,15.1])heel.y+=pulse(time,at,.030*options.tossStrength,.10,.30);
 if(time>=24&&time<26)for(const at of [24.1,25.3])heel.y+=pulse(time,at,.018*options.tossStrength,.07,.18+options.catchSoftness*.12);
 const points=bladeGeometry(handedness).attributes.position,x=q.x,y=q.y,z=q.z,w=q.w,row=[2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)];let minimum=Infinity;
 for(let i=0;i<points.count;i++)minimum=Math.min(minimum,row[0]*points.getX(i)+row[1]*points.getY(i)+row[2]*points.getZ(i));
 heel.y=Math.max(heel.y,-minimum+.0005);
 return{heel:heel.toArray(),quaternion:q.toArray(),handedness,activeFace:1,shaftLength:LENGTH,shaftTop:heel.clone().add(new T.Vector3(0,LENGTH,0).applyQuaternion(q)).toArray(),shaftBottom:heel.toArray()};
}

/** A small tangent patch of the existing cambered equipment.js blade. Asset
 * pose is SINGLE and rigid. +Y in the returned physics frame is the actual
 * selected blade-face normal; it is not a second independently aimed blade. */
export function stickCareBladeFrame(stick){
 const q=new T.Quaternion().fromArray(stick.quaternion),left=stick.handedness==='L',toe=left?1:-1,face=stick.activeFace??1,u=.28;
 const local=new T.Vector3(toe*.305*u,-.018+.006*u*u,.037*u*u+face*.0042),x=new T.Vector3(toe*.305,.012*u,.074*u).normalize(),normal=new T.Vector3(-face*.074*u/(toe*.305),0,face).normalize(),z=x.clone().cross(normal).normalize();
 const rotation=q.clone().multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,normal,z))).normalize();
 return{center:local.applyQuaternion(q).add(V(stick.heel)).toArray(),quaternion:rotation.toArray(),polygon:[[-.045,-.020],[.045,-.020],[.045,.020],[-.045,.020]],nativeU:u};
}
function practicePhase(t){return t<2?'Подвести раскрытые пальцы к свисающему концу':t<2.8?'Обхватить верх клюшки за краем стола':t<3.6?'Поднять одной рукой и освободить место для второй':t<4.2?'Подключить вторую руку после подъёма':t<5.2?'Держать клюшку двумя вытянутыми руками':t<8?'Повернуть цельную клюшку и опустить к шайбе':t<19?'Пробовать подбивать шайбу · физический результат':t<30?'Осторожная работа с яйцом · удар, отскок и угол':t<32?'Вернуть клюшку на стол':t<33?'Раскрыть пальцы на опоре':'Вернуть свободные руки';}
function systems(handedness,options){
 const key=JSON.stringify([handedness,options]);if(cache.has(key))return cache.get(key);
 const meshCollider=createStickBladeCollider(bladeGeometry(handedness));
 const bladeAt=(time,offset,controlVelocity)=>{
  const stick=rigidAt(time,handedness,options),epsilon=.0001,a=rigidAt(Math.max(0,time-epsilon),handedness,options),b=rigidAt(time+epsilon,handedness,options),denominator=time<epsilon?epsilon:2*epsilon;stick.heel=V(stick.heel).add(offset).toArray();
  const velocity=V(b.heel).sub(V(a.heel)).multiplyScalar(1/denominator),delta=new T.Quaternion().fromArray(b.quaternion).multiply(new T.Quaternion().fromArray(a.quaternion).invert()).normalize();if(delta.w<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w);const angle=2*Math.acos(clamp(delta.w,-1,1)),sin=Math.sqrt(Math.max(0,1-delta.w*delta.w)),angularVelocity=sin>1e-8?new T.Vector3(delta.x,delta.y,delta.z).multiplyScalar(angle/sin/denominator):new T.Vector3();
  return{center:stick.heel,quaternion:stick.quaternion,meshCollider,velocity:velocity.add(controlVelocity).toArray(),angularVelocity:angularVelocity.toArray(),friction:options.friction,staticFriction:.55};
 };
 const objectZ=handedness==='L'?.165:.335,initial=stickCareBladeFrame(rigidAt(0,handedness,options)),puckPosition=V(initial.center).add(new T.Vector3(0,.0135,0));
 const states=[{time:0,puck:createStickObject('puck',{position:puckPosition.toArray()}),egg:createStickObject('egg',{position:[1.018,.029,objectZ],shellEnergyJ:options.shellEnergyJ}),offset:new T.Vector3(),velocity:new T.Vector3(),orientation:new T.Quaternion(),tracking:false}],step=1/240;
 function next(previous,dt){
  const time=previous.time+dt,base=rigidAt(previous.time,handedness,options),active=previous.time>=18.7&&previous.time<30?'egg':previous.time<19?'puck':null,object=active?previous[active]:null;
  let tracking=previous.tracking;
  if(!active||previous.time>=18.4&&previous.time<18.7)tracking=false;
  if(object?.lastImpact?.surface==='blade'&&object.lastImpact.time>previous.time-.05&&object.position[1]>(active==='egg'?.055:.05))tracking=true;
  if(object&&object.position[1]<.04)tracking=false;
  const offset=previous.offset.clone(),velocity=previous.velocity.clone(),desired=new T.Vector3(),targetOrientation=new T.Quaternion();
  if(tracking&&object&&!object.broken){
   const frame=stickCareBladeFrame({...base,heel:V(base.heel).add(offset).toArray()}),normal=new T.Vector3(0,1,0).applyQuaternion(new T.Quaternion().fromArray(frame.quaternion)),error=V(object.position).sub(V(frame.center)),tilt=new T.Vector3(clamp((-error.x*25-object.velocity[0]*4)/9.81,-.20,.20),0,clamp((-error.z*25-object.velocity[2]*4)/9.81,-.20,.20));
   targetOrientation.setFromUnitVectors(normal,normal.clone().add(tilt).normalize());
   // During a free falling catch only, the plate can move under the predicted
   // contact. This changes the actual whole stick, not the object transform.
   const surfaceGap=error.dot(normal)+stickObjectSupport(object,normal.clone().negate().toArray()).dot(normal);
   if(surfaceGap>.003&&previous.time-(object.lastBladeImpact?.time??-1)>.012)desired.set(clamp(error.x*10+object.velocity[0]*.6,-.6,.6),0,clamp(error.z*10+object.velocity[2]*.6,-.6,.6));
  }else desired.copy(offset).multiplyScalar(-3);
  const orientation=previous.orientation.clone().slerp(targetOrientation,1-Math.exp(-dt*12));
  const change=desired.sub(velocity),limit=8*dt;if(change.length()>limit)change.setLength(limit);velocity.add(change);offset.addScaledVector(velocity,dt);offset.x=clamp(offset.x,-.15,.15);offset.z=clamp(offset.z,-.15,.15);
  const controlledStart=previous.orientation.clone().multiply(new T.Quaternion().fromArray(base.quaternion)),controlledEnd=orientation.clone().multiply(new T.Quaternion().fromArray(rigidAt(time,handedness,options).quaternion)),dq=controlledEnd.clone().multiply(controlledStart.clone().invert()).normalize();if(dq.w<0)dq.set(-dq.x,-dq.y,-dq.z,-dq.w);const angle=2*Math.acos(clamp(dq.w,-1,1)),sin=Math.sqrt(Math.max(0,1-dq.w*dq.w)),omega=sin>1e-8?new T.Vector3(dq.x,dq.y,dq.z).multiplyScalar(angle/sin/dt):new T.Vector3();
  const context={groundY:0,bladeAt:t=>{const fraction=dt?clamp((t-previous.time)/dt,0,1):1,blade=bladeAt(t,previous.offset.clone().lerp(offset,fraction),velocity);blade.quaternion=previous.orientation.clone().slerp(orientation,fraction).multiply(new T.Quaternion().fromArray(blade.quaternion)).toArray();blade.angularVelocity=omega.toArray();return blade;}};
  const puck=stepStickObject(previous.puck,dt,{...context,bladeAt:t=>({...context.bladeAt(t),enabled:t<19})}),egg=stepStickObject(previous.egg,dt,{...context,bladeAt:t=>({...context.bladeAt(t),enabled:t>=18.7&&t<30})});
  return{time,puck,egg,offset,velocity,orientation,tracking};
 }
 const result={sample(time){const tick=Math.floor((time+1e-9)/step);while(states.length<=tick)states.push(next(states.at(-1),step));const base=states[tick],state=time-tick*step>1e-9?next(base,time-tick*step):base,stick=rigidAt(time,handedness,options);stick.heel=V(stick.heel).add(state.offset).toArray();stick.quaternion=state.orientation.clone().multiply(new T.Quaternion().fromArray(stick.quaternion)).toArray();stick.shaftBottom=[...stick.heel];stick.shaftTop=V(stick.heel).add(new T.Vector3(0,LENGTH,0).applyQuaternion(new T.Quaternion().fromArray(stick.quaternion))).toArray();return{...state,stick};}};cache.set(key,result);if(cache.size>6)cache.delete(cache.keys().next().value);return result;
}

export function sampleStickCareStudy(time=0,basePlayer={},settings={}){
 const options={...defaults,...settings};for(const key of Object.keys(defaults))if(!Number.isFinite(options[key]))options[key]=defaults[key];
 options.tossStrength=clamp(options.tossStrength,.1,4);options.catchSoftness=clamp(options.catchSoftness,0,1);options.friction=clamp(options.friction,0,1);options.shellEnergyJ=clamp(options.shellEnergyJ,.0001,.1);
 const t=clamp(Number(time)||0,0,STICK_CARE_CLIP.duration),handedness=basePlayer.shootsCatches==='R'?'R':'L',simulation=systems(handedness,options).sample(t),stick=simulation.stick,assetQ=new T.Quaternion().fromArray(stick.quaternion),handQ=assetQ.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI));
 const topHand=handedness==='L'?'R':'L',hands={};
 for(const side of ['R','L']){
  const top=side===topHand,along=top?.22:.67,grip=V(stick.shaftTop).add(new T.Vector3(0,-along,0).applyQuaternion(assetQ)),offset=[side==='R'?.004:-.004,0,0],target=grip.clone().sub(V(offset).applyQuaternion(handQ));
  const reach=top?ease((t-.6)/1.4):ease((t-2.8)/.8),closure=top?ease((t-2.0)/.8):ease((t-3.6)/.6),release=1-ease((t-32.5)/.5),away=ease((t-33)/1);
  const palm=mix(homes[side],target.toArray(),reach);hands[side]={palmTarget:mix(palm,homes[side],away),palmQuaternion:handQ.toArray(),curl:0,objectGrasp:{kind:'shaft',bare:true,closure:closure*release,shaft:{center:offset,quaternion:handQ.clone().invert().multiply(assetQ).toArray(),minY:-(LENGTH-along),maxY:along}}};
 }
 const {puck,egg}=simulation,low=clamp((.70-stick.heel[1])/.70,0,1),phase=practicePhase(t);
 const props={table:{...STICK_CARE_LAYOUT.table,position:[...STICK_CARE_LAYOUT.table.position],size:[...STICK_CARE_LAYOUT.table.size]},cubes:[],puck:{...puck,visible:t<19,radius:.0381,thickness:.0254},egg:{...egg,visible:t>=18.7&&t<30,radius:.022,halfHeight:.029,taper:.18,breakProgress:egg.broken?clamp((t-egg.brokenAt)/.6,0,1):0,breakPosition:egg.breakImpact?.point,contactSurfaceY:0}};
 return{...basePlayer,goalie:false,x:basePlayer.x||0,z:basePlayer.z||0,heading:basePlayer.heading||0,vx:0,vz:0,ax:0,az:0,action:'idle',actionTimer:0,actionDuration:0,shotPhase:null,shotCharge:0,stickShift:0,clipTime:t,sequencePhase:phase,
  nativeHandStudy:{id:STICK_CARE_CLIP.id,time:t,phase,bareHands:true,hideStick:false,hands,stickFrame:stick,props,bodyPose:{hipHeight:.84-.42*low,torsoLean:.18+.42*low,hipShift:[0,0,.07*low],headCounterLean:.08},practice:{options,physics:'actual closed blade mesh contact, no forced attachment',puck:puck.lastImpact,egg:egg.lastImpact}},
  puck:{x:puck.position[0],y:puck.position[1],z:puck.position[2],held:false,visible:props.puck.visible},provenance:STICK_CARE_CLIP.provenance};
}
