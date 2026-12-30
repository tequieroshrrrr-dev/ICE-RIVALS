import {RUS_HOME} from './match-kits.js';
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {getGrip} from './handedness.js';
import {buildGoalieMask,buildGoaliePad,buildGoalieBlocker,buildGoalieCatcher} from './goalie-equipment-detail.js';
export {createGoalieStick} from './goalie-equipment-detail.js';

// All measurements are metres. Pieces are rigid local attachments; the human rig
// owns their world position and rotation. No equipment animation is hidden here.
// Forward is +Z. Gloves grip the local Y axis. Shins have unit Y length.
const TAU = Math.PI * 2;
const templates = new Map();
const goalieTemplates = new Map();
const sphere = new THREE.SphereGeometry(1, 24, 16);
const v = (x, y, z) => new THREE.Vector3(x, y, z);

function mesh(parent, geometry, material, position = [0, 0, 0], scale = [1, 1, 1]) {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(...position); item.scale.set(...scale);
  item.castShadow = true; item.receiveShadow = true;
  parent.add(item); return item;
}

function ellipsoid(parent, material, position, scale) { return mesh(parent, sphere, material, position, scale); }

function tube(parent, points, radius, material, segments = 28, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => Array.isArray(p) ? v(...p) : p));
  return mesh(parent, new THREE.TubeGeometry(curve, segments, radius, sides, false), material);
}

