// Real-time version of stride47 / edges47. All history belongs to the last
// pose, never to the renderer or a global cache shared by two skaters.
import {clamp, line, mix, smooth} from './edges34.js';
import {rail74,braceBoard74,braceFoot74} from './board74.js';

const TAU=2*Math.PI;
const approach=(a,b,dt,tau)=>mix(a,b,-Math.expm1(-dt/tau));
const limited=(a,b,delta)=>a+clamp(b-a,-delta,delta);
const special=new Set(['deke','check','hit','block','poke','faceoff','fall','celebrate']);

function footPath(e,k,blend,arc,clearance){
 const direction=Math.sign(arc),cross=Math.abs(arc);
 const f=line(e,k),side=2*k-1,outer=side===direction;
 const drive=smooth(f.u,.045,1)*(1-smooth(f.r)),A=e.amp*(1-e.decel);
 const x=side*(.204+.09*e.coast+.06*e.decel+A*(.355*drive-.09-.036*f.pick));
 const z=.05+A*(.139-.484*drive)+side*(.064*e.decel+.058*e.coast);
 // On a crossover the outside runner comes down in front of the inside
 // runner. Cross is an absolute weight, not a second application of blend.
 const arcX=direction*(outer?-.23+.65*drive:-.39+.57*drive);
 const arcZ=(outer?.28-.36*drive:-.035-.304*drive)+direction*side*clearance;
 f.x=mix(f.x,x,blend)+cross*(arcX-x);
 f.z=mix(f.z,z,blend)+cross*(arcZ-z);
 f.y=mix(f.y,A*f.pick*(.122+.036*e.lunge),blend)+cross*A*f.pick*(outer?.096:.019);
 f.drive=mix(f.drive,drive,blend);
 return f;
}

// Lower the hips only for an actual contest. A pair skating together
// away from the puck, or a lone carrier along the boards, stays free.
function contestLoad(player,state){
 if(state?.phase!=='playing'||!state.puck||!state.players)return 0;
 const distance=Math.hypot(state.puck.x-player.x,state.puck.z-player.z);
 if(distance>=2.75)return 0;
 let nearest=2.2;
 for(const other of state.players){
  if(other.team===player.team||other.goalie||other.vault||other.irVault)continue;
  nearest=Math.min(nearest,Math.hypot(other.x-player.x,other.z-player.z));
 }
 return (1-smooth(nearest,.9,2.2))*(1-smooth(distance,1.4,2.75));
}

