import * as THREE from './vendor/three.module.js';
import {createCanadaCrestTexture,createCanadaMapleTexture} from './canada-uniform.js';

// Decoration only. The calibrated pad sockets, mask lip/cage, hand anchors,
// collider dimensions and all existing vertex positions remain unchanged.
const color=hex=>{const c=new THREE.Color(hex);return`vec3(${c.r.toFixed(6)},${c.g.toFixed(6)},${c.b.toFixed(6)})`;};
const WHITE=color('#ecebe4'),RED=color('#b81828'),BLACK=color('#14171b');
function decorate(material,kind,crest,side=1){
  const previous=material.onBeforeCompile;
  material.onBeforeCompile=shader=>{
    previous?.(shader);shader.uniforms.canadaGearCrest={value:crest};shader.uniforms.canadaMaskRed={value:createCanadaMapleTexture(1024)};shader.uniforms.canadaMaskSilver={value:createCanadaMapleTexture(512,true)};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vCanadaGearPosition,vCanadaGearNormal;\nvarying vec2 vCanadaGearUV;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvCanadaGearPosition=position;vCanadaGearNormal=normal;vCanadaGearUV=uv;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCanadaGearPosition,vCanadaGearNormal;\nvarying vec2 vCanadaGearUV;\nuniform sampler2D canadaGearCrest,canadaMaskRed,canadaMaskSilver;\nfloat canadaPaintBand(float p,float halfWidth){float aa=max(fwidth(p)*.65,.00020);return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(p));}');
    const body=kind==='pad'?`
      if(vCanadaGearNormal.z>.48&&abs(p.x)<.126){
        float x=p.x*${side.toFixed(1)},diagonal=x+.26*p.y;
        if(p.y<.20&&p.y>-.34&&diagonal<-.026&&diagonal>-.093)diffuseColor.rgb=red;
        if(p.y<.20&&p.y>-.34&&diagonal<-.099)diffuseColor.rgb=black;
        if(p.y>.14&&x<-.085)diffuseColor.rgb=red;
        if(p.y<-.22&&x>.062)diffuseColor.rgb=red;
      }`:
      kind==='blocker'?`
      if(vCanadaGearNormal.z>.45&&p.z>.095){
        if(p.x+.50*p.y<-.010)diffuseColor.rgb=red;
        if(p.x+.50*p.y<-.060)diffuseColor.rgb=black;
        stampUV=vec2((p.x+.046)/.093,(p.y-.049)/.114);
      }`:
      kind==='mask'?`
      // White composite with red leaves and sharp black / silver artwork.
      // Artwork uses the original shell UV, so later physical refits preserve it.
      diffuseColor.rgb=white;stampKind=1;
      float shellAngle=abs(vCanadaGearUV.x*4.48-2.24);
      float artY=vCanadaGearUV.y*.36-.190;
      vec3 silver=vec3(.46,.49,.54);
      float slash=artY+.085*shellAngle;
      if(shellAngle>.42){
        diffuseColor.rgb=mix(diffuseColor.rgb,black,canadaPaintBand(slash+.018,.014));
        diffuseColor.rgb=mix(diffuseColor.rgb,silver,canadaPaintBand(slash-.009,.008));
        diffuseColor.rgb=mix(diffuseColor.rgb,red,canadaPaintBand(slash-.035,.013));
        if(artY>.055)diffuseColor.rgb=mix(diffuseColor.rgb,black,canadaPaintBand(artY-.085*shellAngle-.008,.014));
        if(artY>.075)diffuseColor.rgb=mix(diffuseColor.rgb,red,canadaPaintBand(artY-.085*shellAngle+.026,.010));
      }
      if(artY>.120&&shellAngle<.17)diffuseColor.rgb=red;
      if(shellAngle>.75&&artY>-.100&&artY<.090)stampUV=vec2((shellAngle-.77)/1.31,(artY+.088)/.165);
      // Forehead and chin have their own small leaf, with no hockey-player mark.
      if(shellAngle<.74&&artY>.073)stampUV=vec2((vCanadaGearUV.x-.375)/.250,(vCanadaGearUV.y-.748)/.249);
      // The compressed shell's side lobes reach Z=117.9 mm. A Z>120 mm
      // gate clipped those lobes despite the entire leaf lying on solid shell.
      // Its original UV field spans Y=-184.6..-105.4 mm, centred on the guard.
      if(shellAngle<.74&&artY<-.098&&artY>-.188)stampUV=vec2((vCanadaGearUV.x-.372)/.256,(vCanadaGearUV.y-.015)/.220);
      if(p.z<-.095){
        if(abs(p.x)<.018)diffuseColor.rgb=red;
        stampUV=vec2((p.x+.039)/.078,(p.y+.015)/.092);stampKind=2;
      }
      `:
      kind==='catcher'?`
      if(vCanadaGearNormal.z<-.3){
        float diagonal=p.x+.6*p.y;
        if(diagonal>.045&&diagonal<.060)diffuseColor.rgb=black;
        stampUV=vec2((p.x+.046)/.090,(p.y+.046)/.105);
      }
      `:
      kind==='shorts'?`
      if(p.z>.070)stampUV=vec2((abs(p.x)-.095)/.052,(p.y-.630)/.061);
      `:'';
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=vCanadaGearPosition;vec3 red=${RED},black=${BLACK},white=${WHITE};vec2 stampUV=vec2(-2.);int stampKind=0;
      ${body}
      if(stampUV.x>0.&&stampUV.x<1.&&stampUV.y>0.&&stampUV.y<1.){vec4 ink=stampKind==1?texture2D(canadaMaskRed,stampUV):(stampKind==2?texture2D(canadaMaskSilver,stampUV):texture2D(canadaGearCrest,stampUV));diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb,ink.a);}
    `);
  };
  material.customProgramCacheKey=()=>`canada-gear-reference-v3-${kind}-${side}`;material.needsUpdate=true;
}
function apply(group,predicate,kind,crest,side=1){
  const copies=new Map();group?.traverse(o=>{if(!o.isMesh)return;const array=Array.isArray(o.material),materials=array?o.material:[o.material];
    const result=materials.map(source=>{if(!predicate(source,o))return source;if(!copies.has(source)){const m=source.clone();decorate(m,kind,crest,side);copies.set(source,m);}return copies.get(source);});o.material=array?result:result[0];
  });
}
export function decorateCanadaGoalieGear(gear,crest=createCanadaCrestTexture(512,'home')){
  const light=m=>m.color?.r>.5&&m.color?.g>.5&&m.color?.b>.5;
  for(const side of ['L','R'])apply(gear.pads?.[side],light,'pad',crest,side==='L'?1:-1);
  apply(gear.blocker?.getObjectByName('blocker-board'),light,'blocker',crest);
  apply(gear.helmet,m=>m.isMeshPhysicalMaterial,'mask',crest);
  // Latest mask reference: polished steel rods, not white powder coating.
  gear.helmet?.getObjectByName('face-cage')?.traverse(o=>{if(o.isMesh&&o.material?.metalness>.85){o.material=o.material.clone();o.material.color.set('#c9cdd1');o.material.metalness=.94;o.material.roughness=.20;}});
  apply(gear.catcher,m=>m.name==='ivory-grained-leather','catcher',crest);
  if(gear.helmet)gear.helmet.userData.canadaPaint='white-maple-long-chin-reference-v3';
}
export function decorateCanadaShorts(material,crest=createCanadaCrestTexture(512,'home')){material.color.set('#17191c');decorate(material,'shorts',crest);}
