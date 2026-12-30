export function cleanReferenceMetadata(value={}){
 value=value||{};
 const kind=value.kind||'photograph';
 if(!['photograph','generated'].includes(kind))throw Error('Неизвестное происхождение ракурса');
 const roi=value.roi;
 if(roi!==undefined&&roi!==null){
  if(kind==='photograph'&&value.roiPurpose!=='subject-isolation'||!Array.isArray(roi)||roi.length!==4||!roi.every(Number.isFinite)||Math.min(roi[0],roi[1])<0||Math.min(roi[2],roi[3])<.2||roi[0]+roi[2]>1||roi[1]+roi[3]>1)throw Error('Некорректная область референса');
 }
 return {kind,...(roi?{roi:[...roi],...(kind==='photograph'?{roiPurpose:'subject-isolation'}:{})}:{}),...(Number.isFinite(value.yawDegrees)&&Math.abs(value.yawDegrees)<=90?{yawDegrees:value.yawDegrees}:{}),...(typeof value.source==='string'?{source:value.source.slice(0,2048)}:{})};
}
export function referenceImageStyle(value){
 const {roi}=cleanReferenceMetadata(value);
 return roi?{position:'absolute',maxWidth:'none',width:100/roi[2]+'%',height:100/roi[3]+'%',objectFit:'fill',transform:`translate(${-roi[0]*100}%,${-roi[1]*100}%)`}:{position:'static',maxWidth:'100%',width:'100%',height:'100%',objectFit:'contain',transform:''};
}
