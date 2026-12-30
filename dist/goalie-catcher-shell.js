import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

// Authored catcher, metres, +Z is the catching side. The leather is a genuine
// double-surface curved shell. The triangular web is the only hole in its palm.
// This is an original model based on the supplied equipment reference, not a scan.
const V=(x,y,z)=>new THREE.Vector3(x,y,z), TAU=Math.PI*2;
function add(g,geometry,material,name){const m=new THREE.Mesh(geometry,material);m.name=name;m.castShadow=m.receiveShadow=true;g.add(m);return m;}
function group(g,name){const n=new THREE.Group();n.name=name;if(g.userData.separate)n.userData.separate=true;g.add(n);return n;}
function tube(g,points,radius,material,name,segments=28,sides=7,closed=false){const path=new THREE.CatmullRomCurve3(points.map(p=>p.isVector3?p:V(...p)),closed,'centripetal');return add(g,new THREE.TubeGeometry(path,g.userData.separate?Math.max(3,Math.round(segments*.55)):segments,radius,g.userData.separate?Math.min(sides,5):sides,closed),material,name);}
function ball(g,p,scale,material,name){const m=add(g,new THREE.SphereGeometry(1,g.userData.separate?5:8,g.userData.separate?3:6),material,name);m.position.copy(p.isVector3?p:V(...p));m.scale.set(...scale);return m;}
function geometry(p,ix,uv,norm){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);if(norm)g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));else g.computeVertexNormals();return g;}
function batch(g){for(const c of g.children)if(c.isGroup)batch(c);const buckets=new Map();for(const o of g.children)if(o.isMesh&&!Array.isArray(o.material)){const a=buckets.get(o.material)||[];a.push(o);buckets.set(o.material,a);}for(const[m,items]of buckets){if(items.length<2)continue;const pieces=items.map(o=>{o.updateMatrix();const q=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();q.applyMatrix4(o.matrix);return q;}),merged=mergeGeometries(pieces,false);pieces.forEach(p=>p.dispose());if(merged){items.forEach(o=>g.remove(o));add(g,merged,m,`${g.name}-${m.name}`);}}return g;}

function material(name,color,roughness,grain){const m=new THREE.MeshStandardMaterial({color,roughness,metalness:0});m.name=name;
  if(grain){const size=128,data=new Uint8Array(size*size*4);let seed=124013;for(let i=0;i<size*size;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const value=90+(seed>>>24)*.39;data.set([value,value,value,255],i*4);}const t=new THREE.DataTexture(data,size,size);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(12,12);t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.needsUpdate=true;m.bumpMap=t;m.bumpScale=grain;m.userData={grain};}
  return m;
}
function palette(base){const rus=base?.team==='RUS';return{
  red:material('red-grained-leather',rus?'#ad1730':'#bb1e32',.58,.00035),
  white:material(rus?'scarlet-grained-leather':'ivory-grained-leather',rus?'#cf162a':'#dedbd1',.73,.00030),
  suede:material('warm-suede-palm',rus?'#991728':'#c8c4b6',.96,.00065),
  seam:material('recessed-seam','#8b8577',.96,0),
  rope:material('woven-cream-lace','#d4ccba',.89,.0002),
  dark:material('black-binding','#191e24',.92,.0003),
  foam:material('perforated-wrist-foam','#35383b',1,.0007),
  trim:material('cuff-trim',rus?'#830a19':'#252a31',.7,.0003),
  eyelet:material('lace-eyelet','#4b4236',.66,0)
};}

