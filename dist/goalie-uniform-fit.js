import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {fitTailoredJersey,fitTailoredPants,addPantsTailoring} from './skater-uniform-fit.js';

// The source character is 1.66 m before its existing 1.12 scale. All fitting
// below uses that source bind space, not animated world coordinates.
const uniformStates=new WeakMap();
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;

function joint(mesh,name){const i=mesh.skeleton.bones.findIndex(b=>b.name===name);if(i<0)throw new Error(`Goalie garment skeleton lacks ${name}`);return V().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()).applyMatrix4(mesh.bindMatrixInverse);}
function closestSegment(p,a,b){const d=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(d)/d.lengthSq(),0,1),center=a.clone().addScaledVector(d,t);return{center,t,distance:p.distanceTo(center),axis:d.normalize()};}
function armDescription(mesh){const r={};for(const side of['l','r'])r[side]={shoulder:joint(mesh,`upperarm_${side}`),elbow:joint(mesh,`lowerarm_${side}`),wrist:joint(mesh,`hand_${side}`)};return r;}

function garmentOutward(mesh,point,id,arms){
  const si=mesh.geometry.attributes.skinIndex,sw=mesh.geometry.attributes.skinWeight,names=mesh.skeleton.bones.map(b=>b.name);
  let arm=0,forearm=0;for(let k=0;k<4;k++){const name=names[si.getComponent(id,k)]||'',w=sw.getComponent(id,k);if(/^(upperarm|lowerarm|hand)_/.test(name))arm+=w;if(/^(lowerarm|hand)_/.test(name))forearm+=w;}
  const side=point.x>=0?'l':'r',a=arms[side],upper=closestSegment(point,a.shoulder,a.elbow),lower=closestSegment(point,a.elbow,a.wrist);
  const body=V(point.x,0,point.z-.027),u=point.clone().sub(upper.center),f=point.clone().sub(lower.center),t=arm>1e-6?clamp(forearm/arm,0,1):0;
  const limb=u.lerp(f,t);return body.normalize().lerp(limb.normalize(),arm).normalize();
}

function fitJersey(mesh){return fitTailoredJersey(mesh,{goalie:true});}
function fitPants(mesh){fitTailoredPants(mesh,{goalie:true});}

function skinCopy(source,geometry,material,name,layer){const mesh=new THREE.SkinnedMesh(geometry,material);mesh.name=name;mesh.position.copy(source.position);mesh.quaternion.copy(source.quaternion);mesh.scale.copy(source.scale);mesh.bind(source.skeleton,source.bindMatrix.clone());mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.userData.hockeyLayer=layer;mesh.userData.goalieUniform=name;source.parent.add(mesh);return mesh;}

/** Closed protective shells inherit the garment's actual skin weights. */
function shellPiece(source,ids,name,material,outer=.014,inner=.030){
  const g=source.geometry,p=g.attributes.position,n=g.attributes.normal,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,uv=g.attributes.uv,arms=armDescription(source);
  const isPants=source.userData.hockeyLayer==='shorts',outward=new Map();
  for(const id of new Set(ids)){const point=V().fromBufferAttribute(p,id);let d;
    if(isPants){const side=point.x>=0?'l':'r',axis=closestSegment(point,joint(source,`thigh_${side}`),joint(source,`calf_${side}`));d=point.clone().sub(axis.center).normalize();}
    else d=garmentOutward(source,point,id,arms);
    const normal=V().fromBufferAttribute(n,id),facing=d.dot(normal);outward.set(id,{d,facing});
  }
  // Shells occupy the outward-facing anatomical panels only. They do not
  // inherit collar undersides, concave crease walls or cloth fold reversals.
  ids=ids.filter((_,i)=>{const base=i-i%3;return ids.slice(base,base+3).every(id=>outward.get(id).facing>.50);});
  const vertices=[...new Set(ids)],lookup=new Map(vertices.map((v,i)=>[v,i])),positions=[],tex=[],joints=[],weights=[],sourceIndex=[],insets=[],index=[],edges=new Map(),count=vertices.length;
  for(const offset of[outer,inner])for(const id of vertices){const {d,facing}=outward.get(id),inset=offset/facing;positions.push(p.getX(id)-d.x*inset,p.getY(id)-d.y*inset,p.getZ(id)-d.z*inset);tex.push(uv?.getX(id)||0,uv?.getY(id)||0);sourceIndex.push(id);insets.push(offset);for(let k=0;k<4;k++){joints.push(si.getComponent(id,k));weights.push(sw.getComponent(id,k));}}
  for(let i=0;i<ids.length;i+=3){const a=lookup.get(ids[i]),b=lookup.get(ids[i+1]),c=lookup.get(ids[i+2]);index.push(a,b,c,c+count,b+count,a+count);for(const[x,y]of[[a,b],[b,c],[c,a]]){const key=x<y?`${x}:${y}`:`${y}:${x}`;if(edges.has(key))edges.delete(key);else edges.set(key,[x,y]);}}
  for(const[a,b]of edges.values())index.push(b,a,a+count,b,a+count,b+count);
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));geometry.setAttribute('garmentSourceIndex',new THREE.Uint16BufferAttribute(sourceIndex,1));geometry.setAttribute('garmentInset',new THREE.Float32BufferAttribute(insets,1));geometry.setIndex(index);geometry.computeVertexNormals();return skinCopy(source,geometry,material,name,'goalie-protection');
}

