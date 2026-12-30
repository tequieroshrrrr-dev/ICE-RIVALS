// A classic worker is intentional: the MediaPipe WASM loader uses importScripts.
// Photos and their landmarks remain in this browser; every dependency is same-site.
let runtime;
async function initialize(){
 if(!runtime)runtime=(async()=>{
  const [{FaceLandmarker,FilesetResolver},fit,metadata,response]=await Promise.all([
   import('./vendor/mediapipe/vision_bundle.js'),import('./player-scan-fit.js'),import('./scan-reference-metadata.js'),fetch('./assets/scan/head-fit-model.json')
  ]);
  if(!response.ok)throw Error('Не загрузилась анатомическая модель головы');
  const model=await response.json(),files=await FilesetResolver.forVisionTasks(new URL('./vendor/mediapipe/wasm',self.location.href).href);
  const detector=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('./assets/scan/face_landmarker.task',self.location.href).href,delegate:'CPU'},canvas:new OffscreenCanvas(1,1),runningMode:'IMAGE',numFaces:2,minFaceDetectionConfidence:.4,minFacePresenceConfidence:.4,outputFacialTransformationMatrixes:true});
  return {detector,model,...fit,...metadata};
 })().catch(error=>{runtime=null;throw error;});
 return runtime;
}
async function reconstruct({playerId,photos}){
 if(typeof playerId!=='string'||!playerId||!Array.isArray(photos)||photos.length<3||photos.length>5)throw Error('Нужны игрок и от трёх до пяти фотографий');
 const views=photos.map(p=>p.view),allowed=['front','left','right','quarterLeft','quarterRight'];
 if(!views.includes('front')||new Set(views).size!==views.length||views.some(v=>!allowed.includes(v)))throw Error('Нужны анфас и разные подписанные ракурсы');
 const api=await initialize(),hashes=new Set(),sources=[];
 // Check every hash before detection: another crop cannot turn one photograph
 // into two independent views. Generated contact sheets keep their labelled ROI.
 for(const photo of photos){
  if(!(photo.blob instanceof Blob)||photo.blob.size>10*1024*1024||!['image/jpeg','image/png','image/webp'].includes(photo.blob.type))throw Error('Нужен PNG/JPEG/WebP до 10 МБ');
  const meta=api.cleanReferenceMetadata(photo),bytes=await photo.blob.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  const key=meta.kind==='photograph'?hash:hash+JSON.stringify(meta.roi||null);
  if(hashes.has(key))throw Error('Одинаковая фотография не считается другим ракурсом');hashes.add(key);sources.push({...photo,...meta,hash});
 }
 const observations=[];
 for(const photo of sources){
  const bitmap=await createImageBitmap(photo.blob,{imageOrientation:'from-image'});
  try{
   if(Math.min(bitmap.width,bitmap.height)<64||Math.max(bitmap.width,bitmap.height)>8192)throw Error('Размер фото: от 64 до 8192 пикселей');
   const roi=photo.roi||[0,0,1,1],x=Math.round(roi[0]*bitmap.width),y=Math.round(roi[1]*bitmap.height),w=Math.round((roi[0]+roi[2])*bitmap.width)-x,h=Math.round((roi[1]+roi[3])*bitmap.height)-y;
   const scale=Math.min(1,1600/Math.max(w,h)),width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
   const canvas=new OffscreenCanvas(width,height),context=canvas.getContext('2d',{alpha:false});context.fillStyle='#000';context.fillRect(0,0,width,height);context.drawImage(bitmap,x,y,w,h,0,0,width,height);
   const result=api.detector.detect(canvas);
   observations.push(api.observationFromDetection(api.model,result,{...photo,width,height}));
  }finally{bitmap.close();}
 }
 return {ok:true,playerId,...api.solveScanFit(api.model,observations)};
}
let queue=Promise.resolve();
self.onmessage=({data})=>{
 queue=queue.then(async()=>{
  try{
   let result;if(data.type==='health'){await initialize();result={available:true,execution:'browser-worker-wasm',version:'0.10.22-rc.20250304'};}
   else if(data.type==='reconstruct')result=await reconstruct(data.payload);
   else throw Error('Неизвестная команда обработчика');
   self.postMessage({id:data.id,result});
  }catch(error){self.postMessage({id:data.id,error:error?.message||String(error)});}
 });
};
