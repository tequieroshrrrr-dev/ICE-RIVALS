import * as THREE from './vendor/three.module.js';

// Garments retain the original UV layout, skin weights and seam vertices.
// Measurements below are in the source character's bind space (1.12 at runtime).
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
function joint(mesh,name){const i=mesh.skeleton.bones.findIndex(b=>b.name===name);if(i<0)throw new Error(`Garment skeleton lacks ${name}`);return V().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);}
function segment(p,a,b){const d=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(d)/d.lengthSq(),0,1);return{center:a.clone().addScaledVector(d,t),t};}
function armsFor(mesh){return Object.fromEntries(['l','r'].map(side=>[side,{shoulder:joint(mesh,`upperarm_${side}`),elbow:joint(mesh,`lowerarm_${side}`),wrist:joint(mesh,`hand_${side}`)}]));}
function finish(geometry){geometry.attributes.position.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();}

/** Affine fields, blended over wide shoulder/elbow regions, preserve cloth folds. */
export function fitTailoredJersey(mesh,{goalie=false}={}){
  mesh.geometry=mesh.geometry.clone();const g=mesh.geometry,p=g.attributes.position,arms=armsFor(mesh),v=V(),original=p.array.slice();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);const side=v.x>=0?'l':'r',a=arms[side],u=segment(v,a.shoulder,a.elbow),f=segment(v,a.elbow,a.wrist);
    const neck=1-smooth(1.31,1.43,v.y)*(1-smooth(.065,.20,Math.abs(v.x)));
    const chest=smooth(.99,1.14,v.y),width=goalie?.22+.045*chest:.12+.055*chest,depth=goalie?.29+.035*chest:.17+.025*chest;
    const torso=V(v.x*width,0,(v.z-.027)*depth).multiplyScalar(neck);
    const sleeve=smooth(.145,.32,Math.abs(v.x)),axis=smooth(.25,.39,Math.abs(v.x));
    const radial=v.clone().sub(u.center).multiplyScalar(goalie?.29:.20).lerp(v.clone().sub(f.center).multiplyScalar((goalie?.24:.19)*(1-smooth(.50,.98,f.t))),axis);
    // The modest shoulder rise represents a pad beneath the raglan sleeve.
    // It fades out before the collar, axilla and elbow instead of creasing them.
    const shoulderLift=(goalie?.012:.008)*smooth(.105,.18,Math.abs(v.x))*(1-smooth(.27,.36,Math.abs(v.x)))*smooth(1.27,1.38,v.y);
    v.add(torso.lerp(radial,sleeve));v.y+=shoulderLift;p.setXYZ(i,v.x,v.y,v.z);
  }
  const seams=new Map();for(let i=0;i<p.count;i++){const key=[original[i*3],original[i*3+1],original[i*3+2]].map(x=>Math.round(x*1e6)).join(',');const ids=seams.get(key)||[];ids.push(i);seams.set(key,ids);}
  for(const ids of seams.values())if(ids.length>1){v.set(0,0,0);for(const id of ids)v.add(V().fromBufferAttribute(p,id));v.multiplyScalar(1/ids.length);for(const id of ids)p.setXYZ(id,v.x,v.y,v.z);}
  finish(g);g.deleteAttribute('hockeyPatternPosition');
  mesh.userData.uniformFit=goalie?'goalie-padded-tailoring':'skater-padded-tailoring';mesh.userData.fittedRestBounds={min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()};return arms;
}

function subdivide(geometry){
  const p=geometry.attributes.position,uv=geometry.attributes.uv,si=geometry.attributes.skinIndex,sw=geometry.attributes.skinWeight;
  const positions=Array.from(p.array),tex=uv?Array.from(uv.array):Array(p.count*2).fill(0),joints=Array.from(si.array),weights=Array.from(sw.array),edges=new Map(),indices=[];
  const midpoint=(a,b)=>{const key=a<b?`${a}:${b}`:`${b}:${a}`;if(edges.has(key))return edges.get(key);const id=positions.length/3;
    for(let k=0;k<3;k++)positions.push((positions[a*3+k]+positions[b*3+k])/2);for(let k=0;k<2;k++)tex.push((tex[a*2+k]+tex[b*2+k])/2);
    const w=new Map();for(const n of[a,b])for(let k=0;k<4;k++)w.set(joints[n*4+k],(w.get(joints[n*4+k])||0)+weights[n*4+k]/2);
    const merged=[...w].sort((a,b)=>b[1]-a[1]).slice(0,4),total=merged.reduce((s,a)=>s+a[1],0);for(let k=0;k<4;k++){joints.push(merged[k]?.[0]||0);weights.push((merged[k]?.[1]||0)/Math.max(total,1e-9));}edges.set(key,id);return id;};
  const ix=geometry.index?.array||Array.from({length:p.count},(_,i)=>i);for(let i=0;i<ix.length;i+=3){const[a,b,c]=[ix[i],ix[i+1],ix[i+2]],ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);indices.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));g.setIndex(indices);return g;
}

