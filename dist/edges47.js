import {line,smooth,clamp,mix} from './edges34.js'
import {profiles} from './assets/ir40/profiles.js'
export function solveEdges(frames){
 const [sx,,sz]=profiles[frames[0].ir40].scale
 let prev
 for(const p of frames){
  const e=p.edge34,w=e.weight47
  const side=Math.sign(e.angular||1),cross=smooth(Math.abs(e.angular),.16,.62)*smooth(e.speed,3,6)*(1-e.coast)
  w.cross=cross
  w.feet=[0,1].map(k=>{
   const f=line(e,k),s=2*k-1,outer=s===side
   const drive=smooth(f.u,.045,1)*(1-smooth(f.r,0,1))
   const pick=Math.sin(Math.PI*f.r)**2,A=e.amp*(1-e.decel)
   // Outside runner passes in front, inside runner pushes underneath.
   const normal=s*(.204+.09*e.coast+.06*e.decel+A*(.355*drive-.09-.036*pick))
   const arc=side*(outer?-.23+.65*drive:-.39+.57*drive)
   const x=mix(normal,arc,cross)
   const z=mix(.05+A*(.139-.484*drive)+s*(.064*e.decel+.058*e.coast),outer?.28-.36*drive:-.035-.304*drive,cross)
   const y=A*pick*(.122+.036*e.lunge+cross*(outer?.096:.019))
   const X=p.x+sx*x*Math.sin(p.heading)+sz*z*Math.cos(p.heading)
   const Z=p.z-sx*x*Math.cos(p.heading)+sz*z*Math.sin(p.heading)
   const last=prev?.feet[k],dx=X-(last?.X??X),dz=Z-(last?.Z??Z)
   const tangent=Math.atan2(dx*Math.sin(p.heading)-dz*Math.cos(p.heading),dx*Math.cos(p.heading)+dz*Math.sin(p.heading))
   const yaw=mix(mix(e['yaw'+k],clamp(tangent,-1.24,1.24),smooth(e.speed,.4,1.65)*(1-smooth(y,.001,.06))),e['yaw'+k],smooth(e.decel,.01,.43))
   return {...f,x,y,z,X,Z,drive,pick,yaw}
  })
  // Reduce lateral pelvic swing on the arc and flex on weight acceptance.
  w.shift*=1-.62*cross
  w.compress+=.019*cross+.021*e.amp*Math.cos(4*Math.PI*e.cycle-.53)
  prev=w
 }

 // Unloaded skate rotates between the outgoing and incoming tangents.
 for(let k=0;k<2;k++){
  const path=frames.map(p=>p.edge34.weight47.feet[k])
  for(let i=1;i<path.length-1;i++){
   if(path[i].y<=1e-6)continue
   let j=i
   while(j<path.length-1&&path[j].y>1e-6)j++
   const a=path[i-1].yaw,b=path[j].yaw
   for(let q=i;q<j;q++)path[q].yaw=mix(a,b,smooth((q-i+1)/(j-i+1)))
   i=j
  }
 }
}
