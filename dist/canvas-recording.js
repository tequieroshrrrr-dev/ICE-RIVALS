// Records the actual WebGL canvas; no synthesized demonstration frames.
export function createCanvasRecorder(canvas,{filename='ice-rival-match',maxSeconds=30,onState=()=>{}}={}){
 let recorder,chunks=[],timer;
 const stop=()=>{if(recorder?.state==='recording')recorder.stop();};
 return {stop,get recording(){return recorder?.state==='recording';},toggle(){
  if(recorder?.state==='recording'){stop();return;}
  if(!canvas.captureStream||typeof MediaRecorder==='undefined')throw Error('Запись canvas не поддерживается браузером');
  const stream=canvas.captureStream(30),mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(v=>MediaRecorder.isTypeSupported(v));
  if(!mime)throw Error('Нет кодека WebM');
  chunks=[];recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000});
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onstop=()=>{clearTimeout(timer);stream.getTracks().forEach(t=>t.stop());const url=URL.createObjectURL(new Blob(chunks,{type:mime})),a=document.createElement('a');a.href=url;a.download=filename+'.webm';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);onState(false);};
  recorder.onerror=e=>{clearTimeout(timer);stream.getTracks().forEach(t=>t.stop());onState(false,e.error?.message||'Ошибка записи');};
  recorder.start(1000);onState(true);timer=setTimeout(stop,maxSeconds*1000);
 }};
}
