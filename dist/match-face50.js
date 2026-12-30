import {appearance55} from './roster-appearance55.js';
import {finishing} from './roster-finish.js';
import * as T from './vendor/three.module.js';
import {createFacialHair} from './facial-hair.js';
import {sculptOvechkinIdentity} from './ovechkin-head-study.js';
import {recomputeFaceNormals} from './face-surface-normals.js';
import {getFaceProjectionState} from './face-material.js';
import {applyOvechkinMaterial} from './ovechkin-material.js';

const smooth=T.MathUtils.smoothstep, sq=x=>x*x;
const brush=(x,y,cx,cy,rx,ry)=>Math.exp(-sq((x-cx)/rx)-sq((y-cy)/ry));

// Work in the existing head's bind space, above the untouched attachment ring.
// Sculpt only the eye, cheek, nose and lip regions. The mouth and eye openings
// retain the source topology so the attached eyelids follow the same change.
function expression(h){
 const skin=h.children.find(m=>m.material?.name==='Skin');
 const shape={identityKey:'rus-ovechkin',ovechkinSculpt:.82};
 for(const m of h.children){
  const name=m.material?.name;
  if(!['Skin','Eyebrow','Eyelash'].includes(name))continue;
  const g=m.geometry=m.geometry.clone(),p=g.attributes.position;
  const rest=g.attributes.faceReferencePosition||p;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.abs(x);
   if(y<1.443||y>1.6||a>.085||z<.051)continue;
   let dx=0,dy=0,dz=0;
   if(name==='Skin'){
    const r=[rest.getX(i),rest.getY(i),rest.getZ(i)],q=sculptOvechkinIdentity(r,r,shape);
    dx=q[0]-r[0];dy=q[1]-r[1];dz=q[2]-r[2];
    dx+=Math.sign(x)*(.0012*brush(a,y,.048,1.468,.024,.025)+.00084*brush(a,y,.014,1.513,.011,.008));
    dz+=.00096*brush(a,y,.024,1.56,.026,.011)-.00068*brush(a,y,.040,1.509,.013,.014);
    dz+=.001*brush(a,y,.012,1.486,.021,.008);
    dy+=(y-1.489)*.35*brush(a,y,.001,1.489,.031,.008)-.00038*brush(a,y,.026,1.49,.009,.007)+.00043*brush(x,y,-.019,1.489,.014,.009);
   }
   const eye=smooth(a,.001,.018)*(1-smooth(a,.039,.06))*smooth(z,.093,.12);
   const lid=smooth(y,1.537,1.546)*(1-smooth(y,1.556,1.565));
   const brow=smooth(y,1.554,1.563)*(1-smooth(y,1.569,1.583));
   const arch=.00088*brush(a,y,.037,1.562,.016,.018)-.00186*(1-smooth(a,.008,.032));
   dy+=eye*(lid*((1.5528-y)*.20-.00014)+brow*(arch+(x>0?.0006:0)));
   const w=smooth(y,1.443,1.46)*(1-smooth(y,1.575,1.6))*smooth(z,.052,.097);
   p.setXYZ(i,x+w*dx,y+w*dy,z+w*dz);
  }
  p.needsUpdate=true;
  if(m===skin)recomputeFaceNormals(m,'rus-ovechkin');
 }
 fitBrow(h,skin.geometry);
 return skin;
}

// The original eyebrow cards recede into the new brow ridge near the outer
// corners. Lift onto the final surface using a local, orthographic barycentric
// projection. No adjustment of the head socket or jaw is involved.
function fitBrow(h,g){
 const brow=h.children.find(m=>m.material?.name==='Eyebrow');
 if(!brow)return;
 const p=brow.geometry.attributes.position,s=g.attributes.position,f=g.index.array,tri=[];
 for(let j=0;j<f.length;j+=3){
  const i=f[j];
  if(s.getY(i)<1.536||s.getY(i)>1.586||s.getZ(i)<.081)continue;
  const a=new T.Vector3().fromBufferAttribute(s,i);
  const b=new T.Vector3().fromBufferAttribute(s,f[j+1]).sub(a);
  const c=new T.Vector3().fromBufferAttribute(s,f[j+2]).sub(a);
  const inv=1/(b.x*c.y-b.y*c.x);
  if(Number.isFinite(inv))tri.push([a,b,c,inv]);
 }
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i)+.00022;
  let z=0;
  for(const [a,b,c,inv] of tri){
   const u=((x-a.x)*c.y-(y-a.y)*c.x)*inv,v=((y-a.y)*b.x-(x-a.x)*b.y)*inv;
   if(u>=0&&v>=0&&u+v<=1)z=Math.max(z,a.z+u*b.z+v*c.z);
  }
  if(z>.078)p.setXYZ(i,x,y,z+.00078);
 }
 p.needsUpdate=true;
}

