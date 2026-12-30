import {ROSTER_NEUTRAL_PORTRAITS} from './roster-neutral-portraits.js';
import {sculptFaceVertex} from './face-anatomy.js';
import {faceNeckFade} from './face-neck-policy.js';
const g=(v,c,s)=>Math.exp(-(((v-c)/s)**2)),smooth=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const cache=new WeakMap();
// Keep individual skull/nose/jaw coordinates. Only remove the baked portrait
// expression near lids/lips; original resources and user imports stay intact.
export function neutralHeadPresentation(asset,records,validate){
 const source=ROSTER_NEUTRAL_PORTRAITS[asset.playerId];
 if(!source||asset.presetRevision<2||asset.neutralExpressionRevision)return asset;
 const cached=cache.get(asset);if(cached)return cached;
 const old=source.baseAnatomy,next={...old,eyeOpening:.98,mouthOpening:.72};
 const skin=records.find(r=>r.slot==='Skin:0'),skinPart=asset.parts.find(p=>p.slot==='Skin:0');
 let residualSum=0,weightSum=0;
 for(let i=0;i<skin.original.count;i++){
  const x=skin.original.getX(i),y=skin.original.getY(i),z=skin.original.getZ(i),w=g(x,0,.012)*g(y,1.490,.006)*smooth(z,.125,.143);
  if(w<.001)continue;const base=sculptFaceVertex(x,y,z,old),fade=faceNeckFade(x,y,z);
  residualSum+=(skinPart.deltas[i*3+1]-(base[1]-y)*fade)*w;weightSum+=w;
 }
 const mouthResidual=weightSum?residualSum/weightSum:0;
 for(const strength of [1,.75,.5,.25]){
  const corrected={...asset,neutralExpressionRevision:1,expressionCorrection:{method:'local-neutral-expression',strength,measuredScan:false},parts:asset.parts.map(p=>({...p,deltas:new Float32Array(p.deltas)}))};
  for(const r of records){
   if(/^(Eye|Iris|Cornea):/.test(r.slot))continue;
   const part=corrected.parts.find(p=>p.slot===r.slot),raw=asset.parts.find(p=>p.slot===r.slot),o=r.original;
   for(let i=0;i<o.count;i++){
    const x=o.getX(i),y=o.getY(i),z=o.getZ(i),fade=faceNeckFade(x,y,z);if(!fade)continue;
    const before=sculptFaceVertex(x,y,z,old),after=sculptFaceVertex(x,y,z,next);
    let dy=(after[1]-before[1])*fade;
    if(r.slot==='Skin:0'){
     const mouth=g(x,0,.035)*g(y,1.490,.012)*smooth(z,.115,.140);
     const residual=raw.deltas[i*3+1]-(before[1]-y)*fade;
     dy-=(residual-mouthResidual)*mouth*.65;
    }
    part.deltas[i*3+1]+=dy*strength;
   }
  }
  try{validate(corrected);cache.set(asset,corrected);return corrected;}catch{}
 }
 return asset;
}
export function neutralPortraitParameters(player,params){
 const p=ROSTER_NEUTRAL_PORTRAITS[player.id],revision=p?.projectionRevision||1;
 if(!p||params.neutralPhotoRevision>=revision)return params;
 if(params.neutralPhotoRevision>=1){
  // Migrate only a demonstrably unchanged previous built-in projection. Saved
  // custom photos, crops, roll and edited landmarks remain the user's values.
  const old=p.previousLandmarks,keys={width:'photoWidth',height:'photoHeight',cx:'photoCX',eyeSpan:'photoEyeSpan',mouth:'photoMouthY',nose:'photoNoseY',eyes:'photoEyesY',chin:'photoChinY',brow:'photoBrowY',forehead:'photoForeheadY',top:'photoTopY'};
  let region;try{region=JSON.parse(params.photoRegionJSON||'null');}catch{return params;}
  if(!old||params.photoURL!==p.portrait||JSON.stringify(region)!==JSON.stringify(p.textureRegion)||params.photoRollDegrees
   ||Object.entries(keys).some(([key,name])=>!Number.isFinite(params[name])||Math.abs(params[name]-old[key])>1e-6))return params;
  return {...params,neutralPhotoRevision:revision,photoRollDegrees:p.rollDegrees||0,
   ...Object.fromEntries(Object.entries(keys).map(([key,name])=>[name,p.landmarks[key]]))};
 }
 const l=p.landmarks;
 return {...params,neutralPhotoRevision:revision,photoURL:p.portrait,photoRegionJSON:JSON.stringify(p.textureRegion),photoRollDegrees:p.rollDegrees||0,photoWidth:l.width,photoHeight:l.height,photoCX:l.cx,photoEyeSpan:l.eyeSpan,
  photoMouthY:l.mouth,photoNoseY:l.nose,photoEyesY:l.eyes,photoChinY:l.chin,photoBrowY:l.brow,photoForeheadY:l.forehead,photoTopY:l.top,
  mouthOpening:.72,eyeOpening:.98,photoEyeMask:1,photoMouthMask:1,photoDeLight:.35,faceStrength:Math.abs(p.yawDegrees||0)>20?.65:.85};
}
