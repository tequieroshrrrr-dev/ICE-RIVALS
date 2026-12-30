import * as THREE from './vendor/three.module.js';
import {CANADA_LIVERIES,applyReferencePaint} from './mask-reference-paint.js';
import {preloadRussiaUniform,createRussiaCrestTexture} from './russia-uniform.js';

export const RUSSIA_MASK_LIVERIES=Object.freeze([
 Object.freeze({id:'rus-red',name:'Красный лёд',description:'Красная маска сборной России с золотым двуглавым орлом.',base:'#d0152b'})
]);
export function maskLiveries(country){return country==='RUS'?RUSSIA_MASK_LIVERIES:CANADA_LIVERIES;}
export function normalizeMaskPaint(record={},fallback='CAN'){
 const country=fallback==='RUS'||record?.country==='RUS'?'RUS':'CAN',catalog=maskLiveries(country);
 return {country,liveryId:catalog.some(l=>l.id===record?.liveryId)?record.liveryId:catalog[0].id};
}
export function maskPaintKey(playerId,suffix=''){return 'hockey-goalie-mask-v1:'+playerId+suffix;}
const cache=new Map();
function russiaTexture(livery){
 if(cache.has(livery.id))return cache.get(livery.id);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;const ctx=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
 const x=u=>(u+2.24)/4.48*1024,y=p=>(.170-p)/.360*1024;
 function draw(emblem){
  ctx.fillStyle=livery.base;ctx.fillRect(0,0,1024,1024);
  const red='#e72a38',shadowRed='#9d0c1c';
  for(const side of [-1,1]){
   for(const [offset,width,color]of [[.038,.026,shadowRed],[-.004,.013,red]]){
    ctx.beginPath();ctx.moveTo(x(side*.40),y(.10+offset));ctx.lineTo(x(side*2.24),y(-.09+offset));ctx.lineTo(x(side*2.24),y(-.09+offset-width));ctx.lineTo(x(side*.40),y(.10+offset-width));ctx.closePath();ctx.fillStyle=color;ctx.fill();
   }
  }
  ctx.fillStyle=shadowRed;ctx.fillRect(x(-.10),0,x(.10)-x(-.10),y(.10));
  if(emblem){for(const [angle,cy,aw,ah]of [[0,.122,1.05,.058],[0,-.111,1.12,.061],[-1.56,.012,1.12,.120],[1.56,.012,1.12,.120]]){
    const px=x(angle-aw/2),py=y(cy+ah/2),w=x(aw)-x(0),h=y(0)-y(ah);ctx.drawImage(emblem,px,py,w,h);
  }}texture.needsUpdate=true;
 }
 draw();preloadRussiaUniform().then(()=>draw(createRussiaCrestTexture(512).image)).catch(error=>console.warn(error.message));cache.set(livery.id,texture);return texture;
}
export function applyNationalMaskPaint(group,country,id){
 const selected=normalizeMaskPaint({country,liveryId:id}),livery=maskLiveries(selected.country).find(l=>l.id===selected.liveryId);
 for(const name of ['perforated-composite-shell','curved-occipital-plate']){
  const mesh=group.getObjectByName(name);if(!mesh)continue;const array=Array.isArray(mesh.material),source=array?mesh.material[0]:mesh.material;
  let material=source;if(!material.userData.nationalMaskPaint){material=source.clone();material.userData.nationalMaskPaint=true;if(array)mesh.material=[material,...mesh.material.slice(1)];else mesh.material=material;}
  // National artwork is the complete shell texture. Remove the previous
  // country's procedural overlay so maple leaves cannot cover Russian art.
  material.onBeforeCompile=()=>{};material.customProgramCacheKey=()=> 'national-mask-pbr-v1';
  if(selected.country==='RUS'){
   material.map=name==='perforated-composite-shell'?russiaTexture(livery):null;material.roughnessMap=material.metalnessMap=material.normalMap=material.aoMap=null;
   material.color.set(name==='perforated-composite-shell'?'#ffffff':livery.base);material.metalness=.04;material.roughness=.31;material.clearcoat=.85;material.clearcoatRoughness=.17;
  }material.needsUpdate=true;
 }
 if(selected.country==='CAN')applyReferencePaint(group,selected.liveryId);
 group.userData.liveryCountry=selected.country;group.userData.liveryId=selected.liveryId;group.userData.paint=livery.name;return selected;
}
