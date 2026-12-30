// Appearance reviewed against the user's dated reference set. These values
// use shared groom controls; explicit changes in the face editor remain saved.
export const OVECHKIN_REFERENCE_BEARD=Object.freeze({beardLengthMM:4.5,beardColor:'#393530',beardGray:.52,
 beardDensity:1,beardCurl:.4,beardGrayPattern:'chin',beardGrayContrast:.9});
const previous={beardLengthMM:6,beardColor:'#777870',beardGray:.72,beardDensity:1.15,beardCurl:.22,
 beardGrayPattern:'uniform',beardGrayContrast:0};
export function applyReferenceGroomDefaults(player,params,saved){
 if(player.id!=='rus-ovechkin'||saved?.referenceGroomRevision>=1)return params;
 const result={...params,referenceGroomRevision:1};
 for(const [key,value]of Object.entries(OVECHKIN_REFERENCE_BEARD))if(saved?.[key]==null||saved[key]===previous[key])result[key]=value;
 return result;
}
