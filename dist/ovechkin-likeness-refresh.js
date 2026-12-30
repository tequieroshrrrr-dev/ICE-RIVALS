// Exact old built-in geometry from commit 37bd07f, also retained in
// tools/scan-data/ovechkin-likeness-baseline-v2.json. No coordinate rounding.
import {ROSTER_NEUTRAL_PORTRAITS} from './roster-neutral-portraits.js';
export const OVECHKIN_OLD_GEOMETRY_SHA256='8219aab72a28daf02ef1bea13d0ced2597d242442c3de82a8eb016dcdca73609';
const oldShape=Object.freeze({headWidth:1.07536,skullDepthMM:-.840012,foreheadWidth:.944843,foreheadSlopeMM:-.461268,templeWidth:.883161,
 eyeSpacingMM:-.76093,eyeHeightMM:.177798,eyeDepthMM:-1.337281,eyeTiltMM:0,browHeightMM:.439419,browDepthMM:-1.122357,
 noseLengthMM:-2.127096,noseWidth:.987578,noseHeightMM:1.513065,noseBridgeMM:-1.559926,noseTipHeightMM:-.10188,nostrilWidth:.988096,
 cheekWidth:1.13403,cheekHeightMM:.219766,cheekDepthMM:-4.414367,cheekHollowMM:.666062,mouthWidth:1.000271,mouthHeightMM:-.146558,
 lipFullnessMM:-.406105,upperLipMM:0,lowerLipMM:0,mouthCornerMM:0,jawWidth:.973053,jawAngleMM:.950807,chinWidth:.995072,
 chinLengthMM:.586537,chinForwardMM:.775658,earSize:1,earHeightMM:0,earFlareMM:0});
const isOldEye=value=>value===.8||value===.98;
const isOldMouth=value=>Number.isFinite(value)&&[.15,.72].some(old=>Math.abs(value-old)<1e-12);
const projectionKeys={width:'photoWidth',height:'photoHeight',cx:'photoCX',eyeSpan:'photoEyeSpan',mouth:'photoMouthY',nose:'photoNoseY',eyes:'photoEyesY',chin:'photoChinY',brow:'photoBrowY',forehead:'photoForeheadY',top:'photoTopY'};
const exactProjection=(face,landmarks)=>landmarks&&Object.entries(projectionKeys).every(([key,name])=>face[name]===landmarks[key]);
const rawProjection={width:336,height:336,cx:162.75,eyeSpan:36.96,mouth:183.39,nose:169.31,eyes:142.55,chin:213.92,brow:134.41,forehead:120.94,top:111.68};
function untouchedPhotoDefaults(face){
 if((face.photoMouthWidthScale??1)!==1)return false;
 if((face.neutralPhotoRevision??0)===0&&!face.photoURL&&(face.photoRegionJSON??'null')==='null'&&(face.photoRollDegrees??0)===0
  &&face.photoEyeMask===0&&face.photoMouthMask===0&&face.faceStrength===1&&(face.photoDeLight??0)===0
  &&(face.photoBeardMask??1)===1&&exactProjection(face,rawProjection))return true;
 const source=ROSTER_NEUTRAL_PORTRAITS['rus-ovechkin'];
 if(!source||face.photoURL!==source.portrait||face.photoEyeMask!==1||face.photoMouthMask!==1||face.faceStrength!==.85||face.photoDeLight!==.35||(face.photoBeardMask??1)!==1)return false;
 let region;try{region=JSON.parse(face.photoRegionJSON||'null');}catch{return false;}
 if(JSON.stringify(region)!==JSON.stringify(source.textureRegion))return false;
 return face.neutralPhotoRevision===1&&(face.photoRollDegrees??0)===0&&exactProjection(face,source.previousLandmarks)
  ||face.neutralPhotoRevision===source.projectionRevision&&face.photoRollDegrees===source.rollDegrees&&exactProjection(face,source.landmarks);
}

export async function headGeometrySHA256(head){
 if(!globalThis.crypto?.subtle)return null;
 const data={topology:head.topology,parts:head.parts.map(({slot,deltas})=>({slot,deltas:Array.from(deltas)}))};
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}

export async function mayRefreshStoredOvechkinHead(current,{playerId,suffix=''}){
 const {project,head,face}=current;
 if(playerId!=='rus-ovechkin'||suffix||!project||!head||!face||current.fallback||current.error)return false;
 if(project.playerId!==playerId||project.head!==head||head.playerId!==playerId||head.presetRevision!==2||head.likenessRevision)return false;
 const rollout=project.rosterUpdate;
 // The marker survives manual save/restore in the old store implementation.
 // Its original timestamp must still be current; later explicit writes win.
 if(rollout?.revision!==2||rollout.state!=='updated'||!rollout.date||project.date!==rollout.date)return false;
 if(head.technicalTest||head.refinement||head.imported||head.neutralExpressionRevision
  ||head.kind!=='prepared-vertex-deltas'||head.reconstruction?.method!=='sparse-multiview-parametric-fit')return false;
 if(!Object.entries(oldShape).every(([key,value])=>face[key]===value)||!isOldEye(face.eyeOpening)||!isOldMouth(face.mouthOpening))return false;
 if((face.identityFit??0)!==0||(face.identityRevision??0)!==0||(face.ovechkinSculpt??0)!==0
  ||(face.identityKey??'')!==''||(face.skinMaterial??'')!==''||(face.localSculptJSON??'[]')!=='[]'
  ||(face.photoFitRevision??0)!==0||(face.gazeYaw??0)!==0||(face.gazePitch??0)!==0
  ||(face.eyeSize??1)!==1||(face.irisSize??1)!==1||(face.irisForwardMM??0)!==0)return false;
 try{return await headGeometrySHA256(head)===OVECHKIN_OLD_GEOMETRY_SHA256;}catch{return false;}
}

export function refreshedOvechkinFace(face){
 // Preserve explicit photo, projection, groom and tint choices. The two old
 // preset appearance defaults accompany the tailored apertures on this head.
 const photoDefaults=untouchedPhotoDefaults(face);
 return {...face,likenessRevision:1,
  eyeColor:face.eyeColor==='#ffffff'?'#8296a1':face.eyeColor,
  hairlineMM:face.hairlineMM===2?-10:face.hairlineMM,
  photoEyeMask:photoDefaults?.15:face.photoEyeMask,
  photoMouthMask:photoDefaults?0:face.photoMouthMask,
  faceStrength:photoDefaults?1:face.faceStrength,
  photoMouthWidthScale:photoDefaults?.90:(face.photoMouthWidthScale??1),
  eyeOpening:isOldEye(face.eyeOpening)?.84:face.eyeOpening,
  mouthOpening:isOldMouth(face.mouthOpening)?.18:face.mouthOpening};
}
