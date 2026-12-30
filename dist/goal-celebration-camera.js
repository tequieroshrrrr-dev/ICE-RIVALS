const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
/** Follow the scoring unit to its own bench instead of the stationary puck. */
export function goalCelebrationCamera(state){
 const c=state?.goalCelebration;if(!c?.active)return null;
 const p=state.players.find(p=>p.id===c.scorerId);if(!p)return null;
 const h=c.hug;
 if(h&&c.elapsed<h.finish){
  // The replay controller returns to the goal phase at its original time.
  // Look across the scorer's left sleeve and the adjacent shoulder.
  const a=h.slots[0],yaw=a.heading-.065,dx=Math.cos(yaw),dz=Math.sin(yaw);
  const progress=clamp((c.elapsed-h.duration+.8)/1.12,0,1);
  const blend=progress*progress*(3-2*progress);
  const x=p.x+(h.x-p.x)*blend,z=p.z+(h.z-p.z)*blend,d=4.8-1.9*blend;
  return {position:[x+dx*d,2.5-.57*blend,z+dz*d],target:[x,1.12+.10*blend,z],fov:40,mode:'goal-celebration'};
 }
 const near=clamp((-p.z-8)/4.4,0,1),f=near*near*(3-2*near),focusX=p.x,focusZ=p.z;
 return {position:[clamp(focusX+3.7,-26,26),3.8+f*1.6,clamp(focusZ+7.4,-8,10)],target:[focusX,1,focusZ],fov:58,mode:'goal-celebration'};
}
