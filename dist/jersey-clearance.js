import {findBaseGarments} from './garment-selection.js';
import {createSkinPositionCache} from './skin-position-cache.js';
import {createPartialNormalUpdater,createSectionEdges,updateRectangularSections} from './garment-derived-geometry.js';
import * as T from './vendor/three.module.js';

// Pose-space garment clearance over the actual deformed pants. This is a
// geometric collision correction, not a cloth dynamics/mocap simulation.
const ROWS=24,SECTORS=48,TAU=Math.PI*2;
const IDENTITY=new T.Matrix4();
const cross=(ax,az,bx,bz)=>ax*bz-az*bx;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const RAY_X=new Float64Array(SECTORS),RAY_Z=new Float64Array(SECTORS);
for(let i=0;i<SECTORS;i++){const angle=i/SECTORS*TAU;RAY_X[i]=Math.cos(angle);RAY_Z[i]=Math.sin(angle);}

const boxDistanceSquared=(v,min,max)=>{const x=Math.max(min.x-v.x,0,v.x-max.x),y=Math.max(min.y-v.y,0,v.y-max.y),z=Math.max(min.z-v.z,0,v.z-max.z);return x*x+y*y+z*z;};
function makeHierarchy(pants,triangles){
  const p=pants.geometry.attributes.position,nodes=[],centers=[];
  for(let i=0;i<triangles.length;i+=3){const c=new T.Vector3();for(let k=0;k<3;k++)c.add(new T.Vector3().fromBufferAttribute(p,triangles[i+k]/3));centers.push(c.multiplyScalar(1/3));}
  function build(ids){
    const min=new T.Vector3(Infinity,Infinity,Infinity),max=new T.Vector3(-Infinity,-Infinity,-Infinity);for(const id of ids){min.min(centers[id]);max.max(centers[id]);}
    const node={min,max,left:-1,right:-1,ids:null};
    if(ids.length<=8)node.ids=ids;
    else {const d=max.clone().sub(min),axis=d.x>d.y&&d.x>d.z?'x':d.y>d.z?'y':'z';ids.sort((a,b)=>centers[a][axis]-centers[b][axis]);const mid=ids.length>>1;node.left=build(ids.slice(0,mid));node.right=build(ids.slice(mid));}
    nodes.push(node);return nodes.length-1;
  }
  build(Array.from({length:centers.length},(_,i)=>i));return nodes;
}
function closestExterior(w,v){
  const {bvh,surfaces,queryStack,queryDistances,candidate,nearest}=w;let best=Infinity,closest;
  // The query point is fixed within this search. Reuse the two box distances
  // already calculated when each pair of children is ordered on the stack.
  let count=1;queryStack[0]=bvh.length-1;queryDistances[0]=0;
  while(count){
    if(queryDistances[--count]>=best)continue;
    const node=bvh[queryStack[count]];
    if(node.ids){for(const id of node.ids){const s=surfaces[id];if(!s.exterior||boxDistanceSquared(v,s.min,s.max)>=best)continue;s.tri.closestPointToPoint(v,candidate);const d=candidate.distanceToSquared(v);if(d<best){best=d;closest=s;nearest.copy(candidate);}}}
    else {
      const left=bvh[node.left],right=bvh[node.right],dl=boxDistanceSquared(v,left.min,left.max),dr=boxDistanceSquared(v,right.min,right.max);
      if(dl<dr){
        if(dr<best){queryStack[count]=node.right;queryDistances[count++]=dr;}
        if(dl<best){queryStack[count]=node.left;queryDistances[count++]=dl;}
      }else{
        if(dl<best){queryStack[count]=node.left;queryDistances[count++]=dl;}
        if(dr<best){queryStack[count]=node.right;queryDistances[count++]=dr;}
      }
    }
  }
  return closest;
}

