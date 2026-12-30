import * as T from './vendor/three.module.js';

// All distances below are in metres. Sample the actual IR40 tape and
// replacement shaft at rest, including the orientation of the rounded corners.
// The pads sit outside this convex section rather than on the circumscribed
// circle. Narrow ridges in the wrap are retained in the envelope.
const TAU=2*Math.PI,N=512;
function section(points){
 const planes=[];
 for(let i=0;i<96;i++){
  const a=i*TAU/96,c=Math.cos(a),s=Math.sin(a);
  let limit=0;
  for(const [x,y] of points)limit=Math.max(limit,c*x+s*y);
  planes.push([c,s,limit]);
 }
 const polar=new Float32Array(N+1);
 for(let i=0;i<=N;i++){
  const a=i*TAU/N,c=Math.cos(a),s=Math.sin(a);
  let r=Infinity;
  for(const [x,y,d] of planes){
   const u=c*x+s*y;
   if(u>0)r=Math.min(r,d/u);
  }
  polar[i]=r;
 }
 return polar;
}

export function gripSections(actor,shell){
 if(!shell)return null;
 const sign=actor.profile.hand==='R'?1:-1;
 const base=new T.Vector3(sign*.198981,1.033184,.413663);
 const axis=new T.Vector3(sign*.68968693,.71767463,-.09630714).normalize();
 const broad=new T.Vector3(-axis.y,axis.x,0).normalize(),narrow=axis.clone().cross(broad);
 const point=new T.Vector3(),carbon=[],wrap=[];
 const inverse=actor.bones[10].matrix.clone().invert();
 const shaft=shell.geometry.attributes.position;
 for(let i=0;i<shaft.count;i++){
  point.fromBufferAttribute(shaft,i).applyMatrix4(inverse).sub(base);
  const t=-point.dot(axis);
  if(t>.34&&t<.46)carbon.push([point.dot(broad),point.dot(narrow)]);
 }
 const {position,skinIndex}=actor.mesh.geometry.attributes;
 let knob=Infinity;
 for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===10){
  point.fromBufferAttribute(position,i).sub(base);
  const h=axis.dot(point);
  if(h<-.165)continue;
  const y=point.dot(broad),z=point.dot(narrow);
  if(h>.023&&y*y+z*z>.019**2)knob=Math.min(knob,h);
  wrap.push([y,z,h]);
 }
 if(!carbon.length||!Number.isFinite(knob))return null;
 const tape=wrap.filter(p=>p[2]<knob-.0005);
 if(!tape.length)return null;
 return {broad,narrow,axis,carbon:section(carbon),wrap:section(tape),knob,start:Math.min(...tape.map(p=>p[2]))};
}

// The four independent finger beds curl from the knuckles around the
// handle. On the opposite side the thumb saddle closes over the index
// and middle fingers. Curl the seams back into the padded outer glove.
const layouts=new Map();
function layout(upper){
 if(layouts.has(upper))return layouts.get(upper);
 const hand=upper?-1:1,vertices=[],indices=[],uv=[],panels=[];
 const rows=[-1,-.95,-.81,-.54,0,.54,.81,.95,1];
 // Trace neighbouring seams on the same angular rails. A different
 // splay at each centre is fine, but opposite sides of a gusset
 // must move together when the bed bends under the shaft.
 function panel(name,lo,hi,x0,x1,splay0,splay1){
  const start=vertices.length,steps=Math.ceil((hi-lo)/.065);
  for(let i=0;i<=steps;i++){
   const t=i/steps,a=lo+(hi-lo)*t,c=Math.cos(a),s=Math.sin(a);
   const side=Math.min(i,steps-i),margin=side===0?1:side===1?.37:side===2?.074:0;
   for(const k of rows){
    // The top index follows the 42.2 mm roll with its 0.135 splay
    // projected to the 11 mm inner leather, not the 17 mm padding.
    // Keep both stitched edges fixed while fitting its contact bed.
    const left=x0+splay0*s,right=x1+splay1*s;
    const centre=.5*(left+right);
    const fit=upper&&name==='index'?(42.2+.135*11*s-centre)*(1-k*k):0;
    const x=hand*(centre+(right-left)*.5*k+fit);
    const edge=Math.max(margin,Math.pow(Math.abs(k),12));
    const j=vertices.length,r=rows.length;
    vertices.push({x:x*.001,c,s,a:a*N/TAU,edge});
    uv.push(x*.024,a*.54);
    if(i&&j%r)indices.push(j-r-1,j-r,j,j-r-1,j,j-1);
   }
  }
  panels.push({name,start,end:vertices.length});
 }
 panel('little',.35,4.42,-53,-29.06,-1.2,-.9);
 panel('ring',.35,4.42,-28.84,-2.06,-.9,-.22);
 panel('middle',.35,4.42,-1.84,25.94,-.22,.85);
 panel('index',.35,4.42,26.16,55,.85,2.35);
 panel('thumb',4.44,TAU+.33,4.06,53,0,-1);
 panel('palm',4.44,TAU+.33,-50,3.84,1,0);
 // The flexible wrist gusset shares the lining draw call. Its ends
 // are buried inside the padded palm and the moving cuff respectively.
 for(let j=0;j<=12;j++)for(let k=0;k<=16;k++){
  const i=vertices.length+17*j+k;
  uv.push(k/8,j/8);
  if(j&&k)indices.push(i-18,i-17,i,i-18,i,i-1);
 }
 const template={vertices,panels,index:new T.Uint16BufferAttribute(indices,1),uv:new T.Float32BufferAttribute(uv,2)};
 layouts.set(upper,template);
 return template;
}