function addProtection(jersey,pants,arms){
  const foam=new THREE.MeshStandardMaterial({color:'#252b30',roughness:.94}),plate=new THREE.MeshStandardMaterial({color:'#57616a',roughness:.68}),parts=[];
  function pieces(source,choose){const p=source.geometry.attributes.position,ix=source.geometry.index?.array||Array.from({length:p.count},(_,i)=>i),groups=new Map(),c=V();
    for(let i=0;i<ix.length;i+=3){c.set(0,0,0);for(let k=0;k<3;k++)c.add(V().fromBufferAttribute(p,ix[i+k]));c.multiplyScalar(1/3);const name=choose(c);if(!name)continue;if(source===pants&&!Array.from({length:3},(_,k)=>choose(V().fromBufferAttribute(p,ix[i+k]))).every(Boolean))continue;const ids=groups.get(name)||[];ids.push(ix[i],ix[i+1],ix[i+2]);groups.set(name,ids);}
    for(const[name,ids]of groups)if(ids.length>18)parts.push(shellPiece(source,ids,name,/chest|back|thigh/.test(name)?plate:foam));
  }
  pieces(jersey,v=>{
    if(Math.abs(v.x)<.205&&v.y>1.025&&v.y<1.35){const row=Math.floor((v.y-1.025)/.082),col=Math.floor((v.x+.205)/.137);if(((v.y-1.025)%.082)<.006||((v.x+.205)%.137)<.005)return null;return`goalie-${v.z>.035?'chest':'back'}-plate-${row}-${col}`;}
    if(Math.abs(v.x)>.17){const side=v.x>0?'l':'r',a=arms[side],u=closestSegment(v,a.shoulder,a.elbow),f=closestSegment(v,a.elbow,a.wrist);if(Math.min(u.distance,f.distance)>.126)return null;if(u.distance<f.distance){if(u.t<.22)return`goalie-shoulder-cap-${side}`;if(u.t<.80)return`goalie-upper-arm-${side}`;}else if(f.t<.18)return`goalie-elbow-cap-${side}`;else if(f.t<.73)return`goalie-forearm-${side}`;}
    return null;
  });
  pieces(pants,v=>{
    if(v.y<=.59||v.y>=.82||Math.abs(v.x)<.108)return null;
    const side=v.x>0?'l':'r',axis=closestSegment(v,joint(pants,`thigh_${side}`),joint(pants,`calf_${side}`)),radial=v.clone().sub(axis.center),outward=radial.x*(side==='l'?1:-1);
    // The crotch and inner thigh are flexible gussets, not plate pockets.
    // Their concave faces cannot carry a thick solid inset without folds
    // projecting through the neighbouring leg when the hips flex.
    if(outward<.005)return null;
    return`goalie-thigh-${side}-${v.z>.025?'front':'side'}`;
  });
  // Chest/back remain separate closed plate islands but share a draw call;
  // do not submit twenty-four invisible-under-cloth batches per goalkeeper.
  for(const region of['chest','back']){const selected=parts.filter(p=>p.name.startsWith(`goalie-${region}-plate-`));if(selected.length<2)continue;const geometry=mergeGeometries(selected.map(p=>p.geometry),false);if(!geometry)continue;for(const p of selected){p.removeFromParent();parts.splice(parts.indexOf(p),1);}parts.push(skinCopy(jersey,geometry,plate,`goalie-${region}-protection`,'goalie-protection'));}
  return parts;
}

