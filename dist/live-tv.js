// Composite only when recording. Read the WebGL canvas immediately after render.
export function liveTV(audio,ice){
 const bar=document.createElement('div'),stat=document.createElement('strong'),record=document.createElement('button'),save=document.createElement('a');
 bar.style.cssText='position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:500;display:flex;align-items:center;gap:12px;background:#071727ed;padding:8px 14px;border-radius:12px;color:#90f4c9;font: bold 13px system-ui;white-space:nowrap';
 record.style.cssText=save.style.cssText='background:#ecf6ff;color:#081427;padding:7px 10px;border-radius:7px;border:0;cursor:pointer';
 record.textContent='● Запись';save.textContent='Сохранить видео';save.hidden=true;
 bar.className='record59';bar.append(stat,record,save);bar.hidden=true;bar.style.display='none';document.body.append(bar);
 let rec,ctx,stream,output,t0=0,n=0,fps='—',end=0,url,requested=false,lastDraw=-Infinity;
 function release(){
  stream?.getTracks().forEach(t=>t.stop());if(output)audio.mix.disconnect(output);
  output=stream=ctx=rec=null;record.disabled=false;record.textContent='● Запись';
 }
 function composite(overlay){
  const k=Math.min(1280/ice.width,720/ice.height),w=ice.width*k,h=ice.height*k;
  ctx.fillStyle='#061320';ctx.fillRect(0,0,1280,720);
  ctx.drawImage(ice,(1280-w)/2,(720-h)/2,w,h);
  if(overlay&&!overlay.hidden)ctx.drawImage(overlay,(1280-w)/2,(720-h)/2,w,h);
 }
 function toggle(overlay){
  if(rec){if(rec.state==='recording'){record.disabled=true;rec.stop()}return}
  try{
   audio.unlock();
   const c=document.createElement('canvas');c.width=1280;c.height=720;
   const mime=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/webm;codecs=vp8,opus','video/mp4','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
   if(!mime||!audio.mix||!c.captureStream)throw Error('Запись недоступна');
   // Prime capture with the current rink and titles. Some browsers emit
   // an initial frame immediately on captureStream(), before the next RAF.
   ctx=c.getContext('2d',{alpha:false});composite(overlay);stream=c.captureStream(30);
   output=audio.ctx.createMediaStreamDestination();audio.mix.connect(output);
   stream.addTrack(output.stream.getAudioTracks()[0]);
   const chunks=[];rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5500000,audioBitsPerSecond:160000});
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   rec.onstop=()=>{
    if(chunks.length){
     if(url)URL.revokeObjectURL(url);
     url=URL.createObjectURL(new Blob(chunks,{type:mime}));save.href=url;save.download='RUS-CAN-5v5.'+(mime.includes('mp4')?'mp4':'webm');save.hidden=false;
    }
    release();
   };
   rec.onerror=()=>{stat.textContent='Ошибка записи'};
   rec.start(1000);stream.getVideoTracks()[0]?.requestFrame?.();record.textContent='■ Стоп';
  }catch{release();record.textContent='Запись недоступна';record.disabled=true}
 }
 record.onclick=()=>{if(rec)toggle();else requested=true;};
 return {
  ready(){return new Promise(resolve=>{
   const d=document.createElement('dialog');d.style.cssText='margin:auto;background:#091b2d;color:white;border:1px solid #456077;padding:30px;border-radius:18px;text-align:center;font:16px system-ui';
   d.innerHTML='<b>РОССИЯ　—　КАНАДА</b><p>5 × 5　 ·　 3 × 2 мин　 ·　 ТВ</p><button>▶ Смотреть со звуком</button> <button>● Смотреть и записать</button>';
   d.oncancel=e=>e.preventDefault();document.body.append(d);
   d.querySelectorAll('button').forEach((b,i)=>{
    b.style.cssText='padding:14px;margin:5px;border:0;border-radius:10px;background:#c8f2ff;color:#071727;cursor:pointer';
    b.onclick=async()=>{audio.unlock();requested=!!i;d.querySelectorAll('button').forEach(el=>el.disabled=true);b.textContent='Загрузка звука…';await audio.ready;d.close();d.remove();resolve()};
   });d.showModal();
  })},
  frame(s,t,overlay){
   if(!s){if(rec?.state==='recording')toggle();bar.style.display=save.hidden?'none':'flex';return}
   bar.hidden=false;bar.style.display='flex';
   if(requested){requested=false;toggle(overlay)}
   if(!t0||document.hidden){t0=t;n=0}
   else if(++n&&t-t0>=1000){fps=(1000*n/(t-t0)).toFixed(1);t0=t;n=0}
   stat.textContent=rec?.state==='recording'?'● В ЭФИРЕ':'ICE RIVAL';
   bar.title=fps+' FPS';bar.classList.toggle('saved',!save.hidden);
   if(s.phase==='finished'){if(!end)end=t;if(t-end>3200&&rec?.state==='recording')toggle()}else end=0;
   if(!ctx||t-lastDraw<31)return;lastDraw=t;
   composite(overlay);
  }
 }
}
