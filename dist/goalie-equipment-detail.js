import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {createReferenceGoalieMask} from './goalie-mask-shell.js';
import {createReferenceGoalieCatcher} from './goalie-catcher-shell.js';

// Metres; local +Y is the longitudinal axis and +Z faces the shooter.
// These are authored meshes, not scans or motion-capture assets. Each rigid
// attachment owns its geometry; renderers must never deform cached templates.
const V=(x,y,z)=>new THREE.Vector3(x,y,z),TAU=Math.PI*2;
function node(name,data={}){const g=new THREE.Group();g.name=name;g.userData={units:'metres',forward:'+Z',...data};return g;}
function add(g,geo,mat,p=[0,0,0],s=[1,1,1],name=''){const o=new THREE.Mesh(geo,mat);o.position.set(...p);o.scale.set(...s);o.name=name;o.castShadow=o.receiveShadow=true;g.add(o);return o;}
function line(g,points,r,mat,segments=32,sides=6){return add(g,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>V(...p))),segments,r,sides,false),mat);}
function geo(p,idx,uv){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv||Array(p.length/3*2).fill(0),2));g.setIndex(idx);g.computeVertexNormals();return g;}
function solid(g){g.computeVertexNormals();const p=g.attributes.position,n=g.attributes.normal,idx=[...g.index.array],out=[...p.array],uv=[...g.attributes.uv.array],count=p.count,edges=new Map();
  for(let i=0;i<count;i++){out.push(p.getX(i)-n.getX(i)*.0035,p.getY(i)-n.getY(i)*.0035,p.getZ(i)-n.getZ(i)*.0035);uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i));}
  for(let i=0;i<g.index.count;i+=3){const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2);idx.push(c+count,b+count,a+count);for(const[x,y]of[[a,b],[b,c],[c,a]]){const k=x<y?`${x}:${y}`:`${y}:${x}`;if(edges.has(k))edges.delete(k);else edges.set(k,[x,y]);}}
  for(const[a,b]of edges.values())idx.push(b,a,a+count,b,a+count,b+count);g.dispose();return geo(out,idx,uv);}
function batch(g){for(const child of g.children)if(child.isGroup)batch(child);const buckets=new Map();for(const o of g.children)if(o.isMesh){const a=buckets.get(o.material)||[];a.push(o);buckets.set(o.material,a);}for(const[mat,items]of buckets){if(items.length<2)continue;const gs=items.map(o=>{o.updateMatrix();const x=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();x.applyMatrix4(o.matrix);return x;});const merged=mergeGeometries(gs,false);gs.forEach(x=>x.dispose());if(merged){items.forEach(o=>g.remove(o));add(g,merged,mat,undefined,undefined,`${g.name}-detail`);}}return g;}
function panel(g,mat,w,h,d,r,p=[0,0,0],bevel=.002){const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);const z=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:g.userData.separate?2:3,curveSegments:g.userData.separate?3:8,steps:1});z.translate(0,0,-d/2);return add(g,z,mat,p);}
function ell(g,m,p,s){return add(g,new THREE.SphereGeometry(1,20,12),m,p,s);}
let leatherGrain;
function palette(m){const white=m.white.clone();
  white.color.set(m.team==='RUS'?'#d0152b':'#e6e5df');
  white.roughness=.74;
  white.userData.goalieLeather=true;
  if(!leatherGrain){const size=128,data=new Uint8Array(size*size*4);let seed=13731;for(let i=0;i<size*size;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const h=100+(seed>>>24)*.22;data.set([h,h,h,255],i*4);}leatherGrain=new THREE.DataTexture(data,size,size);leatherGrain.wrapS=leatherGrain.wrapT=THREE.RepeatWrapping;leatherGrain.repeat.set(7,18);leatherGrain.generateMipmaps=true;leatherGrain.minFilter=THREE.LinearMipmapLinearFilter;leatherGrain.needsUpdate=true;}white.bumpMap=leatherGrain;white.bumpScale=.00032;const liner=m.foam.clone();const trim=m.shell.clone();if(trim.color.r<.25||Math.abs(trim.color.r-trim.color.g)<.12)trim.color.copy(m.accent.color);trim.roughness=.56;return{...m,pad:white,liner,trim};}
