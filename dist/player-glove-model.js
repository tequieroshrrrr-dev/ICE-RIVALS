import {RUS_HOME} from './match-kits.js';
import * as T from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {addReferenceGloveDetails} from './glove-reference-detail.js';

const V=(...a)=>new T.Vector3(...a),TAU=Math.PI*2;
const DIGITS=['index','middle','ring','pinky','thumb'];
const clamp=T.MathUtils.clamp;
let clothTexture,suedeTexture;
function microTexture(suede=false){
  if(suede?suedeTexture:clothTexture)return suede?suedeTexture:clothTexture;
  const size=128,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const hash=((x*73856093)^(y*19349663))>>>0,noise=(hash%29)/29,thread=suede?0:((x%4<2)!==(y%4<2)?9:-9),value=Math.round(232+noise*22+thread),i=(y*size+x)*4;
    data[i]=data[i+1]=data[i+2]=Math.min(255,value);data[i+3]=255;
  }
  const tex=new T.DataTexture(data,size,size,T.RGBAFormat);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(suede?2:1.5,suede?2:1.5);tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
  if(suede)suedeTexture=tex;else clothTexture=tex;return tex;
}

// A complete sewn hockey glove, built in the source skeleton's rest space.
// Palm, finger gussets, protective foam packs and cuff have different volumes;
// the exterior is not an inflated copy of the person's bare hand.
export function buildPlayerGloveModel(source,side,calibration,{team='CAN',construction='reference-sewn'}={}){
  const reference=construction==='reference-sewn',smooth=reference||construction==='smooth-padded';
  const suffix=side.toLowerCase(),bones=source.skeleton.bones,ids=new Map(bones.map((b,i)=>[b.name,i]));
  const rest=name=>source.skeleton.boneInverses[ids.get(name)].clone().invert();
  const handIndex=ids.get('hand_'+suffix),armIndex=ids.get('lowerarm_'+suffix),handRest=rest('hand_'+suffix),wrist=V().setFromMatrixPosition(handRest);
  const forward=calibration.forward.clone().transformDirection(handRest),dorsal=calibration.normal.clone().multiplyScalar(side==='L'?-1:1).transformDirection(handRest),across=forward.clone().cross(dorsal).normalize();
  const frame=new T.Matrix4().makeBasis(across,forward,dorsal).setPosition(wrist),meshInverse=source.bindMatrixInverse;
  const shellPieces=[],armorPieces=[],shellGroups=[],armorGroups=[];
  function weighted(g,weights){
    const n=g.attributes.position.count,indices=new Uint16Array(n*4),values=new Float32Array(n*4);
    for(let i=0;i<n;i++){const list=typeof weights==='function'?weights(i,g):weights;for(let j=0;j<list.length;j++){indices[i*4+j]=list[j][0];values[i*4+j]=list[j][1];}}
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(values,4));return g;
  }
  function add(g,material,weights,armor=false){
    if(weights)weighted(g,weights);g.applyMatrix4(meshInverse);g.computeVertexNormals();
    (armor?armorPieces:shellPieces).push(g);(armor?armorGroups:shellGroups).push(material);
  }
  function roundedBox(width,length,depth,radius=.004){
    const g=new T.BoxGeometry(width,length,depth,6,6,4),p=g.attributes.position,half=V(width/2,length/2,depth/2),r=Math.min(radius,width*.3,length*.3,depth*.45);
    for(let i=0;i<p.count;i++){const v=V().fromBufferAttribute(p,i),core=V(clamp(v.x,-half.x+r,half.x-r),clamp(v.y,-half.y+r,half.y-r),clamp(v.z,-half.z+r,half.z-r));v.sub(core).normalize().multiplyScalar(r).add(core);p.setXYZ(i,...v);}
    g.computeVertexNormals();return g;
  }
  function plate(center,axis,width,length,depth,boneIndex,{material=0,normal=dorsal,round=.004}={}){
    if(smooth)return;
    const z=normal.clone().addScaledVector(axis,-normal.dot(axis)).normalize(),x=axis.clone().cross(z).normalize(),basis=new T.Matrix4().makeBasis(x,axis,z).setPosition(center),g=roundedBox(width,length,depth,round);
    g.applyMatrix4(basis);add(g,material,[[boneIndex,1]],true);
    // A raised, inset sewn perimeter follows each independent protective pack.
    const hw=width*.44,hl=length*.43,points=[[-hw,-hl],[hw,-hl],[hw,hl],[-hw,hl],[-hw,-hl]].map(([a,b])=>V(a,b,depth/2+.00035).applyMatrix4(basis));
    const seam=new T.TubeGeometry(new T.CatmullRomCurve3(points,false,'centripetal'),24,.00043,4,false);add(seam,2,[[boneIndex,1]],true);
  }
  function loft(rings,{cuff=false}={}){
    const p=[],uv=[],si=[],sw=[],idx=[],back=[],palm=[],lining=[],white=[],red=[],n=48;
    for(const [row,ring]of rings.entries())for(let i=0;i<=n;i++){
      const a=i/n*TAU,c=Math.cos(a),s=Math.sin(a),x=ring.rx*Math.sign(s)*Math.pow(Math.abs(s),.72),z=(c>=0?ring.back:ring.palm)*Math.sign(c)*Math.pow(Math.abs(c),.74);
      const y=(ring.y+(cuff?Math.max(0,s)*.006:0))*(reference&&cuff?.75:1),point=V(x,y,z).applyMatrix4(frame);p.push(...point);uv.push(i/n,row/(rings.length-1));
      // The free cuff is a rigid forearm attachment. Blending its two ends
      // between a rotating wrist and forearm twists the opening shut.
      const arm=cuff?1:0;si.push(handIndex,armIndex,0,0);sw.push(1-arm,arm,0,0);
      if(row&&i<n){const k=row*(n+1)+i,j=k-n-1,angle=(i+.5)/n*TAU,midY=(ring.y+rings[row-1].y)/2;
        let target=cuff&&ring.inner?lining:Math.cos(angle)>-.22?back:palm;
        if(reference&&cuff&&!ring.inner){const bandY=midY+.012*Math.sin(angle);target=back;if(bandY<-.020&&bandY>-.055&&Math.cos(angle)>-.25)target=white;if(midY<-.018&&midY>-.060&&Math.sin(angle)>.90&&Math.sin(angle)<.98)target=red;}
        const faces=[j,j+1,k,j+1,k+1,k];
        const prev=rings[row-1],reverse=(ring.y<prev.y)!==Boolean(ring.inner);if(reverse)for(let t=0;t<6;t+=3)[faces[t+1],faces[t+2]]=[faces[t+2],faces[t+1]];target.push(...faces);}
    }
    idx.push(...back,...palm,...lining,...white,...red);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));g.setIndex(idx);
    g.addGroup(0,back.length,0);g.addGroup(back.length,palm.length,1);g.addGroup(back.length+palm.length,lining.length,2);
    g.addGroup(back.length+palm.length+lining.length,white.length,3);g.addGroup(back.length+palm.length+lining.length+white.length,red.length,4);
    // Each loft is already grouped; keep it separate until material-aware merge.
    return g;
  }
  const bodyRings=[
    {y:-.006,rx:.036,back:.026,palm:.018},{y:.018,rx:.044,back:.040,palm:.018},
    {y:.052,rx:.052,back:.043,palm:.019},{y:.082,rx:.054,back:.039,palm:.017},
    {y:.107,rx:.049,back:.027,palm:.014},
  ];const body=loft(bodyRings);body.applyMatrix4(meshInverse);body.computeVertexNormals();
  // A real open cuff with a padded wall, inside lining and two rolled lips.
  const cuff=loft([
    {y:.002,rx:.040,back:.031,palm:.027},{y:-.018,rx:.048,back:.041,palm:.036},{y:-.025,rx:.051,back:.045,palm:.039},
    {y:-.052,rx:.060,back:.049,palm:.043},{y:-.060,rx:.063,back:.050,palm:.044},
    {y:-.067,rx:.064,back:.050,palm:.045},{y:-.073,rx:.064,back:.049,palm:.044},
    {y:-.073,rx:.058,back:.043,palm:.038,inner:true},{y:-.027,rx:.045,back:.039,palm:.033,inner:true},
    {y:.002,rx:.034,back:.025,palm:.021,inner:true},{y:.002,rx:.040,back:.031,palm:.027},
  ],{cuff:true});cuff.applyMatrix4(meshInverse);cuff.computeVertexNormals();
  // Tapered anatomical backhand: split foam packs, knuckle bar and diagonal
  // wrist shield, rather than four narrow strips stuck to a bare hand.
  const tilted=(angle)=>forward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(across,Math.sin(angle));
  plate(V(-.023,.064,.042).applyMatrix4(frame),tilted(.15),.045,.063,.019,handIndex,{material:1,round:.006});
  plate(V(.023,.060,.042).applyMatrix4(frame),tilted(-.18),.044,.064,.019,handIndex,{material:1,round:.006});
  plate(V(0,.017,.036).applyMatrix4(frame),tilted(-.20),.086,.034,.018,handIndex,{round:.006});
  plate(V(0,.092,.033).applyMatrix4(frame),forward,.098,.020,.016,handIndex,{round:.005});
  plate(V(0,.019,.047).applyMatrix4(frame),tilted(-.20),.074,.003,.0015,handIndex,{material:3,round:.0005});
  // The cuff roll is wider and deeper than the backhand packs.
  plate(V(0,-.038,.052).applyMatrix4(frame),tilted(.08),.116,.040,.023,armIndex,{material:4,round:.008});
  plate(V(0,-.038,.065).applyMatrix4(frame),tilted(.08),.086,.006,.0015,armIndex,{material:3,round:.0005});
  // Thin suede overlays protect the shaft-contact zone and the thenar pad;
  // they sit on the palm side, never as protective foam inside the fist.
  plate(V(-.002,.051,-.020).applyMatrix4(frame),tilted(.08),.053,.052,.0018,handIndex,{material:5,normal:dorsal.clone().negate(),round:.0007});
  const thumbRoot=V().setFromMatrixPosition(rest(`thumb_01_${suffix}`));
  plate(thumbRoot.clone().addScaledVector(forward,.010).addScaledVector(dorsal,-.012),tilted(.38),.026,.035,.002,handIndex,{material:5,normal:dorsal.clone().negate(),round:.0008});

  for(const digit of DIGITS){
    const chain=[1,2,3].map(n=>({id:ids.get(`${digit}_0${n}_${suffix}`),matrix:rest(`${digit}_0${n}_${suffix}`)})),points=chain.map(b=>V().setFromMatrixPosition(b.matrix));
    const tipLength=digit==='pinky'?.022:digit==='thumb'?.027:.029,tip=V(0,tipLength,0).applyMatrix4(chain[2].matrix);points.push(tip);
    // Stretch gusset across the MCP: fixed on the metacarpal at one end,
    // attached to the proximal phalanx at the other. Separate rigid finger
    // sleeves would otherwise expose a gap when the knuckle bends.
    {
      const axis=points[1].clone().sub(points[0]).normalize(),z=dorsal.clone().addScaledVector(axis,-dorsal.dot(axis)).normalize(),x=axis.clone().cross(z).normalize(),p=[],uv=[],si=[],sw=[],index=[],n=24;
      for(let row=0;row<=5;row++)for(let i=0;i<=n;i++){
        const t=row/5,at=points[0].clone().addScaledVector(axis,-.018+.027*t),a=-Math.PI/2+i/n*Math.PI,c=Math.cos(a),s=Math.sin(a),width=digit==='thumb'?.017:digit==='pinky'?.0135:.0155,depth=digit==='thumb'?.018:.017;
        const point=at.addScaledVector(x,Math.sign(s)*Math.pow(Math.abs(s),.65)*width).addScaledVector(z,Math.sign(c)*Math.pow(Math.abs(c),.7)*(c>=0?depth:depth*.65));p.push(...point);uv.push(i/n,t);si.push(handIndex,chain[0].id,0,0);sw.push(1-t,t,0,0);
        if(row&&i<n){const k=row*(n+1)+i,j=k-n-1;index.push(j,j+1,k,j+1,k+1,k);}
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));g.setIndex(index);add(g,0,null);
    }
    const positions=[],uv=[],skinIds=[],skinWeights=[],indices=[],back=[],palm=[],n=24,ringMeta=[];
    for(let segment=0;segment<3;segment++){
      const start=points[segment],end=points[segment+1],axis=end.clone().sub(start).normalize(),z=dorsal.clone().addScaledVector(axis,-dorsal.dot(axis)).normalize(),x=axis.clone().cross(z).normalize(),length=start.distanceTo(end);
      for(const t of[0,.12,.48,.85,1]){
        const at=start.clone().lerp(end,t),joint=Math.min(t,1-t),flex=.84+.16*Math.min(1,joint/.12),taper=segment===2?1-.28*t:1;
        const radius=(digit==='thumb'?.015:digit==='pinky'?.0115:.013)*taper,depth=(digit==='thumb'?.017:reference?.019:.022)*taper,palmDepth=(digit==='thumb'?.017:.0155)*taper*.68;
        const ring=ringMeta.length;ringMeta.push({segment,t});
        for(let i=0;i<=n;i++){
          const a=i/n*TAU,c=Math.cos(a),s=Math.sin(a),point=at.clone().addScaledVector(x,Math.sign(s)*Math.pow(Math.abs(s),.65)*radius*flex).addScaledVector(z,Math.sign(c)*Math.pow(Math.abs(c),.70)*(c>=0?depth:palmDepth)*flex);
          positions.push(...point);uv.push(i/n,(segment+t)/3);skinIds.push(chain[segment].id,0,0,0);skinWeights.push(1,0,0,0);
          if(ring&&i<n){const k=ring*(n+1)+i,j=k-n-1,target=Math.cos((i+.5)/n*TAU)>-.05?back:palm;target.push(j,j+1,k,j+1,k+1,k);}
        }
      }
      const center=start.clone().lerp(end,.48).addScaledVector(z,.021),width=(digit==='thumb'?.033:digit==='pinky'?.025:.029);
      plate(center,axis,width,length*.86,.014,chain[segment].id,{normal:z,round:.0045});
    }
    // Closed fingertip: dome fan, not an open pipe at the distal phalanx.
    const cap=positions.length/3;positions.push(...tip.clone().addScaledVector(points[3].clone().sub(points[2]).normalize(),.004));uv.push(.5,1);skinIds.push(chain[2].id,0,0,0);skinWeights.push(1,0,0,0);
    const last=(ringMeta.length-1)*(n+1);for(let i=0;i<n;i++)back.push(cap,last+i,last+i+1);
    indices.push(...back,...palm);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(skinIds,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(skinWeights,4));g.setIndex(indices);g.addGroup(0,back.length,0);g.addGroup(back.length,palm.length,1);g.applyMatrix4(meshInverse);g.computeVertexNormals();shellPieces.push(g);shellGroups.push(null);
  }
  if(reference)addReferenceGloveDetails({frame,source,side,handIndex,armIndex,dorsal,bodyRings,add});
  shellPieces.unshift(body,cuff);shellGroups.unshift(null,null);
  function combine(pieces,materials){
    const groups=[];let offset=0;
    pieces.forEach((g,i)=>{if(materials[i]===null)for(const group of g.groups)groups.push({...group,start:offset+group.start});else groups.push({start:offset,count:g.index.count,materialIndex:materials[i]});offset+=g.index.count;});
    const merged=mergeGeometries(pieces,false),buckets=new Map();
    for(const group of groups){if(!group.count)continue;let bucket=buckets.get(group.materialIndex);if(!bucket){bucket=[];buckets.set(group.materialIndex,bucket);}for(let i=group.start;i<group.start+group.count;i++)bucket.push(merged.index.getX(i));}
    const indices=[];merged.clearGroups();for(const [material,bucket]of [...buckets].sort((a,b)=>a[0]-b[0])){merged.addGroup(indices.length,bucket.length,material);indices.push(...bucket);}merged.setIndex(indices);for(const g of pieces)g.dispose();return merged;
  }
  const shell=combine(shellPieces,shellGroups),armor=armorPieces.length?combine(armorPieces,armorGroups):null;
  shell.userData={playerGlove:true,layer:'padded-glove-shell',openCuff:true,closedFingertips:5,construction};if(armor)armor.userData={playerGlove:true,layer:'protective-packs',backRolls:4,articulatedDigits:5};
  const color=team==='RUS'?RUS_HOME.gloves:reference?'#15263e':'#20242c',grain=microTexture(),suede=microTexture(true);
  const shellMaterials=[new T.MeshStandardMaterial({name:reference?'Glove navy grained leather':'Glove woven nylon',color,roughness:reference?.65:.83,map:grain,bumpMap:reference?grain:null,bumpScale:.00030}),new T.MeshStandardMaterial({name:'Glove reinforced suede palm',color:reference?'#bba588':'#3d4045',roughness:.96,map:suede,bumpMap:reference?suede:null,bumpScale:.00018}),new T.MeshStandardMaterial({name:'Glove cuff lining',color:'#101826',roughness:1,map:grain})];
  if(reference)shellMaterials.push(new T.MeshStandardMaterial({name:'Glove off-white sewn leather',color:team==='RUS'?RUS_HOME.gloves:'#e2e1da',roughness:.63,map:grain,bumpMap:grain,bumpScale:.00024}),new T.MeshStandardMaterial({name:'Glove red leather flex seam',color:'#b61c31',roughness:.68,map:grain}),new T.MeshStandardMaterial({name:'Glove stitching',color:'#8c7c68',roughness:.95}));
  const armorMaterials=[new T.MeshStandardMaterial({name:'Glove sewn finger protection',color,roughness:.67,map:microTexture()}),new T.MeshStandardMaterial({name:'Glove split backhand protection',color:'#c21f34',roughness:.72,map:microTexture()}),new T.MeshStandardMaterial({name:'Glove perimeter stitching',color:'#4f5660',roughness:1}),new T.MeshStandardMaterial({name:'Glove white piping',color:team==='RUS'?RUS_HOME.gloves:'#e7e7de',roughness:.74}),new T.MeshStandardMaterial({name:'Glove padded cuff roll',color:team==='RUS'?'#900f1d':'#191c22',roughness:.72,map:microTexture()}),new T.MeshStandardMaterial({name:'Glove palm contact reinforcement',color:'#505159',roughness:.98,map:microTexture(true)})];
  function setStyle(style){if(team==='RUS')style='red';const yellow=style==='yellow-black',base=yellow?'#edb51f':style==='black-red'?'#20242c':color;shellMaterials[0].color.set(base);armorMaterials[0].color.set(base);armorMaterials[1].color.set(yellow?'#edb51f':'#c21f34');shellMaterials[1].color.set(reference?'#bba588':'#3d4045');armorMaterials[5].color.set(yellow?'#b02a36':'#505159');return style;}
  return{shell,armor,shellMaterials,armorMaterials,frame,handRest,setStyle,sourceBindMatrix:source.bindMatrix.clone(),measurements:{construction,backhandPacks:reference?9:smooth?0:4,separateStraps:0,fingers:5,phalanges:15,cuffLength:reference?.056:.075,knuckleWidth:.108,units:'metres'}};
}
