import * as T from './vendor/three.module.js';

// Reuse the selected skater's current skeleton and buffers. Expand only the
// back-facing outline in pixels, with a depth bias behind the player's skin.
// No extra arena, mirror, replay or shadow pass. Never outline the stick.
const vertexShader=`
#include <common>
#include <skinning_pars_vertex>
uniform vec2 edge;
void main(){
 #include <beginnormal_vertex>
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <begin_vertex>
 #include <skinning_vertex>
 vec4 mv=modelViewMatrix*vec4(transformed,1.);
 vec3 n=normalMatrix*objectNormal;
 vec2 offset=n.xy/max(length(n),.000001);
 mv.z-=.18;
 gl_Position=projectionMatrix*mv;
 float body=step(.5,abs(skinIndex.x-10.));
 gl_Position.xy+=edge*offset*gl_Position.w*body;
}
`;
const fragmentShader=`
void main(){
 gl_FragColor=vec4(.005,.80,1.,1.);
 #include <colorspace_fragment>
}
`;
export function showEdge74(r,selected){
 const body=selected&&!selected.goalie&&r.irActors?.get(selected.ir40)?.mesh;
 if(!body?.visible)return;
 let edge=r.selectionEdge;
 if(!edge){
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.BackSide,
   uniforms:{edge:{value:new T.Vector2()}},depthWrite:false,toneMapped:false});
  edge=r.selectionEdge=new T.SkinnedMesh(body.geometry,material);
  edge.name='Selected skater outline';
  edge.renderOrder=900;edge.frustumCulled=false;
 }
 if(edge.parent!==body){
  body.add(edge);
  edge.geometry=body.geometry;
  edge.bind(body.skeleton,body.bindMatrix);
 }
 const size=1.85*2/Math.max(1,window.innerHeight);
 edge.material.uniforms.edge.value.set(size/r.camera.aspect,size);
 edge.visible=true;
 // During reflection refresh the renderer has already updated the scene.
 edge.updateMatrixWorld(true);
 return edge;
}