// Flat woven straps, with 2 mm physical thickness and a consistent Y width.
function strap(g,points,width,mat){const path=new THREE.CatmullRomCurve3(points.map(p=>V(...p))),p=[],uv=[],ix=[],n=24;for(let i=0;i<=n;i++){const c=path.getPoint(i/n),t=path.getTangent(i/n),side=V(t.z,0,-t.x).normalize();for(const[y,z]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const q=c.clone().addScaledVector(side,z*.001);q.y+=y*width/2;p.push(q.x,q.y,q.z);uv.push(i/n,(y+1)/2);}if(i)for(let j=0;j<4;j++){const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4,c=i*4+j,d=i*4+(j+1)%4;ix.push(a,c,b,b,c,d);}}ix.push(0,1,2,0,2,3,n*4,n*4+2,n*4+1,n*4,n*4+3,n*4+2);return add(g,geo(p,ix,uv),mat);}
// Closed rounded rectangular section loft, not a stack of disconnected boxes.
function padLoft(rings,n=48){const p=[],uv=[],ix=[];for(let j=0;j<rings.length;j++){const[y,w,front,back]=rings[j],cz=(front+back)/2,d=(front-back)/2;for(let i=0;i<=n;i++){const a=i/n*TAU,c=Math.cos(a),s=Math.sin(a);p.push(w*Math.sign(c)*Math.pow(Math.abs(c),.35),y,cz+d*Math.sign(s)*Math.pow(Math.abs(s),.35));uv.push(i/n,j/(rings.length-1));if(j&&i<n){const k=j*(n+1)+i,b=k-n-1;ix.push(b,k,b+1,b+1,k,k+1);}}}for(const[j,top]of[[0,false],[rings.length-1,true]]){const[y,,f,b]=rings[j],c=p.length/3;p.push(0,y,(f+b)/2);uv.push(.5,.5);for(let i=0;i<n;i++){const a=j*(n+1)+i;ix.push(c,top?a+1:a,top?a:a+1);}}return geo(p,ix,uv);}
// The quilt is relief in the continuous leather shell: compressed seams at
// panel borders, padded bellies between them, and a narrow longitudinal roll.
// The rear half and all attachment datums are deliberately unchanged.
function quiltedPad(rings,side,steps=150,sides=48){
  const breaks=[-.409,-.235,.399],medial=side==='L'?-1:1;
  const seams=[[[.106,.365],[-.088,.246],[-.088,-.074],[.105,-.194]],[[.106,.277],[-.036,.188]],[[.106,-.101],[-.090,-.220],[-.035,-.371]]].map(path=>path.map(([x,y])=>[x*medial,y]));
  const distanceToSeam=(x,y)=>{let nearest=Infinity;for(const path of seams)for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],dx=b[0]-a[0],dy=b[1]-a[1],t=THREE.MathUtils.clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy),0,1);nearest=Math.min(nearest,Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t));}return nearest;};
  const at=y=>{let hi=rings.findIndex(r=>r[0]>=y);if(hi<0)hi=rings.length-1;if(hi===0)return rings[0].slice(1);const a=rings[hi-1],b=rings[hi],t=(y-a[0])/(b[0]-a[0]);return a.slice(1).map((v,i)=>v+(b[i+1]-v)*t);};
  const relief=(x,y,w)=>{const edge=THREE.MathUtils.smoothstep(w-Math.abs(x),0,.015),seam=distanceToSeam(x,y);return edge*(.0012-.0015*Math.exp(-((seam/.0025)**2))-.0010*Math.exp(-(((y+.235)/.003)**2)));};
  const front=(x,y)=>{const[w,f,b]=at(y),c=Math.pow(Math.min(.999999,Math.abs(x)/w),1/.35),z=(f+b)/2+(f-b)/2*Math.pow(Math.sqrt(1-c*c),.35);return z+relief(x,y,w);};
  if(!steps)return{front,at,breaks,medial,seams};
  const dense=[];for(let i=0;i<=steps;i++){const y=rings[0][0]+(rings.at(-1)[0]-rings[0][0])*i/steps;dense.push([y,...at(y)]);}const g=padLoft(dense,sides),p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),[w,f,b]=at(y),blend=THREE.MathUtils.smoothstep(z,(f+b)/2,f-.008);p.setZ(i,z+blend*relief(x,y,w));}p.needsUpdate=true;g.computeVertexNormals();return{geometry:g,front,at,breaks,medial,seams};
}
function leatherStitches(g,points,material,{spacing=.006,radius=.00036}={}){const curve=new THREE.CatmullRomCurve3(points.map(p=>V(...p))),length=curve.getLength(),n=Math.max(2,Math.floor(length/spacing));for(let i=0;i<n;i++){const a=curve.getPointAt((i+.13)/n),b=curve.getPointAt((i+.63)/n);line(g,[a.toArray(),b.toArray()],radius,material,1,4);}}
function paddedLobe(g,outline,center,front,back,m){if(outline.reduce((sum,p,i)=>{const q=outline[(i+1)%outline.length];return sum+p[0]*q[1]-q[0]*p[1];},0)<0)outline=[...outline].reverse();const curve=new THREE.CatmullRomCurve3(outline.map(([x,y])=>V(x,y,0)),true,'centripetal'),n=64,rows=7,p=[],uv=[],ix=[];for(let face=0;face<2;face++){const c=p.length/3;p.push(center[0],center[1],face?back:front);uv.push(.5,.5);for(let j=1;j<=rows;j++)for(let i=0;i<=n;i++){const q=curve.getPoint(i/n),r=j/rows;p.push(center[0]+(q.x-center[0])*r,center[1]+(q.y-center[1])*r,face?back+.012*r*r:front-.018*r*r);uv.push(.5+(q.x-center[0])*3,.5+(q.y-center[1])*3);const k=p.length/3-1;if(i<n){if(j===1)ix.push(c,face?k+1:k,face?k:k+1);else{const a=k-n-1;ix.push(...(face?[a,k+1,k,a,a+1,k+1]:[a,k,k+1,a,k+1,a+1]));}}}}const start=1,backStart=1+rows*(n+1)+1;for(let i=0;i<n;i++){const a=start+(rows-1)*(n+1)+i,b=backStart+(rows-1)*(n+1)+i;ix.push(a,b,a+1,a+1,b,b+1);}return add(g,geo(p,ix,uv),m);}

