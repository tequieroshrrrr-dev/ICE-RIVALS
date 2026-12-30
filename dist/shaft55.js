import * as T from './vendor/three.module.js';
import {profiles} from './assets/ir40/profiles.js';

const V=T.Vector3,cache=new WeakMap(),rows=32,sides=16;
const trims={DRIVE:'e98439',TOUCH:'d5c695',ANCHOR:'00ad99',FLICK:'2b956e',VECTOR:'3079e0',PIVOT:'38b6e6'};
const families=Object.keys(trims);
let finish;
function carbon(){
 if(finish)return finish;
 // One atlas for all six IR40 finishes. No per-player canvas or upload.
 let map=null;
 if(typeof document!=='undefined'){
  const c=document.createElement('canvas');c.width=2048;c.height=96*families.length;
  const ctx=c.getContext('2d');
  if(ctx){
   families.forEach((model,i)=>{
    const y=96*i;
    const paint=Object.values(profiles).find(p=>p.stick_profile.model===model).stick_profile;
    const main='#'+paint.accent,trim='#'+trims[model],dark='#131c2a';
    const gradient=ctx.createLinearGradient(0,y,2048,y+360);
    for(const [t,col] of [[0,dark],[.08,'#293345'],[.18,main],[.23,main],[.244,dark],[.53,'#243147'],
      [.55,main],[.56,dark],[.57,main],[.58,dark],[.68,dark],[.76,trim],[.8,dark],[1,'#273349']]){
     gradient.addColorStop(t,col);
    }
    ctx.fillStyle=gradient;ctx.fillRect(0,y,2048,96);
    for(let row=0;row<96;row+=4)for(let x=-(row%16);x<c.width;x+=12){
     ctx.fillStyle='#080b1228';ctx.fillRect(x,y+row,6,4);
     ctx.fillStyle='#ffffff12';ctx.fillRect(x+6,y+row,6,1);
    }
    ctx.fillStyle=main;ctx.fillRect(0,y,2048,6);ctx.fillRect(0,y+90,2048,6);
    for(let k=0;k<9;k++){
     const x=240+k*25;
     ctx.beginPath();ctx.moveTo(x,y+6);ctx.lineTo(x+10,y+6);
     ctx.lineTo(x+58,y+90);ctx.lineTo(x+48,y+90);
     ctx.fillStyle='#161e2ace';ctx.fill();
    }
    ctx.font='italic 900 68px Arial';ctx.fillStyle='#ffffff';ctx.textBaseline='middle';
    ctx.fillText(model,560,y+51);
    ctx.font='italic 900 39px Arial';ctx.fillText('IR  /  '+model,1630,y+50);
   });
   map=new T.CanvasTexture(c);map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  }
 }
 finish=new T.MeshStandardMaterial({name:'IR / carbon twill',map,vertexColors:true,roughness:.34,metalness:.25});
 return finish;
}

// Tape lengths and heel locations vary by player. In these IR40 meshes the
// grip wraps have short axial edges. The first long strip starts where the
// tape ends. The final section before the heel is a complete transverse ring.
function cutShaft(g,origin,axis){
 const {position:p,skinIndex:j,skinWeight:w}=g.attributes,index=g.index.array;
 const d=new Float32Array(p.count);
 let start=Infinity,end=Infinity;
 for(let i=0;i<p.count;i++){
  const joint=j.getX(i);
  if(joint!==10&&joint!==18)continue;
  const t=d[i]=(origin.x-p.getX(i))*axis.x+(origin.y-p.getY(i))*axis.y+(origin.z-p.getZ(i))*axis.z;
  if(t>1.36&&t<1.42)end=Math.min(end,t);
 }
 for(let k=0;k<index.length;k+=3){
  const a=d[index[k]];if(!a||a>.5)continue;
  const b=d[index[k+1]],c=d[index[k+2]],low=Math.min(a,b,c),high=Math.max(a,b,c);
  if(low>.001&&high>.07&&high-low>.036)start=Math.min(start,low);
 }
 if(!(start<.15&&end<1.42))return null;
 let weight=0,n=0;
 for(let i=0;i<p.count;i++)if(Math.abs(d[i]-end)<.001&&j.getX(i)===18){weight+=w.getX(i);n++;}
 if(!n)return null;
 const keep=[];
 for(let k=0;k<index.length;k+=3){
  const i=index[k],j=index[k+1],l=index[k+2];
  if(d[i]&&d[j]&&d[l]&&Math.max(d[i],d[j],d[l])>start+.006&&Math.min(d[i],d[j],d[l])<end-.002)continue;
  keep.push(i,j,l);
 }
 g.setIndex(keep);
 return {start,end,heelWeight:weight/n};
}