// Elliptical section loft. Unlike scaled cylinders this follows the anatomical
// silhouette along its full length (shin taper, narrow ankle, raised skate toe).
function loft(rings, segments = 32, cap = true) {
  const positions = [], uvs = [], indices = [];
  rings.forEach(([y, rx, rz, cz = 0, cx = 0], j) => {
    for (let i = 0; i <= segments; i++) {
      const a = i / segments * TAU;
      positions.push(cx + Math.sin(a) * rx, y, cz + Math.cos(a) * rz);
      uvs.push(i / segments, j / (rings.length - 1));
      if (j && i < segments) {
        const k = j * (segments + 1) + i, p = k - segments - 1;
        indices.push(p, p + 1, k, p + 1, k + 1, k);
      }
    }
  });
  if (cap) for (const [j, reverse] of [[0, true], [rings.length - 1, false]]) {
    const [y, , , cz = 0, cx = 0] = rings[j], center = positions.length / 3;
    positions.push(cx, y, cz); uvs.push(.5, .5);
    for (let i = 0; i < segments; i++) {
      const a = j * (segments + 1) + i, b = a + 1;
      indices.push(center, reverse ? b : a, reverse ? a : b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices); g.computeVertexNormals(); return g;
}

function pattern(kind) {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    let shade;
    if (kind === 'fabric') shade = ((x + (y % 4 > 1 ? 2 : 0)) % 4 < 2) ? 216 : 245;
    else shade = (((x >> 2) + (y >> 2)) % 2) ? 185 : 232;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = shade; pixels[i + 3] = 255;
  }
  const t = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(kind === 'fabric' ? 5 : 2, kind === 'fabric' ? 8 : 4);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const fabric = pattern('fabric'), carbon = pattern('carbon');

function materials(team) {
  const rus = team === 'RUS';
  const mat = (color, roughness = .6, extra = {}) => new THREE.MeshStandardMaterial({color, roughness, ...extra});
  return {
    team,
    shell: mat(rus ? '#b9192e' : '#111317', .30, {metalness: .035}),
    glove: mat(rus ? RUS_HOME.gloves : '#151b24', .58, {map: fabric}),
    sock: mat(rus ? '#d0152b' : '#eeeeea', .91, {map: fabric}),
    sockWhite: mat('#f4f3ee', .91, {map:fabric}),
    sockRed: mat('#ba2033', .91, {map:fabric}),
    accent: mat(rus ? '#f5e6c2' : '#c42338', .56),
    dark: mat('#141b25', .64), seam: mat('#394150', .82),
    leather: mat('#222831', .65, {map: carbon}),
    palm: mat('#303039', .91), white: mat('#e8e8df', .72),
    protection: mat('#303842', .7), foam: mat('#191e25', .98),
    steel: mat('#b9ccd3', .24, {metalness: .92}),
    visor: new THREE.MeshPhysicalMaterial({color:'#d4ecf1', transparent:true, opacity:.24,
      roughness:.05, metalness:0, transmission:.15, thickness:.002, ior:1.48,
      depthWrite:false, side:THREE.DoubleSide}),
  };
}

function group(name, attachment, extra = {}) {
  const g = new THREE.Group(); g.name = name;
  g.userData = {attachment, units:'metres', forward:'+Z', ...extra}; return g;
}

// Merge each rigid layer by material: detail does not add one draw call per seam.
function batch(g) {
  for (const child of [...g.children]) if (child.isGroup) batch(child);
  const buckets = new Map();
  for (const child of g.children) if (child.isMesh) {
    const items = buckets.get(child.material) || [];
    items.push(child); buckets.set(child.material, items);
  }
  for (const [material, items] of buckets) {
    if (items.length < 2) continue;
    const geometries = items.map(item => {
      item.updateMatrix();
      const geo = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone();
      geo.applyMatrix4(item.matrix); return geo;
    });
    const merged = mergeGeometries(geometries, false);
    for (const geo of geometries) geo.dispose();
    if (!merged) continue;
    for (const item of items) g.remove(item);
    mesh(g, merged, material);
  }
  return g;
}

function helmet(m) {
  const g = group('helmet', 'skull-center', {size:[.24,.245,.29], rimY:-.10, crownY:.142});
  const liner = group('protection', 'helmet-inner-liner'); g.add(liner);
  // The head attachment is below the scalp, not at the skull's centre. The
  // crown clears the actual human mesh; the rear shell wraps the occiput and
  // the temple panels descend around open ear guards instead of forming a cap.
  const rows = 52, cols = 112, positions = [], uv = [], indices = [];
  const surface = (row, col) => {
    const a = col / cols * TAU;
    const back = (1 - Math.cos(a)) * .5;
    const maximum = 1.38 + 1.07 * Math.pow(back,.72);
    const u=row/rows,t=u*maximum,c=Math.cos(t);
    const rearDrop=.020*back*Math.max(0,(u-.62)/.38)**2;
    return [.12 * Math.sin(t) * Math.sin(a),
      .015 + .127*c - rearDrop,
      .145 * Math.sin(t) * Math.cos(a)];
  };
  const hole = (row, col) => {
    const [x,y,z] = surface(row + .5, col + .5), ax = Math.abs(x);
    const earOpening = ax > .098 && ((y+.024)/.033)**2+((z+.018)/.026)**2<1;
    return earOpening;
  };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    positions.push(...surface(j, i));
    uv.push(i / cols, j / rows);
    if (j < rows && i < cols && !hole(j, i)) {
      const k = j * (cols + 1) + i;
      indices.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2);
    }
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  shell.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  shell.setIndex(indices); shell.computeVertexNormals(); mesh(g,shell,m.shell);
  const lining = shell.clone();
  const lp = lining.attributes.position;
  for (let i = 0; i < lp.count; i++) lp.setXYZ(i, lp.getX(i)*.952, lp.getY(i)-.005, lp.getZ(i)*.957);
  lining.computeVertexNormals(); mesh(liner,lining,m.foam);
  const lowerRim=[];
  for(let i=0;i<=cols;i++)lowerRim.push(surface(rows,i));
  tube(g,lowerRim,.0024,m.dark,112,6);
  // Rounded, recessed-looking vent panels follow the crown continuously.
  // Removing grid cells made a visible sawtooth edge in close review cameras.
  for(const side of[-1,1])for(const[from,to]of[[-.104,-.027],[.002,.091]]){
    const p=[],u=[],ix=[],n=28;
    for(let i=0;i<=n;i++){
      const z=from+(to-from)*i/n,edge=Math.min(z-from,to-z),w=.0048*Math.sqrt(Math.max(0,1-Math.max(0,1-edge/.005)**2));
      for(const s of[-1,1]){const x=side*.041+s*w,c=Math.sqrt(Math.max(0,1-(x/.12)**2-(z/.145)**2));p.push(x,.0162+.127*c,z);u.push((s+1)*.5,i/n);}
      if(i<n){const k=i*2;ix.push(k,k+2,k+1,k+1,k+2,k+3);}
    }
    const vent=new THREE.BufferGeometry();vent.setAttribute('position',new THREE.Float32BufferAttribute(p,3));vent.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));vent.setIndex(ix);vent.computeVertexNormals();mesh(g,vent,m.dark);
  }
  // Subtle moulded rails reinforce the split shell alongside its open vents.
  for (const side of [-1,1]) {
    const points=[];
    for(let i=0;i<=18;i++){
      const z=-.106+i/18*.202,x=side*(.061+.003*Math.cos(i/18*Math.PI));
      const c=Math.sqrt(Math.max(0,1-(x/.12)**2-(z/.145)**2));
      points.push([x,.0175+.127*c,z]);
    }
    tube(g,points,.0025,m.shell,24,6);
  }
  for (const side of [-1,1]) {
    const earRim=[];
    for(let i=0;i<=32;i++){
      const a=i/32*TAU;
      earRim.push([side*(.109+.003*Math.cos(a)),-.024+Math.sin(a)*.034,-.018+Math.cos(a)*.027]);
    }
    tube(g,earRim,.0045,m.shell,36,8);
    tube(g,[[side*.107,-.035,.008],[side*.095,-.102,.026],[side*.053,-.145,.080],[0,-.151,.087]],.0035,m.dark,22,6);
    ellipsoid(g,m.steel,[side*.113,.029,.086],[.003,.005,.005]);
    tube(g,[[side*.105,.035,-.055],[side*.108,-.014,-.067],[side*.088,-.061,-.093]],.0022,m.shell,16,6);
  }
  // Wraparound half visor. Its top follows the brow, its bottom covers the eyes.
  const vp=[],vu=[],vi=[],n=40;
  for (let y=0;y<2;y++) for (let i=0;i<=n;i++) {
    const a=(i/n-.5)*2.3;
    vp.push(Math.sin(a)*.127,.039-y*.067+Math.abs(Math.sin(a))*.006,Math.cos(a)*.15+.009);
    vu.push(i/n,y);
    if(y===0&&i<n){const k=i;vi.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);}
  }
  const visor=new THREE.BufferGeometry();visor.setAttribute('position',new THREE.Float32BufferAttribute(vp,3));
  visor.setAttribute('uv',new THREE.Float32BufferAttribute(vu,2));visor.setIndex(vi);visor.computeVertexNormals();
  const glass=mesh(g,visor,m.visor);glass.castShadow=false;glass.renderOrder=3;
  const rim=[];for(let i=0;i<=30;i++){const a=(i/30-.5)*2.3;rim.push([Math.sin(a)*.127,.040+Math.abs(Math.sin(a))*.006,Math.cos(a)*.15+.009]);}
  tube(g,rim,.0024,m.dark,32,6);
  g.userData.protection='protection'; return batch(g);
}

