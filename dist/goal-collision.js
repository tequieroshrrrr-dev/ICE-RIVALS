import {RINK} from './rink.js';
import {hoops,GOAL_SHAPE,GOAL_NET_PANELS,GOAL_PAD_PANELS} from './goal-geometry.js';

const sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,s)=>a.map(x=>x*s),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/(Math.hypot(...a)||1)),skin=1e-5;
const yScale=RINK.puckRadius/RINK.puckHalfHeight;
const triangles=[];
for(const sign of [-1,1])for(const panel of [...GOAL_NET_PANELS,...GOAL_PAD_PANELS]){
  const p=panel.map(([x,y,z])=>[sign*(RINK.goalLineX+x),y*yScale,z]);
  for(const ids of [[0,1,2],[0,2,3]]){
    const [a,b,c]=ids.map(i=>p[i]),normal=unit(cross(sub(b,a),sub(c,a)));
    triangles.push({a,b,c,normal,sign});
  }
}
function firstRoot(origin,velocity,radius){
  const a=dot(velocity,velocity),b=dot(origin,velocity),c=dot(origin,origin)-radius*radius;
  if(c<=0)return 0;if(a<1e-14||b>=0)return null;
  const disc=b*b-a*c;if(disc<0)return null;
  const t=(-b-Math.sqrt(disc))/a;return t>=0&&t<=1?t:null;
}
function insideTriangle(p,{a,b,c,normal:n}){
  return [[a,b],[b,c],[c,a]].every(([v,w])=>dot(cross(sub(w,v),sub(p,v)),n)>=-1e-9);
}
function sweepTriangle(origin,velocity,radius,triangle){
  const {a,b,c,normal}=triangle;let best=null;
  const accept=(t,n,penetration=0)=>{
    if(t===null||t<0||t>1||dot(velocity,n)>=-1e-10&&penetration<skin)return;
    if(!best||t<best.t)best={t,normal:n,center:add(add(origin,mul(velocity,t)),mul(n,penetration+skin))};
  };
  const distance=dot(sub(origin,a),normal),speed=dot(velocity,normal);
  if(Math.abs(distance)<radius){const n=mul(normal,distance<0?-1:1),contact=sub(origin,mul(normal,distance));if(insideTriangle(contact,triangle))accept(0,n,radius-Math.abs(distance));}
  if(Math.abs(speed)>1e-12)for(const side of [-1,1]){
    const t=(side*radius-distance)/speed;if(t<0||t>1)continue;
    const n=mul(normal,side),contact=sub(add(origin,mul(velocity,t)),mul(n,radius));if(insideTriangle(contact,triangle))accept(t,n);
  }
  // The finite panel's seams and corners are capsules, not infinite planes.
  for(const [start,end]of [[a,b],[b,c],[c,a]]){
    const edge=sub(end,start),length2=dot(edge,edge),offset=sub(origin,start),along=dot(offset,edge)/length2,travel=dot(velocity,edge)/length2;
    const o=sub(offset,mul(edge,along)),v=sub(velocity,mul(edge,travel)),t=firstRoot(o,v,radius);
    if(t!==null&&along+travel*t>=0&&along+travel*t<=1){const radial=add(o,mul(v,t)),distance=Math.hypot(...radial);accept(t,unit(radial),t===0?Math.max(0,radius-distance):0);}
    for(const endpoint of [start,end]){const o=sub(origin,endpoint),t=firstRoot(o,velocity,radius);if(t!==null){const radial=add(o,mul(velocity,t)),distance=Math.hypot(...radial);accept(t,unit(radial),t===0?Math.max(0,radius-distance):0);}}
  }
  return best;
}
/** Continuous, two-sided contact with the actual tapered sides, sloped back
 * and roof. Scale Y so the puck keeps its real thickness instead of becoming
 * a ball with a 76 mm diameter in the vertical direction. */