function prepareWork(c,h){
  const {jersey,pants,ids}=c,si=jersey.geometry.attributes.skinIndex,sw=jersey.geometry.attributes.skinWeight;
  const palette=[],lookup=new Map(),skinGroups=new Uint32Array(ids.length),usedBones=new Set();
  let positive=true;
  // Several seam vertices have the exact same skin weights. Reuse their
  // transforms without quantizing weights or changing the skinning result.
  for(let i=0;i<ids.length;i++){
    const id=ids[i],joints=[],weights=[];
    for(let k=0;k<4;k++){joints.push(si.getComponent(id,k)*16);weights.push(sw.getComponent(id,k));}
    if(!weights.some(v=>v>0))positive=false;
    for(let k=0;k<4;k++){
      if(weights[k])usedBones.add(joints[k]);
      if(!Number.isFinite(weights[k])||weights[k]<0)positive=false;
    }
    const key=joints.join(',')+'|'+weights.join(',');let group=lookup.get(key);
    if(group===undefined){group=palette.length;lookup.set(key,group);palette.push({joints,weights,transform:new T.Matrix4(),inverse:new T.Matrix4(),frame:-1,inverseFrame:-1});}
    skinGroups[i]=group;
  }
  const index=pants.geometry.index,count=index?index.count:pants.geometry.attributes.position.count;
  const triangles=new Uint32Array(count);for(let i=0;i<count;i++)triangles[i]=(index?index.getX(i):i)*3;
  const surfaces=Array.from({length:count/3},()=>({tri:new T.Triangle(),normal:new T.Vector3(),min:new T.Vector3(),max:new T.Vector3()}));
  const bvh=makeHierarchy(pants,triangles),depth=Math.ceil(Math.log2(bvh.length))+2;
  return c.work={normalUpdater:createPartialNormalUpdater(jersey.geometry,ids),sectionEdges:createSectionEdges(triangles),pantsSkin:createSkinPositionCache(pants),points:new Float64Array(pants.geometry.attributes.position.count*3),triangles,
    positive,usedBones:[...usedBones],heights:new Float64Array(jersey.skeleton.bones.length*16),
    boundsX:new Float32Array(ROWS),boundsZ:new Float32Array(ROWS),table:new Float32Array(ROWS*SECTORS),safe:new Float32Array(ROWS*SECTORS),
    signature:new Float64Array(80),signatureBones:['pelvis','thigh_l','thigh_r','spine_01','spine_02'].map(n=>h.bones.get(n)),
    inv:new T.Matrix4(),pantsMatrix:new T.Matrix4(),jerseyMatrix:new T.Matrix4(),prefix:new T.Matrix4(),blend:new T.Matrix4(),
    pelvis:new T.Vector3(),v:new T.Vector3(),nearest:new T.Vector3(),candidate:new T.Vector3(),surfaces,bvh,queryStack:new Uint32Array(depth),queryDistances:new Float64Array(depth),palette,skinGroups,frame:0};
}