function glove(m, side) {
  const g=group(`glove-${side}`, 'shaft-grip-center', {axis:'+Y along shaft toward butt',wristDirection:'-Z',wristAnchor:[0,0,-.080],size:[.13,.14,.21],gripRadius:.011,closedHand:true});
  const sign=side==='L'?-1:1;
  const palm=m.palm.clone();palm.color.set('#303039');palm.roughness=.94;
  // One closed padded hand surrounds the shaft. Finger divisions are shallow
  // grooves in this continuous volume, rather than separate floating coils.
  // The only through-opening is the rounded rectangular shaft passage.
  const outline=[[-.029,-.020],[-.026,.010],[-.018,.030],[.003,.035],[.025,.027],[.042,.011],[.053,-.012],[.055,-.040],[.041,-.069],[.014,-.080],[-.013,-.067],[-.027,-.045]];
  const contour=new THREE.CatmullRomCurve3(outline.map(([x,z])=>v(sign*x,0,z)),true,'centripetal');
  const rows=32,sides=64,bodyPos=[],bodyUV=[],bodyIndex=[],bodyGroups=[];
  for(let row=0;row<=rows;row++){
    const t=row/rows,y=-.051+t*.111,edge=Math.abs(t-.5)*2;
    const taper=1-.23*Math.pow(edge,7),fingerGroove=1-.022*Math.pow(.5+.5*Math.cos((y+.0335)/.0225*TAU),4);
    for(let i=0;i<=sides;i++){
      const p=contour.getPoint(i/sides);bodyPos.push(p.x*taper*fingerGroove,y,p.z*taper*fingerGroove);bodyUV.push(i/sides,t);
      if(row&&i<sides){const k=row*(sides+1)+i,old=k-sides-1;bodyIndex.push(old,k,old+1,old+1,k,k+1);}
    }
  }
  // Mirror winding with the hand, and verify the outward-facing first quad.
  const a=v(...bodyPos.slice(bodyIndex[0]*3,bodyIndex[0]*3+3)),b=v(...bodyPos.slice(bodyIndex[1]*3,bodyIndex[1]*3+3)),c=v(...bodyPos.slice(bodyIndex[2]*3,bodyIndex[2]*3+3));
  if(b.clone().sub(a).cross(c.clone().sub(a)).dot(v(a.x,0,a.z))<0)for(let i=0;i<bodyIndex.length;i+=3)[bodyIndex[i+1],bodyIndex[i+2]]=[bodyIndex[i+2],bodyIndex[i+1]];
  bodyGroups.push([0,bodyIndex.length,0]);
  const innerStart=bodyPos.length/3;
  for(let end=0;end<2;end++)for(let i=0;i<=sides;i++){
    // Circular clearance contains the shaft's rectangular diagonal even while
    // the hand pronates around it; neither palm nor thumb cuts the composite.
    const p=contour.getPoint(i/sides),factor=.0128/Math.hypot(p.x,p.z);
    bodyPos.push(p.x*factor,end?.060:-.051,p.z*factor);bodyUV.push(i/sides,end);
  }
  // The dark interior follows the shaft cross-section and joins both ends.
  const leatherStart=bodyIndex.length;
  for(let i=0;i<sides;i++){
    const a=innerStart+i,b=a+sides+1;
    const face=[a,a+1,b,a+1,b+1,b];
    const p=v(...bodyPos.slice(a*3,a*3+3)),q=v(...bodyPos.slice((a+1)*3,(a+1)*3+3)),r=v(...bodyPos.slice(b*3,b*3+3));
    if(q.sub(p).cross(r.sub(p)).dot(v(-p.x,0,-p.z))<0)for(let j=0;j<face.length;j+=3)[face[j+1],face[j+2]]=[face[j+2],face[j+1]];
    bodyIndex.push(...face);
  }
  for(const [row,inner]of [[0,innerStart],[rows,innerStart+sides+1]])for(let i=0;i<sides;i++){
    const outer=row*(sides+1)+i,face=[outer,outer+1,inner+i,outer+1,inner+i+1,inner+i];
    const p=v(...bodyPos.slice(outer*3,outer*3+3)),q=v(...bodyPos.slice((outer+1)*3,(outer+1)*3+3)),r=v(...bodyPos.slice((inner+i)*3,(inner+i)*3+3));
    if(q.sub(p).cross(r.sub(p)).y*(row?1:-1)<0)for(let k=0;k<face.length;k+=3)[face[k+1],face[k+2]]=[face[k+2],face[k+1]];
    bodyIndex.push(...face);
  }
  bodyGroups.push([leatherStart,bodyIndex.length-leatherStart,1]);
  const redFaces=[],palmFaces=[];
  for(let i=0;i<bodyIndex.length;i+=3){
    const ids=bodyIndex.slice(i,i+3),x=ids.reduce((s,k)=>s+bodyPos[k*3],0)/3*sign,z=ids.reduce((s,k)=>s+bodyPos[k*3+2],0)/3;
    (i>=leatherStart||x<-.021||(x<.008&&z<-.046)?palmFaces:redFaces).push(...ids);
  }
  const body=new THREE.BufferGeometry();body.setAttribute('position',new THREE.Float32BufferAttribute(bodyPos,3));body.setAttribute('uv',new THREE.Float32BufferAttribute(bodyUV,2));body.setIndex([...redFaces,...palmFaces]);body.computeVertexNormals();
  body.addGroup(0,redFaces.length,0);body.addGroup(redFaces.length,palmFaces.length,1);mesh(g,body,[m.glove,palm]).name='closed-padded-hand';

  // Broad, low dorsal pads follow the metacarpals. Their seams are shallow;
  // no dark tubular outlines hang outside the glove's silhouette.
  const pillow=new THREE.SphereGeometry(1,24,16),pp=pillow.attributes.position;
  for(let i=0;i<pp.count;i++)for(let a=0;a<3;a++){
    const value=pp.array[i*3+a];pp.array[i*3+a]=Math.sign(value)*Math.pow(Math.abs(value),.48);
  }
  pillow.computeVertexNormals();
  for(const y of[-.037,0,.037])for(const z of[-.052,-.009]){
    mesh(g,pillow,m.glove,[sign*.051,y,z],[.009,.0165,.018]);
  }
  for(const y of[-.0185,.0185])tube(g,[[sign*.054,y,-.069],[sign*.059,y,-.034],[sign*.054,y,.009]],.0007,m.seam,12,5);

  for(let finger=0;finger<4;finger++){
    const y=-.0335+finger*.0225;
    const points=[[sign*.042,0,.008],[sign*.026,0,.027],[sign*.003,0,.035],[-sign*.017,0,.028],[-sign*.026,0,.011]];
    const digit=tube(g,points,.0068,m.glove,28,10);digit.position.y=y;digit.scale.y=1.24;
    tube(g,points.map(([x,,z])=>[x,y-.010,z+.0009]),.00065,m.seam,28,5);
  }
  // The thumb begins at the thenar pad and lies diagonally over the index
  // finger, closing the pinch around the shaft without a floating loop.
  ellipsoid(g,m.glove,[sign*.021,.046,-.041],[.025,.025,.036]);
  const thumb=[[sign*.025,.046,-.047],[sign*.039,.054,-.020],[sign*.034,.050,.009],[sign*.017,.040,.035],[-sign*.006,.025,.036]];
  tube(g,thumb,.016,m.glove,32,12);
  ellipsoid(g,m.glove,thumb.at(-1),[.016,.013,.015]);
  tube(g,[[sign*.043,.056,-.032],[sign*.047,.061,-.009],[sign*.028,.054,.026]],.0009,m.seam,14,5);

  // The cuff still follows the full forearm direction independently of the
  // closed grip. Its front overlaps the wrist pad; its flared rear covers the
  // sleeve end. Both sides of the cuff and both annular lips are real surfaces.
  const cuff=group('wrist-cuff','wrist-anchor');cuff.position.set(0,0,-.080);g.add(cuff);
  const rings=[[-.072,.048,.059],[-.058,.047,.057],[-.030,.042,.051],[.012,.035,.044]],n=48,positions=[],uv=[],indices=[];
  for(let j=0;j<rings.length;j++)for(let i=0;i<=n;i++){
    const[z,rx,ry]=rings[j],a=i/n*TAU;positions.push(Math.cos(a)*rx,Math.sin(a)*ry,z);uv.push(i/n,j/(rings.length-1));
    if(j&&i<n){const k=j*(n+1)+i,p=k-n-1;indices.push(p,p+1,k,p+1,k+1,k);}
  }
  const shell=new THREE.BufferGeometry();shell.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));shell.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));shell.setIndex(indices);shell.computeVertexNormals();
  mesh(cuff,shell,m.glove);
  const lining=shell.clone(),idx=lining.index;for(let i=0;i<idx.count;i+=3){const a=idx.getX(i);idx.setX(i,idx.getX(i+2));idx.setX(i+2,a);}lining.scale(.92,.92,1);lining.computeVertexNormals();mesh(cuff,lining,m.foam);
  for(const [z,rx,ry]of[rings[0],rings.at(-1)]){
    const rim=[];for(let i=0;i<=48;i++){const a=i/48*TAU;rim.push([Math.cos(a)*rx,Math.sin(a)*ry,z]);}tube(cuff,rim,.0011,m.dark,48,6);
  }
  tube(cuff,[[-.036,-.038,-.051],[0,-.058,-.052],[.036,-.038,-.051]],.0014,m.accent,20,6);
  // This leather gusset is deformed between the palm and the articulated cuff.
  // It has no end cap: the sleeve continues through its inner wrist opening.
  const flexible=group('wrist-gusset','flexible-wrist-bridge');g.add(flexible);
  const bridgePositions=[],bridgeUV=[],bridgeIndices=[],bridgeRows=8,bridgeSides=48;
  for(let j=0;j<=bridgeRows;j++)for(let i=0;i<=bridgeSides;i++){
    const t=j/bridgeRows,angle=i/bridgeSides*TAU;
    bridgePositions.push(Math.cos(angle)*(.031+t*.0045),Math.sin(angle)*(.045-t*.0005),-.047-t*.023);bridgeUV.push(i/bridgeSides,t);
    if(j&&i<bridgeSides){const k=j*(bridgeSides+1)+i,p=k-bridgeSides-1;bridgeIndices.push(p,k,p+1,p+1,k,k+1);}
  }
  const bridgeGeometry=new THREE.BufferGeometry();bridgeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(bridgePositions,3));bridgeGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(bridgeUV,2));bridgeGeometry.setIndex(bridgeIndices);bridgeGeometry.computeVertexNormals();
  const gusset=mesh(flexible,bridgeGeometry,m.glove);gusset.name='flexible-wrist-shell';gusset.userData={rows:bridgeRows,sides:bridgeSides};
  g.userData.cuff='wrist-cuff';
  return batch(g);
}

