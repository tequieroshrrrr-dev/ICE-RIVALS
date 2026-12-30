import * as THREE from './vendor/three.module.js';

const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const vector=(attribute,i)=>new THREE.Vector3().fromBufferAttribute(attribute,i);
const preparedGeometry=new WeakSet();

// Weld only for finding garment boundaries. The rendered mesh retains its UV,
// normal and skinning splits unchanged.
function boundaries(geometry,position){
  const ids=[],points=[],map=new Map(),edges=new Map();
  for(let i=0;i<position.count;i++){
    const p=vector(position,i),key=[p.x,p.y,p.z].map(x=>Math.round(x/1e-5)).join(',');
    if(!map.has(key)){map.set(key,points.length);points.push(p);}ids.push(map.get(key));
  }
  const index=geometry.index,count=index?.count??position.count;
  for(let i=0;i<count;i+=3){const tri=[0,1,2].map(k=>ids[index?index.getX(i+k):i+k]);
    for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3];if(a===b)continue;const key=a<b?`${a},${b}`:`${b},${a}`;edges.set(key,(edges.get(key)||0)+1);}
  }
  const segments=[];for(const[key,count]of edges)if(count===1){const[a,b]=key.split(',').map(Number);segments.push([points[a],points[b]]);}
  const hem=segments.filter(([a,b])=>a.y<1.0&&b.y<1.0&&Math.max(Math.abs(a.x),Math.abs(b.x))<.26);
  const neck=segments.filter(([a,b])=>a.y>1.35&&b.y>1.35&&Math.max(Math.abs(a.x),Math.abs(b.x))<.13);
  return{hem,neck};
}
function distanceToSegments(p,segments){let closest=Infinity;for(const[a,b]of segments){const ab=b.clone().sub(a),t=clamp(p.clone().sub(a).dot(ab)/ab.lengthSq()),q=a.clone().addScaledVector(ab,t);closest=Math.min(closest,p.distanceTo(q));}return closest;}
function jointPosition(mesh,name,fallback){const i=mesh.skeleton?.bones.findIndex(b=>b.name===name)??-1;const p=i>=0?new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert()):new THREE.Vector3(...fallback);if(i>=0&&mesh.bindMatrixInverse)p.applyMatrix4(mesh.bindMatrixInverse);return p;}

// Measure the local circumferential metric on the fitted garment. Shoulder
// caps and upper sleeves have different radii; one hard-coded radius stretched
// a goalie shoulder crest to 125 x 82 mm after the padded jersey fitting.
function chartRadius(geometry,position,limb,side,along){
  const index=geometry.index,points=[],params=[];
  for(let i=0;i<position.count;i++){
    const point=vector(position,i),d=point.clone().sub(limb.shoulder),s=d.dot(limb.upper),radial=d.addScaledVector(limb.upper,-s);
    points.push(point);params.push(new THREE.Vector3(Math.atan2(radial.dot(limb.tangent),radial.dot(limb.outward)),s,0));
  }
  const count=index?.count??position.count,triangle=new THREE.Triangle(),bary=new THREE.Vector3(),sample=angle=>{
    const target=new THREE.Vector3(angle,along,0);
    for(let i=0;i<count;i+=3){const ids=[0,1,2].map(k=>index?index.getX(i+k):i+k);
      if(ids.some(id=>Math.sign(points[id].x)!==side||Math.abs(params[id].x)>1.1))continue;
      if(!triangle.set(...ids.map(id=>params[id])).getBarycoord(target,bary))continue;
      if(bary.x<0||bary.y<0||bary.z<0)continue;
      return new THREE.Vector3().addScaledVector(points[ids[0]],bary.x).addScaledVector(points[ids[1]],bary.y).addScaledVector(points[ids[2]],bary.z);
    }return null;
  };
  const a=sample(-.22),b=sample(.22);return a&&b?clamp(a.distanceTo(b)/(2*Math.sin(.22)),.045,.16):.070;
}

