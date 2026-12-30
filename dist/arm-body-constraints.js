import * as THREE from './vendor/three.module.js';

export function armTorsoFrame(pelvis,leftShoulder,rightShoulder){
  const top=leftShoulder.clone().add(rightShoulder).multiplyScalar(.5),across=leftShoulder.clone().sub(rightShoulder).normalize(),up=top.clone().sub(pelvis);
  up.addScaledVector(across,-up.dot(across)).normalize();
  const forward=across.clone().cross(up).normalize();if(forward.z<0)forward.negate();
  return{origin:pelvis.clone(),across,up,forward,height:top.distanceTo(pelvis)};
}
export function armTorsoPenetration(start,middle,end,frame){
  let score=0;
  for(const [a,b]of[[start,middle],[middle,end]])for(let i=1;i<=7;i++){
    const p=a.clone().lerp(b,i/7).sub(frame.origin),y=p.dot(frame.up);
    // Shoulder origins and collar sit on the surface by construction. The
    // forbidden region covers the padded chest/abdomen below that shoulder cap.
    if(y<-.025||y>frame.height-.065)continue;
    const x=p.dot(frame.across),z=p.dot(frame.forward),radius=Math.hypot(x/.265,z/.205);
    if(radius<1)score+=(1-radius)**2;
  }
  return score;
}
/** Rotate the elbow around the shoulder/wrist axis. The wrist target and both
 * anatomical bone lengths remain fixed; no scaling or independent glove drift. */
export function neutralElbowPenalty(middle,frame,constraint){
  if(!constraint)return 0;
  const local=middle.clone().sub(frame.origin),across=local.dot(frame.across)*constraint.side,height=local.dot(frame.up);
  return Math.max(0,(constraint.minAcross-across)/.20)**2*8+Math.max(0,(height-constraint.maxHeight)/.20)**2*8;
}
export function avoidArmTorso(start,solution,frame,previousPole,{referencePole=previousPole,continuous=false,forearmGuide,elbowConstraint}={}){
  if(forearmGuide)return guidedArmTorso(start,solution,frame,referencePole,forearmGuide,elbowConstraint);
  if(!continuous)return legacyArmTorso(start,solution,frame,previousPole,elbowConstraint);
  const penalty=middle=>armTorsoPenetration(start,middle,solution.target,frame)+neutralElbowPenalty(middle,frame,elbowConstraint);
  const initial=penalty(solution.middle);
  const axis=solution.target.clone().sub(start).normalize(),middleDelta=solution.middle.clone().sub(start),along=middleDelta.dot(axis),radius=middleDelta.clone().addScaledVector(axis,-along).length();
  if(radius<1e-8)return solution;
  const candidates=[{solution,penetration:initial,angle:0}],previous=referencePole?.clone().addScaledVector(axis,-referencePole.dot(axis));
  if(previous&&previous.lengthSq()>1e-8)previous.normalize();
  if(previous?.lengthSq()>.5){const middle=start.clone().addScaledVector(axis,along).addScaledVector(previous,radius);if(penalty(middle)<1e-10)return{...solution,middle,pole:previous};}
  else if(initial<1e-10)return solution;
  const add=(pole,angle)=>{const middle=start.clone().addScaledVector(axis,along).addScaledVector(pole,radius),candidate={solution:{...solution,middle,pole},penetration:penalty(middle),angle};candidates.push(candidate);return candidate;};
  for(let step=1;step<=12;step++)for(const sign of[-1,1]){
    const angle=step*Math.PI/12*sign;add(solution.pole.clone().applyAxisAngle(axis,angle),angle);
  }
  if(previous&&previous.lengthSq()>.5){
    add(previous,0);
    for(const degrees of[2,5,10,20,40,80,120,180])for(const sign of[-1,1])add(previous.clone().applyAxisAngle(axis,degrees*Math.PI/180*sign),0);
  }
  const minimum=Math.min(...candidates.map(c=>c.penetration)),clear=minimum+1e-8;
  let best=null,bestScore=Infinity;
  for(const candidate of candidates){if(candidate.penetration>clear)continue;const score=previous?1-candidate.solution.pole.dot(previous):Math.abs(candidate.angle);if(score<bestScore){best=candidate;bestScore=score;}}
  if(previous&&best&&bestScore>1e-8){
    const selected=best.solution.pole,angle=Math.atan2(axis.dot(previous.clone().cross(selected)),previous.dot(selected));let low=0,high=1;
    // Refine the first clear boundary on the nearest selected arc instead of
    // quantizing the elbow's axial angle to the old fifteen-degree search.
    for(let i=0;i<12;i++){const t=(low+high)/2,candidate=add(previous.clone().applyAxisAngle(axis,angle*t),0);if(candidate.penetration<=clear){best=candidate;high=t;}else low=t;}
  }
  return best?.solution||solution;
}