// Estimate local diffuse occlusion in eight directions using the posed skin
// itself. Compute once for the inset features, not once per drawn frame.
function ambient(geom){
 const {position:p,normal:n}=geom.attributes,shade=new Float32Array(p.count).fill(1);
 const points=[],seen=new Set();
 for(const i of geom.index.array){
  if(seen.has(i))continue;
  seen.add(i);
  if(p.getZ(i)<.073||p.getY(i)<1.445||p.getY(i)>1.61)continue;
  const point=new T.Vector3().fromBufferAttribute(p,i);
  const normal=new T.Vector3().fromBufferAttribute(n,i);
  points.push({i,point,normal});
 }
 const up=new T.Vector3(0,1,0),diff=new T.Vector3(),tangent=new T.Vector3(),bi=new T.Vector3();
 const bins=new Float32Array(8);
 // Index a 24 mm neighbourhood once per face. The small number of
 // nearby samples makes this practical during full roster loading.
 const grid=new Map(),cell=p=>Math.floor(p.x/.024)+Math.floor(p.y/.024)*32+Math.floor(p.z/.024)*4096;
 for(const sample of points){
  const k=cell(sample.point);
  if(!grid.has(k))grid.set(k,[]);
  grid.get(k).push(sample);
 }
 const offsets=[];
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)offsets.push(i+j*32+k*4096);
 const empty=[];
 for(const {i,point,normal} of points){
  if(normal.z<-.12)continue;
  bins.fill(0);
  tangent.crossVectors(normal,up).normalize();bi.crossVectors(normal,tangent);
  const k=cell(point);
  for(const offset of offsets)for(const q of (grid.get(k+offset)||empty)){
   diff.subVectors(q.point,point);
   const d=diff.lengthSq();if(d>.000576||d<1e-7)continue;
   const elevation=normal.dot(diff)/Math.sqrt(d);if(elevation<.08)continue;
   const j=Math.floor((Math.atan2(diff.dot(bi),diff.dot(tangent))+Math.PI)*4/Math.PI)&7;
   bins[j]=Math.max(bins[j],(elevation-.08)*(1-smooth(d,.000064,.000576)));
  }
  shade[i]=Math.max(.52,1-bins.reduce((a,x)=>a+x,0)*.119);
 }
 geom.setAttribute('creaseAO',new T.BufferAttribute(shade,1));
}