export function fitTailoredPants(mesh,{goalie=false}={}){
  mesh.geometry=subdivide(mesh.geometry);const p=mesh.geometry.attributes.position,v=V();
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);const thigh=1-smooth(.76,.90,v.y),side=Math.sign(v.x),legCenter=side*.112;
    // Separate thigh lobes, soft gusset and a fitted waistband. The previous
    // uniform whole-mesh scale had no leg-pad silhouette at all.
    const outside=smooth(.055,.16,Math.abs(v.x)),pad=thigh*outside;
    v.x*=1+(goalie?.065:.035)*(1-smooth(.87,.96,v.y));
    v.x+=(v.x-legCenter)*(goalie?.07:.045)*pad;
    v.z=.028+(v.z-.028)*(1+(goalie?.13:.085)*(1-smooth(.86,.96,v.y)));
    // Broad shallow sewn channels add a fabric cover over separate pads;
    // these are only 1.8 mm deep and cannot invert the source crotch.
    const front=smooth(.035,.10,v.z),sidePanel=Math.exp(-Math.pow((Math.abs(v.x)-.176)/.032,2));
    const lowerEdge=Math.exp(-Math.pow((v.y-.635)/.012,2));
    v.z-=.0018*front*outside*(sidePanel+lowerEdge);
    const panelU=(Math.abs(v.x)-.089)/.128,panelV=(v.y-.603)/.212;
    if(panelU>0&&panelU<1&&panelV>0&&panelV<1)v.z+=(goalie?.0065:.005)*Math.sin(panelU*Math.PI)*Math.sin(panelV*Math.PI)*front;
    p.setXYZ(i,v.x,v.y,v.z);
  }
  finish(mesh.geometry);mesh.userData.uniformFit=goalie?'goalie-padded-pants':'skater-padded-pants';
}

function attach(source,geometry,material,name){const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name=name;mesh.position.copy(source.position);mesh.quaternion.copy(source.quaternion);mesh.scale.copy(source.scale);mesh.bind(source.skeleton,source.bindMatrix.clone());mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.hockeyLayer='pants-tailoring';source.parent.add(mesh);return mesh;}

/** Project detail onto the actual garment triangles and interpolate its skin. */
function sampler(mesh){
  const g=mesh.geometry,p=g.attributes.position,n=g.attributes.normal,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,ix=g.index.array,ray=new THREE.Ray(),a=V(),b=V(),c=V(),hit=V(),bary=V(),triangle=new THREE.Triangle();
  return (origin,direction,lift=.0015)=>{
    ray.set(origin,direction);let closest=Infinity,best=null;
    for(let t=0;t<ix.length;t+=3){a.fromBufferAttribute(p,ix[t]);b.fromBufferAttribute(p,ix[t+1]);c.fromBufferAttribute(p,ix[t+2]);if(!ray.intersectTriangle(a,b,c,false,hit))continue;const distance=origin.distanceToSquared(hit);if(distance>=closest)continue;closest=distance;triangle.set(a,b,c).getBarycoord(hit,bary);best={point:hit.clone(),ids:[ix[t],ix[t+1],ix[t+2]],bary:bary.toArray()};}
    if(!best)return null;const normal=V(),skin=new Map();for(let k=0;k<3;k++){const id=best.ids[k],weight=best.bary[k];normal.addScaledVector(V().fromBufferAttribute(n,id),weight);for(let j=0;j<4;j++){const bone=si.getComponent(id,j);skin.set(bone,(skin.get(bone)||0)+sw.getComponent(id,j)*weight);}}
    const w=[...skin].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=w.reduce((s,e)=>s+e[1],0);normal.normalize();return{point:best.point.addScaledVector(normal,lift),normal,joints:Array.from({length:4},(_,k)=>w[k]?.[0]||0),weights:Array.from({length:4},(_,k)=>(w[k]?.[1]||0)/sum)};
  };
}
function geometryBuilder(){const positions=[],normals=[],uv=[],joints=[],weights=[],indices=[];return{positions,indices,add(s,point=s.point,u=0,v=0){const i=positions.length/3;positions.push(...point.toArray());normals.push(...s.normal.toArray());uv.push(u,v);joints.push(...s.joints);weights.push(...s.weights);return i;},finish(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;}};}

