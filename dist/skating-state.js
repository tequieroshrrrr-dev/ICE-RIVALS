// Observes the existing fixed-step simulation. This controller never integrates
// root motion or changes velocity, input, collisions, stamina or puck physics.
const finite=(v,f=0)=>Number.isFinite(v)?v:f;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const SKATING_CLIP_STATUS='blocked-no-verified-skating-clips';
export class SkatingStateController {
  constructor(){this.entries=new WeakMap();}
  reset(player){this.entries.delete(player);return this.update(player,0,{enabled:false});}
  update(player,dt,{enabled=true}={}){
    const old=this.entries.get(player),vx=finite(player.vx),vz=finite(player.vz),heading=finite(player.heading),speed=Math.hypot(vx,vz);
    const valid=Number.isFinite(dt)&&dt>0;
    const active=enabled&&valid&&!player.goalie&&!(player.stun>0);
    const drive=active?clamp(finite(player.skateDrive),0,1):0,brake=active?clamp(finite(player.skateBrake),0,1):0;
    // Hysteresis suppresses state chatter at rest, without snapping velocity.
    const moving=speed>(old?.snapshot.state==='idle'?.18:.08);
    const state=!active?'idle':brake>.12&&speed>.12?'braking':drive>.04?'push':moving?'glide':'idle';
    const derive=active&&old?.active&&valid;
    const snapshot={state,speed,vx,vz,heading,drive,brake,
      ax:derive?(vx-old.vx)/dt:0,az:derive?(vz-old.vz)/dt:0,
      angularVelocity:derive?Math.atan2(Math.sin(heading-old.heading),Math.cos(heading-old.heading))/dt:0,
      timeInState:state===old?.snapshot.state?(old.snapshot.timeInState+(valid?dt:0)):0,
      source:'physics',clipStatus:SKATING_CLIP_STATUS,animationSource:'grounded-ik-stance'};
    this.entries.set(player,{vx,vz,heading,active,snapshot});
    player.locomotion=snapshot;return snapshot;
  }
}