export function buildGoalieMask(base,options){return createReferenceGoalieMask(base,options);}

export function buildGoaliePad(base,side,{separate=false,decorate,wrap}={}){const m=palette(base),g=node(`goalie-pad-${side}`,{attachment:'knee-foot-segment-center',axis:'+Y knee',nominalLength:.741,width:.274,fitScaleX:1,kneeSocket:[0,.16,-.083],bootSocket:[0,-.296,-.083]});
  const rings=[[-.409,.091,.175,.073],[-.374,.108,.183,.040],[-.312,.121,.155,.004],[-.235,.131,.122,-.019],[-.110,.135,.106,-.032],[.070,.135,.094,-.038],[.224,.133,.085,-.034],[.343,.130,.075,-.026],[.399,.123,.067,-.015]];
  // The parts editor opens the boot at the stitched break. The two lofts
  // share a closed cross section, fitting the existing crease without a gap.
  if(separate)g.userData.separate=true;
  const quilt=separate?quiltedPad(rings,side,0):quiltedPad(rings,side);g.userData.faceRevision='modern-angular-leather-v3';
  if(separate){
    add(g,quiltedPad(rings.slice(3),side,42,36).geometry,m.pad,undefined,undefined,'upper-panel');
    add(g,quiltedPad(rings.slice(0,4),side,14,36).geometry,m.pad,undefined,undefined,'boot-panel');
    decorate?.(g,quilt);
  }else add(g,quilt.geometry,m.pad,undefined,undefined,'modern-continuous-pad-shell');
  const frontAt=y=>{let hi=rings.findIndex(r=>r[0]>=y);if(hi<=0)return rings[0][2];const a=rings[hi-1],b=rings[hi],t=(y-a[0])/(b[0]-a[0]);return a[2]+(b[2]-a[2])*t;};
  for(const x of[-.124,.124]){const p=[];for(const[y,w,f]of rings)p.push([Math.sign(x)*Math.min(Math.abs(x),w-.008),y,f-.007]);line(g,p,.0045,m.pad,52,7).name='side-welt';}
  // Double lockstitch rows sit inside the compressed channels. Their endpoints
  // follow the curved leather rather than drawing black straight lines in air.
  const stitch=m.pad.clone();stitch.userData.goalieLeather=false;stitch.color.set(base.team==='RUS'?'#a21522':'#bcb9ad');stitch.roughness=.95;
  for(const y of quilt.breaks.slice(1,-1)){const w=quilt.at(y)[0]-.014,points=[];for(let i=0;i<=20;i++){const x=-w+2*w*i/20,yy=y-.0015*(1-(x/w)**2);points.push([x,yy,quilt.front(x,yy)+.00045]);}line(g,points,.00048,m.seam,36,5);for(const off of[-.0032,.0032])leatherStitches(g,points.map(([x,yy])=>[x,yy+off,quilt.front(x,yy+off)+.0005]),stitch);}
  for(const sign of[-1,1]){const pts=[];for(let i=0;i<=70;i++){const y=-.389+i/70*.765,w=quilt.at(y)[0],x=sign*(w-.014);pts.push([x,y,quilt.front(x,y)+.0006]);}leatherStitches(g,pts,stitch,{spacing:.006});}
  for(const path of quilt.seams){const points=[];for(let segment=1;segment<path.length;segment++){const a=path[segment-1],b=path[segment];for(let i=0;i<=16;i++){const t=i/16,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;points.push([x,y,quilt.front(x,y)+.0005]);}}line(g,points,.00055,m.seam,Math.max(24,points.length),5);leatherStitches(g,points.map(([x,y])=>[x+quilt.medial*.003,y,quilt.front(x+quilt.medial*.003,y)+.0006]),stitch);}
  // Team graphics are printed by the kit material; the former decorative
  // raised tubes pierced the quilt whenever a padded panel rose above them.
  // Rear calf cradle stays open. Knee stack sits on the medial edge rather
  // than adding arbitrary blocks on the shooter's side of the shin.
  const medial=side==='L'?-1:1;
  for(const s of[-1,1]){
    const wing=separate?panel(g,m.liner,.037,.323,.143,.018,[s*.114,-.045,-.104]):
      panel(g,m.liner,.051,.369,.024,.019,[s*.083,-.010,-.050]);
    wing.name='calf';wing.rotation.y=separate?0:s*.24;
    panel(g,m.pad,.044,.300,.012,.015,[s*.111,-.055,-.032]).name='side-roll';
  }
  for(let i=0;i<3;i++)panel(g,i===1?m.liner:m.pad,.076,.022,.144,.009,[medial*(separate ? .113 : .131),.145+i*.024,-.048]).name='knee';
  panel(g,m.liner,.108,.117,.028,.025,[0,.162,-.059]).name='cushion';
  for(const[y,width,radius]of[[-.269,.021,.036],[-.077,.028,.051],[.178,.035,.057]]){
    // The sockets define a straight calf channel at Z=-83 mm. Rear straps
    // wrap that channel; their ankle loop is smaller than the upper calf.
    // Broad semicircular bands at the old pad width floated beside the leg.
    const z=-.083,p=[[-.128,y,-.009],[-.078,y,-.066],[-radius,y,z],[-radius*.707,y,z-radius*.707],[0,y,z-radius],[radius*.707,y,z-radius*.707],[radius,y,z],[.078,y,-.066],[.128,y,-.009]];
    strap(g,wrap?wrap(y):p,width,separate?m.pad:m.dark).name='belt-'+(y>0?'knee':y<-.2?'boot':'calf');
    const buckle=panel(g,m.seam,.031,width+.007,.007,.004,[medial*.112,y,-.044],.001);buckle.name='clasp';buckle.rotation.y=medial*.55;panel(g,m.steel,.014,width-.006,.002,.003,[medial*.118,y,-.046],.0005).name='clasp';
  }
  line(g,[[-.067,-.397,.131],[-.052,-.423,.084],[0,-.430,.068],[.052,-.423,.084],[.067,-.397,.131]],.0026,m.dark,28,6).name='toe-lace';
  // Fit the authored lower shell to this character's 456 mm calf. The old
  // toe/binding extended 12 cm below its ankle attachment and hit the ice
  // even while standing. This fixed model-space boot-break correction is
  // applied once, before batching; the complete pad stays rigid in motion.
  g.traverse(o=>{if(!o.isMesh)return;o.updateMatrix();o.geometry.applyMatrix4(o.matrix);o.position.set(0,0,0);o.quaternion.identity();o.scale.setScalar(1);
    const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);if(y<.16)p.setY(i,.16+(y-.16)*.87);}p.needsUpdate=true;o.geometry.computeVertexNormals();
  });
  return separate?g:batch(g);
}

