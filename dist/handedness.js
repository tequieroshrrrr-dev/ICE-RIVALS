// NHL shootsCatches describes shooting side (skater) or catching hand (goalie).
// Biological handedness is separate; do not invent it from a player's grip.
export function getGrip(player={}){
  const saved=player.stick?.shootsCatches,raw=saved==='L'||saved==='R'?saved:player.shootsCatches;
  const goalie=!!player.goalie||player.position==='G';
  const shoots=raw==='L'||raw==='R'?raw:(goalie?'L':'R');
  return {shoots,sign:shoots==='L'?-1:1,topHand:shoots==='L'?'R':'L',lowerHand:shoots,
    catcherHand:shoots,blockerHand:shoots==='L'?'R':'L',
    dominantHand:['L','R'].includes(player.dominantHand)?player.dominantHand:null};
}
export function bladeYaw(shaftDirection,player){
  const {sign}=getGrip(player);
  return sign*(Math.atan2(-shaftDirection.z,shaftDirection.x*sign)-.30);
}
