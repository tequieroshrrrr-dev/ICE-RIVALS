import {extraFaces} from './extra-faces.js';
import {ANATOMY_DEFAULTS,cleanFaceShape} from './face-anatomy.js';
import {ROSTER_FACE_PROFILES} from './roster-face-profiles.js';
import {ROSTER_PHOTO_FIT_DEFAULTS} from './roster-photo-fit-defaults.js';
import {NHL_FACE_LANDMARKS} from './face-material.js';
import {MCDAVID_HEAD_STUDY} from './mcdavid-head-study.js';
import {OVECHKIN_HEAD_STUDY} from './ovechkin-head-study.js';
import {applyOvechkinMaterial} from './ovechkin-material.js';
import {mergeSettings} from './player-settings.js';
import {neutralPortraitParameters} from './face-expression.js';
import {OVECHKIN_GREY_GROOM} from './ovechkin-grey-groom.js';
import {applyOvechkinLikenessDefaults} from './ovechkin-likeness-profile.js';
import {applyReferenceGroomDefaults} from './ovechkin-reference-groom.js';

// The editor and the lightweight match loader must start from the same face.
// Saved user edits are merged last; loading new defaults never rewrites a save.
export const FACE_DEFAULTS={identityFit:0,identityRevision:0,neutralPhotoRevision:0,likenessRevision:0,referenceGroomRevision:0,beardGrayPattern:'uniform',beardGrayContrast:0,...ANATOMY_DEFAULTS,
 headWidth:1,jawWidth:1,cheekWidth:1,eyeOpening:.75,mouthOpening:.25,
 eyeSpacingMM:0,eyeHeightMM:0,eyeDepthMM:0,noseLengthMM:0,noseWidth:1,noseHeightMM:0,
 mouthHeightMM:0,mouthWidth:1,lipFullnessMM:0,chinLengthMM:0,chinForwardMM:0,
 photoMouthY:290,photoNoseY:250,photoEyesY:185,hair:'short',hairHeightMM:8,
 hairColor:'#1a1411',eyeColor:'#ffffff',beard:'none',beardLengthMM:2,beardColor:'#30251e',
 hairlineMM:0,sideHairMM:0,napeHairMM:0,partSide:0,hairDensity:1,beardDensity:1,beardCurl:.25,hairGray:0,beardGray:0,photoEyeMask:0,photoMouthMask:0,photoBeardMask:1,
 photoDeLight:0,eyeSize:1,irisSize:1,gazeYaw:0,gazePitch:0,localSculptJSON:'[]',
 faceStrength:1,skinColor:'#bc9075',skinRoughness:.7,skinNormalStrength:.65,photoRegionJSON:'null',photoRollDegrees:0,photoMouthWidthScale:1};

export function getDefaultFaceParameters(player,saved,options={}){
 const profile=ROSTER_FACE_PROFILES[player.id]||extraFaces[player.id],price=player.id==='can-price';
 const photo=profile?.landmarks||NHL_FACE_LANDMARKS[player.nhlId]||
  {width:336,height:336,cx:168,eyeSpan:44,mouth:185,nose:164,eyes:141,chin:225,brow:129,forehead:103,top:74};
 const params={...FACE_DEFAULTS,...profile?.shape,
  photoMouthY:price?FACE_DEFAULTS.photoMouthY:photo.mouth,
  photoNoseY:price?FACE_DEFAULTS.photoNoseY:photo.nose,
  photoEyesY:price?FACE_DEFAULTS.photoEyesY:photo.eyes,
  photoCX:price?156:photo.cx,photoEyeSpan:price?104:photo.eyeSpan,
  photoWidth:price?1141:photo.width,photoHeight:price?760:photo.height,
  photoChinY:price?365:photo.chin,photoBrowY:price?160:photo.brow,
  photoForeheadY:price?110:photo.forehead,photoTopY:price?75:photo.top};
 // The editor and match use the same photo-derived frontal proportions.
 // Unknown depth stays at the existing head's neutral values. Saved edits win.
 const fit=ROSTER_PHOTO_FIT_DEFAULTS[player.id];
 if(fit&&options.includePhotoFit!==false)Object.assign(params,fit.shape,{photoFitRevision:fit.revision});
 // Artist studies are opt-in previews, never substitutes for a photo fit/save.
 if(options.includeStudy===true&&player.id==='can-8478402')Object.assign(params,MCDAVID_HEAD_STUDY);
 if(options.includeStudy===true&&player.id==='rus-ovechkin')Object.assign(params,OVECHKIN_HEAD_STUDY);
 if(player.id==='rus-ovechkin')Object.assign(params,OVECHKIN_GREY_GROOM);
 Object.assign(params,mergeSettings(params,saved));
 if(params.photoFitRevision&&(params.identityFit>0||params.ovechkinSculpt>0))params.photoFitRevision=0;
 Object.assign(params,cleanFaceShape(params));
 if(price&&(!params.groomRevision||params.groomRevision<2)&&params.hair==='short')params.hair='price';
 params.groomRevision=2;
 return applyReferenceGroomDefaults(player,applyOvechkinLikenessDefaults(player,neutralPortraitParameters(player,params),saved),saved);
}

export function getFaceProjectionOptions(player,params){
 return {portraitUrl:params.photoURL||(player.id==='can-price'?'./assets/canada-kit/price-reference-sheet.png':player.portrait),
  nhlId:player.nhlId,rollDegrees:params.photoRollDegrees,mouthWidthScale:params.photoMouthWidthScale,
  landmarks:{width:params.photoWidth,height:params.photoHeight,cx:params.photoCX,
   eyeSpan:params.photoEyeSpan,chin:params.photoChinY,mouth:params.photoMouthY,
   nose:params.photoNoseY,eyes:params.photoEyesY,brow:params.photoBrowY,
   forehead:params.photoForeheadY,top:params.photoTopY},
  strength:player.id==='rus-ovechkin'&&params.skinMaterial==='ovechkin-pbr-v1'?0:params.faceStrength,eyeMask:params.photoEyeMask,mouthMask:params.photoMouthMask,beardMask:params.photoBeardMask??FACE_DEFAULTS.photoBeardMask,
  deLight:params.photoDeLight,multiViewSheet:false,textureRegion:(()=>{try{return JSON.parse(params.photoRegionJSON||'null');}catch{return null;}})(),
  headBounds:{minY:1.435,maxY:1.623,innerHalfWidth:.050,halfWidth:.071}};
}

export function applyFaceSurfaceSettings(material,params,player){
 if(player?.id==='rus-ovechkin'&&params.skinMaterial==='ovechkin-pbr-v1')return applyOvechkinMaterial(material,player,params);
 material.color.set(params.skinColor);
 material.metalness=0;
 material.roughness=params.skinRoughness;
 material.normalScale?.setScalar(params.skinNormalStrength);
 if(player)return applyOvechkinMaterial(material,player,params);
}
