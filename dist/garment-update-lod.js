// Only the hidden-contact correction of a distant jersey is rate limited.
// Skeletons, hands, skates, puck contacts and simulation still update each frame.
const states=new WeakMap();
function phase(id){let n=0;for(const c of String(id||''))n=(n*31+c.charCodeAt(0))>>>0;return(n%97)/97/30;}
export function shouldUpdateGarment(rig,player,dt,{enabled=false}={}){
  if(!enabled||rig.gameplayDetail!=='far')return true;
  let state=states.get(rig);
  if(!state){states.set(rig,{elapsed:phase(player.id),action:player.action});return true;}
  state.elapsed+=Math.max(0,dt);
  const changed=state.action!==player.action;state.action=player.action;
  // A new gesture and a dropped frame cannot inherit an old clearance pose.
  if(changed||dt>.05||!rig.human?.jerseyClearance){state.elapsed=phase(player.id);return true;}
  if(state.elapsed+1e-8<1/30)return false;
  state.elapsed%=1/30;return true;
}