export function buildGoalieBlocker(base,gripGlove,{separate=false}={}){const m=palette(base),g=node('goalie-blocker',{attachment:'palm-grip-center',forward:'+Z',size:[.256,.348,.262],wristAnchor:[0,0,-.0768],shaftAxis:'+Y'});
  const hand=gripGlove;hand.name='blocker-grip-glove';hand.scale.setScalar(.96);g.add(hand);
  const board=node('blocker-board');if(separate)board.userData.separate=g.userData.separate=true;g.add(board);panel(board,m.liner,.198,.338,.024,.020,[0,.043,.061]);panel(board,m.pad,.202,.342,.033,.020,[0,.043,.081]);panel(board,m.pad,.185,.324,.006,.016,[0,.043,.102]);
  const outline=[[-.084,-.102],[-.092,.185],[-.077,.207],[.077,.207],[.092,.185],[.084,-.102],[-.084,-.102]].map(([x,y])=>[x,y,.106]);line(board,outline,.0013,m.seam,70,5);
  for(const x of[-.077,.077])line(board,[[x,-.095,.107],[x,.180,.107]],.00065,m.pad,16,5);
  // Wrapped leather board with a raised welt and two independently stitched
  // rows. Small deviations soften the silhouette without deforming the hand.
  const welt=[[-.086,-.108],[-.096,-.089],[-.096,.182],[-.080,.210],[.080,.210],[.096,.182],[.096,-.089],[.086,-.108],[-.086,-.108]].map(([x,y])=>[x,y,.102]);line(board,welt,.0036,m.pad,100,8);
  const boardStitch=m.pad.clone();boardStitch.userData.goalieLeather=false;boardStitch.color.set(base.team==='RUS'?'#8f0d1b':'#aaa69a');boardStitch.bumpScale=0;leatherStitches(board,outline.map(([x,y,z])=>[x*.96,y,z+.0005]),boardStitch,{spacing:.0055});
  // The team finish supplies coloured appliques on this leather face.
  // Inner sidewall protects the index finger beside the paddle; fingertip
  // cushions are behind the board and cannot poke through its white face.
  const sidewall=panel(g,m.pad,.059,.207,.029,.020,[-.111,.027,.029]);sidewall.name='sidewall';sidewall.rotation.y=-.46;
  for(const y of[-.047,.015,.077]){line(g,[[-.131,y,.032],[-.118,y-.002,.047],[-.099,y,.053]],.00065,m.seam,16,5);}
  for(let i=0;i<4;i++)panel(g,m.pad,.026,.091,.022,.010,[-.042+i*.027,-.042,separate ? .037 : .016]);
  panel(g,m.dark,.102,.026,.014,.009,[0,-.019,-.065]).name='strap';
  g.userData.faceRevision='bound-leather-board-v2';
  return separate?g:batch(g);
}