// A blade is a thin curved composite shell, with a rounded toe and a raised
// heel. Units are metres; local -X runs heel-to-toe and +Z is the open face.
function stickBladeGeometry(from=0,to=1,tape=false){
  const positions=[],uvs=[],indices=[],segments=40,sides=24;
  for(let i=0;i<=segments;i++){
    const u=from+(to-from)*i/segments,tip=Math.max(0,(u-.94)/.06);
    const halfHeight=(.033-.009*u)*(1-tip*.86)+(tape?.00045:0),halfThickness=.0042+(tape?.0005:0);
    for(let j=0;j<=sides;j++){
      const a=j/sides*TAU,cy=Math.cos(a),cz=Math.sin(a);
      positions.push(-.305*u,-.018+.006*u*u+Math.sign(cy)*Math.pow(Math.abs(cy),.31)*halfHeight,.037*u*u+Math.sign(cz)*Math.pow(Math.abs(cz),.31)*halfThickness);
      uvs.push(u,j/sides);
      if(i&&j<sides){const n=i*(sides+1)+j,p=n-sides-1;indices.push(p,n,p+1,p+1,n,n+1);}
    }
  }
  for(const [i,reverse]of [[0,false],[segments,true]]){const u=from+(to-from)*i/segments,c=positions.length/3;positions.push(-.305*u,-.018+.006*u*u,.037*u*u);uvs.push(u,.5);for(let j=0;j<sides;j++){const k=i*(sides+1)+j;indices.push(c,reverse?k+1:k,reverse?k:k+1);}}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}