// The elbow's free axial branch also determines wrist flexion. A retained
// shaft grip supplies its calibrated wrist-to-knuckle direction: choose the
// closest clear fixed-length elbow branch to that forearm direction. The
// search transports and bounds this branch between animation frames.
function guidedArmTorso(start,solution,frame,previousPole,guide,elbowConstraint){
  const axis=solution.target.clone().sub(start).normalize(),delta=solution.middle.clone().sub(start),along=delta.dot(axis),radius=delta.addScaledVector(axis,-along).length();
  if(radius<1e-8)return solution;
  const previous=previousPole?.clone().addScaledVector(axis,-previousPole.dot(axis));
  if(previous?.lengthSq()>1e-8)previous.normalize();
  const base=previous?.lengthSq()>.5?previous:solution.pole;
  const evaluate=angle=>{
    const pole=base.clone().applyAxisAngle(axis,angle),middle=start.clone().addScaledVector(axis,along).addScaledVector(pole,radius),forearm=solution.target.clone().sub(middle).normalize();
    const back=middle.clone().sub(guide.palm);back.addScaledVector(guide.axis,-back.dot(guide.axis));
    const z=back.normalize().negate(),x=guide.axis.clone().cross(z).normalize();z.copy(x).cross(guide.axis).normalize();
    const direction=guide.forearmDirection?guide.forearmDirection.clone().normalize():x.multiplyScalar(guide.forward.x).addScaledVector(guide.axis,guide.forward.y).addScaledVector(z,guide.forward.z).normalize();
    return {solution:{...solution,middle,pole},penetration:armTorsoPenetration(start,middle,solution.target,frame)+neutralElbowPenalty(middle,frame,elbowConstraint),angle,score:1-forearm.dot(direction)+.008*(1-pole.dot(base))};
  };
  const limit=previous?.lengthSq()>.5?Math.min(Math.PI,guide.maxTurn??Math.PI):Math.PI;
  const candidates=[];
  for(let i=-8;i<=8;i++)candidates.push(evaluate(i*limit/8));
  // A clear nearby branch needs no full-circle search in steady gameplay.
  if(!previous||Math.min(...candidates.map(c=>c.penetration))>1e-10)for(let i=-24;i<24;i++)candidates.push(evaluate(i*Math.PI/24));
  const minimum=Math.min(...candidates.map(c=>c.penetration)),clear=minimum+1e-8;
  const available=candidates.filter(c=>c.penetration<=clear),nearby=available.filter(c=>Math.abs(c.angle)<=limit+1e-10);
  // Never cap an already chosen clear elbow through the torso. If the moving
  // wrist makes the transported branch obstructed, first find the nearest
  // clear boundary; normal wrist-guided motion stays inside the angular bound.
  let best=(nearby.length?nearby.sort((a,b)=>a.score-b.score):available.sort((a,b)=>Math.abs(a.angle)-Math.abs(b.angle)))[0];
  if(!nearby.length){
    const selectedAngle=best.angle;let low=0,high=1;for(let i=0;i<12;i++){const t=(low+high)/2,next=evaluate(selectedAngle*t);if(next.penetration<=clear){best=next;high=t;}else low=t;}return best.solution;
  }
  for(const step of[Math.PI/48,Math.PI/192,Math.PI/768])for(let pass=0;pass<8;pass++){
    let improved=false;for(const sign of[-1,1]){const next=evaluate(best.angle+step*sign);if(Math.abs(next.angle)<=limit+1e-10&&next.penetration<=clear&&next.score<best.score){best=next;improved=true;}}if(!improved)break;
  }
  return best.solution;
}

// Preserve the established non-backhand poses until they have independent
// contact/continuity coverage; changing their null-space branch is observable.
function legacyArmTorso(start,solution,frame,previousPole,elbowConstraint){
  const initial=armTorsoPenetration(start,solution.middle,solution.target,frame)+neutralElbowPenalty(solution.middle,frame,elbowConstraint);if(initial<1e-10)return solution;
  const axis=solution.target.clone().sub(start).normalize(),middleDelta=solution.middle.clone().sub(start),along=middleDelta.dot(axis),radius=middleDelta.clone().addScaledVector(axis,-along).length();
  if(radius<1e-8)return solution;
  let best=solution,bestScore=initial+.0002;
  for(let step=1;step<=12;step++)for(const sign of[-1,1]){
    const angle=step*Math.PI/12*sign,pole=solution.pole.clone().applyAxisAngle(axis,angle),middle=start.clone().addScaledVector(axis,along).addScaledVector(pole,radius);
      const score=armTorsoPenetration(start,middle,solution.target,frame)+neutralElbowPenalty(middle,frame,elbowConstraint)+Math.abs(angle)*.00005+(previousPole?Math.max(0,1-pole.dot(previousPole))*.00003:0);
    if(score<bestScore){bestScore=score;best={...solution,middle,pole};}
  }
  return best;
}