export function gripLining(sections,upper,material,sign){
 const {vertices,panels,index,uv}=layout(upper);
 const g=new T.BufferGeometry();
 const pos=new T.BufferAttribute(new Float32Array(uv.count*3),3).setUsage(T.DynamicDrawUsage);
 g.setIndex(index);g.setAttribute('uv',uv);g.setAttribute('position',pos);
 g.boundingSphere=new T.Sphere(new T.Vector3(),.245);
 const mesh=new T.Mesh(g,material);
 mesh.name=upper?'Handle / finger beds':'Shaft / finger beds';
 mesh.userData.gripPanels=panels;
 const broad=new T.Vector3(),narrow=new T.Vector3(),basis=new T.Matrix3();
 const start=new T.Vector3(0,.067,-.012),end=new T.Vector3(),lastEnd=new T.Vector3();
 const axis=new T.Vector3(),cross=new T.Vector3(),up=new T.Vector3();
 let last=Infinity,previous=Infinity,lastB=0,lastNY=0,lastNZ=0,lastLength=0;
 function align(matrix,y,z,slide,cuff){
  // Sprint blends are affine. The rendered shaft can get over 5% thinner,
  // so keep the scale and shear of its transverse section in glove space.
  basis.setFromMatrix4(matrix);
  broad.copy(sections.broad).applyMatrix3(basis);
  narrow.copy(sections.narrow).applyMatrix3(basis);
  const by=broad.dot(y),bz=broad.dot(z),ny=narrow.dot(y),nz=narrow.dot(z);
  const B=Math.hypot(by,bz),length=axis.copy(sections.axis).applyMatrix3(basis).length();
  if(B<1e-6||length<1e-6)return;
  const C=by/B,S=bz/B,phase=Math.atan2(bz,by)*N/TAU;
  end.setFromMatrixPosition(cuff);
  if(Math.abs(phase-last)<.002&&Math.abs(B-lastB)+Math.abs(ny-lastNY)+Math.abs(nz-lastNZ)<1e-4&&
     (!upper||Math.abs(previous-slide)<.000025&&Math.abs(length-lastLength)<1e-4)&&lastEnd.distanceToSquared(end)<1e-10)return;
  lastB=B;lastNY=ny;lastNZ=nz;lastLength=length;
  lastEnd.copy(end);
  previous=slide;last=phase;
  for(let i=0;i<vertices.length;i++){
   const {a,c,s,x,edge}=vertices[i];
   // Mirrored rigs have a negative basis determinant. Measure polar angle
   // in the shaft frame so a left shot contacts the same physical flats.
   const f=(sign*(a-phase)+N*3)%N,k=f|0,w=f-k;
   const h=(slide+x)/length;
   const ring=upper&&h>sections.start-.004?sections.wrap:sections.carbon;
   // Leave room for the chord between samples and shaft flex under load.
   let radius=ring[k]*(1-w)+ring[k+1]*w+(upper?.00028:.00038);
   if(upper&&h>sections.knob-.006)radius=Math.max(radius,.022*T.MathUtils.smoothstep(h,sections.knob-.006,sections.knob));
   // Radial sample in the rest section, mapped through both projected
   // axes. Taper to the original seam so the outer padding stays fixed.
   const u=(c*C+s*S)*radius*(1-edge),v=sign*(s*C-c*S)*radius*(1-edge);
   pos.setXYZ(i,x,u*by+v*ny+c*.030*edge,u*bz+v*nz+s*.030*edge);
  }
  axis.subVectors(end,start).normalize();
  cross.set(axis.y,-axis.x,0).normalize();
  up.crossVectors(axis,cross);
  let i=vertices.length;
  for(let j=0;j<=12;j++){
   const t=j/12,r=.035+.011*t+.0012*Math.sin(j*2.61);
   for(let k=0;k<=16;k++){
    const a=TAU*k/16;
    broad.copy(start).lerp(end,t).addScaledVector(cross,r*Math.cos(a)).addScaledVector(up,r*Math.sin(a));
    pos.setXYZ(i++,broad.x,broad.y,broad.z);
   }
  }
  pos.needsUpdate=true;g.computeVertexNormals();
 }
 return {align,mesh};
}