/** Bake semantic, rest-space print panels once, before animation/cloth fit.
 * Torso identity cannot spill onto sleeves: it is explicitly gated by skin
 * influences and source depth. Sleeve motifs use a cylindrical
 * chart around the actual bind-pose shoulder/elbow axis, not world X/Y.
 */
export function prepareRussiaJerseyUV(mesh){
  const geometry=mesh.geometry;if(preparedGeometry.has(geometry))return;
  const p=geometry.getAttribute('hockeyPatternPosition')||geometry.getAttribute('position');
  const si=geometry.getAttribute('skinIndex'),sw=geometry.getAttribute('skinWeight');
  const bones=mesh.skeleton?.bones||[];
  const loops=boundaries(geometry,p),frontUV=new Float32Array(p.count*4),armUV=new Float32Array(p.count*4),regions=new Float32Array(p.count*4),panels=new Float32Array(p.count*4);
  const limbs={};
  for(const side of [-1,1]){
    const suffix=side>0?'l':'r',shoulder=jointPosition(mesh,`upperarm_${suffix}`,[side*.170016,1.320102,.019264]),elbow=jointPosition(mesh,`lowerarm_${suffix}`,[side*.331167,1.139560,.020057]),wrist=jointPosition(mesh,`hand_${suffix}`,[side*.453095,1.015532,.183229]);
    const upper=elbow.clone().sub(shoulder),upperLength=upper.length();upper.normalize();const lower=wrist.clone().sub(elbow).normalize();
    const outward=new THREE.Vector3(side,0,0).addScaledVector(upper,-side*upper.x).normalize(),tangent=new THREE.Vector3().crossVectors(upper,outward).normalize();
    if(tangent.z<0)tangent.negate();const limb={shoulder,elbow,wrist,upper,lower,upperLength,outward,tangent};
    limb.numberCentre=.180;limb.crestCentre=.011;
    limb.numberRadius=chartRadius(geometry,p,limb,side,limb.numberCentre);
    limb.crestRadius=chartRadius(geometry,p,limb,side,limb.crestCentre);limbs[side]=limb;
  }
  for(let i=0;i<p.count;i++){
    const point=vector(p,i),side=point.x<0?-1:1,l=limbs[side];let armWeight=0,lowerWeight=0;
    for(let k=0;k<4;k++){const id=si?.array[i*4+k],name=bones[id]?.name||'',weight=sw?.array[i*4+k]||0;if(/^(upperarm|lowerarm|hand)_/.test(name))armWeight+=weight;if(/^(lowerarm|hand)_/.test(name))lowerWeight+=weight;}
    const sleeve=smooth(.08,.50,armWeight),torso=1-smooth(.08,.35,armWeight);
    // A wrinkled cloth normal must never punch white holes through printing.
    // Body/sleeve weights define the panel; depth separates front from back.
    const front=torso*smooth(-.010,.050,point.z),back=torso*(1-smooth(-.020,.020,point.z));
    const d=point.clone().sub(l.shoulder),s=d.dot(l.upper),radial=d.clone().addScaledVector(l.upper,-s),angle=Math.atan2(radial.dot(l.tangent),radial.dot(l.outward));
    // Separate fitted metrics preserve the crest aspect on bulky shoulder
    // padding and the number aspect on the narrower upper sleeve.
    const numberAround=-angle*l.numberRadius*side,crestAround=-angle*l.crestRadius*side;
    frontUV.set([(point.x+.145)/.290,(point.y-.995)/.290,(.170-point.x)/.340,(point.y-.972)/.350],i*4);
    armUV.set([.5+numberAround/.086,.5-(s-l.numberCentre)/.086,.5+crestAround/.073,.5-(s-l.crestCentre)/.073],i*4);
    const neckDistance=distanceToSegments(point,loops.neck),hemDistance=distanceToSegments(point,loops.hem);
    regions.set([front,back,sleeve,1-smooth(.005,.009,neckDistance)],i*4);
    const lowerS=point.clone().sub(l.elbow).dot(l.lower);
    const lowerBlend=smooth(.08,.92,lowerWeight/Math.max(1e-6,armWeight));
    const along=THREE.MathUtils.lerp(s,l.upperLength+lowerS,lowerBlend);
    // One continuous curved shoulder seam. A weight-threshold combination
    // here would turn the name panel into a rectangular cut-out at arm joins.
    const yokeBoundary=1.320-.052*smooth(.095,.240,Math.abs(point.x));
    const yoke=point.y-yokeBoundary;
    // Reject the opposite side of the cylindrical chart. Otherwise triangles
    // straddling atan2's seam could interpolate through the decal's 0..1 box.
    const outside=radial.dot(l.outward)/Math.max(1e-8,radial.length());
    panels.set([Math.min(hemDistance,2),along,yoke,outside],i*4);
  }
  geometry.setAttribute('russiaTorsoUV',new THREE.BufferAttribute(frontUV,4));
  geometry.setAttribute('russiaArmUV',new THREE.BufferAttribute(armUV,4));
  geometry.setAttribute('russiaRegions',new THREE.BufferAttribute(regions,4));
  geometry.setAttribute('russiaPanels',new THREE.BufferAttribute(panels,4));
  geometry.userData.russiaPrintRevision=3;
  geometry.userData.russiaPrintQA={vertices:p.count,neckBoundarySegments:loops.neck.length,hemBoundarySegments:loops.hem.length,frontPrintWidth:.290,frontPrintHeight:.290,armOrigins:Object.fromEntries(Object.entries(limbs).map(([side,l])=>[side,{shoulder:l.shoulder.toArray(),elbow:l.elbow.toArray(),wrist:l.wrist.toArray()}])),sleeveCharts:Object.fromEntries(Object.entries(limbs).map(([side,l])=>[side,{numberCentre:l.numberCentre,numberRadius:l.numberRadius,crestCentre:l.crestCentre,crestRadius:l.crestRadius}]))};
  preparedGeometry.add(geometry);
}