function contour(points,steps=6){const curve=new THREE.CatmullRomCurve3(points.map(p=>V(p[0],p[1],0)),true,'centripetal');return curve.getPoints(points.length*steps).slice(0,-1).map(p=>new THREE.Vector2(p.x,p.y));}
function shapeOf(points){const pts=contour(points),s=new THREE.Shape();s.moveTo(pts[0].x,pts[0].y);for(const p of pts.slice(1))s.lineTo(p.x,p.y);s.closePath();return s;}
const outline=[[-.106,-.117],[-.144,-.061],[-.147,.045],[-.130,.117],[-.083,.151],[-.034,.180],[-.025,.126],[.021,.068],[.105,.174],[.148,.129],[.161,.063],[.148,-.012],[.107,-.084],[.043,-.129],[-.031,-.140]];
function palm(x,y){const rx=(x-.008)/.160,ry=(y-.045)/.180;return V(x,y,-.035+.100*(rx*rx+ry*ry));}
function palmNormal(x,y){return V(-.200*(x-.008)/(.160*.160),-.200*(y-.045)/(.180*.180),1).normalize();}
function onPalm(x,y,offset=0){return palm(x,y).addScaledVector(palmNormal(x,y),offset);}

// Adaptive tessellation in 2D then analytic bending: no flat quads across the
// cup and no radial-fan triangles crossing the V-shaped web opening.
function curvedSolid(points,map,normal,thickness,frontMaterial,backMaterial,edgeMaterial,name,parent){
  const shape=shapeOf(points),flat=new THREE.ShapeGeometry(shape),p=[],n=[],uv=[],ix=[],q=flat.attributes.position,ind=flat.index;
  const emit=(a,b,c,depth=9)=>{const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a),long=Math.max(ab,bc,ca);if(depth&&long>.013**2){if(long===ab){const m=a.clone().add(b).multiplyScalar(.5);emit(a,m,c,depth-1);emit(m,b,c,depth-1);}else if(long===bc){const m=b.clone().add(c).multiplyScalar(.5);emit(a,b,m,depth-1);emit(a,m,c,depth-1);}else{const m=c.clone().add(a).multiplyScalar(.5);emit(a,b,m,depth-1);emit(m,b,c,depth-1);}return;}
    const pa=map(a.x,a.y),pb=map(b.x,b.y),pc=map(c.x,c.y);if(pb.clone().sub(pa).cross(pc.clone().sub(pa)).lengthSq()<1e-18)return;if(pb.clone().sub(pa).cross(pc.clone().sub(pa)).dot(normal(a.x,a.y))<0)[b,c]=[c,b];for(const v of[a,b,c]){p.push(...map(v.x,v.y));n.push(...normal(v.x,v.y));uv.push((v.x+.17)/.34,(v.y+.15)/.35);ix.push(ix.length);}};
  for(let i=0;i<ind.count;i+=3){const pts=[];for(let j=0;j<3;j++){const k=ind.getX(i+j);pts.push(new THREE.Vector2(q.getX(k),q.getY(k)));}emit(...pts);}
  const frontCount=ix.length,count=p.length/3;
  for(let i=0;i<count;i++){p.push(p[i*3]-n[i*3]*thickness,p[i*3+1]-n[i*3+1]*thickness,p[i*3+2]-n[i*3+2]*thickness);n.push(-n[i*3],-n[i*3+1],-n[i*3+2]);uv.push(uv[i*2],uv[i*2+1]);}
  for(let i=0;i<frontCount;i+=3)ix.push(count+i,count+i+2,count+i+1);
  const walls=ix.length;let edge=shape.getPoints();if(THREE.ShapeUtils.isClockWise(edge))edge=edge.reverse();
  for(let i=0;i<edge.length;i++){const a=edge[i],b=edge[(i+1)%edge.length];if(a.distanceToSquared(b)<1e-15)continue;const pa=map(a.x,a.y),pb=map(b.x,b.y),ba=pa.clone().addScaledVector(normal(a.x,a.y),-thickness),bb=pb.clone().addScaledVector(normal(b.x,b.y),-thickness),nn=ba.clone().sub(pa).cross(pb.clone().sub(pa)).normalize(),k=p.length/3;for(const v of[pa,ba,pb,bb]){p.push(...v);n.push(...nn);uv.push((a.x+.17)/.34,(a.y+.15)/.35);}ix.push(k,k+1,k+2,k+2,k+1,k+3);}
  const g=geometry(p,ix,uv,n);g.addGroup(0,frontCount,0);g.addGroup(frontCount,frontCount,1);g.addGroup(walls,ix.length-walls,2);flat.dispose();return add(parent,g,[frontMaterial,backMaterial,edgeMaterial],name);
}
function seam(g,points,m,offset=0,name='leather-seam'){tube(g,points.map(p=>onPalm(p[0],p[1],offset)),.00045,m,name,36,5);}
function backPatch(g,points,m,name){return curvedSolid(points,(x,y)=>onPalm(x,y,-.0172),(x,y)=>palmNormal(x,y).negate(),.0012,m,m,m,name,g);}

