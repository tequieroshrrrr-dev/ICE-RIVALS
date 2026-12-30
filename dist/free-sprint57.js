// Distances in metres. Look along the entire relative path so a fast pass
// crossing the skating line between the endpoints also brings the blade down.
function clearance(p,other){
 const x=other.x-p.x,z=other.z-p.z;
 const vx=(other.vx||0)-p.vx,vz=(other.vz||0)-p.vz;
 const t=Math.max(0,Math.min(.18,-(x*vx+z*vz)/(vx*vx+vz*vz||1)));
 return Math.hypot(x+t*vx,z+t*vz);
}

function ramp(value,low,high){
 if(!(value>low))return 0;
 if(value>=high)return 1;
 const u=(value-low)/(high-low);
 return u*u*(3-2*u);
}

// Shared with the off-puck stick pose. Skating side by side is sufficient
// for the pose, even if the lane is too congested for extra speed.
export function freeSprint57(p,state){
 const puck=state?.puck;
 if(!puck||state.phase!=='playing'||state.shootout||puck.owner===p.id||p.goalie||
    p.stun||p.irVault||p.vault||p.faceoffReady||p.lineChangeId||p.dekeRecovery||
    p.reception33||p.receiveTimer>0||p.skateBrake>.06||
    (p.action!=='idle'&&p.action!=='skate'))return 0;
 const room=ramp(clearance(p,puck),3,5);
 const speed=Math.hypot(p.vx,p.vz);
 if(!room||speed<.5)return room;
 const forward=(p.vx*Math.cos(p.heading)+p.vz*Math.sin(p.heading))/speed;
 return room*ramp(forward,.42,.84);
}

// Input and traffic only affect the controlled skater's movement. Never
// feed an animation weight or a frame rendered on the client into physics.
export function sprintBoost57(p,state,mx,mz){
 if(state.cpuMatch||state.controlledId!==p.id||state.paused||
    (state.academy&&state.academy.lessonId!=='sprint-stop'))return 0;
 const drive=Math.hypot(mx,mz);
 if(drive<=.72)return 0;
 let amount=freeSprint57(p,state)*ramp(drive,.72,.97);
 if(!amount)return 0;
 const front=(mx*Math.cos(p.heading)+mz*Math.sin(p.heading))/drive;
 amount*=ramp(front,.81,.97);
 const speed=Math.hypot(p.vx,p.vz);
 if(speed>.25)amount*=ramp((mx*p.vx+mz*p.vz)/(drive*speed),.83,.97);
 if(!amount)return 0;
 for(const q of state.players){
  if(q.id===p.id||q.irVault||q.vault)continue;
  const room=ramp(clearance(p,q),1.05,1.85);
  amount=Math.min(amount,room);
  if(!amount)return 0;
 }
 return amount;
}
