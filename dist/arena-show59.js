import * as T from './vendor/three.module.js';
import {openingCamera59} from './arena-cues59.js';

// Presentation-only, tied to the warmup clock. No new shadow maps, lights
// or player clones. A fixed number of lamps avoids recompiling every jersey
// and crowd material when the broadcast cuts to the faceoff.
const rigs=new WeakMap();
const mix=T.MathUtils.lerp,smooth=T.MathUtils.smoothstep;
const white=new T.Color(0xf1f8ff),blue=new T.Color(0x87baff),tint=new T.Color(0xd1e5ff);
const dimIce=new T.Color(0x36537b),accent=new T.Color(0xff4865),frost=new T.Color(0xaed7ff);
const beams=10;

// Each beam is a tapered cross section normal to the eye ray. The second
// pass projects the same fixture's footprint onto the rink surface.
const vertex=`
 attribute vec3 lamp;
 attribute vec3 floorSpot;
 attribute vec4 tintAndPower;
 attribute float radius;
 varying vec2 local;
 varying vec3 worldPoint;
 varying vec4 glow;
 void main(){
  local=position.xy;
  glow=tintAndPower;
  vec3 line=lamp-floorSpot;
  #ifdef ON_ICE
   vec2 along=normalize(line.xz+vec2(0.0001));
   float stretch=clamp(length(line)/max(1.0,line.y),1.0,1.72);
   vec2 offset=along*local.y*stretch+vec2(-along.y,along.x)*local.x;
   worldPoint=floorSpot+vec3(offset.x,0.0,offset.y)*radius;
  #else
   float v=local.y*0.5+0.5;
   vec3 normal=cross(line,cameraPosition-floorSpot);
   float size=length(normal);
   vec3 side=normal/max(size,0.00001);
   worldPoint=mix(floorSpot,lamp,v)+side*mix(radius,0.18,v)*local.x;
   glow.a*=smoothstep(0.0,10.0,size);
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(worldPoint,1.0);
 }`;
const fragment=`
 varying vec2 local;
 varying vec3 worldPoint;
 varying vec4 glow;
 void main(){
  #ifdef ON_ICE
   // Soft field stop and penumbra. The rounded boards bound the projection.
   vec2 corner=max(abs(worldPoint.xz)-vec2(25.0,8.0),vec2(0.0));
   float edge=1.0-smoothstep(4.82,4.99,length(corner));
   float r=length(local);
   float disc=0.48*(1.0-smoothstep(0.48,0.69,r))+0.52*exp(-3.4*r*r);
   float power=edge*disc*(1.0-smoothstep(.79,1.0,r));
  #else
   float v=local.y*.5+.5;
   float x=abs(local.x);
   float haze=exp(-3.8*x*x)*(1.0-smoothstep(.66,1.0,x));
   float scattering=mix(.18,.36,v*v)*smoothstep(0.0,.10,v);
   float power=scattering*haze+.48*exp(-128.0*(1.0-v))*haze;
   power*=smoothstep(1.3,4.5,distance(cameraPosition,worldPoint));
  #endif
  gl_FragColor=vec4(glow.rgb,glow.a*power);
  #include <colorspace_fragment>
 }`;