export function step47(player,dt,profile,previous,state){
 const e=player.edge34;
 if(!e||player.goalie||!Number.isFinite(dt)||dt<=0||previous===e)return;
 const prior=previous?.weight47;
 const [sx,,sz]=profile.scale;
 const h=e.heading,sn=Math.sin(h),cs=Math.cos(h);
 const forward=player.vx*cs+player.vz*sn,across=player.vx*sn-player.vz*cs;
 const unusual=player.faceoffReady||player.stun||player.celebration||player.irVault||
   player.vault||player.dekeRecovery||special.has(player.action);
 // Preserve R34's pivot, braking and backward C-cuts. Let an interrupted
 // crossover unwind before switching the outside leg on the next turn.
 const active=unusual?0:smooth(forward,.4,1.95)*(1-smooth(e.back,.02,.4))*
   (1-smooth(Math.abs(e.lat),.12,.62))*(1-smooth(e.decel,.01,.43))*
   (1-smooth(e.pivot,.02,.34))*(1-e.ready);
 const weight=approach(prior?.blend??0,active,dt,.078);
 const turn=active*Math.sign(e.angular)*smooth(Math.abs(e.angular),.16,.62)*
   smooth(e.speed,3,6)*(1-e.coast)*smooth(e.amp,.18,.52);
 const lastArc=prior?.arc??0;
 const arc=limited(lastArc,approach(lastArc,turn,dt,.079),4.6*dt);
 const cross=Math.abs(arc),blend=Math.max(weight,cross);
 // Protect blade clearance on short builds. Spread the offset over the
 // whole turn so there is no sudden correction while crossing the midline.
 const clearance=Math.max(.014,.165-.135*sz)/sz;
 const feet=[footPath(e,0,blend,arc,clearance),footPath(e,1,blend,arc,clearance)];
 const [L,R]=feet;
 // A pivot can change which skate is airborne. Blending two such poses
 // must not lift both edges.
 const raise=Math.min(L.y,R.y);
 L.y-=raise;R.y-=raise;

 for(let k=0;k<2;k++){
  const f=feet[k],last=prior?.feet[k],base=e['yaw'+k];
  const x=sx*f.x,z=sz*f.z;
  f.X=(player.x??0)+x*sn+z*cs;
  f.Z=(player.z??0)-x*cs+z*sn;
  const old=last?.yaw??base;
  // Measure the loaded blade's tangent in world space. On recovery there
  // is no future touchdown sample: steer towards the current velocity at
  // the offset of this foot, including the body's angular velocity.
  const dx=f.X-(last?.X??f.X),dz=f.Z-(last?.Z??f.Z);
  const lateral=dx*sn-dz*cs,longitudinal=dx*cs+dz*sn;
  const tangent=clamp(Math.atan2(lateral,Math.max(dt*.4,longitudinal)),-1.24,1.24);
  f.liftYaw=f.r>0&&last?.r>0?(last.liftYaw??old):old;
  let yaw=tangent;
  if(f.r>0&&f.y>1e-6&&prior){
   // Evaluate the old turn at today's phase. Subtracting these samples
   // removes the airborne leg's own sweep from the touchdown direction.
   const past=footPath({...previous,cycle:e.cycle},k,prior.blend,prior.arc,clearance);
   const u=across-e.angular*z+(f.x-past.x)*sx/dt;
   const v=forward+e.angular*x+(f.z-past.z)*sz/dt;
   const landing=clamp(Math.atan2(u,Math.max(.4,v)),-1.24,1.24);
   yaw=mix(f.liftYaw,landing,smooth(f.r,.015,.97));
  }
  f.yaw=limited(old,mix(base,yaw,blend),12*dt);
 }

 const phase=TAU*e.cycle,bias=.48*e.amp*Math.sin(phase-.03*TAU);
 const a=(1-smooth(L.y,.0001,.008))*(.5+bias);
 const b=(1-smooth(R.y,.0001,.008))*(.5-bias);
 const left=a/(a+b),support=(1-2*left)*.123*(1-e.decel);
 const transfer=approach(prior?.transfer??0,support,dt,.066);
 const lean=Math.atan2(-e.speed*e.angular,9.81);
 const incline=approach(prior?.incline??0,.31*clamp(lean,-.53,.53),dt,.11);
 const sway=-e.amp*(.116*Math.sin(phase+.21)+.026*Math.cos(phase))*
   (1-.5*e.back)*(1-.45*Math.abs(e.lat));
 const shift=mix(sway,transfer,blend)-.62*cross*transfer;
 const bank=mix(.34*e.tilt,incline,blend);
 // Loading anticipates touchdown. The binary edge switch used to jerk the
 // pelvis vertically whenever a skate passed through the last 8 mm of lift.
 const pulse=Math.cos(2*phase-.53);
 const contest=approach(prior?.contest??0,unusual?0:contestLoad(player,state),dt,.096);
 // Bake pressure into the existing replay-interpolated compression channel.
 const compress=blend*(.034*Math.abs(incline)/.165+
   e.amp*(.021*pulse+.007*Math.max(0,pulse)**2))+.019*cross+
   .047*contest*(1-.72*smooth(e.speed,4,8));
 // Contact can cancel horizontal speed in one tick. Give the hips and
 // spine time to straighten, keeping the runners and simulation untouched.
 // Store this on the pose so replay seeks need no renderer history.
 const launch=Math.max(smooth(e.speed,.03,3.8),(prior?.launch??0)-6*dt);
 const brace74=braceBoard74(player,unusual?null:state,prior?.brace74||0,dt);
 const checkExit74=player.action==='check'?.105:Math.max(0,(prior?.checkExit74||0)-dt);
 e.weight47={left,shift,bank,lean,compress,contest,cross,feet,blend,arc,transfer,incline,launch,brace74,checkExit74};
}

