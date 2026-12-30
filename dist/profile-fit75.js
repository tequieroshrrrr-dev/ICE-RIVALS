import {MathUtils} from './vendor/three.module.js';
import {portraitDimensions55,portraitTargets55} from './roster-geometry55.js';
import {recomputeFaceNormals} from './face-surface-normals.js';

const {clamp,smoothstep:smooth,lerp}=MathUtils;
import {settlePortrait76} from './landmarks76.js';
const fits=new WeakMap();

// Measured portrait proportions are in normalized model mm. The Blender pass
// restores depth and asymmetry but can widen the lower jaw again. Measure on
// the final skin, before anchoring hair, helmet, collar and rig attachments.
export function fitProfile75(skin,player,authoredNormals){
 const g=skin?.geometry,target=portraitTargets55[player?.id];
 if(!target||!g?.index||authoredNormals?.count!==14517)return null;
 const {position:p,faceReferencePosition:ref}=g.attributes;
 if(p.count!==14517||ref?.count!==14517||ref===p)return null;
 if(fits.has(g))return fits.get(g);
 const before=portraitDimensions55(p);
 const delta=before.map((x,i)=>target[i]-x);
 if(!delta.every(Number.isFinite))return null;
 // Keep uncertainty in single-view landmarks, especially mouth corners.
 const cheek=clamp(.36*delta[6],-1.7,1.7),angle=clamp(.36*delta[7],-2.2,2.2);
 const jaw=clamp(.37*delta[8],-2.85,2.85),chin=clamp(-.62*delta[9],-2.15,2.15);
 const nose=clamp(.30*delta[2],-1,1),bridge=clamp(-.52*delta[3],-1.25,1.25);
 const mouth=clamp(.21*delta[4],-1.10,1.10),lip=clamp(-.33*delta[5],-1,1);
 let count=0,maxMM=0;
 for(let i=0;i<p.count;i++){
  const y=ref.getY(i)*1000;
  if(y<=1428||y>=1539)continue;
  const x=ref.getX(i)*1000,z=ref.getZ(i)*1000,a=Math.abs(x);
  if(z<=76||a>=69)continue;
  // Use the original topology as the continuous coordinate field, so both
  // copies of a UV boundary move identically. Leave the neck and ears fixed.
  const w=smooth(z,76,87)*smooth(y,1428,1442)*(1-smooth(y,1522,1539))*(1-smooth(a,62,69));
  const side=smooth(a,27,39+18*smooth(y,1468,1518));
  const jawline=lerp(angle,jaw,smooth(z,87,102));
  const outline=lerp(jawline,cheek,smooth(y,1468,1518));
  const front=smooth(z,104,129);
  const nostril=front*smooth(y,1500,1511)*(1-smooth(a,17,30));
  const lips=front*smooth(y,1471,1487)*(1-smooth(y,1493,1506))*(1-smooth(a,26,39));
  const tip=smooth(z,88,106)*(1-smooth(y,1446,1479))*(1-smooth(a,16,41));
  const dx=Math.sign(x)*w*(outline*side+nose*nostril*smooth(a,1,17)+mouth*lips*smooth(a,2,25));
  const dy=w*(chin*tip+bridge*nostril+lip*lips);
  if(!dx&&!dy)continue;
  p.setXY(i,p.getX(i)+dx*.001,p.getY(i)+dy*.001);
  count++;maxMM=Math.max(maxMM,Math.hypot(dx,dy));
 }
 settlePortrait76(p,ref,target);
 p.needsUpdate=true;
 // The UV split directions from the untouched GLB distinguish continuous
 // skin from deliberate hard edges. Reuse them only at the final stage.
 recomputeFaceNormals(skin,player.id,authoredNormals);
 g.computeBoundingBox();g.computeBoundingSphere();
 const after=portraitDimensions55(p);
 const rms=row=>Math.sqrt(row.reduce((sum,x,i)=>sum+(x-target[i])**2,0)/target.length);
 const result={playerId:player.id,count,maxMM,beforeMM:rms(before),afterMM:rms(after)};
 fits.set(g,result);
 return result;
}