// A stitched soft pad follows a true 3D spline, with a flattened oval section.
function softRim(g,points,width,depth,m,name,closed=false){const path=new THREE.CatmullRomCurve3(points.map(p=>p.isVector3?p:V(...p)),closed,'centripetal'),p=[],uv=[],ix=[],segments=closed?128:Math.max(12,Math.min(48,Math.ceil(path.getLength()/.005))),sides=g.userData.separate?7:12;for(let j=0;j<=segments;j++){const t=j/segments,c=path.getPoint(t),tangent=path.getTangent(t),forward=V(0,0,1).addScaledVector(tangent,-tangent.z).normalize(),side=tangent.clone().cross(forward).normalize();const t0=Math.max(0,t-.002),t1=Math.min(1,t+.002),angle=path.getTangent(t0).angleTo(path.getTangent(t1)),curvatureRadius=path.getPoint(t0).distanceTo(path.getPoint(t1))/Math.max(.0001,angle),w=Math.min(width,curvatureRadius*.45),d=Math.min(depth,curvatureRadius*.45);for(let i=0;i<=sides;i++){const a=i/sides*TAU,v=c.clone().addScaledVector(side,Math.cos(a)*w).addScaledVector(forward,Math.sin(a)*d);p.push(...v);uv.push(t,i/sides);if(j&&i<sides){const k=j*(sides+1)+i,b=k-sides-1;ix.push(b,k,b+1,b+1,k,k+1);}}}if(!closed)for(const[j,flip]of[[0,false],[segments,true]]){const c=p.length/3;p.push(...path.getPoint(j/segments));uv.push(.5,.5);for(let i=0;i<sides;i++)ix.push(c,j*(sides+1)+(flip?i+1:i),j*(sides+1)+(flip?i:i+1));}return add(g,geometry(p,ix,uv),m,name);}

