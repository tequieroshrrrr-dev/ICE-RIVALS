// Reject only a receiver already off-side before a new attacking-zone entry.
// Passes wholly inside the zone, including backward passes, remain available.
export function isAIPassTargetOnside({passer,target,puck,attack,blueLineX,playerMargin=.35}) {
  const dir=attack?.[passer?.team];
  if(!passer||!target||target.team!==passer.team||(dir!==1&&dir!==-1)||
    !Number.isFinite(puck?.x)||!Number.isFinite(target.x)||!Number.isFinite(blueLineX))return true;
  return !(puck.x*dir<=blueLineX&&target.x*dir>blueLineX+playerMargin);
}
