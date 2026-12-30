import {RINK} from './rink.js';
import {GOALIE_POST_PLAY as POST} from './goalie-post-play.js';

const smooth=(x,lo,hi)=>{
  const t=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
  return t*t*(3-2*t);
};

// A wide rush needs a shorter challenge, even outside the old 4.5 m
// wraparound zone. Work in metres from the goal line for both ends.
// Lead the retreat by one braking interval, only from observed movement.
export function flankGuard(depth,z,closingSpeed){
  const width=Math.abs(z);
  if(depth<=.25||depth>15||width<1.6)return null;
  const lead=Math.min(1.35,Math.max(0,closingSpeed)*.16);
  const ahead=Math.max(.25,depth-lead);
  const angle=Math.atan2(width,ahead);
  const mix=smooth(angle,.90,1.22)*smooth(width,1.6,3.2);
  if(!mix)return null;
  const post=RINK.goalHalfWidth-POST.centerInset;
  const lateral=post+.055*(1-smooth(angle,1,1.35));
  // Intersect the bisector of the two post bearings with the keeper's
  // lateral lane. Never retreat past the actual post stance.
  const half=RINK.goalHalfWidth;
  const bearing=(Math.atan2(width-half,ahead)+Math.atan2(width+half,ahead))*.5;
  return {mix,depth:Math.max(POST.depth,lateral/Math.tan(bearing)),z:Math.sign(z)*lateral};
}