// Read-only runtime diagnosis: compare the rest print chart with the actual
// skinned surface and current camera. Useful for spotting fore-shortening or
// a changed bind transform that a static vertex-count check cannot reveal.
export function inspectRussiaJerseyPrint(mesh,camera){
  const p=mesh.geometry.getAttribute('hockeyPatternPosition'),uv=mesh.geometry.getAttribute('russiaArmUV'),regions=mesh.geometry.getAttribute('russiaRegions'),panels=mesh.geometry.getAttribute('russiaPanels');
  mesh.updateMatrixWorld(true);mesh.skeleton.update();const output={bind:mesh.bindMatrix.toArray(),inverse:mesh.bindMatrixInverse.toArray(),origins:mesh.geometry.userData.russiaPrintQA?.armOrigins,sides:{}};
  for(const side of [-1,1]){
    const selected=[];for(let i=0;i<p.count;i++)if(Math.sign(p.getX(i))===side&&regions.getZ(i)>.55&&panels.getW(i)>.4&&uv.getX(i)>0&&uv.getX(i)<1&&uv.getY(i)>0&&uv.getY(i)<1)selected.push(i);
    const samples=[];for(const[u,v]of[[.5,.5],[.5,.15],[.5,.85],[.15,.5],[.85,.5]]){let best=-1,d=Infinity;for(const i of selected){const q=(uv.getX(i)-u)**2+(uv.getY(i)-v)**2;if(q<d){d=q;best=i;}}if(best>=0){const point=mesh.getVertexPosition(best,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld),screen=point.clone().project(camera);samples.push({target:[u,v],uv:[uv.getX(best),uv.getY(best)],world:point.toArray(),screen:screen.toArray(),rest:vector(p,best).toArray()});}}
    output.sides[side]={selected:selected.length,samples};
  }return output;
}
