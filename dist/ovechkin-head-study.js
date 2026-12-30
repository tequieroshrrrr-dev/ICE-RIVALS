// Artist-authored identity in the original GLB bind space (metres).
// References: the supplied opposite profiles, NHL portrait and Capitals interview.
// This is a revisable surface study, not measured craniometry or a recovered skull.
export const OVECHKIN_HEAD_REVISION=1;
export const OVECHKIN_HEAD_STUDY=Object.freeze({
 identityKey:'rus-ovechkin',identityRevision:OVECHKIN_HEAD_REVISION,identityFit:0,
 ovechkinSculpt:1,headWidth:1.065,foreheadWidth:1.02,templeWidth:1.01,
 skullDepthMM:2.5,foreheadSlopeMM:-1.3,
 jawWidth:1.15,jawAngleMM:1.8,chinWidth:1.17,chinLengthMM:3.5,chinForwardMM:2.8,
 cheekWidth:1.12,cheekHeightMM:-.4,cheekDepthMM:1.6,cheekHollowMM:.2,
 eyeOpening:.84,eyeSize:1,irisSize:1,irisForwardMM:1.5,eyeSpacingMM:.6,eyeHeightMM:-.25,
 eyeDepthMM:-.7,eyeTiltMM:-.2,browHeightMM:-.35,browDepthMM:2.8,
 noseLengthMM:5.2,noseWidth:1.19,noseHeightMM:-.4,noseBridgeMM:2.2,
 noseTipHeightMM:-.75,nostrilWidth:1.18,
 mouthWidth:1.10,mouthHeightMM:0,mouthOpening:.48,lipFullnessMM:.1,
 upperLipMM:-.1,lowerLipMM:.8,mouthCornerMM:-.25,
 earSize:1.025,earHeightMM:0,earFlareMM:.3,
 hair:'ovechkin',hairHeightMM:7,hairlineMM:2.5,sideHairMM:1,napeHairMM:0,
 hairColor:'#777d73',beard:'beard',beardLengthMM:6,beardColor:'#656d60',
 eyeColor:'#b1bec5',faceStrength:0,skinColor:'#ffffff',skinRoughness:1,
 skinNormalStrength:.32,localSculptJSON:'[]',skinMaterial:'ovechkin-pbr-v1'
});

const smooth=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
// Ellipsoidal brush volumes rather than a texture-dependent displacement.
// Broad volumes stay conservative where the occiput is obscured in references.
export const OVECHKIN_SCULPT_VOLUMES=Object.freeze([
 {name:'frontal-plane',c:[0,1.602,.131],r:[.057,.031,.029],d:[0,0,-.0010]},
 {name:'brow-ridge',c:[.028,1.568,.136],r:[.024,.011,.025],d:[0,-.0004,.0013],pair:true},
 {name:'lower-orbital-rim',c:[.030,1.539,.127],r:[.022,.010,.023],d:[0,-.0003,.0008],pair:true},
 {name:'malar-plane',c:[.047,1.526,.116],r:[.024,.022,.027],d:[.0008,0,.0008],pair:true},
 {name:'nasal-root',c:[0,1.548,.142],r:[.013,.019,.022],d:[0,0,.0008]},
 {name:'nasal-dorsum',c:[0,1.534,.150],r:[.012,.014,.023],d:[0,0,.0014]},
 {name:'nasal-tip',c:[0,1.518,.159],r:[.018,.011,.019],d:[0,-.0008,.0010]},
 {name:'alar-volume',c:[.016,1.511,.141],r:[.009,.009,.015],d:[.0006,-.0002,.0006],pair:true},
 {name:'nasolabial-plane',c:[.024,1.504,.132],r:[.011,.020,.017],d:[0,0,-.00045],pair:true},
 {name:'philtrum',c:[0,1.502,.149],r:[.009,.007,.010],d:[0,0,-.00035]},
 {name:'lower-lip-volume',c:[0,1.479,.149],r:[.022,.007,.013],d:[0,0,.0007]},
 {name:'masseter',c:[.050,1.478,.079],r:[.019,.026,.031],d:[.0012,-.00025,.0004],pair:true},
 {name:'chin-plane',c:[0,1.453,.132],r:[.031,.016,.023],d:[0,-.0007,.0015]},
 {name:'chin-corner',c:[.024,1.451,.116],r:[.017,.017,.025],d:[.0007,-.0004,.0004],pair:true},
 {name:'ear-helix',c:[.081,1.537,.026],r:[.013,.026,.019],d:[.0003,0,0],pair:true},
 {name:'occipital-volume-provisional',c:[0,1.587,-.057],r:[.060,.047,.035],d:[0,0,-.0006]}
]);

export function sculptOvechkinIdentity(position,rest,params){
 if(params.identityKey!=='rus-ovechkin'||!Number.isFinite(params.ovechkinSculpt)||!params.ovechkinSculpt)return position;
 const [x,y,z]=rest;if(y<1.425||Math.abs(x)>.13)return position;
 const fade=Math.max(smooth(y,1.46,1.485),smooth(y,1.425,1.45)*smooth(z,.075,.105));
 const delta=[0,0,0];
 for(const volume of OVECHKIN_SCULPT_VOLUMES)for(const side of volume.pair?[-1,1]:[1]){
  const w=Math.exp(-(((x-volume.c[0]*side)/volume.r[0])**2+((y-volume.c[1])/volume.r[1])**2+((z-volume.c[2])/volume.r[2])**2));
  delta[0]+=volume.d[0]*side*w;delta[1]+=volume.d[1]*w;delta[2]+=volume.d[2]*w;
 }
 const strength=Math.max(0,Math.min(1,params.ovechkinSculpt));
 return position.map((v,i)=>rest[i]+(v-rest[i]+delta[i]*strength)*fade);
}