import {seatIrises76} from './landmarks76.js';
function eyes(h,player){
 const teeth=h.children.find(m=>m.material?.name==='Teeth');
 if(teeth){
  teeth.material=teeth.material.clone();teeth.material.color?.set(0x704b43);
  teeth.material.roughness=.86;
 }
 const sample=appearance55[player.id];
 const canadian=player.ir40===8478402;
 const [r,g,b]=sample?.eye||[66,67,68];
 const irisColor=new T.Color(r-b>31?0x704632:r-b>14?0x7a6243:b+1>r?0x637d89:0x697981);
 if(canadian)irisColor.set(0x6d7568);
 if(player.ir40===8471214)irisColor.set(0x627c89);
 irisColor.multiplyScalar(T.MathUtils.clamp((r+g+b)/218,.68,1.15));
 const iris=h.children.find(m=>m.material?.name==='Iris');
 const eye=h.children.find(m=>m.material?.name==='Eye');
 if(!iris||!eye)return;
 const p=iris.geometry.attributes.position,boxes=[new T.Box3(),new T.Box3()];
 for(let i=0;i<p.count;i++){
  const v=new T.Vector3().fromBufferAttribute(p,i);boxes[v.x>0?1:0].expandByPoint(v);
 }
 const center=boxes.map(b=>b.getCenter(new T.Vector3()));
 seatIrises76(center,h.children.find(m=>m.material?.name==='Skin'));
 const mat=()=>new T.ShaderMaterial({
  uniforms:{irisTone:{value:irisColor},leftIris:{value:center[0]},rightIris:{value:center[1]},glintScale:{value:canadian?.72:1}},
  // The source rig uses SkinnedMesh, while mountHead shares this material
  // with rigid eye meshes on the head bone. Iris coordinates stay local.
  vertexShader:`
   #include <common>
   #include <skinning_pars_vertex>
   varying vec3 pos;
   void main(){
    pos=position;
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    #include <project_vertex>
   }`,
  fragmentShader:`uniform vec3 leftIris,rightIris,irisTone; uniform float glintScale; varying vec3 pos;
   void main(){
    vec2 p=(pos.xy-(pos.x<0.?leftIris:rightIris).xy)/.006;
    float r=length(p),a=atan(p.y,p.x+.00001),f=clamp(fwidth(r),.018,.25);
    float s=sin(49.*a+4.*r)+sin(91.*a+3.*sin(a*6.))+sin(161.*a-r*3.);
    vec3 sclera=vec3(.294,.275,.266)*(.96-.37*smoothstep(.78,2.2,abs(p.x)));
    vec3 blue=mix(irisTone*.53,irisTone,smoothstep(.35,.78,r));
    vec3 iris=blue*(.89+.114*s)*(.93-.4*p.y);
    iris*=1.-.80*smoothstep(.76,.98,r);
    iris=mix(vec3(.007,.010,.012),iris,smoothstep(.405-f,.439+f,r));
    vec3 col=mix(iris,sclera,smoothstep(.95-f,1.03+f,r));
    col*=.89-.67*smoothstep(-.16,.85,p.y+.15*abs(p.x));
    col*=1.-.39*smoothstep(1.27,2.1,abs(p.x));
    col*=1.-.27*smoothstep(.38,.75,-p.y);
    col+=glintScale*vec3(.33,.38,.42)*(1.-smoothstep(.045,.157+f*.37,length((p-vec2(-.305,.235))*vec2(.75,1.31))));
    col+=glintScale*vec3(.18,.24,.29)*(1.-smoothstep(.01,.087+f*.15,length(p-vec2(.3,.195))));
    col+=vec3(.05,.06,.07)*(1.-smoothstep(.02,.18,abs(p.y+.59-.16*p.x*p.x)))*(1.-smoothstep(.42,.75,abs(p.x)));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`});
 for(const m of [iris,eye]){const name=m.material.name;m.material=mat();m.material.name=name;

 }
 for(const m of h.children){
  const n=m.material?.name;
  if(n==='Cornea')m.visible=false;
  if(n==='Eyelash'||n==='Eyebrow'){
   const brow=n==='Eyebrow',s=m.material=m.material.clone();
   s.transparent=true;s.depthWrite=false;s.alphaTest=.025;s.opacity=brow?.79:.44;
   s.color.set(brow?0x4d392d:0x4d3b36);s.roughness=.87;
   if(brow&&sample){s.color.setRGB(...sample.hair.map(v=>Math.min(.59,v/590)),T.SRGBColorSpace);s.opacity=T.MathUtils.clamp(1.12-.38*sample.hair[0]/178,.62,.92)}
   if(canadian){if(brow)s.color.set(0x795842);s.opacity=brow?.71:.33;}
  }
 }
}