let stickTemplate,leftStickTemplate;
export function createHockeyStick(player={}){
  if(!stickTemplate){
    const composite=new THREE.MeshStandardMaterial({color:'#1c242d',roughness:.44,metalness:.06,map:carbon});
    // Rounded rectangular shaft. _limb scales its Y length and X/Z by .014.
    const shape=new THREE.Shape(),w=1.48,d=.98,r=.20;
    shape.moveTo(-w/2+r,-d/2);shape.lineTo(w/2-r,-d/2);shape.quadraticCurveTo(w/2,-d/2,w/2,-d/2+r);shape.lineTo(w/2,d/2-r);shape.quadraticCurveTo(w/2,d/2,w/2-r,d/2);shape.lineTo(-w/2+r,d/2);shape.quadraticCurveTo(-w/2,d/2,-w/2,d/2-r);shape.lineTo(-w/2,-d/2+r);shape.quadraticCurveTo(-w/2,-d/2,-w/2+r,-d/2);
    const shaftGeo=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:4});shaftGeo.rotateX(Math.PI/2);shaftGeo.translate(0,.5,0);
    const shaft=new THREE.Mesh(shaftGeo,composite),blade=new THREE.Mesh(stickBladeGeometry(),composite),tape=new THREE.Mesh(stickBladeGeometry(.40,.93,true),new THREE.MeshStandardMaterial({color:'#d4d7d5',roughness:.96}));
    shaft.name='hockey-shaft';blade.name='curved-hockey-blade';tape.name='blade-cloth-tape';
    for(const part of [shaft,blade,tape]){part.castShadow=true;part.receiveShadow=true;}
    stickTemplate={shaft,blade,tape};
  }
  const hand=getGrip(player).shoots;
  if(hand==='L'&&!leftStickTemplate){
    leftStickTemplate={...stickTemplate};
    for(const key of ['blade','tape']){
      const source=stickTemplate[key],copy=source.clone(),geometry=source.geometry.clone();
      geometry.applyMatrix4(new THREE.Matrix4().makeScale(-1,1,1));
      const index=geometry.index;for(let i=0;i<index.count;i+=3){const b=index.getX(i+1);index.setX(i+1,index.getX(i+2));index.setX(i+2,b);}
      geometry.computeVertexNormals();copy.geometry=geometry;leftStickTemplate[key]=copy;
    }
  }
  return Object.fromEntries(Object.entries(hand==='L'?leftStickTemplate:stickTemplate).map(([key,value])=>{const part=value.clone();part.userData.stickHandedness=hand;return[key,part];}));
}