// The stride clock runs before the simulation advances. Project planted
// runners again after collision response using the final rendered transform.
export function settle47(player,dt,profile,previousFeet){
 const e=player.edge34,feet=e?.weight47?.feet;
 if(!feet||!profile||player.goalie||!(dt>0))return;
 const [sx,,sz]=profile.scale,sn=Math.sin(player.heading),cs=Math.cos(player.heading);
 // Let the skate cut across its path during intentional braking.
 const steer=smooth(e.speed,.4,1.95)*(1-smooth(e.decel,.05,.40));
 for(let k=0;k<2;k++){
  const f=feet[k],last=previousFeet?.[k],x=f.x*sx,z=f.z*sz;
  f.X=player.x+x*sn+z*cs;
  f.Z=player.z-x*cs+z*sn;
  if(!player.vault&&!player.irVault)braceFoot74(f,sx,sz,sn,cs);
  // Recovery is led by the swing from the hip. Release the old edge
  // progressively under the raised boot instead of carrying a plant
  // offset into a new stride. Keep simulation anchors untouched.
  f.holdX76=(last?.holdX76||0)*Math.exp(-dt/.036);
  f.holdZ76=(last?.holdZ76||0)*Math.exp(-dt/.036);
  if(!last||f.y>1e-6)continue;
  const dx=f.X-last.X,dz=f.Z-last.Z,speed=Math.hypot(dx,dz)/dt;
  // A substituted skater or faceoff can move discontinuously. A tiny
  // displacement has no useful tangent, either.
  const influence=steer*smooth(speed,.25,1.2)*(1-smooth(speed,16,25));
  const across=dx*sn-dz*cs,along=dx*cs+dz*sn;
  // Forward and backward travel can use the same edge. Keep the current
  // orientation as the travel direction passes through a lateral slide.
  const sign=along<0?-1:1;
  let angle=Math.atan2(across*sign,along*sign);
  if(Math.abs(angle)>1.45&&Math.abs(last.yaw)>1.1)angle=Math.sign(last.yaw)*1.45;
  const goal=mix(e['yaw'+k],clamp(angle,-1.42,1.42),influence);
  f.yaw=limited(last.yaw,goal,12*dt);
  // An impact can rotate the velocity faster than an ankle can turn.
  // Preserve longitudinal glide. Only resist the cross-edge component
  // on a planted forward runner and let it skid under a strong impulse.
  if(player.action==='skate'&&e.weight47.blend>.70&&e.decel<.05&&
     e.speed>3&&e.amp>.35&&Math.abs(e.angular)<.45&&
     e.pivot<.09&&e.weight47.cross<.1&&speed<15&&last.y<.002){
   const load=k?1-e.weight47.left:e.weight47.left;
   if(load>.48){
    const edge=player.heading-f.yaw;
    const nx=Math.sin(edge),nz=-Math.cos(edge);
    const slip=dx*nx+dz*nz;
    const retain=.86*smooth(load,.48,.89);
    const prior=(last.holdX76||0)*nx+(last.holdZ76||0)*nz;
    const offset=clamp(prior*Math.exp(-dt/.103)-retain*slip,-.055,.055);
    const free=rail74(f.X,f.Z)?.room??1;
    const weight=smooth(free,.22,.36);
    f.holdX76=offset*nx*weight;f.holdZ76=offset*nz*weight;
   }
  }
 }
}