function fixtures(scene){
 const root=new T.Group(),g=new T.InstancedBufferGeometry();
 root.name='IR / opening light rig';
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
 g.setIndex([0,1,2,0,2,3]);g.instanceCount=beams;
 for(const [name,size] of Object.entries({lamp:3,floorSpot:3,tintAndPower:4,radius:1})){
  g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(size*beams),size).setUsage(T.DynamicDrawUsage));
 }
 for(const ice of [true,false]){
  const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,
   name:ice?'Opening / ice pools':'Opening / overhead beams',defines:ice?{ON_ICE:1}:{},
   transparent:true,depthWrite:false,depthTest:true,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,
   polygonOffset:ice,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  material.forceSinglePass=true;
  const part=new T.Mesh(g,material);part.name=material.name;part.frustumCulled=false;
  part.renderOrder=ice?-2:1;root.add(part);
 }
 scene.add(root);
 const {lamp,floorSpot,tintAndPower,radius}=g.attributes;
 function aim(i,x,y,z,a,b,r,color,power){
  lamp.setXYZ(i,x,y,z);floorSpot.setXYZ(i,a,.001,b);
  tintAndPower.setXYZW(i,color.r,color.g,color.b,power);radius.setX(i,r);
 }
 return {root,aim,submit(low){
  g.instanceCount=low?6:beams;
  for(const a of [lamp,floorSpot,tintAndPower,radius])a.needsUpdate=true;
 },dispose(){
  root.removeFromParent();g.dispose();
  for(const part of root.children)part.material.dispose();
 }};
}
function start(r,warmup){
 const ice=r.materials.ice;
 const lamps=[r.ambientLight,r.keyLight,r.fillLight,r.rimLight];
 const saved=lamps.map(light=>({level:light.intensity,color:light.color.clone()}));
 const iceColor=ice.color.clone(),glow=ice.emissiveIntensity,exposure=r.renderer.toneMappingExposure;
 const fog=r.scene.fog?.density;
 const fx=fixtures(r.scene);
 function finish(){
  if(rigs.get(r)?.warmup!==warmup)return;
  lamps.forEach((light,i)=>{light.intensity=saved[i].level;light.color.copy(saved[i].color)});
  ice.color.copy(iceColor);ice.emissiveIntensity=glow;r.renderer.toneMappingExposure=exposure;
  if(fog!=null)r.scene.fog.density=fog;
  fx.dispose();rigs.delete(r);delete r.endArenaShow59;
 }
 function light(t,players){
  const entry=smooth(t,.1,2.45),live=smooth(t,9.1,14.65),house=1-live;
  const chase=smooth(t,2.2,4.4)*(1-smooth(t,8.8,11));
  const level=(i,ratio)=>saved[i].level*mix(1,ratio,house);
  r.renderer.toneMappingExposure=exposure*mix(1,.86+.14*entry,house);
  r.ambientLight.intensity=level(0,.39+.25*entry);
  r.ambientLight.color.copy(saved[0].color).lerp(tint,.64*house);
  r.keyLight.intensity=level(1,.49+.30*entry+.17*chase);
  r.keyLight.color.copy(saved[1].color).lerp(white,house*.78);
  r.fillLight.intensity=level(2,.56+.66*entry);
  r.rimLight.intensity=level(3,1.62+.24*chase);
  r.rimLight.color.copy(saved[3].color).lerp(blue,house*.74);
  ice.color.copy(iceColor).lerp(dimIce,house*(.9-.36*entry));
  ice.emissiveIntensity=glow*(1-.72*house);
  if(fog!=null)r.scene.fog.density=mix(fog,.016,house);
  fx.root.visible=house>0;
  if(!fx.root.visible)return;
  const appear=.38+.62*smooth(t,0,.85);
  const punch=house*appear;
  const leads=warmup.leads;
  for(let j=0;j<2;j++){
   const side=j?1:-1,team=j?'CAN':'RUS';
   const skater=players.find(p=>p.id===leads?.[team]);
   const focus=smooth(t,3.72,4.28)*(1-smooth(t,10,11.8));
   const x=skater?mix(side*8,skater.x,focus):side*8;
   const z=skater?mix(-10.9,skater.z,focus):-10.9;
   // Follow the two real starters from the gate to the far turn.
   fx.aim(j,side*13,11.2,-17.1,x,z,3.25,white,(.405-.20*entry)*punch);
   // Crossing beams resolve to a neutral centre circle. Lamps sit on
   // the two perimeter trusses, never in the path of the crane camera.
   const phase=t*.94,reach=13.8+3.9*Math.sin(phase);
   const close=smooth(t,8.55,12.25);
   fx.aim(2+j,-side*5.5,10.6,-19.2,side*mix(reach,1.12,close),3.7*Math.cos(.83*t),3.15,
    j?white:frost,.29*punch);
   fx.aim(4+j,side*20,10.3,18.4,side*mix(4.3+6.7*Math.cos(.87*t),.63,close),-3.25*Math.sin(.83*t),2.76,
    j?frost:accent,.25*punch);
   fx.aim(6+j,side*26,11,-16.9,side*(19+2.4*Math.cos(phase)),4.92*Math.sin(phase),2.7,
    j?accent:white,.29*punch);
   fx.aim(8+j,side*8,9.85,19.2,side*(10+5.1*Math.sin(.68*t)),6.15*Math.cos(phase),2.2,
    blue,.24*punch);
  }
  fx.submit(r.quality==='low');
 }
 const show={warmup,finish,light};rigs.set(r,show);r.endArenaShow59=finish;
 return show;
}

export function arenaShow59(renderer,state,allowed=true){
 const w=allowed&&state?.phase==='warmup'&&!state.shootout&&state.warmup;
 let show=rigs.get(renderer);
 if(show&&show.warmup!==w){show.finish();show=null}
 if(!w)return null;
 show??=start(renderer,w);
 show.light(w.time,state.players);
 return openingCamera59(w,renderer.camera.aspect,renderer.mode,state);
}