function skate(m,side) {
  const g=group(`skate-${side}`,'ankle-foot-bone',{size:[.112,.30,.31],soleY:-.078,bladeY:-.137,toe:'+Z'});
  const soft=group('flexible-cuff','ankle-textile',{flexible:true});g.add(soft);
  // One continuous carbon boot: close heel, shaped ankle quarters and low toe.
  // Discrete ankle ellipsoids made the former silhouette resemble small wheels.
  mesh(g,loft([[-.074,.049,.144,.048],[-.059,.054,.149,.048],[-.037,.054,.146,.047],[-.016,.050,.135,.037],[.015,.048,.104,.011],[.049,.049,.084,-.002],[.075,.057,.082,.018]],48,false),m.leather);
  mesh(soft,loft([[.05,.054,.085,.005],[.080,.058,.078,.020],[.105,.060,.075,.030],[.132,.062,.071,.040]],40,false),m.leather);
  mesh(g,loft([[-.081,.050,.145,.048],[-.075,.054,.149,.048],[-.069,.053,.148,.048]],40),m.dark);
  // Toe cap is an integrated front skin patch, not a separate round bumper.
  const capPos=[],capUV=[],capIndex=[];
  for(let j=0;j<=5;j++)for(let i=0;i<=24;i++){
    const a=-Math.PI*.46+i/24*Math.PI*.92,t=j/5,y=-.067+t*.045,rx=.053-t*.006,rz=.148-t*.009,cz=.048-t*.005;
    capPos.push(Math.sin(a)*rx,y,cz+Math.cos(a)*rz+.001);capUV.push(i/24,t);
    if(j&&i<24){const k=j*25+i;capIndex.push(k-25,k-24,k,k-24,k+1,k);}
  }
  const cap=new THREE.BufferGeometry();cap.setAttribute('position',new THREE.Float32BufferAttribute(capPos,3));cap.setAttribute('uv',new THREE.Float32BufferAttribute(capUV,2));cap.setIndex(capIndex);cap.computeVertexNormals();mesh(g,cap,m.dark);
  // A broad, slightly curved tongue follows the lace opening up the instep.
  const tonguePath=[[-.014,.145,.031],[.007,.124,.030],[.035,.101,.028],[.068,.086,.026],[.101,.088,.024],[.139,.099,.023]],tp=[],ti=[];
  tonguePath.forEach(([y,z,width],j)=>{for(let i=0;i<=10;i++){const t=i/5-1;tp.push(t*width,y+.003*(1-t*t),z+.006*(1-t*t));if(j&&i<10){const k=j*11+i;ti.push(k-11,k-10,k,k-10,k+1,k);}}});
  const tongue=new THREE.BufferGeometry();tongue.setAttribute('position',new THREE.Float32BufferAttribute(tp,3));tongue.setIndex(ti);tongue.computeVertexNormals();mesh(soft,tongue,m.seam);
  for(let i=0;i<7;i++){
    const t=i/6,y=-.006+t*.126,z=.136-.047*Math.sin(t*Math.PI*.5),width=.031-t*.007;
    tube(soft,[[-width,y,z],[.003,y+.008,z+.007],[width,y+.017,z-.011]],.0016,m.white,10,5);
    tube(soft,[[width,y,z],[-.003,y+.008,z+.007],[-width,y+.017,z-.011]],.0016,m.white,10,5);
  }
  for(const s of [-1,1]){
    tube(g,[[s*.045,.065,-.050],[s*.050,-.008,-.064],[s*.053,-.039,.022],[s*.043,-.040,.141]],.0017,m.seam,28,5);
    tube(soft,[[s*.054,.103,.064],[s*.051,.080,.067]],.0014,m.white,10,5);
    tube(g,[[s*.047,.046,.062],[s*.049,-.015,.100]],.0014,m.white,12,5);
  }
  // Thin rear tendon guard and collar piping merge into the ankle shell.
  const guard=loft([[.070,.030,.009,-.050],[.125,.028,.008,-.014],[.153,.023,.007,.001]],24,false);mesh(soft,guard,m.dark);
  const rim=[];for(let i=0;i<=48;i++){const a=i/48*TAU;rim.push([Math.sin(a)*.062,.131,.040+Math.cos(a)*.071]);}tube(soft,rim,.0027,m.dark,48,6);
  const holder=group('blade-holder','under-boot');g.add(holder);
  // A molded holder has two trapezoidal supports joined by a narrow runner
  // channel. The space beneath the middle of the sole remains visibly open.
  const hs=new THREE.Shape();hs.moveTo(-.102,-.079);hs.lineTo(-.047,-.079);hs.lineTo(-.035,-.106);hs.lineTo(.106,-.106);hs.lineTo(.120,-.079);hs.lineTo(.178,-.079);hs.lineTo(.151,-.112);hs.lineTo(.161,-.120);hs.lineTo(-.096,-.120);hs.lineTo(-.085,-.112);hs.closePath();
  const holderGeo=new THREE.ExtrudeGeometry(hs,{depth:.018,bevelEnabled:true,bevelSize:.0018,bevelThickness:.0013,bevelSegments:2,steps:1});
  holderGeo.rotateY(-Math.PI/2);holderGeo.translate(.009,0,0);mesh(holder,holderGeo,m.white);
  // The steel is embedded in the lower channel, with only the continuous thin
  // runner exposed. Its very shallow rocker contacts the ice near the center.
  // Thin curved stainless runner, with a continuous sharpened lower edge.
  const shape=new THREE.Shape();
  shape.moveTo(-.104,-.115);shape.quadraticCurveTo(-.117,-.120,-.104,-.130);
  shape.quadraticCurveTo(.027,-.143,.174,-.130);shape.quadraticCurveTo(.192,-.123,.187,-.114);
  shape.lineTo(.157,-.115);shape.lineTo(-.104,-.115);
  const steel=new THREE.ExtrudeGeometry(shape,{depth:.003,bevelEnabled:false,steps:1,curveSegments:20});
  // Shape's X becomes boot Z and extrusion's Z becomes boot X.
  steel.rotateY(-Math.PI/2);steel.translate(.0015,0,0);mesh(holder,steel,m.steel);
  g.userData.bladeHolder='blade-holder';g.userData.rigidAttachment='foot';
  batch(g);
  for(const child of g.children)if(child.isMesh)child.name=child.material===m.leather?'boot-shell':child.material===m.dark?'sole-and-toe-cap':child.material===m.seam?'quarter-seams':'quarter-trim';
  for(const child of soft.children)if(child.isMesh)child.name=child.material===m.leather?'ankle-cuff':child.material===m.seam?'tongue':child.material===m.white?'laces':'tendon-guard-and-cuff-rim';
  for(const child of holder.children)if(child.isMesh)child.name=child.material===m.steel?'runner':'plastic-holder';
  return g;
}

