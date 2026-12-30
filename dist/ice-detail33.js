import * as T from './vendor/three.module.js';

// Uniforms are per actor. No per-frame buffer uploads for cloth or flex.
function garment(actor){
 const material=actor.mesh.material;
 const motion={value:new T.Vector4()};
 material.customProgramCacheKey=()=> 'ice-rivals-knit-33';
 material.onBeforeCompile=shader=>{
  shader.uniforms.irBody=motion;
  shader.vertexShader='uniform vec4 irBody; varying vec4 irDetail; varying vec2 irSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
   #include <begin_vertex>
   irSurface=position.xy+position.z*vec2(.31,.77);
   float joint=skinIndex.x;
   float cloth=float(joint==2.0 || (joint>=4.0 && joint<=7.0));
   float weave=sin(position.y*79.0 + position.x*21.0 + 1.65*sin(irBody.x*2.7+position.z*19.0));
   float flutter=cloth*(1.0-smoothstep(1.05,1.35,position.y))*irBody.y;
   transformed+=normal*(.003*cloth*weave+.0032*flutter*sin(irBody.x*12.0+position.x*16.0));
   if(joint==10.0){
    // Flex below the lower glove. The grip section stays rigid.
    float arc=clamp((position.y-.27)/.35,0.,1.);
    transformed.z-=irBody.z*4.0*arc*(1.-arc);
   }
   float ice=float(joint>=13. && joint<=16.)*(1.-smoothstep(.0,.24,position.y));
   float scuff=float(joint==18.0 || (joint==8. && position.y<.22));
   float enamel=float(joint==3.0 && position.y>1.61);
   irDetail=vec4(cloth*weave,ice*irBody.w,scuff,enamel);
  `);
  shader.fragmentShader='varying vec4 irDetail; varying vec2 irSurface;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   diffuseColor.rgb*=1.0+.042*irDetail.x;
   float grit=fract(sin(dot(floor(irSurface*550.),vec2(12.9898,78.233)))*4375.5453);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.89,.97),irDetail.y*(.045+.25*step(.77,grit)));
   diffuseColor.rgb*=1.-.094*irDetail.z*grit;
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor-=.36*irDetail.w+.16*irDetail.z;
  `);
 };
 material.needsUpdate=true;
 return motion;
}
export function equipment33(a,p){
 const u=a.detail33??=garment(a);
 const dt=p.actionDuration-p.actionTimer-p.actionContact;
 const spring=p.action==='slapshot'?.045:p.action==='shoot'?.019:0;
 const flex=spring&&Number.isFinite(dt)?spring*Math.exp(-Math.abs(dt+.012)*26)*Math.cos(43*(dt+.012))*85/(a.profile.stick_profile.flex||85):0;
 u.value.set(p.clock33||0,Math.min(1,(p.irSpeed||0)/7)*(1-.86*Math.max(p.brake33||0,p.skateBrake||0,p.edge34?.decel||0)),flex,Math.min(1,(p.frost33||0)));
}
const v=new T.Vector3();
export function runner33(a,j){
 const s=(j===15?-1:1)*(a.profile.hand==='L'?1:-1);
 // Midpoint of the same runner used by fit34 / fit47.
 v.set(.231*s,-.083,.057).applyMatrix4(a.bones[j].matrix);
 v.multiply(a.mesh.scale).applyQuaternion(a.mesh.quaternion).add(a.mesh.position);
 return v;
}
// One pooled draw call. Ice shavings fall ballistically and disappear on landing.
export function spray33(scene){
 const vEdge=new T.Vector3();
 const n=360,pos=new Float32Array(3*n),vel=new Float32Array(3*n);
 const g=new T.BufferGeometry(),attr=new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage);
 g.setAttribute('position',attr);
 const ice=new T.PointsMaterial({color:0xf4fbff,size:.024,transparent:true,opacity:.84,depthWrite:false});
 ice.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('gl_PointSize = size;',`
   gl_PointSize = size * (.45 + 1.12 * fract(float(gl_VertexID)*.618034));
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 chip=gl_PointCoord-.5;
   diffuseColor.a*=1.-smoothstep(.047,.25,dot(chip,chip));
   #include <opaque_fragment>
  `);
 };
 const points=new T.Points(g,ice);
 points.name='Ice shavings';
 points.frustumCulled=false;scene.add(points);
 let index=0,seed=89;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function reset(){for(let i=1;i<pos.length;i+=3)pos[i]=-5;points.visible=false}
 reset();
 return (dt,players,actors,visible)=>{
  if(!visible){if(points.visible)reset();return}
  if(!(dt>0))return;
  if(dt>.25){reset();return;}
  let alive=false;
  for(let i=0;i<pos.length;i+=3)if(pos[i+1]>0){
   vel[i+1]-=9.81*dt;
   for(let j=0;j<3;j++)pos[i+j]+=vel[i+j]*dt;
   if(pos[i+1]<=0)pos[i+1]=-5;else alive=true;
  }
  for(const p of players){
   const b=Math.min(1,Math.max(p.brake33||0,p.skateBrake||0,p.edge34?.decel||0)),a=actors?.get(p.ir40);
   if(p.goalie||!p.motion33||b<.24||!a?.mesh.visible||!(p.irSpeed>=1.6))continue;
   const speed=Math.hypot(p.vx||0,p.vz||0);
   if(speed<.1)continue;
   const dx=(p.vx||0)/speed,dz=(p.vz||0)/speed;
   for(let j=15;j<=16;j++){
    const pt=runner33(a,j);if(pt.y>.028)continue;
    const edge=a.bones[j].matrix.elements;
    const dir=vEdge.set(edge[8],edge[9],edge[10]).multiply(a.mesh.scale).applyQuaternion(a.mesh.quaternion).normalize();
    for(let k=Math.floor(220*b*dt+random());k>0;k--){
     const i=3*(index++%n);
     const along=(random()-.5)*.233,spread=(random()-.5)*(1.1+b),travel=speed*(.18+.41*random());
     pos[i]=pt.x+along*dir.x;pos[i+1]=.013;pos[i+2]=pt.z+along*dir.z;alive=true;
     vel[i]=dx*travel-dz*spread;vel[i+1]=.43+random()**2*1.98*b;vel[i+2]=dz*travel+dx*spread;
    }
   }
  }
  points.visible=alive;if(alive)attr.needsUpdate=true;
 };
}