export function collidePuckGoalNet(body,radius,oldX=body.x,oldZ=body.z,oldY=body.y){
  if(Math.max(Math.abs(oldX),Math.abs(body.x))<RINK.goalLineX-radius)return false;
  let origin=[oldX,oldY*yScale,oldZ],end=[body.x,body.y*yScale,body.z],hitAny=false;
  for(let iteration=0;iteration<4;iteration++){
    const velocity=sub(end,origin);let hit=null;
    for(const triangle of triangles){
      const {sign}=triangle,near=Math.min(origin[0]*sign,end[0]*sign),far=Math.max(origin[0]*sign,end[0]*sign);
      if(far<RINK.goalLineX-radius||near>RINK.goalLineX+GOAL_SHAPE.depth+radius||Math.min(origin[1],end[1])>GOAL_SHAPE.barY*yScale+radius)continue;
      if(Math.min(origin[2],end[2])>GOAL_SHAPE.width+radius||Math.max(origin[2],end[2])<-GOAL_SHAPE.width-radius)continue;
      const candidate=sweepTriangle(origin,velocity,radius,triangle);if(candidate&&(!hit||candidate.t<hit.t))hit=candidate;
    }
    if(!hit)break;
    hitAny=true;
    const n=unit([hit.normal[0],hit.normal[1]*yScale,hit.normal[2]]),v=[body.vx,body.vy,body.vz],approach=dot(v,n);
    if(approach< -1.5)body.netPulse={x:hit.center[0],y:hit.center[1]/yScale,z:hit.center[2],speed:-approach,seq:(body.netPulse?.seq||0)+1};
    if(approach<0){const reflected=sub(v,mul(n,approach*1.16));[body.vx,body.vy,body.vz]=mul(reflected,.72);}
    origin=hit.center;
    if(body.goalNet){
      // Once scored, the soft mesh absorbs horizontal travel. Gravity drops
      // the puck from the real contact point into the goal, with no teleport.
      body.vx=body.vz=0;body.vy=Math.min(0,body.vy);end=[origin[0],origin[1],origin[2]];break;
    }
    const remaining=mul([velocity[0],velocity[1]/yScale,velocity[2]],1-hit.t),inward=dot(remaining,n);
    const reflected=inward<0?mul(sub(remaining,mul(n,inward*1.08)),.72):remaining;
    end=add(origin,[reflected[0],reflected[1]*yScale,reflected[2]]);
  }
  [body.x,body.y,body.z]=[end[0],end[1]/yScale,end[2]];
  if(body.y<RINK.puckHalfHeight)body.y=RINK.puckHalfHeight;
  return hitAny;
}

const footprint=hoops.map(([[x,,z]])=>[x,z]);
/** Players are taller than the crossbar: they cannot skate through the mouth
 * or any side of the frame. Sweep their body against the whole goal volume. */
export function collidePlayerGoal(body,radius,oldX=body.x,oldZ=body.z){
  if(Math.max(Math.abs(oldX),Math.abs(body.x))<RINK.goalLineX-radius)return false;
  let changed=false;
  for(const sign of [-1,1]){
    let origin=[oldX*sign-RINK.goalLineX,oldZ],end=[body.x*sign-RINK.goalLineX,body.z];
    const planes=footprint.map((a,i)=>{const b=footprint[(i+1)%footprint.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);return {a,n:[dz/length,-dx/length]};});
    for(let iteration=0;iteration<3;iteration++){
      let enter=0,exit=1,normal=null,inside=true,closest=-Infinity,escape=null,miss=false;
      for(const plane of planes){
        const {a,n}=plane,start=(origin[0]-a[0])*n[0]+(origin[1]-a[1])*n[1]-radius,finish=(end[0]-a[0])*n[0]+(end[1]-a[1])*n[1]-radius,delta=finish-start;
        if(start>0)inside=false;if(start>closest){closest=start;escape=n;}
        if(Math.abs(delta)<1e-12){if(start>0)miss=true;continue;}
        const t=-start/delta;if(delta<0){if(t>enter){enter=t;normal=n;}}else exit=Math.min(exit,t);
      }
      if(inside){normal=escape;origin=[origin[0]+normal[0]*(-closest+skin),origin[1]+normal[1]*(-closest+skin)];end=origin.slice();}
      else{
        if(miss||!normal||enter>exit||enter<0||enter>1)break;
        const travel=[end[0]-origin[0],end[1]-origin[1]],point=[origin[0]+travel[0]*enter+normal[0]*skin,origin[1]+travel[1]*enter+normal[1]*skin],remaining=travel.map(v=>v*(1-enter)),approach=remaining[0]*normal[0]+remaining[1]*normal[1];
        origin=point;end=point.map((v,i)=>v+remaining[i]-normal[i]*Math.min(0,approach));
      }
      const approach=body.vx*sign*normal[0]+body.vz*normal[1];if(approach<0){body.vx-=sign*normal[0]*approach;body.vz-=normal[1]*approach;}
      changed=true;
    }
    body.x=sign*(end[0]+RINK.goalLineX);body.z=end[1];
  }
  return changed;
}
