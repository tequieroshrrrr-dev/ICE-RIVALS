import {varsity} from './jersey-numbers.js';
import * as THREE from './vendor/three.module.js';
import {RUS_HOME} from './match-kits.js';
export {prepareRussiaJerseyUV} from './russia-jersey-uv.js';

// Actual paint/decal textures for the existing skinned jersey. Coordinates use
// its immutable hockeyPatternPosition attribute, so print follows cloth fit.
// The eagle is the CC0 Gambo7 artwork; see assets/russia-kit/PROVENANCE.md.
export const RUSSIA_KIT_COLORS=Object.freeze({white:'#f4f3ee',edge:'#840616',red:RUS_HOME.body,gold:'#d3ac58'});
const assetURL=new URL('./assets/russia-kit/eagle-gold.png',import.meta.url).href;
let eagleImage=null,assetPromise=null;
const listeners=new Set(),crestCache=new Map(),decalCache=new Map();

export function preloadRussiaUniform(url=assetURL){
  if(eagleImage)return Promise.resolve(eagleImage);
  if(!assetPromise)assetPromise=new Promise((resolve,reject)=>{
    const image=new Image();image.onload=()=>{eagleImage=image;for(const draw of listeners)draw();listeners.clear();resolve(image);};
    image.onerror=()=>{assetPromise=null;reject(new Error('Russia eagle texture could not be loaded: '+url));};image.src=url;
  });return assetPromise;
}
function onEagle(draw){if(eagleImage)draw();else{listeners.add(draw);preloadRussiaUniform().catch(error=>console.warn(error.message));}}
function canvasTexture(size,draw){const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;const ctx=canvas.getContext('2d');draw(ctx,size);t.needsUpdate=true;return t;}
function fitImage(ctx,image,x,y,w,h){const scale=Math.min(w/image.width,h/image.height),iw=image.width*scale,ih=image.height*scale;ctx.drawImage(image,x+(w-iw)*.5,y+(h-ih)*.5,iw,ih);}
function finishText(ctx,text,x,y,size,width,{fill=RUSSIA_KIT_COLORS.red,stroke=RUSSIA_KIT_COLORS.edge,line=5,font='Canada Graduate'}={}){ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${font==='Canada Graduate'?400:900} ${size}px "${font}", Arial, sans-serif`;ctx.lineJoin='miter';ctx.strokeStyle=stroke;ctx.lineWidth=line;if(line>0)ctx.strokeText(text,x,y,width);ctx.fillStyle=fill;ctx.fillText(text,x,y,width);}

export function createRussiaCrestTexture(size=512){
  if(crestCache.has(size))return crestCache.get(size);
  const texture=canvasTexture(size,()=>{}),draw=()=>{const ctx=texture.image.getContext('2d');ctx.clearRect(0,0,size,size);fitImage(ctx,eagleImage,size*.035,size*.035,size*.93,size*.93);texture.needsUpdate=true;};
  crestCache.set(size,texture);onEagle(draw);return texture;
}
function decals(player){
  const number=String(player.number??''),name=String(player.lastName||player.name||'').toUpperCase(),key=`home:${number}:${name}:${player.captainLetter||player.letter||player.captain||''}`;
  if(decalCache.has(key))return decalCache.get(key);
  const front=canvasTexture(1024,(ctx,n)=>{finishText(ctx,'РОССИЯ',n*.5,n*.875,n*.116,n*.91,{fill:RUSSIA_KIT_COLORS.white,stroke:'#6d1828',line:1.8,font:'Arial'});});
  const drawFront=()=>{const ctx=front.image.getContext('2d');ctx.clearRect(0,0,1024,810);fitImage(ctx,eagleImage,160,15,704,760);front.needsUpdate=true;};onEagle(drawFront);
  const back=canvasTexture(1024,(ctx,n)=>{
      finishText(ctx,name,n*.5,n*.104,n*.102,n*.94,{fill:RUS_HOME.ink,line:0,font:'Roboto Condensed'});
      if(!varsity(ctx,n,number,RUS_HOME.ink))finishText(ctx,number,n*.5,n*.590,n*.80,number.length===1?n*.445:n*.92,{fill:RUS_HOME.ink,line:0,font:'Roboto Condensed'});
  });
  const sleeve=canvasTexture(512,(ctx,n)=>finishText(ctx,number,n*.5,n*.50,n*.66,n*.91, {fill:RUS_HOME.ink,line:0,font:'Roboto Condensed'}));
  const captain=canvasTexture(256,(ctx,n)=>{const letter=String(player.captainLetter||player.letter||(player.captain?'C':'')).toUpperCase();if(letter==='C'||letter==='A')finishText(ctx,letter,n*.5,n*.5,n*.70,n*.8,{fill:RUSSIA_KIT_COLORS.white,stroke:RUSSIA_KIT_COLORS.edge,line:10});});
  const result={front,back,sleeve,captain,crest:createRussiaCrestTexture(512)};decalCache.set(key,result);return result;
}
function linear(hex){const c=new THREE.Color(hex);return`vec3(${c.r.toFixed(6)},${c.g.toFixed(6)},${c.b.toFixed(6)})`;}
const RED=linear(RUSSIA_KIT_COLORS.red);

export function decorateRussiaJersey(material,player){
  const maps=decals(player);material.color.set(RUSSIA_KIT_COLORS.red);material.roughness=.93;material.metalness=0;
  material.userData.russiaKit={revision:'ice-rival-2026-v1',kit:'home',eagle:'Gambo7 / CC0',number:player.number,lastName:player.lastName};
  material.userData.matchKitPlayer={...player,kit:'home'};
  material.onBeforeCompile=shader=>{
    for(const[key,value]of Object.entries(maps))shader.uniforms[`russia_${key}`]={value};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec3 hockeyPatternPosition;
      attribute vec4 russiaTorsoUV,russiaArmUV,russiaRegions,russiaPanels;
      varying vec3 vRussiaRest;
      varying vec4 vRussiaTorsoUV,vRussiaArmUV,vRussiaRegions,vRussiaPanels;
    `).replace('#include <begin_vertex>',`#include <begin_vertex>
      vRussiaRest=hockeyPatternPosition;vRussiaTorsoUV=russiaTorsoUV;
      vRussiaArmUV=russiaArmUV;vRussiaRegions=russiaRegions;vRussiaPanels=russiaPanels;
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vRussiaRest;
      varying vec4 vRussiaTorsoUV,vRussiaArmUV,vRussiaRegions,vRussiaPanels;
      uniform sampler2D russia_front,russia_back,russia_sleeve,russia_captain,russia_crest;
      vec3 russiaDecal(vec3 base,sampler2D image,vec2 uv){if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){vec4 p=texture2D(image,uv);return mix(base,p.rgb,p.a);}return base;}
      float russiaEdge(float d){float a=max(fwidth(d),.00012);return smoothstep(-a,a,d);}
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,diffuse,.84);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 rp=vRussiaRest;float ax=abs(rp.x),arm=vRussiaRegions.z;
      // Segmented rest-space garment panels, followed by independent decals.
      diffuseColor.rgb=${RED};
      if(vRussiaRegions.x>.55){
        diffuseColor.rgb=russiaDecal(diffuseColor.rgb,russia_front,vRussiaTorsoUV.xy);
        diffuseColor.rgb=russiaDecal(diffuseColor.rgb,russia_captain,vec2((rp.x-.088)/.057,(rp.y-1.240)/.070));
      }
      if(vRussiaRegions.y>.55){
        diffuseColor.rgb=russiaDecal(diffuseColor.rgb,russia_back,vRussiaTorsoUV.zw);
      }
      if(arm>.55&&vRussiaPanels.w>.4){
        diffuseColor.rgb=russiaDecal(diffuseColor.rgb,russia_sleeve,vRussiaArmUV.xy);
        diffuseColor.rgb=russiaDecal(diffuseColor.rgb,russia_crest,vRussiaArmUV.zw);
      }
      // A restrained textile response avoids plastic-flat paint on close shots.
      float weave=.987+.013*sin(rp.x*1700.)*sin(rp.y*1700.);
      diffuseColor.rgb*=weave;
    `);
  };
  material.customProgramCacheKey=()=>'russia-red-only-home';material.needsUpdate=true;return maps;
}

// Optional decal access for the older, atlas-based fallback renderer.
export function createRussiaJerseyDecals(player){return decals(player);}