function makeCuff(g,m){const cuff=group(g,'open-wrist-cuff'),p=[],uv=[],ix=[],rows=10,n=64,cy=-.076;
  // Elliptical tunnel, 92 x 78 mm clear opening around the unchanged hand socket.
  for(let face=0;face<2;face++)for(let j=0;j<=rows;j++){const t=j/rows,rx=face?.046:.073-.009*t,ry=face?.039:.063-.006*t;for(let i=0;i<=n;i++){const a=i/n*TAU,x=rx*Math.cos(a),y=cy+ry*Math.sin(a),front=onPalm(x,y,-.020).z-.003,z=front*(1-t)-.083*t;p.push(x,y,z);uv.push(i/n,t);if(j&&i<n){const k=face*(rows+1)*(n+1)+j*(n+1)+i,b=k-n-1;ix.push(...(face?[b,b+1,k,b+1,k+1,k]:[b,k,b+1,b+1,k,k+1]));}}}
  // The end bindings have their own vertices: averaging opposite tunnel and
  // outer-shell normals at a thin lip would create inverted seam highlights.
  const ring=(rows+1)*(n+1),capP=[],capUV=[],capIX=[];for(const row of[0,rows])for(let i=0;i<n;i++){const a=row*(n+1)+i,b=ring+a,quad=row?[a,a+1,b,a+1,b+1,b]:[a,b,a+1,a+1,b,b+1];for(const k of quad){capP.push(p[k*3],p[k*3+1],p[k*3+2]);capUV.push(uv[k*2],uv[k*2+1]);capIX.push(capIX.length);}}
  const tunnel=geometry(p,ix,uv);tunnel.addGroup(0,rows*n*6,0);tunnel.addGroup(rows*n*6,rows*n*6,1);add(cuff,tunnel,[m.red,m.dark],'open-cuff-shell');add(cuff,geometry(capP,capIX,capUV),m.red,'cuff-end-bindings');
  for(const z of[-.082]){const pts=[];for(let i=0;i<40;i++){const a=i/40*TAU;pts.push([.060*Math.cos(a),cy+.053*Math.sin(a),z]);}tube(cuff,pts,.0042,m.white,'rolled-cuff-edge',80,7,true);}
  // Segmented foam pads surround the entrance; the centre stays physically open.
  for(let k=0;k<8;k++){const a=k/8*TAU,pts=[];for(let i=0;i<9;i++){const ang=a+(i/8-.5)*.58;pts.push([.048*Math.cos(ang),cy+.041*Math.sin(ang),-.069]);}softRim(cuff,pts,.008,.007,m.foam,'inner-wrist-foam');}
  for(const side of[-1,1]){const pts=[[side*.053,-.037,-.025],[side*.061,-.066,-.051],[side*.053,-.108,-.078]];softRim(cuff,pts,.009,.003,m.white,'wrist-retention-strap');}
  const top=[];for(let i=0;i<=16;i++){const a=.16+(Math.PI-.32)*i/16;top.push([.066*Math.cos(a),cy+.057*Math.sin(a),-.047]);}softRim(cuff,top,.010,.003,m.trim,'cuff-band');
  return cuff;
}

function makeWeb(g,m){const web=group(g,'deep-open-knotted-web'),A=palm(-.034,.180),B=palm(.105,.174),C=palm(.021,.068);
  // Barycentric lattice sagged 28 mm into the catch pocket. There is no opaque
  // backing plane under these ropes: every diamond is an actual through-hole.
  const point=(u,v)=>{const w=1-u-v,p=A.clone().multiplyScalar(w).addScaledVector(B,u).addScaledVector(C,v);p.z-=.028*27*u*v*w;return p;};
  for(const[a,b]of[[A,B],[B,C],[C,A]]){tube(web,[a,a.clone().lerp(b,.5),b],.0045,m.red,'leather-web-binding',24,8);tube(web,[a.clone().add(V(0,0,.0025)),a.clone().lerp(b,.5).add(V(0,0,.0025)),b.clone().add(V(0,0,.0025))],.0011,m.rope,'web-boundary-cord',24,6);}
  const det=(B.y-C.y)*(A.x-C.x)+(C.x-B.x)*(A.y-C.y),bary=(x,y)=>{const w=((B.y-C.y)*(x-C.x)+(C.x-B.x)*(y-C.y))/det,u=((C.y-A.y)*(x-C.x)+(A.x-C.x)*(y-C.y))/det;return[1-w-u,u,w];},edgeKeys=new Set(),knots=new Map();
  const clip=(p,q)=>{let lo=0,hi=1;const a=bary(...p),b=bary(...q);for(let k=0;k<3;k++){if(a[k]<0&&b[k]<0)return null;const d=b[k]-a[k];if(a[k]<0)lo=Math.max(lo,-a[k]/d);if(b[k]<0)hi=Math.min(hi,-a[k]/d);}if(hi-lo<.04)return null;return[[p[0]+(q[0]-p[0])*lo,p[1]+(q[1]-p[1])*lo],[p[0]+(q[0]-p[0])*hi,p[1]+(q[1]-p[1])*hi]];};
  const r=.010;for(let row=0;row<10;row++)for(let col=-5;col<10;col++){const cx=col*1.5*r,cy=.065+row*Math.sqrt(3)*r+(col%2?Math.sqrt(3)*r*.5:0),hex=Array.from({length:6},(_,i)=>[cx+r*Math.cos(i*TAU/6),cy+r*Math.sin(i*TAU/6)]);for(let k=0;k<6;k++){const raw=[hex[k],hex[(k+1)%6]],key=raw.map(p=>p.map(n=>n.toFixed(5)).join(',')).sort().join('|');if(edgeKeys.has(key))continue;edgeKeys.add(key);const segment=clip(...raw);if(!segment)continue;const pts=[];for(let j=0;j<=4;j++){const t=j/4,x=segment[0][0]*(1-t)+segment[1][0]*t,y=segment[0][1]*(1-t)+segment[1][1]*t,[v,u]=bary(x,y);pts.push(point(u,v));}tube(web,pts,.0011,m.rope,'hex-woven-pocket-cord',6,5);for(const p of[pts[0],pts.at(-1)])knots.set(p.toArray().map(n=>n.toFixed(5)).join(','),p);}}
  for(const p of knots.values())ball(web,p,[.00155,.00155,.00155],m.rope,'web-knot');
  for(let i=0;i<=12;i++){const p=A.clone().lerp(B,i/12),d=B.clone().sub(A).normalize(),f=V(-d.y,d.x,0),pts=[];for(let j=0;j<12;j++){const a=j/12*TAU;pts.push(p.clone().addScaledVector(f,Math.cos(a)*.005).add(V(0,0,Math.sin(a)*.005)));}tube(web,pts,.0010,m.rope,'top-web-lacing',16,5,true);}
  web.userData={open:true,bowlSag:.028,boundary:[A.toArray(),B.toArray(),C.toArray()]};return web;
}