// Keep the fitted head UVs and existing Ovechkin PBR set. Blend local roster
// albedo across the centre of the face, excluding eye openings and hairline.
async function complexion(skin,p){
 const original=skin.material,mat=skin.material=original.clone();
 const photo=getFaceProjectionState(original);
 const pro=p.ir40===8471214;
 const sample=appearance55[p.id];
 if(!sample)return;
 const maps=!pro?null:applyOvechkinMaterial(mat,p,{skinMaterial:'ovechkin-pbr-v1',skinColor:'#ffffff',skinRoughness:.83,skinNormalStrength:.37});
 await Promise.all([maps?.ready,photo?.ready]);
 if(!photo?.uniforms?.nhlFaceMap.value||photo.uniforms.nhlFaceReady.value<.5)return;
 mat.name='Skin';
 mat.roughness=pro?.69:.64;mat.metalness=0;
 if(!pro){
  const base=[199,150,129];
  mat.color.setRGB(...sample.skin.map((v,i)=>(.59*base[i]+.41*(v-.064*sample.skin[0]))/255),T.SRGBColorSpace);
  mat.normalScale?.set(.31,.31);
 }
 const [density,color,,,,chin=1]=finishing[p.id]||[.05,0x604638];
 const mcdavid=p.ir40===8478402;
 const beardTint=new T.Color(mcdavid?0x96613f:color);
 const smile=sample.smile;
 const [cx,cy]=sample.center;
 const [chinY,mouthY,noseY,browY]=sample.row;
 const uniforms=photo.uniforms;
 const size=uniforms.nhlFaceMap.value.image;
 const px=new T.Vector2(1/(size.width||336),1/(size.height||336));
 mat.customProgramCacheKey=()=>'ice-skin-r55';
 mat.onBeforeCompile=s=>{
  s.uniforms.faceTone=uniforms.nhlFaceMap;
  s.uniforms.pixel={value:px};s.uniforms.canadian={value:pro?0:1};
  s.uniforms.mcdavid={value:mcdavid};
  s.uniforms.sourceShift={value:new T.Vector3(...sample.axis)};
  s.uniforms.hairShade={value:beardTint};s.uniforms.groom={value:new T.Vector4(density,chin,smile,sample.roll)};
  s.uniforms.photoX={value:new T.Vector2(cx,sample.scale)};
  s.uniforms.photoLow={value:new T.Vector4(cy+chinY,cy+mouthY,cy+noseY,cy)};
  s.uniforms.photoHigh={value:new T.Vector3(cy+browY,cy-1.46*sample.scale*.058,cy-.2)};
  s.vertexShader='attribute vec3 faceReferencePosition; attribute float creaseAO; varying vec3 refPoint; varying float softAO;\n'+s.vertexShader
  .replace('#include <begin_vertex>',`
   #include <begin_vertex>
   refPoint=faceReferencePosition;
   softAO=creaseAO;
  `);
  s.fragmentShader=`
  varying vec3 refPoint; varying float softAO;
  uniform sampler2D faceTone;
  uniform vec2 photoX, pixel; uniform vec4 photoLow; uniform vec3 photoHigh;
  uniform float canadian; uniform vec3 sourceShift,hairShade; uniform vec4 groom;
  uniform bool mcdavid;
  float blob(vec2 p,vec2 center,vec2 span){
   vec2 q=(p-center)/span;return exp(-dot(q,q));
  }
  float speck(vec2 q){
   vec3 r=fract(vec3(q.xyx)*vec3(.1071,.1030,.0973));
   r+=dot(r,r.yzx+33.33);
   return fract((r.x+r.y)*r.z);
  }
  float grain(vec2 q){
   vec2 i=floor(q),s=fract(q);s=s*s*(3.-2.*s);
   return mix(mix(speck(i),speck(i+vec2(1.,0.)),s.x),mix(speck(i+vec2(0.,1.)),speck(i+vec2(1.,1.)),s.x),s.y);
  }
  float row(float y){
   if(y<1.49)return mix(photoLow.x,photoLow.y,clamp((y-1.445)/.045,0.,1.));
   if(y<1.517)return mix(photoLow.y,photoLow.z,(y-1.49)/.027);
   if(y<1.553)return mix(photoLow.z,photoLow.w,(y-1.517)/.036);
   if(y<1.568)return mix(photoLow.w,photoHigh.x,(y-1.553)/.015);
   return mix(photoHigh.x,photoHigh.y,(y-1.568)/.044);
  }
  `+s.fragmentShader;
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec3 q=refPoint;
   vec2 point=vec2(abs(q.x),q.y);
   float ax=point.x;
   float front=smoothstep(.061,.122,q.z)*(1.-smoothstep(.040,.074,ax));
   float cheek=front*blob(point,vec2(.044,1.527),vec2(.027,.019));
   float fold=blob(point,vec2(.029,1.541),vec2(.026,.005));
   float socket=blob(point,vec2(.029,1.554),vec2(.023,.012));
   float brow=blob(point,vec2(.032,1.565),vec2(.025,.009));
   float nose=blob(point,vec2(.0,1.517),vec2(.018,.011));
   float lip=blob(point,vec2(.0,1.489),vec2(.024,.009));
   float bridge=blob(point,vec2(.0,1.539),vec2(.009,.023));
   vec2 base=q.xy+q.z*vec2(.27,.13);
   float pore=grain(base*2110.)-.5;
   float skinVariation=grain(base*261.)-.5;
   float variation=.066*pore+.034*skinVariation;
   float browCap=smoothstep(1.542,1.601,q.y);
   float whiskers=1.-smoothstep(1.462+ax*.64,1.49+ax*.63,q.y);
   float upper=blob(point,vec2(.012,1.502),vec2(.021,.0074));
   float beard=front*max(whiskers*(1.-lip),upper)*smoothstep(1.433,1.457,q.y);
   float forehead=1.-smoothstep(1.573,1.595,q.y);
   float mask=front*(1.-.25*smoothstep(.039,.061,ax))*smoothstep(1.437,1.468,q.y)*forehead;
   float exclude=1.-smoothstep(.59,1.45,length((point-vec2(.029,1.553))/vec2(.016,.0065)));
   // Roll about the measured pupil midpoint in the original square
   // portrait. The nose and mouth axes are independent of the eye centres.
   float axis=mix(sourceShift.x,sourceShift.y,smoothstep(1.445,1.49,q.y));
   axis=mix(axis,sourceShift.z,smoothstep(1.49,1.517,q.y))*(1.-smoothstep(1.517,1.553,q.y));
   vec2 delta=vec2(q.x*photoX.y*(1.-.045*lip)+axis,row(q.y)-photoLow.w);
   float co=cos(groom.w),si=sin(groom.w);
   vec2 uv=vec2(photoX.x,1.-photoLow.w)+mat2(co,-si,-si,-co)*delta;
   // The reference is a transparent cut-out. Do not pull an outline
   // or the player's club colours onto a narrow jaw or the temples.
   vec4 texelPhoto=texture2D(faceTone,clamp(uv,.001,.999));
   vec3 ref=texelPhoto.rgb;
   float safeWidth=mix(.027,.059,smoothstep(1.447,1.523,q.y));
   mask*=(1.-smoothstep(safeWidth-.015,safeWidth+.002,ax))*smoothstep(.96,1.,texelPhoto.a);
   float edgeAlpha=texture2D(faceTone,uv+vec2(sign(q.x)*pixel.x*3.5,0.)).a;
   mask*=smoothstep(.43,1.,edgeAlpha);
   vec2 texel=pixel;
   // Mild local contrast preserves the skin detail
   // under the softer frontal arena lighting. No projected pupil or hairline.
   vec3 avg=(texture2D(faceTone,uv+vec2(texel.x,0.)).rgb+texture2D(faceTone,uv-vec2(texel.x,0.)).rgb+
    texture2D(faceTone,uv+vec2(0.,texel.y)).rgb+texture2D(faceTone,uv-vec2(0.,texel.y)).rgb)*.25;
   // Keep landmark detail, discard broad directional light from the
   // source. The same underlying skin continues to the ears and neck.
   vec2 wide=texel*vec2(7.,6.);
   vec3 low=(texture2D(faceTone,uv+wide).rgb+texture2D(faceTone,uv-wide).rgb+
     texture2D(faceTone,uv+vec2(wide.x,-wide.y)).rgb+texture2D(faceTone,uv+vec2(-wide.x,wide.y)).rgb)*.25;
   vec3 neutral=diffuseColor.rgb;
   float key=dot(low,vec3(.213,.715,.072));
   float level=dot(neutral,vec3(.213,.715,.072));
   vec3 detailSkin=ref*clamp(level/max(.08,key),.68,1.48);
   vec3 pigment=mix(detailSkin,neutral,.24)+(mcdavid?.15:.23)*(ref-avg);
   // Avoid duplicating the paired brow and lash meshes in the projection.
   float excludeBrow=1.-smoothstep(.46,1.39,length((point-vec2(.033,1.568))/vec2(.027,.0089)));
   float mouthPhoto=blob(point,vec2(.007,1.49),vec2(.026,.012));
   float amount=(.80-.09*beard-.02*brow)*(1.-exclude)*(1.-excludeBrow*.73)*(1.-mouthPhoto*groom.z);
   if(ref.g>ref.r*.985&&ref.b>ref.r*.81&&lip>.06)amount*=.05;
   diffuseColor.rgb=mix(diffuseColor.rgb,pigment,mask*amount);
   diffuseColor.rgb*=1.+variation;
   diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,.926,.91),cheek*.74+.33*nose);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.954,.814,.794),front*lip);
   diffuseColor.rgb*=mix(vec3(1.),mcdavid?vec3(.90,.84,.80):vec3(.817,.717,.666),socket*front);
   float stubble=.25+grain(base*1050.)*.83;
   diffuseColor.rgb*=1.-(.29-.17*canadian)*beard*stubble;
   // A soft beard base prevents pale skin sparkling between subpixel
   // fibres at the jaw edge. Preserve clean lips and the shaved neck.
   float sideburn=smoothstep(.048,.062,ax)*smoothstep(.048,.078,q.z)*
       (1.-smoothstep(1.508,1.535,q.y))*smoothstep(1.459,1.489,q.y);
   float undercoat=(1.-canadian)*max(beard,sideburn*.45)*(1.-smoothstep(.38,.9,lip));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.076,.055,.047),.54*undercoat);
   float moustache=(1.-smoothstep(.001,.007,abs(q.y-1.503+.17*ax)))*
        (1.-smoothstep(.017,.031,ax))*(.80+.20*smoothstep(.001,.005,ax));
   float goatee=(1.-smoothstep(.013,.023,ax))*smoothstep(1.44,1.46,q.y)*
        (1.-smoothstep(1.465,1.476,q.y));
   float facialHair=max(whiskers*groom.y,max(moustache,goatee*(1.-groom.y)));
   facialHair=max(facialHair,sideburn*.59*groom.y);
   facialHair*=smoothstep(.061,.113,q.z)*(1.-smoothstep(.057,.074,ax))*(1.-smoothstep(.23,.88,lip))*smoothstep(1.428,1.45,q.y);
   float density=groom.x;
   if(mcdavid){
    float cheekFade=smoothstep(.022,.036,ax)*smoothstep(1.454+.55*ax,1.479+.55*ax,q.y);
    density=mix(groom.x,.50,cheekFade*(1.-moustache));
   }
   diffuseColor.rgb=mix(diffuseColor.rgb,hairShade,clamp(density*facialHair*(.76+.35*stubble),0.,.86));
   float midline=blob(point,vec2(.0,1.475),vec2(.011,.005));
   diffuseColor.rgb*=1.-.22*midline*stubble*front;
   diffuseColor.rgb*=1.-(mcdavid?.07:.12)*fold*front;
   float orbit=smoothstep(.009,.018,ax)*(1.-smoothstep(.043,.059,ax));
   float eyeBag=1.541-.003*cos((ax-.032)*128.)+.00044*skinVariation;
   float lowerCrease=exp(-pow(abs(q.y-eyeBag)/.00165,2.));
   float smallFold=exp(-pow(abs(q.y-eyeBag-.0023)/.0014,2.));
   float outer=smoothstep(.039,.046,ax)*(1.-smoothstep(.054,.065,ax));
   float footA=(q.y-1.552)-.14*(ax-.044)-skinVariation*.001;
   float footB=(q.y-1.549)+.37*(ax-.041)+skinVariation*.001;
   float laugh=.5*exp(-pow(abs(footA)/.00115,2.))+.94*exp(-pow(abs(footB)/.00135,2.));
   diffuseColor.rgb*=1.-.085*outer*front*laugh;
   float naso=1.508-(ax-.017)*1.43;
   float groove=(1.-smoothstep(.001,.004,abs(q.y-naso)))*smoothstep(.015,.022,ax)*(1.-smoothstep(.026,.036,ax));
   diffuseColor.rgb*=1.+front*(orbit*(-.105*lowerCrease+.061*smallFold)-(mcdavid?.075:.126)*groove);
   diffuseColor.rgb*=1.-.20*front*smoothstep(.043,.052,ax)*blob(point,vec2(.054,1.55),vec2(.018,.009));
   diffuseColor.rgb*=1.-.48*front*blob(point,vec2(.009,1.513),vec2(.004,.0022));
   float crease=blob(point,vec2(.009,1.4892+.00036*cos(q.x*169.)),vec2(.022,.0011));
   diffuseColor.rgb*=1.-.54*front*crease;
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=clamp(roughnessFactor+.055*skinVariation+.046*pore-.054*(nose+bridge)+.13*beard,.41,.85);
  `).replace('#include <opaque_fragment>',`
   // Cool reflected light from the rink and warm occlusion in the sockets.
   vec3 subsurface=vec3(.91,.67,.53)*diffuseColor.rgb*(.102+.066*cheek);
   outgoingLight=outgoingLight*mix(vec3(.76,.87,.97),vec3(1.),softAO)+subsurface;
   outgoingLight*=.26+.74*softAO;
   outgoingLight*=1.-(mcdavid?.34:.44)*browCap;
   // Follow the curvature towards the corners rather than a straight line.
   float seamY=1.4896+.00155*smoothstep(.008,.024,ax)-.00055*exp(-ax*ax/.000029);
   float lipLine=1.-smoothstep(.00035,.0020,abs(q.y-seamY));
   outgoingLight*=1.-lipLine*front*.17*(1.-smoothstep(.018,.025,ax));
   float neck=1.-smoothstep(1.434,1.485,q.y);
   float underJaw=1.-smoothstep(.066,.123,q.z);
   outgoingLight*=1.-neck*(.14+.25*underJaw);
   outgoingLight*=1.-.15*smoothstep(.061,.079,ax)*smoothstep(1.493,1.55,q.y);
   #include <opaque_fragment>
  `);
 };
 mat.needsUpdate=true;
}

// Derive the fibre attachment points from the freshly shaped surface.
// Feather cheeks and philtrum using deterministic thinning and length, with
// salt-and-pepper concentrated below the mouth and along both jaw corners.
function beard(h,root,skin){
 const body=root.getObjectByName('Body');
 if(!body?.isSkinnedMesh)return;
 const source={geometry:skin.geometry,skeleton:body.skeleton,bindMatrix:body.bindMatrix};
 const group=createFacialHair(source,{
  beard:'full',beardDensity:1.13,beardGray:.248,beardGrayPattern:'chin',
  beardGrayContrast:.92,beardCurl:.46,beardColor:'#40332b',
  hairSeed:8471214,groomLOD:0,beardLengthMM:6.25
 });
 const mesh=group.getObjectByName('beard-fibres-near');
 if(!mesh)return;
 const g=mesh.geometry,{position:p,color:c}=g.attributes,cut=new Uint8Array(p.count);
 const span=mesh.userData.segments+1;
 const noise=x=>{const f=Math.sin(x*1753.77)*44771.26;return f-Math.floor(f)};
 for(const {region,firstVertex:k,rest,point} of mesh.userData.fibreRoots){
  const ax=Math.abs(rest[0]),y=rest[1],lip=region==='moustache',side=region==='sideburn';
  const fullness=1-smooth(y,1.456+ax*.59,1.49+ax*.64);
  const wing=smooth(ax,.006,.029);
  const curl=noise(k+4)-.5;
  const rate=lip?.37+.43*wing:side?.44:.26+.72*fullness;
  if(noise(k+7)>rate){cut.fill(1,k,k+2*span);continue}
  const length=lip?1.04+.43*curl:side?.55:.48+.59*fullness;
  const scale=.62+.41*noise(k+11);
  const fade=1-.21*smooth(y,1.464,1.505);
  for(let t=0;t<span;t++){
   const j=k+t*2,f=t/(span-1),mx=(p.getX(j)+p.getX(j+1))*.5;
   const my=(p.getY(j)+p.getY(j+1))*.5,mz=(p.getZ(j)+p.getZ(j+1))*.5;
   const sweep=lip?(.0035*wing+.002*curl)*f:0;
   const fan=lip?(.0024*curl-.0017*(1.-wing)):0;
   const lower=lip?(.0057*wing*wing+.00215*curl)*f:0;
   for(const i of [j,j+1]){
    const x=point[0]+(mx-point[0])*length+(p.getX(i)-mx)*scale+Math.sign(rest[0])*(sweep+fan);
    const y=point[1]+(my-point[1])*length+(p.getY(i)-my)*scale-lower+(lip?.001*curl:0);
    const z=point[2]+(mz-point[2])*length+(p.getZ(i)-mz)*scale;
    p.setXYZ(i,x,y,z);
    const light=fade*(.655+.505*f);
    c.setXYZ(i,c.getX(i)*light,c.getY(i)*light,c.getZ(i)*light);
   }
  }
 }
 const src=g.index.array,idx=[];
 for(let j=0;j<src.length;j+=3)if(!cut[src[j]])idx.push(src[j],src[j+1],src[j+2]);
 g.setIndex(idx);g.computeBoundingSphere();
 for(const o of h.children)if(o.name.startsWith('beard-fibres-'))o.visible=false;
 const visible=new T.Mesh(g,mesh.material);visible.name='Ovi • beard';h.add(visible);
 // At a skating distance, one quad per retained strand instead of the curved ribbons.
 const detailed=g.index,far=[],medium=[];
 for(const {firstVertex:k} of mesh.userData.fibreRoots){
  if(cut[k])continue;
  const j=k+2*span-2;
  medium.push(k,k+1,j,k+1,j+1,j);
  if(noise(k+16)<.34)far.push(k,k+1,j,k+1,j+1,j);
 }
 const levels=[detailed,new T.Uint32BufferAttribute(medium,1),new T.Uint32BufferAttribute(far,1)];
 visible.setDetail=level=>g.setIndex(levels[level]);
}
export async function fitFace(actor,p,rig){
 const can=p.ir40===8478402;
 if(!actor?.head||actor.head.userData.faceFitted)return;
 // In the regular match both rigs now inherit the completed facial surface.
 // Only the detailed beard LOD is specific to the rigid, on-ice head.
 const face=rig?.human?.rosterFace;
 if(face?.sharedSurface75&&face.playerId===p.id){
  const skin=actor.head.children.find(m=>m.material?.name==='Skin');
  if(!can)beard(actor.head,rig.human.root,skin);
  actor.head.userData.faceFitted=true;
  return;
 }
 const h=actor.head,skin=can?h.children.find(m=>m.material?.name==='Skin'):expression(h);
 if(can){
  // Keep McDavid's measured cheek/jaw shape and fit the brow cards to it.
  skin.geometry=skin.geometry.clone();
  const brow=h.children.find(m=>m.material?.name==='Eyebrow');
  if(brow)brow.geometry=brow.geometry.clone();
  fitBrow(h,skin.geometry);
 }
 ambient(skin.geometry);
 eyes(h,p);
 await complexion(skin,p);
 if(!can)beard(h,rig.human.root,skin);
 h.userData.faceFitted=true;
}

// Finish each player's face before the animation branches split. The check
// and stick-lift skeleton must see the same sculpture, brows and skin shader.
export async function finishRosterFace55(root,player){
 const children=[];
 root.traverse(m=>{
  const name=m.material?.name;
  if(m.isMesh&&['Skin','Eyebrow','Eyelash','Eye','Iris','Cornea','Teeth'].includes(name)&&
     m.geometry.attributes.faceReferencePosition&&!children.some(o=>o.material.name===name))children.push(m);
 });
 const skin=children.find(m=>m.material.name==='Skin');
 if(!skin||!appearance55[player.id]||!getFaceProjectionState(skin.material)?.uniforms?.nhlFaceMap?.value?.image)return;
 const h={children};
 if(player.ir40===8471214)expression(h);
 else fitBrow(h,skin.geometry);
 eyes(h,player);
 for(const m of children)if(m.material.name==='Eyebrow'||m.material.name==='Eyelash')m.visible=true;
 ambient(skin.geometry);
 await complexion(skin,player);
 return true;
}