function addPantsBinding(pants,team){
  const g=pants.geometry,p=g.attributes.position,n=g.attributes.normal,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,canonical=new Map(),ids=[],edges=new Map(),ix=g.index.array;
  for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e5)).join(',');if(!canonical.has(key))canonical.set(key,i);ids.push(canonical.get(key));}
  for(let i=0;i<ix.length;i+=3)for(const[a0,b0]of[[ix[i],ix[i+1]],[ix[i+1],ix[i+2]],[ix[i+2],ix[i]]]){const a=ids[a0],b=ids[b0],key=a<b?`${a}:${b}`:`${b}:${a}`;if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);}
  const positions=[],uv=[],joints=[],weights=[],triangles=[];
  for(const[a,b]of edges.values()){
    if(!(p.getY(a)<.72&&p.getY(b)<.72||p.getY(a)>.89&&p.getY(b)>.89))continue;
    const base=positions.length/3,up=p.getY(a)>.89?-.009:.009;
    for(const[id,offset]of[[a,0],[b,0],[a,up],[b,up]]){positions.push(p.getX(id)+n.getX(id)*.0015,p.getY(id)+offset+n.getY(id)*.0015,p.getZ(id)+n.getZ(id)*.0015);uv.push(0,offset?1:0);for(let k=0;k<4;k++){joints.push(si.getComponent(id,k));weights.push(sw.getComponent(id,k));}}
    triangles.push(base,base+1,base+2,base+1,base+3,base+2);
  }
  if(!triangles.length)return null;const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(joints,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));geometry.setIndex(triangles);geometry.computeVertexNormals();
  return skinCopy(pants,geometry,new THREE.MeshStandardMaterial({color:team==='RUS'?'#731e2a':'#171d23',roughness:.91,side:THREE.DoubleSide}),'goalie-pants-sewn-bindings','goalie-pants-detail');
}

/** Call once, before jersey UV preparation and team decoration. */
export function prepareGoalieUniform(humanRoot,{team='RUS'}={}){
  if(humanRoot.userData.goalieUniformPrepared)return humanRoot.userData.goalieUniformPrepared;
  let jersey,pants;humanRoot.traverse(o=>{if(o.isSkinnedMesh&&o.userData.hockeyLayer==='jersey')jersey=o;if(o.isSkinnedMesh&&o.userData.hockeyLayer==='shorts')pants=o;});
  if(!jersey||!pants)throw new Error('Goalie uniform requires the fitted jersey and skinned pants');
  const arms=fitJersey(jersey);fitPants(pants);const protection=addProtection(jersey,pants,arms),binding=addPantsBinding(pants,team),tailoring=addPantsTailoring(pants,{team,goalie:true});
  const result={team,jersey,pants,protection,binding,tailoring,protectionCount:protection.length};
  // Do not store scene-object references in exported glTF userData.
  humanRoot.userData.goalieUniformPrepared={team,protectionCount:protection.length};
  uniformStates.set(humanRoot,result);return result;
}


/**
 * Call after skeletal posing and correctJerseyClearance. Segmented soft chest,
 * arm and thigh protection follows the actual cloth interior at joint bends.
 * It never pushes the outer jersey into a box to conceal intersections.
 */
