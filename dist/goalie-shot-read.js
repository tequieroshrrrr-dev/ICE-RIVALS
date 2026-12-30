import {goalieSkills} from './goalie-form.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function sample(key){
  let h=2166136261;for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
  h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16;
  return (h>>>0)/4294967295*2-1;
}
// Stable error per release/goalie; no frame-by-frame jitter. Later observation
// reduces uncertainty, but the puck itself and physical collisions never move.
export function goalieReadError(goalie,shot,age){
  if(!goalie||!shot||goalie.team===shot.team)return {z:0,y:0};
  const key=`${shot.seed||0}:${shot.id}:${goalie.id}`;
  const skill=goalieSkills(goalie).reaction,confidence=clamp(Number(goalie.goalieForm?.confidence)||0,-1,1);
  const movement=clamp(Math.abs(shot.lateralSpeed||0)/6,0,1);
  const visibility=clamp(1.05-(skill-.5)*.25-confidence*.08,.85,1.2);
  const fade=Math.exp(-Math.max(0,age)*2.4);
  return {z:sample(key+':z')*(.32+movement*.18)*visibility*fade,
    y:sample(key+':y')*.13*visibility*fade};
}