export function replaceShaft(actor){
 const profile=actor.profile.stick_profile;
 if(profile.goal||+profile.id===8471214)return null;
 if(cache.has(actor))return cache.get(actor);
 const sign=actor.profile.hand==='R'?1:-1;
 const base=new V(sign*.198981,1.033184,.413663);
 const axis=new V(sign*.68968693,.71767463,-.09630714).normalize();
 const cut=cutShaft(actor.mesh.geometry,base,axis);
 if(!cut)return null;
 const {start,end,heelWeight}=cut;
 const broad=new V(-axis.y,axis.x,0).normalize().applyAxisAngle(axis,sign*.083);
 const narrow=axis.clone().cross(broad);
 const family=families.indexOf(profile.model);
 const material=carbon();
 const accent=new T.Color('#'+profile.accent),secondary=new T.Color('#'+trims[profile.model]);
 const dark=new T.Color(0x1b2231);
 const count=(rows+1)*sides,g=new T.BufferGeometry(),indices=[];
 const attribute=size=>new T.BufferAttribute(new Float32Array(size*count),size);
 const position=attribute(3).setUsage(T.DynamicDrawUsage),uv=attribute(2),color=attribute(3);
 const points=[],rings=[];
 for(let r=0;r<=rows;r++){
  const t=r/rows,d=T.MathUtils.lerp(start-.005,end+.008,t);
  const taper=T.MathUtils.smoothstep(d,.72,end);
  const width=.0145-.0015*taper,depth=.0102-.0028*taper,radius=.0026-.0005*taper;
  const center=base.clone().addScaledVector(axis,-d);
  const load=T.MathUtils.clamp((center.y-.27)/.35,0,1);
  rings.push({center,mix:heelWeight*T.MathUtils.smoothstep(d,.72,end+.008),
   draw:T.MathUtils.smoothstep(d,end-.032,end+.008),flex:4*load*(1-load)*T.MathUtils.smoothstep(d,.72,.89)});
  for(let s=0;s<sides;s++){
   const corner=s>>2,angle=(corner+(s%4)/3)*Math.PI/2;
   const x=(corner===0||corner===3?1:-1)*(width-radius)+radius*Math.cos(angle);
   const y=(corner<2?1:-1)*(depth-radius)+radius*Math.sin(angle);
   points.push(center.clone().addScaledVector(broad,x).addScaledVector(narrow,y));
   const i=r*sides+s,v=.5-.5*Math.sign(y)*x/width;
   uv.setXY(i,1-t,(family+.025+.95*v)/families.length);
   const band=t+.045*(v-.5),paint=dark.clone();
   if(band<.18)paint.lerp(secondary,T.MathUtils.smoothstep(band,.015,.09)*(1-T.MathUtils.smoothstep(band,.14,.18)));
   else if((band>.33&&band<.4)||(band>.58&&band<.89))paint.lerp(accent,.95);
   else if(band>.46&&band<.5)paint.lerp(secondary,.76);
   if(material.map)paint.setScalar(1);
   if(Math.abs(x)>.995*width)paint.multiplyScalar(.18);
   color.setXYZ(i,paint.r,paint.g,paint.b);
   if(r){
    const a=i-sides,b=(r-1)*sides+(s+1)%sides;
    indices.push(a,i,b,b,i,b+sides);
   }
  }
 }
 // Cap both overlaps to keep the shaft watertight in close-ups.
 for(let i=1;i<sides-1;i++){
  const k=rows*sides;
  indices.push(0,i,i+1,k,k+i+1,k+i);
 }
 g.setIndex(indices);g.setAttribute('position',position);g.setAttribute('uv',uv);g.setAttribute('color',color);
 const shell=new T.Mesh(g,material);shell.name='IR / '+profile.model+' carbon shaft';
 shell.castShadow=shell.receiveShadow=true;shell.frustumCulled=false;
 actor.mesh.add(shell);
 // One common blend and deflection per cross-section, never per face.
 // CPU positions also drive the shadow pass, inspection and ray tests.
 const a=new V(),b=new V(),heelDelta=new V(),offset=new V();
 function update(){
  const handle=actor.bones[10].matrix,blade=actor.bones[18].matrix,bend=actor.detail33?.value?.z||0;
  const drawWeight=actor.drawGrip56?1-(1-actor.drawGrip56)**8:0;
  // Orient the sections towards the blade, but transfer only the
  // displacement at the heel to the centreline. Blending two rotations
  // about different pivots bent unloaded carbon by 8 cm on a backhand.
  // The actual shot flex below and both endpoint joins stay unchanged.
  const heel=rings[rows].center;
  heelDelta.copy(heel).applyMatrix4(blade).sub(a.copy(heel).applyMatrix4(handle));
  for(let r=0;r<=rows;r++){
   const {mix,flex,draw,center}=rings[r];
   // In a faceoff the handle pivots far across a planted blade. Keep
   // the shaft straight and blend only the last ring into the heel.
   const weight=drawWeight?mix*T.MathUtils.lerp(1,draw,drawWeight):mix;
   if(weight){
    offset.copy(center).applyMatrix4(handle).sub(a.copy(center).applyMatrix4(blade))
     .add(heelDelta).multiplyScalar(weight);
   }
   for(let i=r*sides;i<(r+1)*sides;i++){
    a.copy(points[i]);a.z-=bend*flex;
    b.copy(a).applyMatrix4(blade);
    a.applyMatrix4(handle).lerp(b,weight);
    if(weight)a.add(offset);
    position.setXYZ(i,a.x,a.y,a.z);
   }
  }
  position.needsUpdate=true;g.computeVertexNormals();g.boundingSphere=null;g.boundingBox=null;
 }
 const result={shell,update};cache.set(actor,result);update();
 return result;
}