export function createReferenceGoalieCatcher(base,{separate=false}={}){const m=palette(base),g=new THREE.Group();g.name='goalie-catcher';g.userData={attachment:'palm-grip-center',forward:'+Z',units:'metres',wristAnchor:[0,-.076,-.034],fingerDirection:'+Y',catcherRevision:'cupped-leather-shell-v1',rigid:true,webPocket:'open upper thumb-finger web',source:'authored geometry from supplied visual reference; no scan'};
  if(separate)g.userData.separate=true;
  const shell=group(g,'continuous-cupped-leather');curvedSolid(outline,palm,palmNormal,.016,m.suede,m.red,m.red,'concave-palm-and-closed-back',shell);
  const edge=contour(outline,6).map(p=>onPalm(p.x,p.y,-.002));softRim(shell,edge,.006,.007,m.red,'rolled-padded-perimeter',true);tube(shell,edge.map(p=>p.clone().add(V(0,0,.005))),.0014,m.white,'inner-ivory-piping',160,6,true);

  // Wide folded thumb protection projects above the bowl. Its own front/back
  // curved skins are separated by 12 mm of padding, not a floating flat lobe.
  const thumb=group(g,'folded-thumb'),thumbShape=[[-.127,-.092],[-.145,-.026],[-.140,.077],[-.119,.128],[-.088,.123],[-.083,.067],[-.073,.003],[-.062,-.051],[-.086,-.091]];
  const thumbMap=(x,y)=>{const p=onPalm(x,y,.010);p.z+=.050*(x+.145)/.080;return p;},thumbNormal=(x,y)=>{const h=.00005,a=thumbMap(x+h,y).sub(thumbMap(x-h,y)),b=thumbMap(x,y+h).sub(thumbMap(x,y-h));return a.cross(b).normalize();};
  curvedSolid(thumbShape,thumbMap,thumbNormal,.020,m.white,m.red,m.red,'sculpted-thumb-padding',thumb);
  const thumbContour=contour(thumbShape,7).map(p=>thumbMap(p.x,p.y).addScaledVector(thumbNormal(p.x,p.y),-.008));softRim(thumb,thumbContour,.004,.009,m.red,'padded-thumb-binding',true);
  tube(thumb,[[-.126,-.080],[-.123,-.02],[-.123,.047],[-.109,.111]].map(p=>thumbMap(...p).add(V(0,0,-.00015))),.0005,m.seam,'thumb-longitudinal-seam',36,5);
  const crease=[[-.066,-.065],[-.049,-.03],[-.033,.012],[-.014,.053],[.021,.068]];seam(shell,crease,m.seam,0,'palm-hinge-recess');seam(shell,crease.map(([x,y])=>[x+.003,y]),m.white,.0001,'palm-hinge-stitch');
  for(const points of[[[-.045,-.093],[.006,-.078],[.057,-.045],[.094,.002]],[[.025,-.106],[.071,-.08],[.113,-.031],[.129,.028]],[[.067,.008],[.085,.056],[.085,.107]]])seam(shell,points,m.seam,0,'suede-anatomic-seam');

  // Dorsal panels follow the same cup curvature; they cannot read as stickers
  // on a flat disk in profile. The short ribs break at real sewing seams.
  const back=group(g,'padded-dorsal-finger-panels');
  for(const[points,name]of[
    [[[.103,-.075],[.143,-.006],[.152,.057],[.143,.115],[.123,.142],[.107,.118],[.122,.060],[.112,.001],[.076,-.059]],'outer-white-finger-guard'],
    [[[-.096,-.100],[-.035,-.130],[.032,-.124],[.074,-.100],[.071,-.078],[.025,-.097],[-.035,-.103],[-.083,-.078]],'lower-white-heel-guard'],
    [[[-.104,.127],[-.066,.148],[-.033,.166],[-.027,.143],[-.056,.129],[-.092,.107]],'upper-white-thumb-guard']])backPatch(back,points,m.white,name);
  for(let k=0;k<4;k++){const y=.011+k*.030;seam(back,[[.073,y],[.106,y+.007],[.135,y+.007]],m.seam,-.0165,'finger-padding-division');}
  for(let k=0;k<3;k++){const pts=[[-.039+k*.007,.025+k*.014],[.016+k*.01,.030+k*.016],[.065+k*.009,.070+k*.016],[.077+k*.009,.095+k*.016]],shape=[...pts.map(([x,y])=>[x,y+.002]),...pts.slice().reverse().map(([x,y])=>[x,y-.003])];backPatch(back,shape,m.white,'curved-white-dorsal-inlay');}

  // Real perimeter lacing crosses the edge from front to back through each
  // punched eyelet. The stitches are small enough to remain subordinate to form.
  const laces=group(g,'perimeter-lacing'),curve=new THREE.CatmullRomCurve3(edge,true,'centripetal');
  for(let i=0;i<56;i++){const t=i/56,p=curve.getPoint(t),tangent=curve.getTangent(t),out=V(-tangent.y,tangent.x,0).normalize(),nn=palmNormal(p.x,p.y),q=p.clone().addScaledVector(out,-.006);const loop=[q.clone().addScaledVector(nn,.003),p.clone().addScaledVector(nn,.009),p.clone().addScaledVector(out,.005),p.clone().addScaledVector(nn,-.015),q.clone().addScaledVector(nn,-.020)];tube(laces,loop,.00125,m.rope,'looped-leather-lace',10,5);ball(laces,q.clone().addScaledVector(nn,.001),[.0020,.0020,.0006],m.eyelet,'punched-lace-eyelet');}
  makeWeb(g,m);makeCuff(g,m);
  // Recessed narrow gusset joins the cuff to the heel, hiding no palm opening.
  for(const side of[-1,1])softRim(g,[[side*.052,-.088,-.064],[side*.066,-.112,-.024],[side*.076,-.119,.027]],.007,.004,m.white,'cuff-to-heel-gusset');
  if(!separate)batch(g);const proportion=new THREE.Matrix4().makeScale(.90,.95,1);proportion.setPosition(0,-.076*(1-.95),0);g.traverse(o=>{if(o.isMesh)o.geometry.applyMatrix4(proportion);});g.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(g),size=box.getSize(V(0,0,0));g.userData.size=size.toArray();g.userData.palmBowlDepth=.13;g.userData.clearWristOpening=[.0828,.0741];return g;
}
