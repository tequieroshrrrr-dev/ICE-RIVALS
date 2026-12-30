// Gameplay tuning in metres, not a statistical model of real players.
// The caller owns a seeded RNG; callers supplying a shot plan keep its height.
export const SHOT_FLIGHT_TUNING=Object.freeze({baseHeight:.025,heightRange:.80,powerHeight:.10,overLiftMin:.08,overLiftRange:1.4,overchargeSpread:3.5,maxLift:9.5,maxOverLift:14,plannedMaxLift:8.3});
export function chooseShotHeight({power,timing,random}){
 if(typeof random!=='function')throw new TypeError('A seeded random function is required');
 const sample=()=>Math.max(0,Math.min(1,Number(random())||0));
 const charge=Math.max(0,Math.min(1,Number(power)||0));
 const c=SHOT_FLIGHT_TUNING,height=c.baseHeight+c.heightRange*sample()+c.powerHeight*charge;
 const extra=Math.max(0,Number(timing?.heightExtra)||0);
 return height+(extra?extra*(c.overLiftMin+c.overLiftRange*sample()):0);
}
