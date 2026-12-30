import * as THREE from './vendor/three.module.js';

// Gameplay counterpart of renderer._fitLowerEquipment. Editor geometry keeps
// the CPU path. All inputs are local authored metres, never world positions.
const groups=new WeakMap();
const declarations=/* glsl */`
uniform float iceLegShin, iceLegLength, iceLegFitted, iceLegCuffX, iceLegCuffZ;
uniform vec4 iceLegBend;

vec3 iceLegUnit(vec3 p) { return p*inversesqrt(max(dot(p,p),1.0e-30)); }

vec3 iceLegRotate(vec3 p, vec4 q) {
  vec3 t=2.0*cross(q.xyz,p);
  return p+q.w*t+cross(q.xyz,t);
}
vec4 iceLegPartialBend(float t) {
  vec4 b=iceLegBend;
  if(b.w<0.0)b=-b;
  float cosine=clamp(b.w,-1.0,1.0);
  // Derive sine from xyz: w rounds to 1.0 in float32 for tiny knee bends,
  // while xyz still contains their rotation. 1-w*w would erase that bend.
  float sine=length(b.xyz);
  // The normalized blend also avoids division by a tiny angle in float32.
  if(sine<0.00001)return normalize(mix(vec4(0.0,0.0,0.0,1.0),b,t));
  float angle=atan(sine,cosine);
  return vec4(b.xyz*(sin(t*angle)/sine),
    (sin((1.0-t)*angle)+b.w*sin(t*angle))/sine);
}
vec3 iceLegPosition(vec3 original) {
  vec3 p=original;
  if(iceLegShin>0.5) {
    if(iceLegFitted>0.5) {
      float t=clamp((p.y+0.20)/0.25,0.0,1.0);
      float weight=1.0-t*t*(3.0-2.0*t);
      p.x*=1.0-0.43*weight;p.z*=1.0-0.47*weight;p.y-=0.10*weight;
    }
    p.y*=iceLegLength;
    float t=clamp((original.y-0.32)/0.35,0.0,1.0);
    vec4 q=iceLegPartialBend(t*t*(3.0-2.0*t));
    vec3 pivot=vec3(0.0,iceLegLength*0.5,0.0);
    return iceLegRotate(p-pivot,q)+pivot;
  }
  if(original.y>0.05) {
    float t=(original.y-0.05)/0.082;
    p.x+=iceLegCuffX*t*t;p.z+=iceLegCuffZ*t*t;
  }
  return p;
}
vec3 iceLegNormal(vec3 n, vec3 original) {
  if(iceLegShin>0.5) {
    if(iceLegFitted>0.5) {
      float t=clamp((original.y+0.20)/0.25,0.0,1.0);
      float weight=1.0-t*t*(3.0-2.0*t);
      float derivative=-6.0*t*(1.0-t)/0.25;
      float nx=n.x/(1.0-0.43*weight),nz=n.z/(1.0-0.47*weight);
      n=iceLegUnit(vec3(nx,(n.y-nx*original.x*(-0.43*derivative)-nz*original.z*(-0.47*derivative))/(1.0-0.10*derivative),nz));
    }
    n.y/=iceLegLength;
    float t=clamp((original.y-0.32)/0.35,0.0,1.0);
    return iceLegUnit(iceLegRotate(n,iceLegPartialBend(t*t*(3.0-2.0*t))));
  }
  if(original.y>0.05) {
    float derivative=2.0*((original.y-0.05)/0.082)/0.082;
    n.y-=(n.x*iceLegCuffX+n.z*iceLegCuffZ)*derivative;
    n=iceLegUnit(n);
  }
  return n;
}
`;

function attach(material,source,uniforms){
  const before=source.onBeforeCompile,key=source.customProgramCacheKey?.call(source)||'';
  material.onBeforeCompile=function(shader,renderer){
    before?.call(this,shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>\n${declarations}`)
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=iceLegNormal(objectNormal,position);')
      .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=iceLegPosition(transformed);');
  };
  material.customProgramCacheKey=()=>`${key}|ice-rival-gpu-leg-fit-v1`;
  material.needsUpdate=true;return material;
}

function install(mesh,previous){
  const uniforms={iceLegShin:{value:1},iceLegLength:{value:1},iceLegFitted:{value:0},iceLegCuffX:{value:0},iceLegCuffZ:{value:0},iceLegBend:{value:new THREE.Vector4(0,0,0,1)}};
  const source=mesh.material;
  mesh.material=Array.isArray(source)?source.map(m=>attach(m.clone(),m,uniforms)):attach(source.clone(),source,uniforms);
  // A game can switch to GPU fitting after its first CPU frame. Restore the
  // captured authored arrays once, rather than applying the fit twice.
  const rest=mesh.userData.legFitRest;
  if(rest){
    const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
    p.array.set(rest.position);p.needsUpdate=true;
    if(n&&rest.normal){n.array.set(rest.normal);n.needsUpdate=true;}
  }
  // Stock depth/distance passes otherwise see the undeformed authored leg.
  const originalDepth=(previous&&mesh.customDepthMaterial===previous.depth?previous.originalDepth:mesh.customDepthMaterial)||new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  const originalDistance=(previous&&mesh.customDistanceMaterial===previous.distance?previous.originalDistance:mesh.customDistanceMaterial)||new THREE.MeshDistanceMaterial();
  mesh.customDepthMaterial=attach(originalDepth.clone(),originalDepth,uniforms);
  mesh.customDistanceMaterial=attach(originalDistance.clone(),originalDistance,uniforms);
  mesh.frustumCulled=false;
  return {mesh,uniforms,material:mesh.material,originalDepth,originalDistance,depth:mesh.customDepthMaterial,distance:mesh.customDistanceMaterial};
}

/** Returns false for unsupported/skinned groups so the caller can use CPU fit. */
export function updateGpuLegFit(group,{isShin,length=1,bend,cuffX=0,cuffZ=0,fittedAsset=false}={}){
  if(!group)return false;
  let state=groups.get(group);
  if(!state){
    const meshes=[];let unsupported=false;
    group.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
      if(mesh.isSkinnedMesh||mesh.isInstancedMesh||!mesh.geometry?.attributes.position||materials.some(m=>!m?.isMaterial||m.isShaderMaterial))unsupported=true;
      meshes.push(mesh);
    });
    if(unsupported||!meshes.length)return false;
    state=meshes.map(mesh=>install(mesh));groups.set(group,state);
  }
  for(let i=0;i<state.length;i++){
    let entry=state[i];
    if(entry.material!==entry.mesh.material)entry=state[i]=install(entry.mesh,entry);
    const u=entry.uniforms;
    u.iceLegShin.value=isShin?1:0;u.iceLegLength.value=length;u.iceLegFitted.value=fittedAsset?1:0;
    u.iceLegCuffX.value=cuffX;u.iceLegCuffZ.value=cuffZ;
    if(bend)u.iceLegBend.value.set(bend.x,bend.y,bend.z,bend.w);else u.iceLegBend.value.set(0,0,0,1);
  }
  return true;
}
