// Secondary motion only. All terms are in the recorded simulation pose.
// A collision captured at t in [0,1] cannot alter the trajectory that
// established the contact. Integrate the impulse on subsequent ticks.
const channels=['chest72','yaw72','head72','glove72','block72'];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
export function impulse72(g,q,part){
 const k=g.keeper68;
 if(!k||!part||q.y<.43&&part!==9&&part!==18)return;
 const cs=Math.cos(k.angle),sn=Math.sin(k.angle);
 const speed=clamp(-(q.vx*cs+q.vz*sn)/32,-1.16,1.16);
 const across=clamp(((q.x-g.x)*sn-(q.z-g.z)*cs)/.36,-1,1);
 const arm=part>=4&&part<=7,hand=part===9||part===18;
 k.chest72V+=speed*(part===2?2.45:part===3?1.31:arm?1.48:hand?.33:.47);
 k.yaw72V+=speed*across*(arm?1.97:hand?.54:1.04);
 if(part===3)k.head72V+=speed*3.55;
 if(part===9||part===6||part===7)k.glove72V+=speed*(arm?.57:1.4);
 if(part===18||part===4||part===5)k.block72V+=speed*(arm?.42:.96);
}
export function recover72(k,dt){
 for(const key of channels){
  const v=key+'V';
  const x=k[key]||0,velocity=k[v]||0;
  if(!x&&!velocity){k[key]=0;k[v]=0;continue}
  // Closed-form critically damped spring, independent of render FPS.
  const omega=key==='head72'?23:key==='chest72'?14:17;
  const c=velocity+omega*x,d=Math.exp(-omega*dt);
  k[key]=(x+c*dt)*d;k[v]=(velocity-omega*c*dt)*d;
  if(Math.abs(k[v])+Math.abs(k[key])<.00001)k[v]=k[key]=0;
 }
}

