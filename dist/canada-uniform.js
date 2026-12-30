import * as THREE from './vendor/three.module.js';
import {prepareRussiaJerseyUV} from './russia-jersey-uv.js';

// Both national kits share the same skinned garment. These attributes describe
// cloth panels in bind space, independently of the pose and cloth clearance.
export function prepareCanadaJerseyUV(mesh){prepareRussiaJerseyUV(mesh);}
export const CANADA_KIT_COLORS=Object.freeze({white:'#f4f3ee',red:'#c3162c',black:'#151c25'});
const sourceURL=new URL('./assets/canada-kit/hockey-canada.svg',import.meta.url).href;
const homeURL=new URL('./assets/canada-kit/hockey-canada-home.svg',import.meta.url).href;
const images={},waiting=new Set(),cache=new Map(),crestCache=new Map();let pending,fontReady=false,assetsReady=false;
async function loadNumberFont(){if(typeof FontFace==='undefined'){fontReady=true;return;}const f=new FontFace('Canada Graduate',`url(${new URL('./assets/canada-kit/Graduate-Regular.ttf',import.meta.url).href})`);await f.load();document.fonts.add(f);fontReady=true;}
export function preloadCanadaUniform(){
  if(!pending)pending=Promise.all([loadNumberFont(),...Object.entries({away:sourceURL,home:homeURL,mapleRed:new URL('./assets/canada-kit/maple-mask-red.svg',import.meta.url).href,mapleSilver:new URL('./assets/canada-kit/maple-mask-silver.svg',import.meta.url).href}).map(([kit,url])=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{images[kit]=image;resolve(image);};image.onerror=()=>reject(new Error('Canada crest failed to load: '+url));image.src=url;}))]).then(()=>{assetsReady=true;for(const draw of waiting)draw();waiting.clear();return images;}).catch(error=>{pending=null;throw error;});
  return pending;
}
function afterLoad(draw){if(assetsReady&&fontReady)draw();else{waiting.add(draw);preloadCanadaUniform().catch(error=>console.warn(error.message));}}
function texture(size,draw=()=>{}){const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;draw(canvas.getContext('2d'),size);t.needsUpdate=true;return t;}
function fit(ctx,image,x,y,w,h){const k=Math.min(w/image.width,h/image.height),iw=image.width*k,ih=image.height*k;ctx.drawImage(image,x+(w-iw)*.5,y+(h-ih)*.5,iw,ih);}
function text(ctx,label,x,y,height,width,color){ctx.font=`900 ${height}px "Roboto Condensed", "Arial Narrow", Arial, sans-serif`;ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x,y,width);}
function outlinedText(ctx,label,x,y,height,width,fill,outline){ctx.font=`400 ${height}px "Canada Graduate", Impact, "Arial Black", sans-serif`;ctx.lineJoin='miter';ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#111315';ctx.lineWidth=height*.045;ctx.strokeText(label,x,y,width);ctx.strokeStyle=outline;ctx.lineWidth=height*.030;ctx.strokeText(label,x,y,width);ctx.fillStyle=fill;ctx.fillText(label,x,y,width);}
export function createCanadaCrestTexture(size=512,kit='away'){
  const key=`${size}:${kit}`;if(crestCache.has(key))return crestCache.get(key);
  const t=texture(size);crestCache.set(key,t);afterLoad(()=>{const ctx=t.image.getContext('2d');ctx.clearRect(0,0,size,size);fit(ctx,images[kit]||images.away,size*.015,size*.015,size*.97,size*.97);t.needsUpdate=true;});return t;
}
export function createCanadaMapleTexture(size=512,silver=false){const key=`maple:${silver}:${size}`;if(crestCache.has(key))return crestCache.get(key);const t=texture(size);crestCache.set(key,t);afterLoad(()=>{const ctx=t.image.getContext('2d');ctx.clearRect(0,0,size,size);fit(ctx,images[silver?'mapleSilver':'mapleRed'],0,0,size,size);t.needsUpdate=true;});return t;}
function decals(player){
  const kit='away',home=kit==='home',number=String(player.number??''),name=String(player.lastName||player.name||'').toUpperCase(),key=`${kit}:${number}:${name}:${player.captainLetter||''}`;
  if(cache.has(key))return cache.get(key);
  const ink=home?CANADA_KIT_COLORS.white:CANADA_KIT_COLORS.black;
  const front=createCanadaCrestTexture(1024,kit),crest=createCanadaCrestTexture(512,'home');
  const back=texture(1024),sleeve=texture(512),captain=texture(256);
  afterLoad(()=>{let ctx=back.image.getContext('2d'),n=1024;ctx.clearRect(0,0,n,n);text(ctx,name,n*.5,n*.105,n*.087,n*.94,ink);outlinedText(ctx,number,n*.5,n*.578,n*.755,n*.91,home?CANADA_KIT_COLORS.red:CANADA_KIT_COLORS.white,home?CANADA_KIT_COLORS.white:CANADA_KIT_COLORS.red);back.needsUpdate=true;
    ctx=sleeve.image.getContext('2d');n=512;ctx.clearRect(0,0,n,n);outlinedText(ctx,number,n*.5,n*.51,n*.72,n*.90,home?CANADA_KIT_COLORS.red:CANADA_KIT_COLORS.white,home?CANADA_KIT_COLORS.white:CANADA_KIT_COLORS.red);sleeve.needsUpdate=true;
    ctx=captain.image.getContext('2d');n=256;ctx.clearRect(0,0,n,n);const s=player.captainLetter||player.letter||(player.captain?'C':'');if(s==='C'||s==='A')outlinedText(ctx,s,n*.5,n*.5,n*.72,n*.8,ink,home?'#111315':'#bc1b25');captain.needsUpdate=true;
  });
  const result={front,back,sleeve,crest,captain};cache.set(key,result);return result;
}
function linear(hex){const c=new THREE.Color(hex);return`vec3(${c.r.toFixed(6)},${c.g.toFixed(6)},${c.b.toFixed(6)})`;}
const WHITE=linear(CANADA_KIT_COLORS.white),RED=linear(CANADA_KIT_COLORS.red),BLACK=linear(CANADA_KIT_COLORS.black);

export function decorateCanadaJersey(material,player){
  const home=false,maps=decals(player);material.color.set(home?CANADA_KIT_COLORS.red:CANADA_KIT_COLORS.white);material.roughness=.94;material.metalness=0;
  material.userData.canadaKit={revision:'ice-rival-2026-v1',kit:home?'home':'away',source:'Hockey Canada vector mark; supplied kit reference',number:player.number,lastName:player.lastName};
  material.userData.matchKitPlayer={...player,kit:'away'};
  material.onBeforeCompile=shader=>{
    for(const[key,value]of Object.entries(maps))shader.uniforms[`canada_${key}`]={value};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec3 hockeyPatternPosition;
      attribute vec4 russiaTorsoUV,russiaArmUV,russiaRegions,russiaPanels;
      varying vec3 vCanadaRest;
      varying vec4 vCanadaTorso,vCanadaArm,vCanadaRegions,vCanadaPanels;
    `).replace('#include <begin_vertex>',`#include <begin_vertex>
      vCanadaRest=hockeyPatternPosition;vCanadaTorso=russiaTorsoUV;vCanadaArm=russiaArmUV;vCanadaRegions=russiaRegions;vCanadaPanels=russiaPanels;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vCanadaRest;
      varying vec4 vCanadaTorso,vCanadaArm,vCanadaRegions,vCanadaPanels;
      uniform sampler2D canada_front,canada_back,canada_sleeve,canada_crest,canada_captain;
      vec3 canadaDecal(vec3 base,sampler2D image,vec2 uv){if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){vec4 p=texture2D(image,uv);return mix(base,p.rgb,p.a);}return base;}
      float canadaBand(float p,float lo,float hi){float aa=max(fwidth(p)*.7,.00035);return smoothstep(lo-aa,lo+aa,p)*(1.-smoothstep(hi-aa,hi+aa,p));}
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 cp=vCanadaRest;float arm=vCanadaRegions.z,s=vCanadaPanels.y,h=vCanadaPanels.x;
      vec3 canadaWhite=${WHITE},canadaRed=${RED},canadaBlack=${BLACK};
      diffuseColor.rgb=${home?RED:WHITE};
      // Black raglan yoke wraps both shoulders and the entire upper back.
      float yokeAA=max(fwidth(vCanadaPanels.z)*.7,.00035);
      diffuseColor.rgb=mix(diffuseColor.rgb,canadaBlack,smoothstep(-yokeAA,yokeAA,vCanadaPanels.z));
      diffuseColor.rgb=mix(diffuseColor.rgb,canadaRed,canadaBand(vCanadaPanels.z,-.0015,.0010));
      // Sewn hem bands, measured from the real boundary rather than global Y.
      if(arm<.35){
        float side=smoothstep(.175,.225,abs(cp.x))*smoothstep(.83,.94,cp.y)*(1.-smoothstep(1.25,1.31,cp.y));
        diffuseColor.rgb=mix(diffuseColor.rgb,${home?BLACK:RED},side*.72);
        diffuseColor.rgb=mix(diffuseColor.rgb,canadaBlack,canadaBand(h,.014,.030));
        diffuseColor.rgb=mix(diffuseColor.rgb,${home?WHITE:RED},canadaBand(h,.035,.061));
        diffuseColor.rgb=mix(diffuseColor.rgb,canadaBlack,canadaBand(h,.064,.077));
      }
      // Two upper-arm bands follow the bent sleeve's anatomical centreline.
      if(arm>.45){
        diffuseColor.rgb=mix(diffuseColor.rgb,${home?WHITE:RED},canadaBand(s,.225,.273));
        diffuseColor.rgb=mix(diffuseColor.rgb,canadaBlack,canadaBand(s,.279,.293));
        diffuseColor.rgb=mix(diffuseColor.rgb,${home?WHITE:RED},canadaBand(s,.299,.318));
        diffuseColor.rgb=mix(diffuseColor.rgb,canadaBlack,smoothstep(.471,.473,s));
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,canadaBlack,vCanadaRegions.w);
      if(vCanadaRegions.x>.55){
        // 270 mm crest with its intact silhouette and CANADA wordmark.
        diffuseColor.rgb=canadaDecal(diffuseColor.rgb,canada_front,(vCanadaTorso.xy-.5)*1.074+.5);
        diffuseColor.rgb=canadaDecal(diffuseColor.rgb,canada_captain,vec2((cp.x-.088)/.057,(cp.y-1.240)/.070));
      }
      if(vCanadaRegions.y>.55)diffuseColor.rgb=canadaDecal(diffuseColor.rgb,canada_back,vCanadaTorso.zw);
      if(arm>.55&&vCanadaPanels.w>.4){
        diffuseColor.rgb=canadaDecal(diffuseColor.rgb,canada_sleeve,vec2((vCanadaArm.x-.5)*1.06+.5,vCanadaArm.y-.69767442));
        diffuseColor.rgb=canadaDecal(diffuseColor.rgb,canada_crest,vCanadaArm.zw);
      }
      float knit=.990+.010*sin(cp.x*1700.)*sin(cp.y*1700.);diffuseColor.rgb*=knit;
    `);
  };
  // Identity is carried by per-material decal uniforms, not shader source.
  material.customProgramCacheKey=()=>`canada-ice-rival-2026-v1-${home?'home':'away'}`;material.needsUpdate=true;return maps;
}
export function createCanadaJerseyDecals(player){return decals(player);}
