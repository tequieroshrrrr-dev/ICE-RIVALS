import {portraitDimensions55,portraitTargets55} from './roster-geometry55.js';
import {getDefaultFaceParameters} from './face-profile-settings.js';
import {cleanFaceShape,sculptFaceVertex} from './face-anatomy.js';
import {recomputeFaceNormals} from './face-surface-normals.js';

const cache=new WeakMap();
const round=v=>Math.round(v*1e4)/1e4;
function smooth(t,lo,hi){
 const u=Math.min(1,Math.max(0,(t-lo)/(hi-lo)));
 return u*u*(3-2*u);
}

// Evaluate the original parametric match head at the homologous landmarks.
// Keep the prepared head's depth and shape between the landmarks.
function parametric(ref,player){
 const params=getDefaultFaceParameters(player);
 Object.assign(params,cleanFaceShape(params));
 const map=new Map();
 function at(i){
  if(!map.has(i))map.set(i,sculptFaceVertex(ref.getX(i),ref.getY(i),ref.getZ(i),params).map(Math.fround));
  return map.get(i);
 }
 return portraitDimensions55({getX:i=>at(i)[0],getY:i=>at(i)[1]});
}

export function choosePortraitBase55(root,player){
 const id=player?.id;
 if(!root?.traverse||!Object.hasOwn(portraitTargets55,id))return null;
 let skin;
 root.traverse(mesh=>{
  if(!skin&&mesh.isSkinnedMesh&&mesh.material?.name==='Skin'&&mesh.geometry.attributes.position.count===14517)skin=mesh;
 });
 if(!skin)return null;
 const g=skin.geometry,p=g.attributes.position,ref=g.attributes.faceReferencePosition||g.attributes.scanBasePosition;
 if(!ref||ref===p||Math.abs(ref.getZ(5512)-.15973)>.0001)return null;
 if(cache.get(p)?.playerId===id)return cache.get(p);
 const target=portraitTargets55[id],base=parametric(ref,player),current=portraitDimensions55(p);
 const rms=row=>round(Math.sqrt(row.reduce((s,v,i)=>s+(v-target[i])**2,0)/row.length));
 // The baked head has an exaggerated zygomatic arch on some players.
 // Only interpolate toward the original cheek span if it measures better.
 // Stop at the portrait target when the two heads straddle it.
 const v2=current[6],legacy=base[6],desired=target[6];
 const blend=Math.abs(v2-desired)>Math.abs(legacy-desired)+.5?
   Math.min(1,(desired-v2)/(legacy-v2)):0;
 const cheek=.5*(legacy-v2)*blend;
 let maxShiftMM=0;
 if(blend>0){
  for(let i=0;i<p.count;i++){
   const x=ref.getX(i)*1000,y=ref.getY(i)*1000,z=ref.getZ(i)*1000,a=Math.abs(x);
   if(a<=30||a>=69||z<=76||y<=1476||y>=1568)continue;
   // Fade out before the eye sockets, lips and ear attachments.
   const socket=smooth(y,1529,1546)*(1-smooth(a,45,59));
   const w=smooth(a,30,62)*(1-smooth(a,63,69))*smooth(z,76,101)*
     smooth(y,1476,1517)*(1-smooth(y,1528,1568))*(1-socket);
   if(!w)continue;
   const original=p.getX(i);
   p.setX(i,original+Math.sign(x)*cheek*w*.001);
   maxShiftMM=Math.max(maxShiftMM,1000*Math.abs(p.getX(i)-original));
  }
  p.needsUpdate=true;recomputeFaceNormals(skin,id);g.computeBoundingBox();g.computeBoundingSphere();
 }
 const report={playerId:id,legacyRMSMM:rms(base),presetRMSMM:rms(current),
  selectedRMSMM:rms(portraitDimensions55(p)),blend:round(blend),
  maxShiftMM:round(maxShiftMM),overrides:blend?['cheekWidth']:[]};
 cache.set(p,report);
 return report;
}
