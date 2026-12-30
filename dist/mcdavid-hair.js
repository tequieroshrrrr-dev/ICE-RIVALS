import * as T from './vendor/three.module.js';
let strandTexture,scalpTexture;
function scalpDetail(){
 if(scalpTexture)return scalpTexture;
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const c=canvas.getContext('2d');c.fillStyle='#bababa';c.fillRect(0,0,512,512);
 let seed=8478402;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<2600;i++){const x=rnd()*512,y=rnd()*512,v=120+Math.floor(rnd()*125);c.strokeStyle=`rgb(${v},${v},${v})`;c.lineWidth=.4+rnd()*.65;c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+3,y+9,x+7,y+20,x+10,y+32+rnd()*24);c.stroke();}
 scalpTexture=new T.CanvasTexture(canvas);scalpTexture.colorSpace=T.SRGBColorSpace;scalpTexture.wrapS=T.RepeatWrapping;scalpTexture.anisotropy=8;return scalpTexture;
}
function texture(){
 if(strandTexture)return strandTexture;const canvas=document.createElement('canvas');canvas.width=128;canvas.height=256;const context=canvas.getContext('2d'),data=context.createImageData(128,256);let seed=8478402;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},tones=Array.from({length:128},()=>.65+random()*.35);
 for(let y=0;y<256;y++)for(let x=0;x<128;x++){const t=y/255,u=(x-63.5)/64,taper=Math.max(.01,Math.sin(Math.PI*(.10+.90*t))**.45),edge=1-T.MathUtils.smoothstep(Math.abs(u),taper*.65,taper),fibre=(Math.sin(x*3.31+Math.sin(y*.027)*.3)*.5+.5),tip=1-T.MathUtils.smoothstep(t,.83,1),i=(y*128+x)*4,v=Math.round(255*tones[x]*(.8+.2*fibre));data.data[i]=data.data[i+1]=data.data[i+2]=v;data.data[i+3]=Math.round(255*edge*tip*(.35+.65*fibre));}
 context.putImageData(data,0,0);strandTexture=new T.CanvasTexture(canvas);strandTexture.colorSpace=T.SRGBColorSpace;strandTexture.anisotropy=4;return strandTexture;
}
// Swept ribbons with feathered fibre alpha, bound to the existing head bone.
export function createMcDavidHair(body,params,baseFactory){
 const group=baseFactory(body,{...params,hair:'swept',hairStrands:0,smoothHairline:true});group.name='mcdavid-layered-groom';
 for(const cap of group.children){if(!cap.isMesh)continue;const p=cap.geometry.attributes.position,uv=[];for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i)-1.565,z=p.getZ(i)-.03;uv.push(.5+Math.atan2(x,z)/(2*Math.PI),Math.acos(T.MathUtils.clamp(y/Math.hypot(x,y,z),-1,1))/Math.PI);}cap.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));cap.material.map=scalpDetail();cap.material.bumpMap=scalpDetail();cap.material.bumpScale=.00035;cap.material.roughness=.72;cap.material.needsUpdate=true;}
 const scalpGeometry=body.geometry.clone(),position=scalpGeometry.attributes.position,index=scalpGeometry.index?.array||Array.from({length:position.count},(_,i)=>i),tri=[];
 for(let i=0;i<index.length;i+=3)if([index[i],index[i+1],index[i+2]].every(k=>position.getY(k)>1.50))tri.push(index[i],index[i+1],index[i+2]);scalpGeometry.setIndex(tri);
 const scalpMaterial=new T.MeshBasicMaterial({side:T.DoubleSide}),scalp=new T.Mesh(scalpGeometry,scalpMaterial);scalp.updateMatrixWorld(true);const center=new T.Vector3(0,1.565,.03),ray=new T.Raycaster(),surfaceCache=new Map();
 const surface=u=>{const key=u.toArray().map(v=>Math.round(v*400)).join(':');if(surfaceCache.has(key))return surfaceCache.get(key).clone();ray.set(center.clone().addScaledVector(u,.3),u.clone().negate());const hit=ray.intersectObject(scalp,false)[0],p=hit?hit.point:center.clone().addScaledVector(u,.095);surfaceCache.set(key,p.clone());return p;};
 let seed=8478402;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},P=[],N=[],UV=[],C=[],J=[],W=[],I=[],head=Math.max(0,body.skeleton.bones.findIndex(b=>b.name==='head')),base=new T.Color(params.hairColor||'#59402b'),count=params.hairStrands===0?180:1200;
 for(let lock=0;lock<count;lock++){
  const a=random()*Math.PI*2,line=1.54+Math.max(0,Math.cos(a))*(.083+(params.hairlineMM||0)*.001)+Math.sin(a)**2*.003-Math.max(0,-Math.cos(a))*.012,end=Math.acos(T.MathUtils.clamp((line-center.y)/.10,-.95,.95)),theta=.05+random()*(end-.05),u=new T.Vector3(.084*Math.sin(theta)*Math.sin(a),.10*Math.cos(theta),.109*Math.sin(theta)*Math.cos(a)).normalize(),top=u.y>.55,flow=top?new T.Vector3(.55,0,-1):new T.Vector3(.10,-.65,-.45),tangent=flow.addScaledVector(u,-flow.dot(u)).normalize(),across=new T.Vector3().crossVectors(tangent,u).normalize(),length=top?.24+random()*.24:.08+random()*.09,width=top?.00065+random()*.0008:.0005+random()*.0006,tone=base.clone().multiplyScalar(.90+random()*.65),begin=P.length/3,steps=8;
  for(let j=0;j<=steps;j++){const t=j/steps,dir=u.clone().multiplyScalar(Math.cos(length*t)).addScaledVector(tangent,Math.sin(length*t)).normalize(),p=surface(dir).addScaledVector(dir,.0045+Math.sin(Math.PI*t)*(top?.007+random()*.001:.0015)),normal=dir.clone();
   for(let side=0;side<2;side++){const q=p.clone().addScaledVector(across,(side?1:-1)*width);P.push(...q.toArray());N.push(...normal.toArray());UV.push(side,t);C.push(tone.r,tone.g,tone.b);J.push(head,0,0,0);W.push(1,0,0,0);}
   if(j){const k=begin+j*2;I.push(k-2,k-1,k,k-1,k+1,k);}
  }
 }
 const geometry=new T.BufferGeometry();for(const [name,data,size,Type]of [['position',P,3,Float32Array],['normal',N,3,Float32Array],['uv',UV,2,Float32Array],['color',C,3,Float32Array],['skinIndex',J,4,Uint16Array],['skinWeight',W,4,Float32Array]])geometry.setAttribute(name,new T.BufferAttribute(new Type(data),size));geometry.setIndex(I);
 const material=new T.MeshStandardMaterial({map:texture(),vertexColors:true,color:0xffffff,roughness:.62,metalness:0,side:T.FrontSide,alphaTest:.32}),mesh=new T.SkinnedMesh(geometry,material);mesh.name='mcdavid-feathered-hair-strands';mesh.bind(body.skeleton,body.bindMatrix.clone());mesh.frustumCulled=false;group.add(mesh);scalpGeometry.dispose();scalpMaterial.dispose();return group;
}