export function buildGoalieCatcher(base){return createReferenceGoalieCatcher(base);}

let stickTemplate;
export function createGoalieStick({separate=false}={}){if(separate||!stickTemplate){const g=node('goalie-stick',{attachment:'blade-heel',shaftAxis:'+Y',heel:[0,0,0],grip:[0,.675,0],butt:[0,1.40,0],length:1.40,paddleLength:.625,bladeLength:.355,rigid:true});const white=new THREE.MeshStandardMaterial({color:'#e8e7e1',roughness:.63}),dark=new THREE.MeshStandardMaterial({color:'#232b32',roughness:.47,metalness:.04}),red=new THREE.MeshStandardMaterial({color:'#b32239',roughness:.55});
    if(separate)g.userData.separate=true;
    panel(g,dark,.023,.770,.016,.004,[0,1.015,0],.001).name='shaft';
    const shape=new THREE.Shape();shape.moveTo(-.041,.045);shape.lineTo(-.045,.530);shape.quadraticCurveTo(-.041,.601,-.016,.645);shape.lineTo(.014,.645);shape.quadraticCurveTo(.026,.594,.038,.555);shape.lineTo(.046,.100);shape.quadraticCurveTo(.032,.050,.015,.022);shape.closePath();const paddle=new THREE.ExtrudeGeometry(shape,{depth:.014,bevelEnabled:true,bevelThickness:.0015,bevelSize:.002,bevelSegments:2,curveSegments:12});paddle.translate(0,0,-.007);add(g,paddle,white,undefined,undefined,'shaped-goalie-paddle');
    const blade=new THREE.Shape();blade.moveTo(.017,.043);blade.quadraticCurveTo(-.025,.048,-.056,.019);blade.lineTo(-.321,-.002);blade.quadraticCurveTo(-.358,-.008,-.355,-.031);blade.quadraticCurveTo(-.350,-.043,-.321,-.043);blade.lineTo(-.024,-.027);blade.quadraticCurveTo(.020,-.021,.017,.043);const bg=new THREE.ExtrudeGeometry(blade,{depth:.009,bevelEnabled:true,bevelThickness:.001,bevelSize:.001,bevelSegments:2,curveSegments:16});bg.translate(0,0,-.0045);add(g,bg,white,undefined,undefined,'goalie-blade');
    for(const z of[-.009,.009]){line(g,[[-.027,.100,z],[-.024,.300,z],[.020,.570,z]],.0027,red,22,5);line(g,[[.018,.120,z],[.022,.340,z],[-.009,.592,z]],.0015,red,22,5);}
    for(let i=0;i<9;i++)panel(g,white,.028,.009,.021,.003,[0,1.318+i*.010,0],.0005);panel(g,white,.036,.015,.028,.005,[0,1.412,0],.001);if(separate)return g;stickTemplate=batch(g);}return stickTemplate.clone(true);}
