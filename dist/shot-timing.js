import {SHOT_FULL_CHARGE} from './action-timing.js';
export const SHOT_GREEN_MIN=.58;
export const SHOT_GREEN_MAX=.76;
export function shotTimingWindow(hotZone){
 const increase=.10*Math.max(0,Math.min(1,Number(hotZone?.factor)||0));
 const extra=(SHOT_GREEN_MAX-SHOT_GREEN_MIN)*increase/2;
 return {min:SHOT_GREEN_MIN-extra,max:SHOT_GREEN_MAX+extra,hot:!!hotZone?.active&&extra>0};
}
export function gradeShotTiming(heldSeconds,window=shotTimingWindow(null)){
  const held=Math.max(0,Number(heldSeconds)||0),charge=Math.min(1,held/SHOT_FULL_CHARGE);
  if(held<.18)return {grade:'quick',charge,accuracy:.12,heightExtra:0};
  if(charge>=window.min&&charge<=window.max)return {grade:'good',charge,accuracy:.035,heightExtra:0};
  if(charge>.88)return {grade:'over',charge,accuracy:.48,heightExtra:.65};
  if(charge<window.min){
    // Keep a quick release continuous at 0.18 s, then reduce spread smoothly
    // as the player approaches the green window. No arbitrary step at 38%.
    const quickCharge=.18/SHOT_FULL_CHARGE;
    const progress=Math.max(0,Math.min(1,(charge-quickCharge)/Math.max(.001,window.min-quickCharge)));
    return {grade:charge<.38?'early':'near',charge,accuracy:.12+(.035-.12)*progress,heightExtra:0};
  }
  return {grade:'near',charge,accuracy:.18,heightExtra:0};
}
