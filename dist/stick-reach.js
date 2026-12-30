import * as T from './vendor/three.module.js';

const EPS=1e-10;
const finiteVector=value=>value&&[value.x,value.y,value.z].every(Number.isFinite)?new T.Vector3(value.x,value.y,value.z):null;
function tangentTo(normal,direction){
  const tangent=direction.clone().addScaledVector(normal,-direction.dot(normal));
  if(tangent.lengthSq()<1e-20){
    const components=[Math.abs(normal.x),Math.abs(normal.y),Math.abs(normal.z)],index=components.indexOf(Math.min(...components));
    tangent.set(index===0?1:0,index===1?1:0,index===2?1:0).addScaledVector(normal,-normal.getComponent(index));
  }
  return tangent.normalize();
}
function onCircle(normal,threshold,toward){
  const c=T.MathUtils.clamp(threshold,-1,1);
  return normal.clone().multiplyScalar(c).addScaledVector(tangentTo(normal,toward),Math.sqrt(Math.max(0,1-c*c))).normalize();
}

/** Project one rigid shaft axis onto the two hands' reach caps. All vectors
 * share one coordinate frame. The heel and shaft distances remain unchanged.
 * A false feasible result explicitly reports an impossible/invalid fit. */
export function projectStickReach({axis,heel,constraints=[]}={}){
  const requested=finiteVector(axis),origin=finiteVector(heel);
  const fallback=requested?.lengthSq()>1e-20?requested.clone().normalize():new T.Vector3(0,1,0);
  const invalid=()=>({axis:fallback,feasible:false,maxViolation:Infinity,maxReachError:Infinity,capCount:0,reason:'invalid-input'});
  if(!requested||requested.lengthSq()<1e-20||!origin||!Array.isArray(constraints)||constraints.length>2)return invalid();
  requested.normalize();
  const caps=[],hands=[];let impossible=false;
  for(const hand of constraints){
    const shoulder=finiteVector(hand?.shoulder),offset=finiteVector(hand?.wristOffset),distance=hand?.distance,reach=hand?.reach;
    if(!shoulder||!offset||!Number.isFinite(distance)||distance<=EPS||!Number.isFinite(reach)||reach<0)return invalid();
    const centre=shoulder.clone().sub(offset).sub(origin),length=centre.length(),k=(length*length+distance*distance-reach*reach)/(2*distance);
    hands.push({centre,distance,reach});
    if(length<EPS){if(k>EPS)impossible=true;continue;}
    const threshold=k/length;
    if(threshold<=-1)continue;
    if(threshold>1+EPS)impossible=true;
    caps.push({normal:centre.multiplyScalar(1/length),threshold});
  }
  const violation=direction=>Math.max(0,...caps.map(cap=>cap.threshold-direction.dot(cap.normal)));
  const reachError=direction=>Math.max(0,...hands.map(hand=>direction.clone().multiplyScalar(hand.distance).sub(hand.centre).length()-hand.reach));
  const result=(direction,feasible,reason)=>({axis:direction.clone(),feasible,maxViolation:violation(direction),maxReachError:reachError(direction),capCount:caps.length,reason});
  if(!impossible&&violation(requested)<=EPS)return result(requested,true,'already-feasible');

  const candidates=[requested];
  for(const cap of caps){
    candidates.push(cap.normal.clone(),onCircle(cap.normal,cap.threshold,requested));
  }
  if(caps.length===2){
    const [a,b]=caps,d=a.normal.dot(b.normal),det=1-d*d;
    if(det>1e-14){
      const centre=a.normal.clone().multiplyScalar((a.threshold-d*b.threshold)/det).addScaledVector(b.normal,(b.threshold-d*a.threshold)/det),heightSquared=1-centre.lengthSq();
      if(heightSquared>=-EPS){
        const perpendicular=a.normal.clone().cross(b.normal).normalize(),height=Math.sqrt(Math.max(0,heightSquared));
        candidates.push(centre.clone().addScaledVector(perpendicular,height).normalize(),centre.clone().addScaledVector(perpendicular,-height).normalize());
      }
    }
    // If the caps do not intersect, also consider equal-deficit directions.
    // These avoid an arbitrary choice of one hand in a symmetric impossible fit.
    const difference=a.normal.clone().sub(b.normal),length=difference.length();
    if(length>EPS&&Math.abs(a.threshold-b.threshold)<=length+EPS)candidates.push(onCircle(difference.multiplyScalar(1/length),(a.threshold-b.threshold)/length,a.normal));
    const average=a.normal.clone().add(b.normal);if(average.lengthSq()>1e-20)candidates.push(average.normalize());
  }
  let best=null,bestDot=-Infinity;
  if(!impossible)for(const candidate of candidates){
    const score=candidate.dot(requested);if(violation(candidate)<=EPS&&score>bestDot){best=candidate;bestDot=score;}
  }
  if(best)return result(best,true,'projected');
  let minimum=Infinity;best=requested;
  for(const candidate of candidates){
    const deficit=reachError(candidate),score=candidate.dot(requested);
    if(deficit<minimum-EPS||(Math.abs(deficit-minimum)<=EPS&&score>bestDot)){minimum=deficit;best=candidate;bestDot=score;}
  }
  return result(best,false,'infeasible');
}
