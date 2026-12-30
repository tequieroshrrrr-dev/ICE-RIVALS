import * as T from './vendor/three.module.js';

// One shared RGBA atlas for every player. No texture or draw call per follicle.
export const HAIR_ATLAS_URL=new URL('./assets/hair-fibres/strand-atlas-v1.webp',import.meta.url).href;
let atlas,ready;const cardMaterials=new Set();
export function preloadHairFibreAtlas(){
 if(ready)return ready;
 if(typeof document==='undefined')return Promise.resolve(null);
 ready=new Promise(resolve=>{
  atlas=new T.TextureLoader().load(HAIR_ATLAS_URL,texture=>resolve(texture),undefined,error=>{
   console.warn('Hair atlas unavailable; fine geometry remains active.',error?.message||'texture load failed');
   for(const material of cardMaterials)material.visible=false;
   atlas=null;resolve(null);
  });
  atlas.name='hair-fibre-atlas-v1';atlas.colorSpace=T.SRGBColorSpace;
  atlas.wrapS=atlas.wrapT=T.ClampToEdgeWrapping;atlas.minFilter=T.LinearMipmapLinearFilter;
  atlas.magFilter=T.LinearFilter;atlas.anisotropy=8;atlas.generateMipmaps=true;
 });
 return ready;
}

export function createHairFibreMaterial({color='#ffffff',kind='scalp',alpha=true}={}){
 // Keep unit tests independent of DOM; browser startup explicitly awaits atlas.
 const loaded=preloadHairFibreAtlas();loaded.catch(()=>{});
 const material=new T.MeshPhysicalMaterial({
  name:`hair-fibre-${kind}-${alpha?'card':'strand'}-v1`,color,vertexColors:true,
  map:alpha?atlas||null:null,alphaTest:alpha?.28:0,alphaToCoverage:alpha,
  transparent:false,depthWrite:true,side:T.DoubleSide,metalness:0,
  roughness:kind==='stubble'?.72:kind==='scalp'?.48:.58,
  ior:1.55,specularIntensity:.42,anisotropy:alpha?.65:0,
  anisotropyRotation:Math.PI/2,sheen:.08,sheenColor:new T.Color('#b9a58b'),sheenRoughness:.65
 });
 if(alpha){
  cardMaterials.add(material);material.addEventListener('dispose',()=>cardMaterials.delete(material));
  loaded.then(texture=>{if(!texture&&typeof document!=='undefined')material.visible=false;});
  material.onBeforeCompile=shader=>{
   // Preserve the artist-created alpha and strand detail while allowing all
   // natural hair colours to use the same texture without a brown colour cast.
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #ifdef USE_MAP
     vec4 hairSample=texture2D(map,vMapUv);
     float fibreLuminance=dot(hairSample.rgb,vec3(.2126,.7152,.0722));
     diffuseColor*=vec4(vec3(.45+fibreLuminance*1.35),hairSample.a);
    #endif
   `);
  };
  material.customProgramCacheKey=()=> 'hair-fibre-card-luminance-v1';
 }
 material.userData.ready=loaded;
 material.userData.atlas=alpha?HAIR_ATLAS_URL:null;
 return material;
}

export function disposeGroom(group){
 group.traverse(o=>{o.geometry?.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m?.dispose();});
 // Atlas is shared and deliberately survives rebuilding an individual groom.
 group.removeFromParent();
}

export function setPlayerGroomDetail(rig,distance,{quality='high'}={}){
 const root=rig?.human?.root;if(!root)return;
 let list=rig.human.groomLOD;
 if(!list?.length){list=[];root.traverse(o=>{
  if(typeof o.userData?.setGroomLOD==='function')list.push(o);
  // SkeletonUtils clones JSON userData, so restore control from named LODs.
  else if(o.isLOD&&/^(scalp-fibres-lod|facial-hair-lod)$/.test(o.name))list.push(o);
 });rig.human.groomLOD=list;}
 const level=distance<1.6?0:distance<4.5?1:2;
 for(const group of list){const selected=quality==='low'&&distance>2?2:level;
  if(group.userData.setGroomLOD)group.userData.setGroomLOD(selected);
  else{group.autoUpdate=false;group._currentLevel=selected;group.levels.forEach((entry,i)=>entry.object.visible=i===selected);}
 }
}