function shin(m,side) {
  const g=group(`shin-${side}`,'calf-segment-center',{axis:'+Y knee',unitLength:1,protection:'protection',exterior:'exterior',kneeY:.5});
  const protection=group('protection','under-sock');g.add(protection);
  // Actual calf coverage, with the patella centred at the knee rather than a
  // rigid eighteen-centimetre extension projected through the shorts.
  mesh(protection,loft([[-.16,.040,.049,-.006],[.05,.063,.073,-.008],[.30,.065,.068,.002],[.40,.066,.063,.006],[.49,.066,.063,.008],[.56,.063,.059,.006],[.64,.060,.056,.003]],32),m.protection);
  ellipsoid(protection,m.protection,[0,.48,.026],[.064,.075,.025]);
  const exterior=group('exterior','sock-over-guard');g.add(exterior);
  // The ankle radius includes the real calf behind the bone. The upper rings
  // are bent toward the thigh by the renderer, giving one continuous sock.
  const rings=[[-.20,.060,.077,-.012],[-.11,.065,.080,-.011],[.03,.076,.088,-.009],[.18,.079,.088,-.003],[.32,.080,.084,.002],[.42,.080,.081,.007],[.50,.079,.080,.009],[.59,.079,.079,.004],[.70,.080,.079,-.005]];
  // Dense cloth rings, rather than a smooth bulb over the entire knee. Small
  // folds share their displacement with the coloured bands so stripes cannot
  // float above or cut through the knitted shell during knee flexion.
  const ringAt=at=>{let hi=rings.findIndex(row=>row[0]>=at);if(hi<0)hi=rings.length-1;hi=Math.max(1,hi);const b=rings[hi],a=rings[hi-1],t=(at-a[0])/(b[0]-a[0]);return[at,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t];};
  const cloth=(lo,hi,overlay=0)=>{const rows=Math.max(2,Math.ceil((hi-lo)*85)),rowsData=Array.from({length:rows+1},(_,i)=>ringAt(lo+(hi-lo)*i/rows));const geometry=loft(rowsData,48,false),p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){const y=p.getY(i),row=ringAt(y),x=p.getX(i),z=p.getZ(i)-row[3],a=Math.atan2(x/row[1],z/row[2]);const edge=Math.sin(Math.PI*Math.max(0,Math.min(1,(y+.20)/.90)));const fold=edge*(.0017*Math.sin(y*76+Math.sin(a*3)*.8)+.0007*Math.sin(y*139-a*4));const r=1+(fold+overlay)/Math.max(.055,Math.hypot(x,z));p.setXYZ(i,x*r,y,row[3]+z*r);}geometry.computeVertexNormals();return geometry;};
  mesh(exterior,cloth(-.20,.70),m.sock);
  const bands=m.team==='RUS'?[]:[[.17,m.accent,.045],[.095,m.dark,.035],[-.045,m.accent,.045],[-.12,m.dark,.035]];
  for(const [y,color,height]of bands){
    mesh(exterior,cloth(y-height*.5,y+height*.5,.00035),color);
  }
  return batch(g);
}

