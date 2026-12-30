import {HockeyEngine} from './engine.js';
import {TEAMS} from './data.js';
import {RINK} from './rink.js';
import {stickContactWorld} from './stick-contact.js';
import {getAcademyDrill} from './academy-drills.js';
import {createAcademyLocomotion} from './academy-locomotion.js';
import {restart33} from './stride33.js';

const STEP=1/90,EDGE_INPUTS=['passPressed','shootReleased','cancelShot','checkPressed','bodyCheckPressed','dekePressed','switchPressed'],clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b)),speed=p=>Math.hypot(p.vx,p.vz),distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
class AcademyEngine extends HockeyEngine{
 skate(p,x,z,sprint,dt){
  const prior=p.heading;super.skate(p,x,z,sprint,dt);if(p.id!==this.academy?.actorId)return;
  const target=this.academy.facing;if(Number.isFinite(target))p.heading=prior+clamp(angle(target,prior),-4*dt,4*dt);
  // Ordinary play steers stickShift from movement/perk gestures. A dedicated
  // handling lesson instead has an explicit Q/E/right-stick command. Resolve
  // that one command after the common skate/perk update, before updatePuck.
  p.skillPreviousShift=this.academy.previousStickShift;p.stickShift=this.academy.stickShift;
 }
 updateSkaterAI(p,carrier,chasers,dt){
  const a=this.academy;
  if(a?.contain&&this.state.puck.owner===p.id){
   const defender=this.player(a.actorId);
   const input=drive(p,{x:Math.max(-9,defender.x+2.25),z:0},2.6,true);
   this.skate(p,input.moveX,input.moveZ,false,dt);return;
  }
  this.skate(p,0,0,false,dt);
  if(!a||p.id!==a.partnerId||this.state.puck.owner!==p.id||p.possessionTime<(a.returnDelay||.35)||this.pendingActions.has(p.id))return;
  this.executePass(p,a.actorId);
 }
 updateLineChanges(){} // An isolated lesson has no substitute unit.
 emit(type,text,team,detail){
  super.emit(type,text,team,detail);
  if(this.academy)this.academy.events.push({type,text,team,detail,at:this.elapsed,owner:this.state.puck.owner});
 }
 takePossession(p,hit=null){
  const free=!this.state.puck.owner,result=super.takePossession(p,hit);
  if(free&&this.state.puck.owner===p.id&&this.academy)this.academy.receipts.push({id:p.id,speed:speed(p),at:this.elapsed});
  return result;
 }
 passToPoint(point,options={}){
  // Aim just once at release, after the passer has turned and the
  // chosen stick's release pocket is known. Account for the normal
  // velocity retained at the boards in HockeyEngine.updatePuck.
  const p=this.player(options.playerId??this.state.controlledId);
  const session=this.state.academy;
  if(options.release&&p&&session?.currentGate?.kind==='board-return'&&
     point?.x===session.lesson.boardTarget[0]&&point.z===session.lesson.boardTarget[1]){
   const origin=stickContactWorld(p,{release:true});
   const target=stickContactWorld({...p,action:'idle',heading:Math.PI/2,irReach:0,irGlide:0,shift33:0,catchYaw57:0,catchReach57:0});
   const wall=RINK.halfWidth-RINK.puckRadius;
   const path=wall-origin.z+(wall-target.z)/.77;
   if(path>.1)point={x:origin.x+(target.x-origin.x)*(point.z-origin.z)/path,z:point.z};
  }
  return super.passToPoint(point,options);
 }
 rinkCollision(body,radius,restitution){const vx=body.vx,vz=body.vz;super.rinkCollision(body,radius,restitution);if(this.academy&&body===this.state.puck&&!body.owner&&vx*body.vx+vz*body.vz<0&&Math.hypot(vx,vz)>.5)this.academy.bounces++;}
 executePoke(p){
  const prior=this.state.puck.owner,result=super.executePoke(p);
  if(result&&this.academy&&p.id===this.academy.actorId){
   this.academy.pokes++;
   if(prior&&prior===this.academy.opponentId&&!this.state.puck.owner)this.academy.dispossessions++;
  }
  return result;
 }
}
function drive(p,target,desiredSpeed=3.8,arrive=false){const dx=target.x-p.x,dz=target.z-p.z,d=Math.hypot(dx,dz);if(d<.02)return{moveX:0,moveZ:0};const v=arrive?Math.min(desiredSpeed,d*2.5):desiredSpeed,vx=dx/d*v,vz=dz/d*v;return{moveX:clamp((vx+1.4*(vx-p.vx))/6.6,-1,1),moveZ:clamp((vz+1.4*(vz-p.vz))/6.6,-1,1)};}

