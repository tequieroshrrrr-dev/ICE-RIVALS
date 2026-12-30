import * as T from './vendor/three.module.js';
import {runner33} from './ice-detail33.js';
let grain,occlusion;
export function scratches(ctx,N){
 let state=3488;const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 ctx.save();ctx.scale(N/1024,N/1024);
 for(let i=0;i<2000;i++){
  const x=rand()*1024,y=rand()*1024,a=rand()*6.28,d=(.16+rand()**2)*95;
  ctx.lineWidth=.25+rand()*.69;
  ctx.strokeStyle=i%3?'rgba(75,115,148,.21)':'rgba(255,255,255,.67)';
  const dx=d*Math.cos(a),dy=d*Math.sin(a);
  for(let offX of (x<110?[0,1024]:x>914?[0,-1024]:[0]))for(let offY of (y<110?[0,1024]:y>914?[0,-1024]:[0])){
   const X=x+offX,Y=y+offY;
   ctx.beginPath();ctx.moveTo(X,Y);ctx.quadraticCurveTo(X+dx/2+dy*.066,Y+dy/2-dx*.066,X+dx,Y+dy);ctx.stroke();
  }
 }
 ctx.restore();
}
export function cloth34(a){
 if(a.cloth34)return;
 a.cloth34=true;
 const style={value:1};
 const mat=a.mesh.material,old=mat.onBeforeCompile;
 mat.customProgramCacheKey=()=> 'match:equipment37';
 mat.needsUpdate=true;
 mat.onBeforeCompile=shader=>{
  old(shader);
  shader.uniforms.irLook=style;
  shader.vertexShader='varying float irPart;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n irPart=skinIndex.x;');
  shader.fragmentShader='varying float irPart; uniform float irLook;\n'+shader.fragmentShader
   // Authored outward normals survive reversed winding on double-sided panels.
   .replace('#include <normal_fragment_begin>',`
   #include <normal_fragment_begin>
   #ifdef DOUBLE_SIDED
     if(irPart>=1. && irPart<=7.){normal*=faceDirection;normal.z=abs(normal.z);}
   #endif
   `)
   .replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   if(irLook>.5){
     float cloth=float(irPart==2. || (irPart>=4. && irPart<=7.));
     float tape=float(irPart==18.);
     float shell=float(irPart==10. || irPart==15. || irPart==16.);
     float pad=float(irPart==8. || irPart==9.);
     vec2 thread=irSurface*vec2(740.,915.);
     float weight=1.-smoothstep(.66,2.7,max(fwidth(thread.x),fwidth(thread.y)));
     float weave=sin(thread.x)*sin(thread.y+sin(thread.x));
     diffuseColor.rgb*=1.+cloth*(.076*weave*weight+.016*irDetail.x)+.05*pad*(grit-.5);
     roughnessFactor=.76+cloth*.09+.06*tape-.155*shell-.086*pad-.106*irDetail.w+cloth*.03*weave*weight;
   }`);
 };
}
function maps(){

 if(grain)return;
 const t=document.createElement('canvas');t.width=t.height=1024;
 const ctx=t.getContext('2d');ctx.fillStyle='#ccc';ctx.fillRect(0,0,1024,1024);scratches(ctx,1024);
 grain=new T.CanvasTexture(t);grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(10,26/6);grain.anisotropy=4;
 const shadow=document.createElement('canvas');shadow.width=shadow.height=96;
 const c=shadow.getContext('2d'),g=c.createRadialGradient(48,48,0,48,48,48);
 g.addColorStop(0,'rgba(9,24,44,1)');g.addColorStop(.36,'rgba(9,24,44,.68)');g.addColorStop(.75,'rgba(9,24,44,.105)');g.addColorStop(1,'rgba(9,24,44,0)');c.fillStyle=g;c.fillRect(0,0,96,96);
 occlusion=new T.CanvasTexture(shadow);
}
export const look34={exposure:1.02,key:2.52,ambient:1.53,fill:.94,rim:1.34,tint:0xfff4e7,ice:0xc1d4e4,glow:.052,fog:.006};
export function arena34(r){
 maps();
 const {scene}=r,ice=r.materials.ice,old=ice.onBeforeCompile;
 ice.roughness=.395;ice.bumpMap=grain;ice.bumpScale=.0035;
 // Bright ice bounces light back under the brow and onto the inclined
 // chest. The existing fill doubles as the soft light on the camera side.
 r.ambientLight.color.setHex(0xe1efff);
 r.ambientLight.groundColor.setHex(0xa6bbc9);
 r.fillLight.color.setHex(0xf4f8ff);
 r.keyLight.shadow.normalBias=.018;
 r.setLook('broadcast');
  ice.customProgramCacheKey=()=> 'match:ice53';
  ice.onBeforeCompile=shader=>{
   old(shader);shader.uniforms.iceReflectionStrength.value=0;
   shader.uniforms.r53ReflectionTexel={value:new T.Vector2()};
   shader.fragmentShader='uniform vec2 r53ReflectionTexel;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec2 metre=(vMapUv-.5)*vec2(60.,26.);
    float lines=texture2D(bumpMap,vBumpMapUv).g-.8;
    float spill=.026*cos(metre.x*1.14)*cos(metre.y*.87)-.11*smoothstep(8.,14.,abs(metre.y));
    float scoredIce=0.;
    diffuseColor.rgb*=1.+spill+lines*1.84;
   `)
   // Consume the same wear sample used by the original dynamic track pass.
   .replace('vec4 wear=texture2D(iceTracks,vMapUv);',`
     vec4 wear=texture2D(iceTracks,vMapUv);
     scoredIce=wear.a*iceTracksStrength;
     diffuseColor.rgb*=1.+(wear.r-.5)*.36*scoredIce;
   `)
   .replace('#include <roughnessmap_fragment>',`
     #include <roughnessmap_fragment>
     roughnessFactor=clamp(roughnessFactor+.24*scoredIce+.48*abs(lines),.32,.87);
   `)
   // Mix reflection and diffuse lighting in linear space before ACES.
   .replace('#include <tonemapping_fragment>', 'if(iceReflectionStrength>0.){')
   .replace('vec2 texel=vec2(.0013,.0023);','vec2 texel=r53ReflectionTexel*(1.+scoredIce*1.8);')
   .replace('iceReflectionStrength*fresnelIce','iceReflectionStrength*fresnelIce*(1.08-.57*scoredIce)')
   .replace('#include <colorspace_fragment>',`
     }
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   `);
  };

 // One draw for the light strips. Leave the shadow camera wide enough
 // for both goal mouths, even during the close-up replay.
 const leds=new T.InstancedMesh(r.geo.box,new T.MeshBasicMaterial({color:0xd9efff,toneMapped:false}),46);
 const matrix=new T.Matrix4();let count=0;
 const bar=(x,y,z,w,h,d)=>leds.setMatrixAt(count++,matrix.makeScale(w,h,d).setPosition(x,y,z));
 for(let side of [-1,1]){
  for(let j=-5;j<=5;j++){
   bar(j*7,10.05,side*30,5.67,.24,.31);
   bar(side*43,9.5,j*3,.26,.23,2.52);
  }
  bar(0,4.52,side*21.89,72,.052,.09);
 }
 scene.add(leds);
 // Soft contacts also run on the low preset without a reflection pass.
 const ground=new T.PlaneGeometry(1,1);ground.rotateX(-Math.PI/2);
 const clouds=new T.InstancedMesh(ground,new T.MeshBasicMaterial({map:occlusion,transparent:true,opacity:.32,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),80);
 clouds.name='Skate contacts';
 clouds.count=0;clouds.frustumCulled=false;clouds.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(clouds);
 const size=new T.Vector3(),blade=new T.Vector3(),dir=new T.Vector3();
 function contact(x,z,w,d,a){
  if(clouds.count>=80)return;
  clouds.setMatrixAt(clouds.count++,matrix.makeRotationY(a).scale(size.set(w,1,d)).setPosition(x,.002,z));
 }
 return ()=>{
  // Follow the horizontal view direction only. A change to the overhead
  // view must not blow out the ice by aiming a second key straight down.
  const {x,z}=dir.subVectors(r.camera.position,r.cameraTarget);
  const distance=Math.hypot(x,z);
  if(distance>.01)r.fillLight.position.set((x+.58*z)/distance*24,2.1,(z-.58*x)/distance*24);
  r.iceShader?.uniforms.r53ReflectionTexel?.value.set(1.65/r.reflectionTarget.width,1.65/r.reflectionTarget.height);
  clouds.count=0;
  if(r.irActors)for(const a of r.irActors.values()){
   if(!a?.mesh.visible)continue;
   const o=a.mesh,pos=o.position;
   contact(pos.x,pos.z,1.38,1.08,0);
   if(a.profile.stick_profile.goal)continue;
   for(const j of [15,16]){
    const f=runner33(a,j),k=1-T.MathUtils.clamp((f.y-.006)/.14,0,1);
    if(k===0)continue;
    dir.set(0,0,1).transformDirection(a.bones[j].matrix).multiply(o.scale).applyQuaternion(o.quaternion);
    const yaw=Math.atan2(dir.x,dir.z);
    contact(f.x,f.z,.29*k,.59*k,yaw);
    const edge=T.MathUtils.clamp(1-(f.y-.006)/.035,0,1);
    if(edge>0)contact(f.x,f.z,.075*edge,.39*edge,yaw);
   }
   const side=a.profile.hand==='L'?1:-1;
   blade.set(.982*side,-.074,.588).applyMatrix4(a.bones[18].matrix).multiply(o.scale).applyQuaternion(o.quaternion).add(pos);
   if(blade.y<.12)contact(blade.x,blade.z,.33,.173,o.rotation.y);
  }
  clouds.visible=clouds.count>0;
  if(clouds.visible)clouds.instanceMatrix.needsUpdate=true;
 };
}
