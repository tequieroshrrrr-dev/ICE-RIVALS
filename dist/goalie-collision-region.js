import {RINK} from './rink.js';
import {GOALIE_POST_PLAY} from './goalie-post-play.js';
import {GOALIE_LATERAL_REACH,activeGoalieLateralReach,goalieCollisionRadius} from './goalie-lateral-reach.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// Native gameplay hit region, including the shared low lateral-pad extension.
// Coordinates are world metres. The current engine treats the puck as a flat,
// horizontal disk; it does not simulate puck orientation or bone colliders.
export function goalieCollisionRegion(p,puck,dir){
 if(!p||!puck||p.stun>0||puck.y>1.45||Math.abs(p.x+dir*RINK.goalLineX)>3.1||Math.hypot(p.x-puck.x,p.z-puck.z)>=goalieCollisionRadius(p))return null;
 const dx=puck.x-p.x,dz=puck.z-p.z,cosine=Math.cos(p.heading),sine=Math.sin(p.heading);
 const forward=dx*cosine+dz*sine,lateral=dx*sine-dz*cosine;
 const post=clamp(p.goaliePostBlend||0,0,1),kneeling=post>.45||p.goalieSaveDrop>.65||(p.action==='save'&&!p.saveAnticipating&&['butterfly','pad'].includes(p.saveType));
 const stickSide=(p.goaliePostLocalSide||0)*GOALIE_POST_PLAY.stickLateral*post;
 if(kneeling&&puck.y<.095&&Math.hypot(forward-GOALIE_POST_PLAY.stickForward,lateral-stickSide)<GOALIE_POST_PLAY.stickRadius+RINK.puckRadius&&!(p.goalieStickTimer>0))return {kind:'stick',forward,lateral,cosine,sine};
 const normalWidth=.42+.23*clamp(p.goalieSaveDrop||0,0,1);
 const postWidth=lateral*(p.goaliePostLocalSide||0)>0?GOALIE_POST_PLAY.nearFootX+.14:GOALIE_POST_PLAY.farFootX+.12;
 const lowWidth=normalWidth+(postWidth-normalWidth)*post;
 const reach=activeGoalieLateralReach(p),extension=puck.y<GOALIE_LATERAL_REACH.contactHeight&&lateral*reach>0?GOALIE_LATERAL_REACH.maxExtension*Math.abs(reach):0;
 const width=puck.y<.43?lowWidth+extension:puck.y<1.3?.35:.23;
 const gloveReach=forward>0&&puck.y>=.43&&puck.y<=1.25&&Math.abs(lateral)<.72&&Math.abs(lateral)>.23;
 if(forward<-.35||forward>.50||(Math.abs(lateral)>width&&!gloveReach))return null;
 return {kind:puck.y<.43?(extension>0&&Math.abs(lateral)>lowWidth?'low-lateral-pad':'low-body-pads'):'body-hands',gloveReach,forward,lateral,cosine,sine};
}
