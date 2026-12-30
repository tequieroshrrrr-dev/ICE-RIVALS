import * as T from './vendor/three.module.js';
import {getBareShaftGrasp,applyBareShaftGrasp} from './bare-shaft-grip.js';
import {nativeGripGeometry as native} from './cube-grip-solver.js';

// Candidate poses for a visual choice, not eight approved hockey grips.
// Specs are canonical RIGHT-hand palm-space; apply mirrors them for LEFT.
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const child of Object.values(value))if(child&&typeof child==='object'&&!Object.isFrozen(child))freeze(child);}return value;};
const shaft=(center=[.004,0,0],degrees=0,minY=-.775,maxY=.775)=>({center,quaternion:new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),degrees*Math.PI/180).toArray(),minY,maxY});
export const GRIP_GALLERY_VARIANTS=freeze([
 {id:'deep-closed',title:'Глубокий закрытый',description:'Ручка ближе к ладони, все пальцы замкнуты. Кандидат для сравнения.',shaft:shaft([0,0,-.006]),closure:1,fingerOverrides:{}},
 {id:'shallow-finger-grip',title:'На пальцах',description:'Ручка сдвинута к пальцам, дальше от ладони. Контакты требуют визуальной оценки.',shaft:shaft([.004,0,.012]),closure:1,fingerOverrides:{}},
 {id:'diagonal-15',title:'Диагональный · 15°',description:'Ось ручки наклонена на 15° поперёк ладони; меняется реальное положение всех пальцев.',shaft:shaft([.004,0,0],15),closure:1,fingerOverrides:{}},
 {id:'reverse-diagonal-15',title:'Обратная диагональ · −15°',description:'Ручка наклонена поперёк ладони в обратную сторону. Вариант для визуального сравнения.',shaft:shaft([.004,0,0],-15),closure:1,fingerOverrides:{}},
 {id:'sliding-guide',title:'Ослабленный направляющий',description:'Пальцы раскрыты частично: положение для направляющей руки и скольжения вдоль ручки.',shaft:shaft([.004,0,.006]),closure:.55,fingerOverrides:{}},
 {id:'index-relaxed',title:'Указательный расслаблен',description:'Остальные пальцы держат ручку; указательный распрямлён отдельно в своих родных суставах.',shaft:shaft(),closure:1,fingerOverrides:{index:{mode:'relax',mcpBlend:.35,pipScale:.35,dipScale:.30}}},
 {id:'thumb-open',title:'Большой палец раскрыт',description:'Большой палец распрямлён и отведён в направлении оси. Полная параллельность и контакт не заявляются.',shaft:shaft(),closure:1,fingerOverrides:{thumb:{mode:'thumb-guide',pipScale:.10,dipScale:.10}}},
 {id:'buttcap',title:'У торца ручки',description:'Кисть рядом с верхним торцом: конечная длина ручки видна за мизинцем.',shaft:shaft([.004,0,0],0,-.40,.080),closure:1,fingerOverrides:{}},
]);

function mirrorFrame(frame,left){
 const q=new T.Quaternion().fromArray(frame.quaternion).normalize();
 // Reflection across palm X: R' = S R S. This preserves the real rectangular
 // shaft's full roll; simply negating an Euler angle would be insufficient.
 if(left)q.set(q.x,-q.y,-q.z,q.w);
 return{center:[frame.center[0]*(left?-1:1),frame.center[1],frame.center[2]],quaternion:q.toArray(),minY:frame.minY,maxY:frame.maxY};
}
function bounded(solution,index,value){const limits=solution.limits?.[index];return limits?T.MathUtils.clamp(value,limits[0],limits[1]):value;}

/** Apply only native phalanx quaternions. Bone roots, lengths, skin topology and
 * the wrist frame are untouched. Returned shaft is in entry.part/palm space.
 * Initialize the real renderer.nativeHandStudy actor-space hand correction
 * first. Legacy idle glove transforms are not the isolated bare-hand frame.
 * The caller must draw THAT shaft alongside the baked native hand. */
export function applyGripGalleryVariant(entry,requested){
 const spec=typeof requested==='string'?GRIP_GALLERY_VARIANTS.find(v=>v.id===requested):requested;
 if(!spec||!GRIP_GALLERY_VARIANTS.some(v=>v.id===spec.id))throw Error('Unknown grip gallery variant');
 if(!entry?.bareHand||!entry.gripPose?.anatomy)throw Error('The actual native bare hand is required');
 const side=entry.gripPose.anatomy.side,frame=mirrorFrame(spec.shaft,side==='L'),grasp=getBareShaftGrasp(entry,{shaft:frame});
 applyBareShaftGrasp(entry,{shaft:frame,closure:spec.closure});
 const manualFingerParameters={},manualTipAngleToShaftDeg={};
 for(const [name,override]of Object.entries(spec.fingerOverrides||{})){
  const solution=grasp.digits[name],digit=entry.digits.find(d=>d.name===name);if(!solution||!digit)throw Error('Native digit missing: '+name);
  const parameters=[...solution.closedParameters];
  if(override.mode==='relax'){
   parameters[0]=bounded(solution,0,T.MathUtils.lerp(parameters[0],solution.openParameters[0],override.mcpBlend));
   parameters[1]=bounded(solution,1,parameters[1]*override.pipScale);parameters[2]=bounded(solution,2,parameters[2]*override.dipScale);
  }else if(override.mode==='thumb-guide'){
   parameters[1]=bounded(solution,1,parameters[1]*override.pipScale);parameters[2]=bounded(solution,2,parameters[2]*override.dipScale);
   // Keep the existing solver's CMC range. A straight thumb exactly parallel
   // to shaft Y is outside this parameter range; expose the bounded candidate
   // honestly rather than force an invented 90° CMC pose.
   const targetSign=Math.sign(solution.data.chain.root[1])||-1;
   parameters[3]=bounded(solution,3,targetSign*.8);
  }else throw Error('Unknown manual finger mode');
  const pose=native.forward(solution.data.chain,parameters,side),quaternions=native.quaternions(entry,solution.data.chain,pose);
  for(let i=0;i<3;i++)digit.bones[i].quaternion.copy(quaternions[i]).normalize();
  const axis=new T.Vector3(0,1,0).applyQuaternion(new T.Quaternion().fromArray(frame.quaternion));
  manualTipAngleToShaftDeg[name]=Math.acos(T.MathUtils.clamp(Math.abs(pose.directions[2].dot(axis)),0,1))*180/Math.PI;
  manualFingerParameters[name]=parameters;
 }
 entry.hand.updateWorldMatrix(true,true);
 return{spec,shaft:frame,grasp,fingerOverrides:spec.fingerOverrides,manualFingerParameters,diagnostics:{side,unapprovedCandidate:true,manualTipAngleToShaftDeg}};
}