export function updateGoalieUniform(rig){
  const state=uniformStates.get(rig.human?.root);if(!state)return;
  state.jersey.skeleton.update();const matrices=state.jersey.skeleton.boneMatrices,versions=[state.jersey.geometry.attributes.position.version,state.pants.geometry.attributes.position.version];
  let unchanged=state.signature&&versions.every((v,i)=>v===state.versions[i]);
  if(unchanged)for(let i=0;i<matrices.length;i++)if(Math.abs(matrices[i]-state.signature[i])>1e-6){unchanged=false;break;}
  if(unchanged)return;state.signature=Float32Array.from(matrices);state.versions=versions;
  for(const source of[state.jersey,state.pants]){
    const pieces=state.protection.filter(p=>source===state.pants?p.name.includes('thigh'):!p.name.includes('thigh'));
    if(!pieces.length)continue;source.skeleton.update();const p=source.geometry.attributes.position,index=source.geometry.index.array;
    // Keep runtime arrays out of userData (which glTF exporters serialize).
    if(!state.work)state.work=new Map();let work=state.work.get(source);
    if(!work){const positions=Array.from({length:p.count},()=>V()),normals=positions.map(()=>V()),palette=[],lookup=new Map(),groups=new Uint16Array(p.count),si=source.geometry.attributes.skinIndex,sw=source.geometry.attributes.skinWeight;
      for(let i=0;i<p.count;i++){const joints=[],weights=[];for(let k=0;k<4;k++){joints.push(si.getComponent(i,k));weights.push(sw.getComponent(i,k));}const key=joints.join(',')+'|'+weights.join(',');let g=lookup.get(key);if(g===undefined){g=palette.length;lookup.set(key,g);palette.push({joints,weights,transform:new THREE.Matrix4(),inverse:new THREE.Matrix4()});}groups[i]=g;}
      // A repeated weight tuple has one linear skin transform. Reuse it for
      // all seam vertices instead of multiplying four bone matrices per vertex.
      // Keep Three.js's morph-aware path for sources with position morphs.
      const groupedSkin=!source.geometry.morphAttributes.position?.length;
      work={positions,normals,palette,groups,ab:V(),ac:V(),point:V(),blend:new THREE.Matrix4(),groupedSkin};state.work.set(source,work);
    }
    const {positions,normals,palette,groups,ab,ac,point,blend}=work;
    // The inverse is also needed below for the protective shell, so derive
    // both directions once instead of building a second skinning palette.
    for(const entry of palette){blend.elements.fill(0);for(let k=0;k<4;k++){if(!entry.weights[k])continue;const offset=entry.joints[k]*16;for(let j=0;j<16;j++)blend.elements[j]+=source.skeleton.boneMatrices[offset+j]*entry.weights[k];}entry.transform.copy(source.bindMatrixInverse).multiply(blend).multiply(source.bindMatrix);entry.inverse.copy(entry.transform).invert();}
    for(let i=0;i<p.count;i++){if(work.groupedSkin)positions[i].fromBufferAttribute(p,i).applyMatrix4(palette[groups[i]].transform);else source.getVertexPosition(i,positions[i]);normals[i].set(0,0,0);}
    for(let i=0;i<index.length;i+=3){const a=index[i],b=index[i+1],c=index[i+2];ab.copy(positions[b]).sub(positions[a]);ac.copy(positions[c]).sub(positions[a]);ab.cross(ac);normals[a].add(ab);normals[b].add(ab);normals[c].add(ab);}
    for(const n of normals)n.normalize();
    let minGap=Infinity,corrected=0;
    for(const piece of pieces){const position=piece.geometry.attributes.position,sourceIds=piece.geometry.attributes.garmentSourceIndex,insets=piece.geometry.attributes.garmentInset;
      for(let i=0;i<position.count;i++){const id=sourceIds.getX(i),gap=insets.getX(i);point.copy(positions[id]).addScaledVector(normals[id],-gap).applyMatrix4(palette[groups[id]].inverse);position.setXYZ(i,point.x,point.y,point.z);minGap=Math.min(minGap,gap);corrected++;}
      position.needsUpdate=true;piece.geometry.computeVertexNormals();piece.geometry.computeBoundingSphere();
    }
    state.clearance={vertices:corrected,minCorrespondingSurfaceGapM:minGap};
  }
}
