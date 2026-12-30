// Art direction from the included neutral portrait, not a biometric scan.
// Refresh only historical defaults; explicit editor choices stay authoritative.
export function applyOvechkinLikenessDefaults(player,params,saved){
 if(player.id!=='rus-ovechkin')return params;
 const next={...params};
 if(!saved?.likenessRevision){
  if(!saved?.eyeColor||saved.eyeColor==='#ffffff')next.eyeColor='#8296a1';
  if(saved?.hairlineMM==null||saved.hairlineMM===2)next.hairlineMM=-10;
  if(saved?.eyeOpening==null||[.8,.98].some(v=>Math.abs(saved.eyeOpening-v)<1e-6))next.eyeOpening=.84;
  else next.eyeOpening=saved.eyeOpening;
  if(saved?.mouthOpening==null||[.15,.72].some(v=>Math.abs(saved.mouthOpening-v)<1e-6))next.mouthOpening=.18;
  else next.mouthOpening=saved.mouthOpening;
  if(saved?.photoEyeMask==null||saved.photoEyeMask===1)next.photoEyeMask=.15;
  else next.photoEyeMask=saved.photoEyeMask;
  if(saved?.photoMouthMask==null||saved.photoMouthMask===1)next.photoMouthMask=0;
  else next.photoMouthMask=saved.photoMouthMask;
  if(saved?.faceStrength==null||saved.faceStrength===.85)next.faceStrength=1;
  else next.faceStrength=saved.faceStrength;
  if(saved?.photoMouthWidthScale==null)next.photoMouthWidthScale=.90;
 }else{
  // The shared first-time photo migration has generic neutral apertures. This
  // prepared head already has a tailored expression; keep its editable values.
  for(const key of ['eyeOpening','mouthOpening','photoEyeMask','photoMouthMask','faceStrength'])if(Number.isFinite(saved[key]))next[key]=saved[key];
 }
 next.likenessRevision=1;
 return next;
}
