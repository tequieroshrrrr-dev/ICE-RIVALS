const TAU=Math.PI*2;
export const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
export const smooth=(x,a=0,b=1)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const mix=(a,b,k)=>a+(b-a)*k;
// Open the outside hip, unload that runner, then change the other
// edge. Going backwards reverses the order without flipping a planted foot.
function reverse(p,k){
 const h=Math.abs(p.travel);
 return (p.turnSide>0?k:1-k)?smooth(h,.31,1.56):smooth(h,1.58,2.83);
}
export function line(p,k){
 const side=k?1:-1,t=(p.cycle+.5*k)%1;
 // 56% of the cycle on the edge. The overlap gives double support.
 const take=.56,u=clamp(t/take),r=clamp((t-take)/(1-take));
 const drive=smooth(u,.11,1)*(1-smooth(r,.04,.96));
 const pick=Math.sin(Math.PI*r)**2;
 const forward=1-p.back,lat=Math.abs(p.lat),brake=p.decel,A=p.amp*(1-.88*brake);
 const light=(1-.90*lat)*(1-.97*p.pivot);
 const ccut=Math.sin(t*TAU),extend=(.5-.5*Math.cos(t*TAU));
 const width=.204+.095*p.coast+.06*brake+.065*p.pivot+.055*lat+.05*p.ready;
 const sweep=.38*drive-.061-.041*pick;
 const out=lat*(.087*(side*p.lat<0?1:.6)*extend-.026);
 const x=side*(width+A*(light*(forward*sweep+p.back*(.216*extend-.047))+out));
 let z=.056+A*(light*(forward*(.123-.443*drive)+p.back*(.132*ccut-.013))+.084*side*p.lat)
   +side*(.064*brake-.077*p.lat+.058*p.coast-.21*p.tilt);
 // The feet stagger fore and aft during the open-hip pivot. At the
 // quarter turn, cancel the transverse velocity caused by torso yaw.
 if(p.pivot>.001){
  const c=Math.cos(p.travel),gate=p.pivot*Math.sin(p.travel)**4;
  z=mix(z,.056-1.04*x*c,gate);
 }
 const lift=(.105+.022*p.lunge)*A*(1-p.back)*(.99-.4*lat)*(1-smooth(p.pivot,.03,.17));
 let y=lift*pick;
 if(p.pivot>0){
  // At the start/end of a pivot a recovery can overlap the opposite
  // skate's rotation. Plant the lower one and preserve their separation.
  const other=clamp(((t+.5)%1-take)/(1-take));
  const high=.063*p.pivot;
  const alt=lift*Math.sin(Math.PI*other)**2+high*Math.sin(Math.PI*reverse(p,1-k))**2;
  y=Math.max(0,y+high*Math.sin(Math.PI*reverse(p,k))**2-alt);
 }
 return {x,y,z,drive,pick,u,r,t};
}

// A new immutable sample goes into each replay snapshot. Do not feed any
// procedural joint offsets back to the puck, player physics or action clocks.
export function step34(player,dt,profile){
 if(!(dt>0)||player.goalie)return;
 const {vx,vz,heading:h=0}=player, speed=Math.hypot(vx,vz);
 const prev=player.edge34,dh=prev?wrap(h-prev.heading):0;
 const cs=Math.cos(h),sn=Math.sin(h),forward=vx*cs+vz*sn,across=vx*sn-vz*cs;
 const travel=speed>.3?Math.atan2(across,forward):0;
 const p={heading:h,speed,travel,clock33:player.clock33,stopSide33:player.stopSide33};
 const follow=(key,x,t)=>p[key]=mix(prev?.[key]||0,x,-Math.expm1(-dt/t));
 const drive=player.skateDrive??1,braking=clamp(Math.max(player.skateBrake||0,player.brake33||0));
 const acc=prev?(speed-prev.speed)/dt:0;
 const angular=follow('angular',clamp(dh/dt,-7,7),.09);
 follow('lunge',clamp(acc/11),.116);
 follow('decel',braking,.111);
 follow('back',smooth(-forward,.5,2.2),.079);
 follow('lat',clamp(across/Math.max(2.4,speed),-1,1),.065);
 const rotate=smooth(Math.abs(angular),1.22,4.7)*smooth(speed,.6,2.45)*(1-braking);
 follow('pivot',rotate*smooth(Math.abs(Math.sin(travel)),.16,.83),.06);
 p.turnSide=prev?.pivot>.03?prev.turnSide:Math.sign(angular||across||1);
 follow('ready',player.faceoffReady?1:0,.14);
 const turn=clamp(-angular*speed*.048*(1-p.back)*(.94-.76*Math.abs(p.lat))+.071*(player.edge33||0)+p.lat*.12,-.38,.38);
 follow('tilt',turn,.145);
 follow('coast',smooth(speed,.1,3.8)*Number(drive<.03),.17);
 const effort=smooth(speed,.2,1.95)*smooth(drive,.012,.27)*(1-smooth(braking,.05,.79))*(1-.83*p.pivot);
 const energy=.9+.1*(player.stamina??1);
 follow('amp',effort*(.45+.50*clamp(speed/8.7)+.09*p.lunge)*energy,effort>(prev?.amp||0)?.113:.163);
 const rate=(.54+.119*speed+.23*p.lunge)*effort*(1-.19*p.back+.14*Math.abs(p.lat))*clamp(profile.trace.freq/1.3,.88,1.14)*energy;
 const last=prev?.rate||0;follow('rate',rate,rate>last?.095:.21);
 p.cycle=((prev?.cycle??player.irStep??0)+.5*(last+p.rate)*dt)%1;
 // Resolve each edge tangent in the current body frame, including the
 // previous sample's yaw and the nonuniform scale of this exact player.
 const [sx,,sz]=profile.scale,c=Math.cos(dh),s=Math.sin(dh);
 for(let k=0;k<2;k++){
  const f=line(p,k),x=p['x'+k]=f.x*sx,z=p['z'+k]=f.z*sz;
  const ox=prev?.['x'+k]??x,oz=prev?.['z'+k]??z;
  const u=across+(x-c*ox-s*oz)/dt,v=forward+(z+s*ox-c*oz)/dt;
  const side=k?1:-1,prior=prev?.['yaw'+k]??side*.16;
  const tangent=Math.atan2(u*Math.sign(v||1),Math.abs(v));
  let aim=clamp(tangent,-1.34,1.34);
  // Two equivalent edge directions. Unweight the opening skate first.
  if(p.pivot>.03){
   const open=travel-p.turnSide*Math.PI*reverse(p,k);
   aim=mix(aim,clamp(open,-1.47,1.47),smooth(p.pivot,.03,.64));
  }
  aim=mix(side*.16,aim,smooth(speed,.13,1.54));
  aim=mix(aim,.11*p.tilt+side*.12,smooth(f.y,.006,.064));
  aim=mix(aim,(p.stopSide33||1)*1.23+side*.038,p.decel);
  p['yaw'+k]=prior+clamp((aim-prior)*-Math.expm1(-dt/.019),-12*dt,12*dt);
 }
 player.edge34=p;
}
