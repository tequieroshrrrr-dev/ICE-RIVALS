// Coordinates: metres from the attacked goal line; lateral is relative to
// the shooting player (- is left when facing the attacked goal).
// Other skaters can provide verified `hotZones` in their player record.
const VERIFIED=Object.freeze({
 'rus-ovechkin':Object.freeze([{depth:6,lateral:-6.7,radius:3.2,label:'Левый круг',source:'https://www.nhl.com/news/the-history-of-alex-ovechkin-s-famous-one-timer-304324662'}]),
 // Provisional location based on reported one-timers, not a measured conversion rate.
 'rus-kucherov':Object.freeze([{depth:6,lateral:6.7,radius:3.2,label:'Правый круг',source:'https://www.nhl.com/news/nikita-kucherov-steven-stamkos-tampa-bay-lightning-power-play-playoffs-325312674'}]),
});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function lineDistance(a,b,p){
 const x=b.x-a.x,z=b.z-a.z,den=x*x+z*z;if(den<1e-6)return Infinity;
 const t=((p.x-a.x)*x+(p.z-a.z)*z)/den;if(t<=.03||t>=.97)return Infinity;
 return Math.hypot(p.x-(a.x+t*x),p.z-(a.z+t*z));
}
export function hotZoneState(player,state,elapsed,goalLineX){
 const zones=Array.isArray(player?.hotZones)?player.hotZones:VERIFIED[player?.id]||[];
 const dir=state?.attack?.[player?.team];if(!player||player.goalie||!dir)return {active:false,factor:0};
 const depth=goalLineX-dir*player.x,lateral=dir*player.z;
 const zone=zones.find(z=>Number.isFinite(z.depth)&&Number.isFinite(z.lateral)&&Number.isFinite(z.radius)&&z.radius>0&&Math.hypot(depth-z.depth,lateral-z.lateral)<=z.radius);
 if(!zone)return {active:false,factor:0};
 const defenders=(state.players||[]).filter(p=>p.team!==player.team&&!p.goalie&&!p.stun);
 const underPressure=defenders.some(p=>Math.hypot(p.x-player.x,p.z-player.z)<1.35);
 const obstructed=defenders.some(p=>lineDistance(player,{x:dir*goalLineX,z:0},p)<.45);
 const stamina=clamp(Number.isFinite(player.stamina)?player.stamina:1,0,1);
 const condition=clamp(.35+.65*stamina+((player.moraleUntil||0)>elapsed?.1:0),0,1);
 const factor=condition*(underPressure?.35:1)*(obstructed?.5:1);
 return {active:true,factor,label:zone.label||'Любимая зона',underPressure,obstructed};
}
