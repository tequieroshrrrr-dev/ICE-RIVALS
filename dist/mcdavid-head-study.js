import {MCDAVID_SKIN_SETTINGS} from './mcdavid-skin-settings.js';
// Artist study, not an approved scan. Kept separate from the other 49 profiles.
// Profile depth remains provisional until matching side references are supplied.
export const MCDAVID_HEAD_STUDY={...MCDAVID_SKIN_SETTINGS,identityFit:1,identityRevision:3,
 headWidth:.985,foreheadWidth:1.025,templeWidth:.96,skullDepthMM:3,
 jawWidth:1.045,jawAngleMM:1.5,chinWidth:.98,chinLengthMM:8,chinForwardMM:1.5,
 cheekWidth:1.02,cheekHeightMM:1,cheekDepthMM:-1,cheekHollowMM:1,
 eyeOpening:.93,eyeSize:.98,eyeSpacingMM:0,eyeDepthMM:-.5,browDepthMM:.5,
 noseWidth:.97,noseLengthMM:1.5,noseBridgeMM:1,noseTipHeightMM:0,
 mouthWidth:1.015,mouthOpening:.25,lipFullnessMM:.4,mouthCornerMM:-.3,
 hair:'mcdavid',hairHeightMM:8,hairlineMM:4,sideHairMM:3,napeHairMM:-3,partSide:.6,
 hairColor:'#5a4330',beard:'stubble',beardLengthMM:.5,
 photoEyeMask:.65,photoMouthMask:.25,photoDeLight:.35,skinNormalStrength:.12,skinRoughness:.67,eyeColor:'#7395a2',
 localSculptJSON:JSON.stringify([
  {id:'temple',dx:-.6,dy:0,dz:0,radius:22,symmetric:true},
  {id:'cheek',dx:.8,dy:.6,dz:-.6,radius:22,symmetric:true},
  {id:'jaw',dx:.8,dy:-.5,dz:0,radius:24,symmetric:true},
  {id:'chin',dx:0,dy:-.5,dz:.6,radius:18,symmetric:true}
 ])
};