export function createAcademyPractice({drillId='forward-acceleration',rosters=TEAMS,playerTeam='CAN',playerId=null,seed=51017}={}){
 if(!['CAN','RUS'].includes(playerTeam))throw Error('Academy playerTeam must be CAN or RUS');
 const engine=new AcademyEngine({rosters,playerTeam,seed,periodSeconds:600,difficulty:'normal'}),locomotion=createAcademyLocomotion();let lesson,actor,partner,metrics,gateIndex,gateTime,stopHeading,stopOrigin,handlingTarget,accumulator=0,pendingEdges={},demo=false,complete=false,lastPosition,wasDeke=false,passFollowStart=null;
 const current=()=>lesson.steps[gateIndex]||null;
 function reset(id=lesson?.id||drillId){
  lesson=getAcademyDrill(id);if(!lesson)throw Error('Unknown academy lesson: '+id);engine.reset({rosters,playerTeam,seed,periodSeconds:600,difficulty:'normal'});
  const s=engine.state;actor=engine.allPlayers.find(p=>p.team===playerTeam&&!p.goalie&&(playerId==null||p.id===playerId));partner=null;
  if(!actor)throw Error('Unknown academy skater for '+playerTeam+': '+playerId);
  if(lesson.partner)partner=engine.allPlayers.find(p=>p.team===playerTeam&&!p.goalie&&p!==actor);else if(lesson.opponent)partner=engine.allPlayers.find(p=>p.team!==playerTeam&&!p.goalie);
  s.players=[actor,...(partner?[partner]:[])];s.bench=[];s.controlledId=actor.id;s.phase='playing';s.phaseTimer=0;s.faceoff=null;s.attack={[playerTeam]:1,[playerTeam==='CAN'?'RUS':'CAN']:-1};s.penalties=[];s.delayedOffside=null;
  Object.assign(actor,{x:lesson.start[0],z:lesson.start[1],vx:0,vz:0,heading:lesson.heading,stamina:1,stickShift:lesson.stickShift||0,action:'idle',actionTimer:0});
  if(partner){const at=lesson.partner||lesson.opponent;Object.assign(partner,{x:at[0],z:at[1],vx:0,vz:0,heading:Math.PI,action:'idle',actionTimer:0,stamina:1});}
  for(const p of s.players){
   p.faceoffReady=false;p.gazeYaw=p.heading;p.actionAimHeading=p.heading;
   for(const key of ['drawRole','drawWon','drawLoad','drawImpact56','drawLoss56','drawGrip56'])delete p[key];
   engine.skatingStates.reset(p);
   if(p.motion33)restart33(p);
  }
  // Non-puck lessons leave the real puck safely away from their skating route.
  // This is reset placement only; every subsequent puck movement is engine-owned.
  const owner=lesson.partnerPuck||lesson.opponentPuck?partner:lesson.puck?actor:null;s.puck.owner=owner?.id||null;Object.assign(s.puck,owner?stickContactWorld(owner):{x:lesson.loosePuck?.[0]??25,z:lesson.loosePuck?.[1]??10,y:RINK.puckHalfHeight},{vx:0,vz:0,vy:0});
  engine.lastTouch=owner?.id||null;engine.lastShooter=null;engine.receiveLock=0;
  engine.academy={actorId:actor.id,partnerId:lesson.partner?partner?.id:null,returnDelay:lesson.activity==='pass-follow'?1.1:.35,events:[],receipts:[],bounces:0,pokes:0,facing:lesson.heading,stickShift:actor.stickShift,previousStickShift:actor.stickShift};
  Object.assign(engine.academy,{opponentId:lesson.opponent?partner.id:null,contain:lesson.activity==='contain',dispossessions:0,movingDeke:false});
  metrics={elapsed:0,distance:0,maxSpeed:0,gateHits:0,glideSeconds:0,passes:0,shots:0,goals:0,receives:0,boardBounces:0,pokes:0,dekes:0,handlingTransfers:0,receiveSpeed:0,followDistance:0,dispossessions:0,containSeconds:0,sprintSeconds:0,braked:false,slapshots:0};gateIndex=0;gateTime=0;stopHeading=null;stopOrigin=null;handlingTarget=1;accumulator=0;pendingEdges={};complete=false;wasDeke=false;lastPosition={x:actor.x,z:actor.z};passFollowStart=null;locomotion.reset(actor);publish();return s;
 }
 function publish(){const gate=current();engine.state.academy={lessonId:lesson.id,lesson,metrics,gateIndex,totalGates:lesson.steps.length,currentGate:gate,progress:gateIndex/lesson.steps.length,completed:complete,demo,actorId:actor.id,partnerId:partner?.id||null,physicsHz:90};}
 function advance(){metrics.gateHits++;gateIndex++;gateTime=0;stopHeading=null;stopOrigin=null;if(gateIndex>=lesson.steps.length)complete=true;}
 function demoInput(gate){
  if(!gate)return{};const puck=engine.state.puck,owned=puck.owner===actor.id,kind=gate.kind;
  if(kind==='poke-retrieve'&&!puck.owner&&metrics.pokes)return drive(actor,puck,6.3);
  if(['pickup','poke-retrieve'].includes(kind)||(gate.carry||lesson.puck)&&!owned&&!['pass-return','board-return','score'].includes(kind)&&puck.owner!==partner?.id){
   const input=drive(actor,puck,4,true);
   if(kind==='poke-retrieve'&&puck.owner&&distance(actor,puck)<1.9)input.checkPressed=true;
   return input;
  }
  if(kind==='contain')return{moveX:-.38,moveZ:0};
  if(kind==='route'){
   if(gate.sprint)return{moveX:1,sprint:true};
   const input=drive(actor,gate,gate.speed||3.8);
   if(gate.requireDeke&&!engine.academy.movingDeke&&speed(actor)>2&&owned)input.dekePressed=true;
   return input;
  }
  if(kind==='glide')return{};
  if(kind==='stop'){const v=speed(actor);return v>.12?{moveX:-actor.vx/v,moveZ:-actor.vz/v}:{};}
  if(kind==='pivot')return{moveX:.48,moveZ:0};
  if(kind==='handling')return{stickShift:gate.range[handlingTarget>0?1:0]};
  if(kind==='board-return'){
   if(!owned)return{};
   const v=speed(actor);
   return v>.15?{moveX:-actor.vx/v,moveZ:-actor.vz/v}:metrics.passes===0&&gateTime>.55?{passPressed:true}:{};
  }
  if(kind==='pass-return'){
   const input=lesson.activity==='pass-follow'&&passFollowStart?drive(actor,{x:partner.x-2,z:partner.z-1},3.2,true):{};if(owned&&!metrics.passes&&gateTime>.4)input.passPressed=true;return input;
  }
  if(kind==='receive')return gate.moving&&!metrics.passes?drive(actor,{x:actor.x+2,z:actor.z},2.8):{};
  if(kind==='score'){
   if(!owned){if(engine.state.phase==='playing'&&!puck.goalNet)return drive(actor,puck,4.5,true);return{};}
   const input=gate.moving?{moveX:.62,moveZ:0}:speed(actor)>.2?{moveX:-actor.vx/speed(actor),moveZ:-actor.vz/speed(actor)}:{};
   if(!engine.pendingActions.has(actor.id)&&actor.possessionTime>.25&&(gate.moving||speed(actor)<.3)){
    const hold=gate.slap&&(engine.shotHold?.seconds||0)<.5;
    Object.assign(input,{shootHeld:!!hold,shootReleased:!hold,aimZ:.12});
   }
   return input;
  }
  return{};
 }
 function fixed(input={}){
  const gate=current(),s=engine.state,puck=s.puck,used=demo?demoInput(gate):{...input};gateTime+=STEP;metrics.elapsed+=STEP;
  engine.academy.previousStickShift=actor.stickShift;
  let targetShift=Number.isFinite(used.stickShift)?used.stickShift:Number.isFinite(used.stickX)?-.25+(clamp(used.stickX,-1,1)+1)*.545:null;
  if(used.stickLeft)targetShift=-.25;if(used.stickRight)targetShift=.84;
  if(targetShift!==null)actor.stickShift=clamp(actor.stickShift+clamp(targetShift-actor.stickShift,-1.6*STEP,1.6*STEP),-.25,.84);
  engine.academy.stickShift=actor.stickShift;
  // The shared browser game consumes cancelShot at its app boundary. This
  // isolated session has the same boundary and must consume it too.
  if(used.cancelShot){engine.cancelAction(actor.id);engine.requireShotRelease=true;used.shootReleased=false;}
  if(gate?.kind==='board-return'&&used.passPressed){
   const [x,z]=lesson.boardTarget;
   engine.passToPoint({x,z},{speed:13});
   used.passPressed=false;
  }
  const mode=gate?.mode||'idle';let facing=gate?.facing;
  if(gate?.kind==='stop'){
   if(stopHeading===null){stopOrigin={x:actor.x,z:actor.z};stopHeading=Number.isFinite(gate.facing)?gate.facing:Math.atan2(actor.vz,actor.vx)+(gate.direction||1)*Math.PI/2;}
   facing=stopHeading;
  }
  if(mode==='lateral'&&!Number.isFinite(facing))facing=0;
  engine.academy.facing=Number.isFinite(facing)?facing:null;s.controlledId=actor.id;
  engine.update(STEP,used);s.controlledId=actor.id;
  metrics.distance+=distance(actor,lastPosition);metrics.maxSpeed=Math.max(metrics.maxSpeed,speed(actor));lastPosition={x:actor.x,z:actor.z};
  for(const event of engine.academy.events.splice(0)){
   if(event.type==='pass'){metrics.passes++;if(!passFollowStart)passFollowStart={x:actor.x,z:actor.z};}
   if(event.type==='shot'){
    metrics.shots++;
    metrics.lastMovingSlap=event.detail==='slapshot'&&speed(actor)>1.5&&gate?.kind==='score';
    if(metrics.lastMovingSlap)metrics.slapshots++;
   }
   if(event.type==='goal')metrics.goals++;
  }
  for(const receipt of engine.academy.receipts.splice(0))if(receipt.id===actor.id){metrics.receives++;metrics.receiveSpeed=receipt.speed;}
  metrics.boardBounces=engine.academy.bounces;metrics.pokes=engine.academy.pokes;if(passFollowStart)metrics.followDistance=distance(actor,passFollowStart);
  metrics.dispossessions=engine.academy.dispossessions;
  const deke=actor.action==='deke';
  if(deke&&!wasDeke){
   metrics.dekes++;
   if(gate?.requireDeke&&speed(actor)>1)engine.academy.movingDeke=true;
  }
  wasDeke=deke;
  if(gate&&!complete){
   const owned=s.puck.owner===actor.id;
   if(gate.kind==='route'){
    if(gate.sprint&&used.sprint&&speed(actor)>=gate.minSpeed&&(!actor.motion47||actor.carry57>.8))metrics.sprintSeconds+=STEP;
    if(distance(actor,gate)<gate.radius&&(!(lesson.puck||gate.carry)||owned)&&(!gate.minSpeed||speed(actor)>=gate.minSpeed)
      &&(!gate.sprint||metrics.sprintSeconds>=.2&&used.sprint&&(!actor.motion47||actor.carry57>.8))
      &&(!gate.edge||actor.vz*gate.edge>.65&&actor.vx>0)
      &&(!gate.retreat||actor.vx<-.5&&partner.x>actor.x&&puck.owner===partner.id)
      &&(!gate.requireDeke||engine.academy.movingDeke&&actor.action!=='deke'))advance();
   }
   else if(gate.kind==='contain'){
    const gap=partner.x-actor.x;
    const tracking=puck.owner===partner.id&&partner.vx<-.4&&actor.vx<-.5&&Math.abs(actor.z-partner.z)<1.1&&gap>=2&&gap<=5;
    metrics.containSeconds=tracking?metrics.containSeconds+STEP:0;
    if(metrics.containSeconds>=gate.seconds)advance();
   }
   else if(gate.kind==='glide'){if(speed(actor)>gate.minSpeed&&Math.hypot(used.moveX||0,used.moveZ||0)<.04)metrics.glideSeconds+=STEP;if(gateTime>=gate.seconds&&metrics.glideSeconds>=gate.seconds-.05)advance();}
   else if(gate.kind==='stop'){
    if(actor.skateBrake>.4)metrics.braked=true;
    if(speed(actor)>=.23)gateTime=0;
    if(gateTime>=gate.seconds&&speed(actor)<.23&&distance(actor,stopOrigin)<(gate.brake?6:4)&&(!gate.brake||metrics.braked))advance();
   }
   else if(gate.kind==='pivot'&&gateTime>=gate.seconds&&Math.abs(angle(gate.facing,actor.heading))<.12)advance();
   else if(gate.kind==='handling'&&owned&&speed(actor)<.35){if(Math.abs(actor.stickShift-gate.range[handlingTarget>0?1:0])<.02){metrics.handlingTransfers++;handlingTarget*=-1;}if(metrics.handlingTransfers>=gate.transfers)advance();}
   else if(gate.kind==='pass-return'&&owned&&metrics.passes>=2&&metrics.receives>0&&(lesson.activity!=='pass-follow'||metrics.followDistance>=1.5))advance();
   else if(gate.kind==='board-return'&&owned&&metrics.passes>0&&metrics.boardBounces>0&&metrics.receives>(lesson.loosePuck?1:0))advance();
   else if(gate.kind==='receive'&&owned&&metrics.receives>0&&(!gate.moving||metrics.receiveSpeed>1))advance();
   else if(gate.kind==='score'&&s.score[playerTeam]>0&&(!gate.slap||metrics.lastMovingSlap))advance();
   else if(gate.kind==='pickup'&&owned)advance();
   else if(gate.kind==='poke-retrieve'&&owned&&metrics.pokes>0&&(!gate.dispossess||metrics.dispossessions>0))advance();
  }
  const active=current(),poseMode=complete?'glide':active?.mode||'idle';actor.academyLocomotionMode=poseMode;actor.academyDirection=active?.direction||lesson.direction||1;actor.academyPose=locomotion.update(actor,STEP,{mode:poseMode,direction:actor.academyDirection});s.academyPose=actor.academyPose;publish();
 }
 function tick(dt,input={}){
  if(!Number.isFinite(dt)||dt<=0||engine.state.paused)return engine.state;
  // Preserve one-frame keyboard/gamepad edges even at 120 Hz when no physics
  // step falls in that render frame, and consume each edge only once.
  for(const key of EDGE_INPUTS)if(input[key])pendingEdges[key]=true;
  accumulator+=Math.min(dt,.25);
  while(accumulator+1e-10>=STEP){const sample={...input};for(const key of EDGE_INPUTS)sample[key]=!!pendingEdges[key];pendingEdges={};fixed(sample);accumulator-=STEP;}
  return engine.state;
 }
 reset(drillId);
 return{engine,tick,reset,setDemo(value){demo=!!value;pendingEdges={};publish();return demo;},get state(){return engine.state;},get metrics(){return metrics;},get lesson(){return lesson;},get currentGate(){return current();},get progress(){return gateIndex/lesson.steps.length;},get completed(){return complete;},get demo(){return demo;},get actor(){return actor;},get partner(){return partner;}};
}