export function addPantsTailoring(pants,{team='RUS',goalie=false}={}){
  const sample=sampler(pants),stitches=geometryBuilder(),belt=geometryBuilder(),pieces=[];
  const front=(x,y,lift=.0018)=>sample(V(x,y,.65),V(0,0,-1),lift);
  const radial=(angle,y,centerX=0,lift=.002)=>{const d=V(Math.sin(angle),0,Math.cos(angle));return sample(V(centerX,y,.028).addScaledVector(d,.8),d.clone().negate(),lift);};
  function tube(samples,radius=.0011){samples=samples.filter(Boolean);const radialSegments=5;if(samples.length<2)return;const start=stitches.positions.length/3;
    for(let i=0;i<samples.length;i++){const s=samples[i],tangent=samples[Math.min(i+1,samples.length-1)].point.clone().sub(samples[Math.max(i-1,0)].point).normalize(),across=tangent.clone().cross(s.normal).normalize();for(let j=0;j<radialSegments;j++){const a=j/radialSegments*Math.PI*2,point=s.point.clone().addScaledVector(s.normal,Math.cos(a)*radius).addScaledVector(across,Math.sin(a)*radius);stitches.add(s,point,i/(samples.length-1),j/radialSegments);}}
    for(let i=0;i<samples.length-1;i++)for(let j=0;j<radialSegments;j++){const a=start+i*radialSegments+j,b=start+i*radialSegments+(j+1)%radialSegments,c=a+radialSegments,d=b+radialSegments;stitches.indices.push(a,b,c,b,d,c);}
  }
  // Separate thigh cover panels follow the curved source surface. Each has a
  // raised sewn perimeter, rounded corners and a small centre quilt depression.
  for(const side of[-1,1]){
    const centre=side*.153,half=.064,top=.815,bottom=.603,corner=.012,outline=[];
    const corners=[[centre+half-corner,top-corner,0],[centre-half+corner,top-corner,Math.PI/2],[centre-half+corner,bottom+corner,Math.PI],[centre+half-corner,bottom+corner,Math.PI*1.5]];
    // Rounded seam corners, plus sampled straight portions between them.
    for(let k=0;k<4;k++){
      const[x,y,angle]=corners[k];for(let i=0;i<=8;i++){const a=angle+i/8*Math.PI/2;outline.push(front(x+Math.cos(a)*corner,y+Math.sin(a)*corner,.0017));}
      const next=corners[(k+1)%4],a=angle+Math.PI/2,from=V(x+Math.cos(a)*corner,y+Math.sin(a)*corner,0),to=V(next[0]+Math.cos(next[2])*corner,next[1]+Math.sin(next[2])*corner,0);
      for(let i=1;i<12;i++){const p=from.clone().lerp(to,i/12);outline.push(front(p.x,p.y,.0017));}
    }outline.push(outline[0]);tube(outline,.00065);
    const seam=[];for(let i=0;i<=48;i++)seam.push(radial(side*1.18,.865-i/48*.275,side*.105,.002));tube(seam,.00105);
    // Two parallel stitches along the side seam read as construction, not
    // a high-contrast decorative racing stripe.
    const seam2=[];for(let i=0;i<=48;i++)seam2.push(radial(side*1.22,.865-i/48*.275,side*.105,.002));tube(seam2,.00065);
  }
  // Waist belt is a continuous 22 mm fabric band sampled against the shell.
  const beltRows=[];for(let j=0;j<2;j++){const row=[];for(let i=0;i<=96;i++){const s=radial(i/96*Math.PI*2,.929-j*.022,0,.0025);row.push(s?belt.add(s,s.point,i/96,j):null);}beltRows.push(row);}
  for(let i=0;i<96;i++){const[a,b,c,d]=[beltRows[0][i],beltRows[0][i+1],beltRows[1][i],beltRows[1][i+1]];if([a,b,c,d].some(x=>x===null))continue;belt.indices.push(a,c,b,b,c,d);}
  // Fly and short lace closure are fitted to the actual front skinning.
  for(const sign of[-1,1]){const line=[];for(let i=0;i<=24;i++)line.push(front(sign*.014,.914-i/24*.092,.003));tube(line,.0009);}
  for(let i=0;i<4;i++){const y=.908-i*.013,lace=[];for(let k=0;k<=6;k++)lace.push(front(-.014+k/6*.028,y-.008*k/6,.005));tube(lace,.0012);}
  const trim=new THREE.MeshStandardMaterial({color:team==='RUS'?'#a51c30':'#1b2028',roughness:.96,metalness:0});
  const beltMat=new THREE.MeshStandardMaterial({color:'#191c22',roughness:.97,metalness:0,side:THREE.DoubleSide});
  for(const[g,m,name]of[[stitches,trim,'pants-double-sewn-seams-and-fly'],[belt,beltMat,'pants-webbing-waistband']])if(g.indices.length)pieces.push(attach(pants,g.finish(),m,name));
  return pieces;
}

export function prepareSkaterUniform(humanRoot,{team='RUS'}={}){
  if(humanRoot.userData.skaterUniformPrepared)return humanRoot.userData.skaterUniformPrepared;
  let jersey,pants;humanRoot.traverse(o=>{if(o.isSkinnedMesh&&o.userData.hockeyLayer==='jersey')jersey=o;if(o.isSkinnedMesh&&o.userData.hockeyLayer==='shorts')pants=o;});
  if(!jersey||!pants)throw new Error('Skater uniform requires the skinned jersey and hockey pants');
  fitTailoredJersey(jersey);fitTailoredPants(pants);const details=addPantsTailoring(pants,{team});
  humanRoot.userData.skaterUniformPrepared={team,details:details.length};return{jersey,pants,details};
}
