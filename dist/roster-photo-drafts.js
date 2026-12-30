import {getDefaultFaceParameters} from './face-profile-settings.js';
let pending;
export function validatePhotoDraft(draft,playerId){
 if(draft?.playerId!==playerId||draft.report?.method!=='single-view-shape-fit'||draft.report.measuredScan!==false||draft.report.likenessApproved!==false||draft.report.views?.length!==1||draft.report.views[0].view!=='front')throw Error('Неверный игрок или тип подгонки');
 const report=draft.report;
 if(!Number.isFinite(report.rmsBeforeNormalized)||!Number.isFinite(report.rmsAfterNormalized)||report.rmsAfterNormalized>report.rmsBeforeNormalized+1e-7||!draft.parameters||Object.values(draft.parameters).some(v=>typeof v!=='number'||!Number.isFinite(v)))throw Error('Некорректный результат подгонки');
 for(const key of ['skullDepthMM','foreheadSlopeMM','eyeDepthMM','browDepthMM','noseLengthMM','noseBridgeMM','cheekDepthMM','cheekHollowMM','jawAngleMM','chinForwardMM','earHeightMM','earFlareMM'])if(draft.parameters[key]!==0)throw Error('Анфас не измеряет глубину головы');
 return draft;
}
export async function loadRosterPhotoDraft(playerId){
 if(!pending)pending=fetch(new URL('./assets/face-identity/roster-photo-drafts.json',import.meta.url)).then(async r=>{if(!r.ok)throw Error('Подгонки по портретам не загружены');return r.json();}).catch(e=>{pending=null;throw e;});
 const data=await pending;
 if(data.version!==1||data.approved!==false)throw Error('Неподдерживаемый набор черновиков');
 return structuredClone(validatePhotoDraft(data.drafts?.[playerId],playerId));
}
export function photoDraftFace(player,parameters){
 // Full replacement avoids stacking an old hand sculpt on a fitted head.
 return {...getDefaultFaceParameters(player),...parameters,identityFit:0,identityKey:'',identityRevision:0,ovechkinSculpt:0,skinMaterial:'',localSculptJSON:'[]'};
}
