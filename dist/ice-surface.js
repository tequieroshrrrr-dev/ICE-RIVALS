// Canvas coordinates correspond to the same X / Z metres used by the rink.
export const ICE_LOGO_DIAMETER=8.50;
export function iceLogoBounds(){const width=ICE_LOGO_DIAMETER,height=width*1197/1280;return {x:-width/2,z:-height/2,width,height};}
export function createTransparentLogo(image){
 const canvas=document.createElement('canvas');canvas.width=image.naturalWidth||image.width;canvas.height=Math.round(canvas.width*1197/1280);
 const ctx=canvas.getContext('2d');ctx.beginPath();ctx.ellipse(canvas.width/2,canvas.height/2,canvas.width/2,canvas.height/2,0,0,Math.PI*2);ctx.clip();ctx.drawImage(image,0,0,canvas.width,canvas.height,0,0,canvas.width,canvas.height);return canvas;
}
export function paintCenterLogo(ctx,image){
 const b=iceLogoBounds();ctx.save();ctx.beginPath();ctx.ellipse(0,0,b.width/2,b.height/2,0,0,Math.PI*2);ctx.clip();
 // The source is a JPEG with a small black margin under its oval border.
 // Preserve source proportions and exclude that margin; no mirroring.
 ctx.drawImage(image,0,0,image.naturalWidth||image.width,(image.naturalWidth||image.width)*1197/1280,b.x,b.z,b.width,b.height);ctx.restore();
}

export class IceTrackSampler{
 constructor(){this.previous=new Map();}
 reset(){this.previous.clear();}
 sample(id,x,z,{contact=true,speed=0,brake=0}={}){
  if(!contact||!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(speed)||speed<.35){this.previous.delete(id);return null;}
  const old=this.previous.get(id),distance=old?Math.hypot(x-old.x,z-old.z):0;
  if(old&&distance<.025)return null;
  this.previous.set(id,{x,z});if(!old||distance>1.8)return null;
  const skid=Number.isFinite(brake)?Math.min(1,Math.max(0,brake)):0;
  return {x1:old.x,z1:old.z,x2:x,z2:z,width:.028+skid*.109,opacity:.23+skid*.39};
 }
}

export function createIceTracks(THREE){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=444;const ctx=canvas.getContext('2d');
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.NoColorSpace;texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;texture.anisotropy=1;
 const sampler=new IceTrackSampler();let enabled=true,quality='low',elapsed=0,dirty=false,hasMarks=false,wash=0;
 function draw(segment){
  const sx=canvas.width/60,sz=canvas.height/26;
  const x=(segment.x1+30)*sx,y=(segment.z1+13)*sz,dx=(segment.x2-segment.x1)*sx,dy=(segment.z2-segment.z1)*sz;
  const width=Math.max(.63,segment.width*(sx+sz)/2);
  // Dark score with a lighter lip of crushed ice. The R channel carries
  // groove vs frost, A is the local loss of polish used for reflections.
  const stroke=(ox,oy,w,style)=>{
   ctx.strokeStyle=style;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();
   ctx.moveTo(x+ox,y+oy);ctx.lineTo(x+dx+ox,y+dy+oy);ctx.stroke();
  };
  if(width>1){
   const offset=.57*width/Math.hypot(dx,dy);
   stroke(-dy*offset,dx*offset,width*.74,`rgba(255,255,255,${segment.opacity*.8})`);
  }
  stroke(0,0,width,`rgba(9,79,140,${segment.opacity})`);
  dirty=true;hasMarks=true;wash=0;
 }
 function sample(id,x,z,data){if(!enabled||quality==='low')return;const segment=sampler.sample(id,x,z,data);if(segment)draw(segment);}
 function advance(dt,{paused=false}={}){if(!enabled||quality==='low'){sampler.reset();return;}elapsed+=Math.max(0,dt);const interval=quality==='high'?.125:.25;if(elapsed<interval)return;const step=elapsed;elapsed=0;
  if(paused&&hasMarks){ctx.save();ctx.globalCompositeOperation='destination-out';ctx.fillStyle=`rgba(0,0,0,${1-Math.exp(-step/7)})`;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();wash+=step;dirty=true;if(wash>35){ctx.clearRect(0,0,canvas.width,canvas.height);hasMarks=false;}sampler.reset();}
  if(dirty){texture.needsUpdate=true;dirty=false;}
 }
 function clearPath(points,width){
  if(!points.length)return;
  ctx.save();ctx.globalCompositeOperation='destination-out';ctx.strokeStyle='#000';ctx.lineWidth=width*canvas.width/60;
  ctx.lineJoin=ctx.lineCap='round';ctx.beginPath();
  for(const [x,z] of points)ctx.lineTo((x+30)*canvas.width/60,(z+13)*canvas.height/26);
  ctx.stroke();ctx.restore();sampler.reset();texture.needsUpdate=true;
 }
 return {texture,sample,advance,clearPath,reset:()=>sampler.reset(),setQuality:q=>{quality=q;sampler.reset();},setEnabled:value=>{enabled=!!value;sampler.reset();},get enabled(){return enabled&&quality!=='low';},dispose:()=>texture.dispose()};
}