export function correctJerseyClearance(rig,{matricesCurrent=false}={}){
  if(!rig.human.gear.skates.L.userData.fittedAsset)return;
  const h=rig.human;
  if(!h.jerseyClearance){
    const {jersey,pants}=findBaseGarments(h.root);
    if(!jersey||!pants)return;
    jersey.geometry=jersey.geometry.clone();const rest=jersey.geometry.attributes.position.array.slice(),ids=[];
    for(let i=0;i<rest.length/3;i++)if(rest[i*3+1]<1.11&&Math.abs(rest[i*3])<.30)ids.push(i);
    const seams=new Map();for(let i=0;i<rest.length/3;i++){const key=[rest[i*3],rest[i*3+1],rest[i*3+2]].map(v=>Math.round(v*1e5)).join(',');const row=seams.get(key)||[];row.push(i);seams.set(key,row);}
    h.jerseyClearance={jersey,pants,rest,ids,seams:[...seams.values()].filter(v=>v.length>1),signature:null};
  }
  const c=h.jerseyClearance,{jersey,pants,rest,ids}=c,fast=rig.gameplayDetail==='far',profileStart=performance.now();
  const w=c.work||prepareWork(c,h);let same=!!c.signature&&c.fast===fast;
  // The renderer already updates the posed hierarchy before this solver.
  // Standalone/editor callers refresh the anatomical subtree only: rigid
  // skates, gloves and their detailed meshes are not clearance inputs.
  if(!matricesCurrent){rig.group.updateWorldMatrix(true,false);h.root.updateMatrixWorld(true);}
  w.inv.copy(rig.group.matrixWorld).invert();
  for(let i=0;i<w.signatureBones.length;i++){
    const elements=w.blend.copy(w.inv).multiply(w.signatureBones[i].matrixWorld).elements;
    for(let j=0;j<16;j++){const offset=i*16+j;if(!c.signature||!(Math.abs(elements[j]-c.signature[offset])<.0002))same=false;}
  }
  if(same)return;
  for(let i=0;i<w.signatureBones.length;i++)w.signature.set(w.blend.copy(w.inv).multiply(w.signatureBones[i].matrixWorld).elements,i*16);
  c.signature=w.signature;c.fast=fast;
  pants.skeleton.update();jersey.skeleton.update();
  const {inv,pantsMatrix,jerseyMatrix,prefix,blend,pelvis,v,nearest,candidate,surfaces,points,triangles,table,safe,palette,skinGroups}=w;
  pantsMatrix.copy(inv).multiply(pants.matrixWorld);jerseyMatrix.copy(inv).multiply(jersey.matrixWorld);
  prefix.copy(jerseyMatrix).multiply(jersey.bindMatrixInverse);
  pelvis.setFromMatrixPosition(h.bones.get('pelvis').matrixWorld).applyMatrix4(inv);const centerX=pelvis.x,centerZ=pelvis.z+.025;
  let minY=Infinity,maxY=-Infinity;
  w.pantsSkin.update(points,pantsMatrix);
  for(let i=1;i<points.length;i+=3){minY=Math.min(minY,points[i]);maxY=Math.max(maxY,points[i]);}
  const skinDone=performance.now();
  const step=(maxY-minY)/(ROWS-1);table.fill(0);w.boundsX.fill(0);w.boundsZ.fill(0);
  if(!fast)for(let i=0;i<triangles.length;i+=3){
    const ia=triangles[i],ib=triangles[i+1],ic=triangles[i+2],ay=points[ia+1],by=points[ib+1],cy=points[ic+1];
    const surface=surfaces[i/3],tri=surface.tri;
    if(!fast){tri.a.fromArray(points,ia);tri.b.fromArray(points,ib);tri.c.fromArray(points,ic);
    tri.getNormal(surface.normal);surface.min.copy(tri.a).min(tri.b).min(tri.c);surface.max.copy(tri.a).max(tri.b).max(tri.c);
    // Ignore inward crotch faces for the outer jersey shell. Their planes can
    // cross during deep hip flexion and are not a valid exterior contact.
    surface.exterior=surface.normal.x*((tri.a.x+tri.b.x+tri.c.x)/3-centerX)+surface.normal.z*((tri.a.z+tri.b.z+tri.c.z)/3-centerZ)>0;
    }
    const from=clamp(Math.ceil((Math.min(ay,by,cy)-minY)/step),0,ROWS-1),to=clamp(Math.floor((Math.max(ay,by,cy)-minY)/step),0,ROWS-1);
    for(let row=from;row<=to;row++){
      const y=minY+row*step;let count=0,ax=0,az=0,bx=0,bz=0;
      for(let j=0;j<3;j++){
        const a=j===0?ia:j===1?ib:ic,b=j===0?ib:j===1?ic:ia,dy=points[b+1]-points[a+1];if(Math.abs(dy)<1e-7)continue;
        const t=(y-points[a+1])/dy;if(t<0||t>1)continue;
        const x=points[a]+(points[b]-points[a])*t-centerX,z=points[a+2]+(points[b+2]-points[a+2])*t-centerZ;
        if(count++===0){ax=x;az=z;}else{bx=x;bz=z;break;}
      }
      if(count<2)continue;
      if(fast){w.boundsX[row]=Math.max(w.boundsX[row],Math.abs(ax),Math.abs(bx));w.boundsZ[row]=Math.max(w.boundsZ[row],Math.abs(az),Math.abs(bz));continue;}
      const dx=bx-ax,dz=bz-az,numerator=cross(ax,az,dx,dz),offset=row*SECTORS;
      // A segment subtends its shorter angular arc about the radial origin.
      // Include a whole extra sector at both ends to retain boundary hits.
      // Segments through/very near the origin fall back to all rays.
      let first=0,last=SECTORS-1;
      if(Math.abs(numerator)>1e-12&&ax*ax+az*az>1e-16&&bx*bx+bz*bz>1e-16){
        const aa=Math.atan2(az,ax);let delta=Math.atan2(bz,bx)-aa;
        if(delta>Math.PI)delta-=TAU;else if(delta<-Math.PI)delta+=TAU;
        first=Math.floor(Math.min(aa,aa+delta)/TAU*SECTORS)-1;last=Math.ceil(Math.max(aa,aa+delta)/TAU*SECTORS)+1;
        if(last-first>=SECTORS){first=0;last=SECTORS-1;}
      }
      for(let k=first;k<=last;k++){
        const s=(k%SECTORS+SECTORS)%SECTORS,ux=RAY_X[s],uz=RAY_Z[s],d=cross(ux,uz,dx,dz);if(Math.abs(d)<1e-8)continue;
        const distance=numerator/d,t=cross(ax,az,ux,uz)/d;
        if(distance>=0&&t>=0&&t<=1)table[offset+s]=Math.max(table[offset+s],distance);
      }
    }
  }
  // At broadcast distance use a conservative rectangular section envelope,
  // evaluated from the same skinned pants, instead of tracing every ray/face.
  if(fast)updateRectangularSections(points,w.sectionEdges,minY,step,centerX,centerZ,w.boundsX,w.boundsZ);
  if(fast)for(let r=0;r<ROWS;r++)for(let i=0;i<SECTORS;i++){const x=Math.abs(RAY_X[i]),z=Math.abs(RAY_Z[i]);table[r*SECTORS+i]=Math.min(x>1e-8?w.boundsX[r]/x:Infinity,z>1e-8?w.boundsZ[r]/z:Infinity);}
  // Refit a small hierarchy after skinning. Its spatial ordering is fixed in
  // the bind pose, while every bound encloses the current deformed triangles.
  // Exact nearest-feature results are retained with far fewer triangle tests.
  if(!fast)for(const node of w.bvh){
    node.min.set(Infinity,Infinity,Infinity);node.max.set(-Infinity,-Infinity,-Infinity);
    if(node.ids){for(const id of node.ids){node.min.min(surfaces[id].min);node.max.max(surfaces[id].max);}}
    else {node.min.copy(w.bvh[node.left].min).min(w.bvh[node.right].min);node.max.copy(w.bvh[node.left].max).max(w.bvh[node.right].max);}
  }
  // Use a slightly conservative envelope across adjacent height samples.
  for(let r=0;r<ROWS;r++)for(let s=0;s<SECTORS;s++)safe[r*SECTORS+s]=Math.max(table[r*SECTORS+s],table[Math.max(0,r-1)*SECTORS+s],table[Math.min(ROWS-1,r+1)*SECTORS+s]);
  const envelopeDone=performance.now();
  const position=jersey.geometry.attributes.position,boneMatrices=jersey.skeleton.boneMatrices,frame=++w.frame;let corrected=0,maxCorrection=0;
  // With positive affine skin weights the blended height lies between
  // the individual heights. Reject only vertices safely above every section.
  const heights=w.heights,ceiling=maxY+.011,identityBind=jersey.bindMatrix.equals(IDENTITY);
  let heightTest=w.positive;
  if(heightTest)for(const base of w.usedBones){
    const e=blend.fromArray(boneMatrices,base).premultiply(prefix).multiply(jersey.bindMatrix).elements;
    if(e[3]!==0||e[7]!==0||e[11]!==0||!(e[15]>.01)){heightTest=false;break;}
    heights[base]=e[1];heights[base+1]=e[5];heights[base+2]=e[9];heights[base+3]=e[13]-ceiling*e[15];
  }
  for(let i=0;i<ids.length;i++){
    const id=ids[i],offset=id*3,skin=palette[skinGroups[i]],transform=skin.transform;v.fromArray(rest,offset);
    if(heightTest){
      let high=true;
      for(let k=0;k<4;k++){
        if(!skin.weights[k])continue;
        const b=skin.joints[k];
        if(!(heights[b]*v.x+heights[b+1]*v.y+heights[b+2]*v.z+heights[b+3]>0)){high=false;break;}
      }
      if(high){position.setXYZ(id,v.x,v.y,v.z);continue;}
    }
    if(skin.frame!==frame){
      const elements=blend.elements;elements.fill(0);
      for(let k=0;k<4;k++){const weight=skin.weights[k];if(!weight)continue;const base=skin.joints[k];for(let j=0;j<16;j++)elements[j]+=boneMatrices[base+j]*weight;}
      transform.copy(prefix).multiply(blend);if(!identityBind)transform.multiply(jersey.bindMatrix);skin.frame=frame;
    }
    v.applyMatrix4(transform);
    let changed=false;
    if(v.y>=minY&&v.y<=maxY+.01){
      const dx=v.x-centerX,dz=v.z-centerZ,radius=Math.hypot(dx,dz),angle=(Math.atan2(dz,dx)+TAU)%TAU/TAU*SECTORS,s=Math.floor(angle),f=angle-s;
      const row=clamp((v.y-minY)/step,0,ROWS-1),r=Math.min(ROWS-2,Math.floor(row)),fy=row-r;
      const next=(s+1)%SECTORS,a=safe[r*SECTORS+s]*(1-f)+safe[r*SECTORS+next]*f,b=safe[(r+1)*SECTORS+s]*(1-f)+safe[(r+1)*SECTORS+next]*f;
      const required=a*(1-fy)+b*fy+.008;
      if(radius>1e-5&&radius<required+.020){
        // The radial envelope is a cheap broad phase only. Project to the
        // nearest real pants surface, letting cloth lift over a bent thigh
        // instead of shooting horizontally forward into a stiff skirt flap.
        const originalX=v.x,originalY=v.y,originalZ=v.z;
        // A second local face may be closer at a seam/corner after the first
        // projection. Resolve those contacts too instead of accepting a gap
        // to one triangle while intersecting its neighbour.
        if(fast){if(radius<required){v.x=centerX+dx*required/radius;v.z=centerZ+dz*required/radius;changed=true;}}
        else for(let iteration=0;iteration<4;iteration++){
          const closest=closestExterior(w,v);
          const normal=closest.normal,signed=(v.x-nearest.x)*normal.x+(v.y-nearest.y)*normal.y+(v.z-nearest.z)*normal.z;
          if(signed>=.00799)break;
          // Edge contacts use the closest feature's normal; 0.1 mm extra is
          // numeric tolerance, not a visual increase in garment bulk.
          v.copy(nearest).addScaledVector(normal,.0081);changed=true;
        }
        if(changed){corrected++;maxCorrection=Math.max(maxCorrection,Math.hypot(v.x-originalX,v.y-originalY,v.z-originalZ));}
      }
    }
    if(changed){if(skin.inverseFrame!==frame){skin.inverse.copy(transform).invert();skin.inverseFrame=frame;}v.applyMatrix4(skin.inverse);position.setXYZ(id,v.x,v.y,v.z);}
    else position.setXYZ(id,rest[offset],rest[offset+1],rest[offset+2]);
  }
  const projectDone=performance.now();c.profile=[skinDone-profileStart,envelopeDone-skinDone,projectDone-envelopeDone,0];
  if(!corrected&&!c.lastResult?.correctedVertices){c.lastResult={correctedVertices:0,maxCorrectionM:0,clearanceM:.008,mode:fast?'radial-envelope':'nearest-surface'};return;}
  position.needsUpdate=true;w.normalUpdater.update();
  const normal=jersey.geometry.attributes.normal;
  for(const seam of c.seams){let x=0,y=0,z=0;for(const id of seam){x+=normal.getX(id);y+=normal.getY(id);z+=normal.getZ(id);}v.set(x,y,z).normalize();for(const id of seam)normal.setXYZ(id,v.x,v.y,v.z);}
  normal.needsUpdate=true;jersey.geometry.computeBoundingSphere();
  c.profile[3]=performance.now()-projectDone;
  c.lastResult={correctedVertices:corrected,maxCorrectionM:maxCorrection,clearanceM:.008,mode:fast?'radial-envelope':'nearest-surface'};
}