function pad(m,side,type) {
  const g=group(`${type}-${side}`,`${type}-joint`,{layer:'under-jersey',protection:'protection'});
  const inner=group('protection','beneath-clothing');g.add(inner);
  const r=type==='shoulder'?.10:.07;
  ellipsoid(inner,m.foam,[0,0,0],[r*.91,r*.91,r*.91]);
  // A low-profile curved cap, flattened against the joint on the inner side.
  const cap=mesh(inner,new THREE.SphereGeometry(1,24,14,0,TAU,0,Math.PI*.54),m.protection,[0,0,0],[r,r*.9,r]);
  cap.rotation.x=type==='shoulder'?0:Math.PI*.5;
  return batch(g);
}

function numberBadge(helmetGroup,number) {
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#f0f0e8';ctx.font='900 48px Arial';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(number??''),64,33);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const material=new THREE.MeshStandardMaterial({map:texture,transparent:true,depthWrite:false,roughness:.5});
  const label=mesh(helmetGroup,new THREE.PlaneGeometry(.047,.025),material,[0,.041,.1458]);
  label.rotation.x=-.02;label.castShadow=false;label.name='helmet-number';
}

export function createHockeyEquipment({team='RUS',number}={}) {
  if(!templates.has(team)){
    const m=materials(team),base={helmet:helmet(m),gloves:{},skates:{},shins:{},elbows:{},shoulders:{}};
    for(const side of ['L','R']){
      base.gloves[side]=glove(m,side);base.skates[side]=skate(m,side);
      base.shins[side]=shin(m,side);base.elbows[side]=pad(m,side,'elbow');base.shoulders[side]=pad(m,side,'shoulder');
    }
    templates.set(team,base);
  }
  const source=templates.get(team),result={helmet:source.helmet.clone(true)};
  for(const key of ['gloves','skates','shins','elbows','shoulders'])result[key]={L:source[key].L.clone(true),R:source[key].R.clone(true)};
  numberBadge(result.helmet,number);
  return result;
}

function roundedPanel(parent,material,width,height,depth,radius,position=[0,0,0]) {
  const x=-width/2,y=-height/2,w=width,h=height,r=radius,s=new THREE.Shape();
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
  const geo=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.004,
    bevelThickness:.003,bevelSegments:2,curveSegments:8,steps:1});
  geo.translate(0,0,-depth/2);return mesh(parent,geo,material,position);
}

function goalieMask(m,detail) { return buildGoalieMask(m,{detail}); }
function goaliePad(m,side) { return buildGoaliePad(m,side); }
function goalieBlocker(m) { return buildGoalieBlocker(m,glove(m,'R')); }
function goalieCatcher(m) { return buildGoalieCatcher(m); }

export function createGoalieEquipment({team='RUS',number,detail='full'}={}) {
  const cacheKey=team+':'+detail;
  if(!goalieTemplates.has(cacheKey)){
    const m=materials(team);
    goalieTemplates.set(cacheKey,{helmet:goalieMask(m,detail),blocker:goalieBlocker(m),catcher:goalieCatcher(m),pads:{L:goaliePad(m,'L'),R:goaliePad(m,'R')}});
  }
  const source=goalieTemplates.get(cacheKey),result={helmet:source.helmet.clone(true),blocker:source.blocker.clone(true),catcher:source.catcher.clone(true),pads:{L:source.pads.L.clone(true),R:source.pads.R.clone(true)}};
  result.helmet.userData.number=number;
  return result;
}
