const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

// A saved gameplay rating overrides only the corresponding roster rating.
export function resolvePlayerSkills(player,storage=null,suffix=''){
 const skills={...(player?.skills||{})};
 try{const value=JSON.parse(storage?.getItem('hockey-character-v1:'+player.id+suffix)||'null')?.skills?.agility;if(Number.isFinite(value))skills.agility=clamp(value,0,1);}catch{}
 return skills;
}

// Optional player ratings are game-tuning inputs, not measured real skills.
export function playerSkill(player,name){
 const n=player?.skills?.[name];return Number.isFinite(n)?clamp(n,0,1):.5;
}
export function screenDecisionProbability(player){return clamp(.20+(playerSkill(player,'hockeyIQ')-.5)*.12,.14,.26);}

// Gameplay estimate: gaze affects dispersion, never puck or goalie collisions.
export function gazeAccuracyScale(player,targetX,targetZ=0){
 if(!Number.isFinite(player?.gazeYaw)||!Number.isFinite(targetX)||!Number.isFinite(targetZ))return 1;
 const target=Math.atan2(targetZ-player.z,targetX-player.x);
 const difference=Math.abs(Math.atan2(Math.sin(target-player.gazeYaw),Math.cos(target-player.gazeYaw)));
 return 1+.18*clamp((difference-.25)/1.1,0,1);
}

// Approximate eye-to-puck visibility with bounded upright body silhouettes.
// No raycasting against render meshes: this remains cheap and deterministic.
export function goalieSight(goalie,puck,players,{ignoreId=null,elapsed=0}={}){
 const eyeY=1.55-clamp(goalie.goalieSaveDrop||0,0,1)*.27;
 const dx=puck.x-goalie.x,dz=puck.z-goalie.z,d2=dx*dx+dz*dz;
 if(d2<.01)return {visible:true,blockerId:null};
 const bearing=Math.atan2(dz,dx),turn=Math.atan2(Math.sin(bearing-(goalie.heading||0)),Math.cos(bearing-(goalie.heading||0)));
 if(Math.abs(turn)>1.95)return {visible:false,blockerId:null,reason:'outside-view'};
 let nearest=null;
 for(const p of players){
  if(p.id===goalie.id||p.id===ignoreId||p.goalie||(p.benchVaultUntil||0)>elapsed)continue;
  const t=((p.x-goalie.x)*dx+(p.z-goalie.z)*dz)/d2;
  if(t<=.04||t>=.94)continue;
  const distance=Math.hypot(p.x-(goalie.x+dx*t),p.z-(goalie.z+dz*t));
  const rayY=eyeY+((puck.y??.08)-eyeY)*t;
  const height=clamp((p.heightCM||188)/100,.7,2.2)*(p.action==='block'?.55:.93);
  if(distance<.32&&rayY>=.05&&rayY<height&&(!nearest||t<nearest.t))nearest={id:p.id,t};
 }
 return {visible:!nearest,blockerId:nearest?.id||null,reason:nearest?'blocked':null};
}

export function shotBlockOpportunity(player,puck,shotTeam,{leadTime=0,allowAnySkater=false}={}){
 if(!player||player.goalie||(!allowAnySkater&&player.position!=='D')||!shotTeam||player.team===shotTeam||puck.owner)return null;
 const speed2=puck.vx*puck.vx+puck.vz*puck.vz;if(speed2<144)return null;
 const dx=player.x-puck.x,dz=player.z-puck.z,t=(dx*puck.vx+dz*puck.vz)/speed2;
 if(t<=0||t+Math.max(0,leadTime)<.10||t+Math.max(0,leadTime)>.75)return null;
 const miss=Math.hypot(dx-puck.vx*t,dz-puck.vz*t);
 if(miss>.58||puck.y>1.1)return null;
 return {time:t,style:miss>.32?'sprawl':'knee'};
}
