import {offscreenGoalKits} from './goalperf67-cull.js';
import {arenaRibbon59} from './ribbon59.js';
import {freezeCamera59} from './tv-director59.js';
import {arenaShow59} from './arena-show59.js';
import {lapCamera} from './opening-lap.js';
import {BENCH_LAYOUT} from './goal-celebration-layout.js';
import {RUS_HOME} from './match-kits.js';
import {puckView33} from './posture33.js';
import {arena34,look34} from './arena34.js';
import {runner33,spray33} from './ice-detail33.js';
import {drawView,frameDraw} from './faceoff-view.js';
import {followIce} from './ice-view73.js';
import {showEdge74} from './selection74.js';
import {shiftDrawList75} from './change75.js';
import {begin40,draw40} from './ir-player.js';
import {GOAL_SHAPE,GOAL_BASE_PAD,GOAL_FRAME_SEGMENTS,goalNetLinePoints} from './goal-geometry.js';
import {loadGoalieArchive} from './goalie-archive.js';
import * as THREE from './vendor/three.module.js';
import {RINK} from './rink.js';
import {preloadHairFibreAtlas,setPlayerGroomDetail} from './hair-fibre-material.js';
import {paintCenterLogo,createTransparentLogo,createIceTracks} from './ice-surface.js';
import {loadSavedPlayerCustomization} from './player-customization-runtime.js';
import {applyFaceProjection} from './face-material.js';
import {createHockeyMotion,skaterInitialPhase} from './hockey-motion.js';
import {createGoalieMotion} from './goalie-motion.js';
import {sampleMotionSequence} from './motion-sequence.js';
import {createMatchAtmosphere} from './match-atmosphere.js';
import {calibrateLegBootPose,skateAttachmentOffset,placeSkateFromAnkle,fitSockAnkleVertex,solveLegIntoBoot,hideCoveredLowerBody} from './leg-boot-fit.js';
import {withGoalCelebrationPose} from './goal-celebration-motion.js';
import {solveGoalieLegIntoBoot,fitGoaliePad,createRigidSupportTree,rigidSupportMinimumY} from './goalie-leg-fit.js';
import {addGoalieCompressionLayer} from './goalie-base-layer.js';
import {preloadRussiaUniform,decorateRussiaJersey,createRussiaCrestTexture,prepareRussiaJerseyUV} from './russia-uniform.js';
import {preloadCanadaUniform,decorateCanadaJersey,prepareCanadaJerseyUV} from './canada-uniform.js';
import {decorateCanadaGoalieGear,decorateCanadaShorts} from './canada-equipment-kit.js';
import {prepareSkaterUniform} from './skater-uniform-fit.js';
import {fitGaiterUnderPants} from './gaiter-underlap.js';
import {decorateRussiaGoalieGear,decorateRussiaShorts} from './russia-equipment-kit.js';
import {prepareGoalieUniform,updateGoalieUniform} from './goalie-uniform-fit.js';
import {correctJerseyClearance} from './jersey-clearance.js';
import {solveTwoBoneTargets} from './two-bone-ik.js';
import {solveClosedGrip,updateGloveWristFit} from './grip-fit.js';
import {projectStickReach} from './stick-reach.js';
import {updateGpuLegFit} from './gpu-leg-fit.js';
import {batchStaticChildren,updateGameHelmetDetail} from './game-render-detail.js';
import {shouldUpdateGarment} from './garment-update-lod.js';
import {getGrip,bladeYaw} from './handedness.js';
import {bindAnatomicalGloves} from './glove-anatomy.js';
import {extendNativeRig,updateNativeRigExtension} from './native-rig-extension.js';
import {fitReferenceStick} from './reference-rig-fit.js';
import {fitFieldStance,fieldElbowConstraint,blendFieldRelease} from './field-stance.js';
import {armTorsoFrame,avoidArmTorso} from './arm-body-constraints.js';
import {armHingeFrame,alignArmHinge} from './arm-joint-frames.js';
import {limitCatcherWrist} from './arm-joint-frames.js';
import {fingerCurl,FINGER_DIGITS} from './player-settings.js';
import {shootoutCamera} from './shootout-mode.js';
import {createTargetEquipment} from './target-equipment.js';
import {rememberJerseyMaps,syncMatchSewnPatches} from './match-sewn-patches.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// The source garment has separate UV islands for its hood, torso and sleeves.
// Remove the complete hood island instead of flattening it into the player's back.
function removeJerseyHood(geometry) {
  const p=geometry.attributes.position,index=geometry.index;
  if(!index)return;
  const edges=Array.from({length:p.count},()=>[]),island=new Int32Array(p.count).fill(-1),parts=[];
  for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);edges[a].push(b,c);edges[b].push(a,c);edges[c].push(a,b);}
  for(let start=0;start<p.count;start++)if(island[start]<0){
    const part={minY:Infinity,maxY:-Infinity,minX:Infinity,maxX:-Infinity,count:0},id=parts.length,stack=[start];island[start]=id;
    while(stack.length){const i=stack.pop();part.count++;part.minY=Math.min(part.minY,p.getY(i));part.maxY=Math.max(part.maxY,p.getY(i));part.minX=Math.min(part.minX,p.getX(i));part.maxX=Math.max(part.maxX,p.getX(i));for(const j of edges[i])if(island[j]<0){island[j]=id;stack.push(j);}}
    parts.push(part);
  }
  const hoods=new Set(parts.map((p,i)=>p.minY>1.15&&p.maxY>1.46&&p.minX<-.15&&p.maxX>.15?i:-1).filter(i=>i>=0));
  const keep=[];for(let i=0;i<index.count;i+=3)if(!hoods.has(island[index.getX(i)]))keep.push(index.getX(i),index.getX(i+1),index.getX(i+2));
  const used=[...new Set(keep)],remap=new Map(used.map((id,i)=>[id,i]));
  // Compact the attributes too: deleted hood vertices must not remain in the
  // exported rest mesh or its bounds even though they are no longer indexed.
  for(const [name,attribute]of Object.entries(geometry.attributes)){
    const array=new attribute.array.constructor(used.length*attribute.itemSize);
    used.forEach((id,i)=>{for(let j=0;j<attribute.itemSize;j++)array[i*attribute.itemSize+j]=attribute.array[id*attribute.itemSize+j];});
    geometry.setAttribute(name,new THREE.BufferAttribute(array,attribute.itemSize,attribute.normalized));
  }
  geometry.setIndex(keep.map(id=>remap.get(id)));geometry.userData.hoodVerticesRemoved=parts.reduce((n,p,i)=>n+(hoods.has(i)?p.count:0),0);
}

function smoothJerseySeams(geometry) {
  // UV seams share positions but not vertex indices. Smooth their normals together
  // so the sleeve/shoulder seam does not read as a polygonal shoulder pad.
  geometry.computeVertexNormals();
  const p=geometry.attributes.position,n=geometry.attributes.normal,index=geometry.index,groups=new Map(),active=new Set(index.array);
  for(const i of active){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*10000)).join(',');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}
  for(const ids of groups.values()){const sum=new THREE.Vector3();for(const i of ids)sum.add(new THREE.Vector3(n.getX(i),n.getY(i),n.getZ(i)));sum.normalize();for(const i of ids)n.setXYZ(i,sum.x,sum.y,sum.z);}
  n.needsUpdate=true;
}

function roundedBoxGeometry(radius = .13) {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5);
  const positions = geometry.attributes.position;
  const v = new THREE.Vector3(), inner = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    v.fromBufferAttribute(positions, i);
    inner.set(clamp(v.x, -.5 + radius, .5 - radius), clamp(v.y, -.5 + radius, .5 - radius), clamp(v.z, -.5 + radius, .5 - radius));
    v.sub(inner).normalize().multiplyScalar(radius).add(inner);
    positions.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function torsoGeometry() {
  const rings=[[-.36,.28,.185,-.025],[-.26,.31,.21,-.01],[.02,.355,.23,.015],[.23,.39,.235,.025],[.31,.32,.21,.02],[.365,.155,.13,.015]];
  const positions=[],uvs=[],indices=[],n=32;
  rings.forEach(([y,rx,rz,cz],j)=>{for(let i=0;i<=n;i++){const a=i/n*TAU;positions.push(Math.cos(a)*rx,y,Math.sin(a)*rz+cz);uvs.push(i/n,(y+.36)/.725);if(j<rings.length-1&&i<n){const k=j*(n+1)+i;indices.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);}}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();return g;
}

function fabricTexture() {
  return canvasTexture(256,256,(ctx,w,h)=>{
    ctx.fillStyle='#eeeeee';ctx.fillRect(0,0,w,h);
    // Woven nylon has subtle colour variation; coarse dark grid lines made
    // the stretched shorts UVs read as corduroy instead of hockey equipment.
    for(let y=0;y<h;y+=4){ctx.fillStyle=y%8?'#ebebeb':'#f0f0f0';ctx.fillRect(0,y,w,1);}
    for(let x=0;x<w;x+=4){ctx.fillStyle='rgba(100,100,100,.025)';ctx.fillRect(x,0,1,h);}
  });
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function roundedRinkPoints(extra = 0, count = 20) {
  const points = [], radius = RINK.cornerRadius + extra;
  const cx0=RINK.halfLength-RINK.cornerRadius,cz0=RINK.halfWidth-RINK.cornerRadius;
  for (const [cx, cz, start] of [[cx0, cz0, 0], [-cx0, cz0, 90], [-cx0, -cz0, 180], [cx0, -cz0, 270]]) {
    for (let i = 0; i <= count; i++) {
      const angle = (start + i * 90 / count) * Math.PI / 180;
      points.push(new THREE.Vector2(cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius));
    }
  }
  return points;
}

function band(points, bottom, top, material,openings=[]) {
  if(openings.length){
    const split=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];split.push(a);
      if(a.y<-RINK.halfWidth+.2&&b.y<-RINK.halfWidth+.2&&Math.abs(a.y-b.y)<1e-5){
        const cuts=openings.flat().map(x=>(x-a.x)/(b.x-a.x)).filter(t=>t>0&&t<1).sort((x,y)=>x-y);
        for(const t of cuts)split.push(a.clone().lerp(b,t));
      }
    }
    points=split;
  }
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i <= points.length; i++) {
    const p = points[i % points.length];
    positions.push(p.x, bottom, p.y, p.x, top, p.y);
    uvs.push(i / points.length, 0, i / points.length, 1);
    if (i < points.length) {
      const next=points[(i+1)%points.length],mid=(p.x+next.x)/2;
      if(openings.length&&p.y<-RINK.halfWidth+.2&&next.y<-RINK.halfWidth+.2&&openings.some(([lo,hi])=>mid>lo&&mid<hi))continue;
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function maple(ctx, x, y, size, color) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  ctx.fillStyle = color;
  ctx.beginPath();
  const p = [[0,-1], [.18,-.55],[.38,-.68],[.35,-.24],[.72,-.48],[.63,-.12],[1,-.03],[.54,.31],[.64,.53],[.12,.43],[.08,.89],[-.08,.89],[-.12,.43],[-.64,.53],[-.54,.31],[-1,-.03],[-.63,-.12],[-.72,-.48],[-.35,-.24],[-.38,-.68],[-.18,-.55]];
  p.forEach(([px,py],i)=> i ? ctx.lineTo(px,py) : ctx.moveTo(px,py));
  ctx.closePath();ctx.fill();ctx.restore();
}

export function iceTexture() {
  const draw=(ctx,w,h,logo=null)=>{
    const sx = w / 60, sy = h / 26;
    ctx.fillStyle = '#deebef'; ctx.fillRect(0,0,w,h);
    const glow = ctx.createRadialGradient(w*.48,h*.45,20,w*.5,h*.5,w*.65);
    glow.addColorStop(0,'#f9ffff');glow.addColorStop(1,'#dcecf2');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    let seed=341;
    const rand=()=> {seed=(seed*16807)%2147483647; return seed/2147483647;};
    ctx.lineWidth=.5;
    for(let i=0;i<9500;i++){
      const x=rand()*w,y=rand()*h;
      ctx.strokeStyle=i%3===0?'rgba(137,171,185,.085)':'rgba(255,255,255,.25)';
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*85,y+(rand()-.5)*28);ctx.stroke();
    }
    ctx.save();ctx.translate(w/2,h/2);ctx.scale(sx,sy);
    const line=(x,z,x2,z2,color,width=.07)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,z);ctx.lineTo(x2,z2);ctx.stroke();};
    const circle=(x,z,r,color,width=.07)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(x,z,r,0,TAU);ctx.stroke();};
    const dot=(x,z,r,color)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,z,r,0,TAU);ctx.fill();};
    const red='#b92540', blue='#245b9e';
    if(logo)paintCenterLogo(ctx,logo);
    for(const x of [-RINK.blueLineX,RINK.blueLineX])line(x,-13,x,13,blue,.29);
    line(0,-13,0,13,red,.24);
    for(let z=-12.8;z<13;z+=.6)line(0,z,0,z+.22,'#f0f8fa',.08);
    for(const x of [-26,26]) {
      line(x,-12.85,x,12.85,red,.065);
      ctx.fillStyle='rgba(81,162,209,.34)';ctx.strokeStyle=red;ctx.lineWidth=.06;
      ctx.beginPath();ctx.moveTo(x,-1.8);ctx.arc(x,0,1.8,x<0?-Math.PI/2:Math.PI/2,x<0?Math.PI/2:Math.PI*1.5);ctx.closePath();ctx.fill();ctx.stroke();
      line(x,-1.5,x,1.5,red,.07);
      const end=x<0?-30:30;
      line(x,-3.35,end,-4.6,red,.055);line(x,3.35,end,4.6,red,.055);
    }
    for(const x of [-RINK.endFaceoffX,RINK.endFaceoffX]) for(const z of [-RINK.faceoffZ,RINK.faceoffZ]) {
      circle(x,z,4.5,red,.10);circle(x,z,.31,red,.045);dot(x,z,.21,red);
      for(const side of [-1,1]){
        line(x-.9,z+side*4.4,x-.9,z+side*5.0,red,.06);line(x+.9,z+side*4.4,x+.9,z+side*5.0,red,.06);
        line(x+side*.6,z-.55,x+side*1.3,z-.55,red,.05);line(x+side*.6,z+.55,x+side*1.3,z+.55,red,.05);
        line(x+side*.6,z-.55,x+side*.6,z+.55,red,.05);
      }
    }
    circle(0,0,4.5,blue,.11);
    for(const x of [-RINK.neutralFaceoffX,RINK.neutralFaceoffX])for(const z of [-RINK.faceoffZ,RINK.faceoffZ])dot(x,z,.22,red);
    if(!logo){ctx.save();ctx.globalAlpha=.5;
    ctx.fillStyle='#a6bdc9';ctx.beginPath();ctx.arc(0,0,3.95,0,TAU);ctx.fill();
    ctx.fillStyle='#e8f3f6';ctx.beginPath();ctx.arc(0,0,3.7,0,TAU);ctx.fill();
    ctx.fillStyle='#718b9d';ctx.font='900 1.65px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('IR',0,-.25);
    ctx.font='700 .34px Arial';ctx.fillText('INTERNATIONAL',0,1.03);ctx.fillText('HOCKEY',0,1.51);ctx.restore();}
    dot(0,0,.17,blue);
    ctx.fillStyle='rgba(74,109,132,.20)';ctx.font='700 .63px Arial';ctx.textAlign='center';
    for(const x of [-14.3,14.3]) { ctx.save();ctx.translate(x,0);ctx.rotate(x<0?Math.PI/2:-Math.PI/2);ctx.fillText('ICE RIVAL',0,0);ctx.restore(); }
    ctx.restore();
  };
  const texture=canvasTexture(3072,1332,(ctx,w,h)=>draw(ctx,w,h));
  const image=new Image();image.onload=()=>{draw(texture.image.getContext('2d'),texture.image.width,texture.image.height,createTransparentLogo(image));texture.needsUpdate=true;};image.onerror=()=>console.warn('Логотип ледовой площадки недоступен: оставлена прежняя разметка.');image.src='./assets/arena/ice-rivals-source.jpg';
  return texture;
}

function jerseyTexture(team, number, name, front=false) {
  return canvasTexture(512, 512, (ctx,w,h)=>{
    ctx.scale(2,2);
    const rus=team==='RUS';
    ctx.clearRect(0,0,w,h);
    if(front) {
      if(rus) {
        // Small double-headed eagle crest in the historical national palette.
        ctx.fillStyle='#ffe2a0';ctx.beginPath();
        ctx.moveTo(128,151);ctx.lineTo(113,133);ctx.lineTo(81,138);ctx.lineTo(90,127);ctx.lineTo(76,121);ctx.lineTo(93,116);ctx.lineTo(79,106);ctx.lineTo(100,105);ctx.lineTo(85,92);ctx.lineTo(110,98);ctx.lineTo(106,83);ctx.lineTo(93,77);ctx.lineTo(111,71);ctx.lineTo(122,82);ctx.lineTo(123,110);ctx.lineTo(133,110);ctx.lineTo(134,82);ctx.lineTo(145,71);ctx.lineTo(163,77);ctx.lineTo(150,83);ctx.lineTo(146,98);ctx.lineTo(171,92);ctx.lineTo(156,105);ctx.lineTo(177,106);ctx.lineTo(163,116);ctx.lineTo(180,121);ctx.lineTo(166,127);ctx.lineTo(175,138);ctx.lineTo(143,133);ctx.closePath();ctx.fill();
        ctx.fillRect(106,64,14,5);ctx.fillRect(136,64,14,5);ctx.fillRect(123,57,10,7);
        ctx.textAlign='center';
        ctx.font='900 21px Arial';ctx.fillText('РОССИЯ',128,232);
      } else { maple(ctx,128,116,85,'#bd1b34');ctx.fillStyle='#141d29';ctx.font='900 24px Arial';ctx.textAlign='center';ctx.fillText('CANADA',128,234); }
    } else {
      ctx.fillStyle=rus?'#fff7e8':'#141d28';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='700 22px Arial';ctx.fillText((name||'').toUpperCase(),128,34,246);
      ctx.font='900 164px Arial';ctx.strokeStyle=rus?RUS_HOME.ink:'#bc243b';ctx.lineWidth=7;ctx.strokeText(String(number),128,150,240);ctx.fillText(String(number),128,150,240);
    }
  });
}

function jerseyBodyTexture(player) {
  const front=jerseyTexture(player.team,player.number,player.lastName,true),back=jerseyTexture(player.team,player.number,player.lastName,false);
  const texture=canvasTexture(1024,1024,(ctx,w,h)=>{
    const rus=player.team==='RUS';ctx.fillStyle=rus?'#b91230':'#f2f3ed';ctx.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=3){ctx.fillStyle='rgba(10,15,24,.035)';ctx.fillRect(0,y,w,1);}
    if(!rus){ctx.fillStyle='#b91230';ctx.fillRect(0,h*.89,w,h*.045);
    ctx.fillStyle='#111923';ctx.fillRect(0,h*.94,w,h*.035);}
    ctx.drawImage(front.image,w*.16,h*.18,w*.18,h*.56);
    ctx.drawImage(back.image,w*.632,h*.10,w*.236,h*.70);
  });front.dispose();back.dispose();return texture;
}

function faceGeometry() {
  const pos=[],uv=[],indices=[],cols=18,rows=16;
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const u=i/cols,v=j/rows,x=(u-.5)*.35,y=1.765+(.5-v)*.38,z=.375+.048*Math.sqrt(Math.max(0,1-(x/.18)**2));
    pos.push(x,y,z);uv.push(u,1-v);
    if(i<cols&&j<rows){const k=j*(cols+1)+i;indices.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}

export class HockeyRenderer {
  constructor(canvas, teams) {
    this.canvas=canvas;this.teams=teams;this.time=0;this.mode='broadcast';this.quality='high';this.skaterMeshes=new Map();
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.08;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#08101d');this.scene.fog=new THREE.FogExp2('#091222',.006);
    const targetEquipment=createTargetEquipment();this.targetPracticeGroup=targetEquipment.group;this.targetPracticeMeshes=targetEquipment.targets;this.scene.add(this.targetPracticeGroup);
    this.targetAimReticle=new THREE.Group();const aimRing=new THREE.Mesh(new THREE.RingGeometry(.05,.063,32),new THREE.MeshBasicMaterial({color:0x35e7ff,side:THREE.DoubleSide,depthTest:false}));aimRing.rotation.y=Math.PI/2;this.targetAimReticle.add(aimRing);const aimLines=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,-.085,0),new THREE.Vector3(0,.085,0),new THREE.Vector3(0,0,-.085),new THREE.Vector3(0,0,.085)]),new THREE.LineBasicMaterial({color:0x35e7ff,depthTest:false}));this.targetAimReticle.add(aimLines);this.targetAimReticle.renderOrder=10;this.targetPracticeGroup.add(this.targetAimReticle);
    this.targetTrail=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xffd657,transparent:true,opacity:.9,depthTest:false}));this.targetTrail.visible=false;this.scene.add(this.targetTrail);
    this.camera=new THREE.PerspectiveCamera(42,1,.1,250);this.camera.position.set(0,46,49);
    this.cameraTarget=new THREE.Vector3(0,0,0);this.cameraDesired=new THREE.Vector3();
    this.tempV=new THREE.Vector3();this.tempM=new THREE.Matrix4();this.tempQ=new THREE.Quaternion();
    this.fabric=fabricTexture();this.fabric.wrapS=this.fabric.wrapT=THREE.RepeatWrapping;this.fabric.repeat.set(3,3);
    this.materials={
      ice:new THREE.MeshStandardMaterial({map:iceTexture(),color:0xf6fcff,roughness:.24,metalness:.02,emissive:0xe3f1ff,emissiveIntensity:.12,fog:false}),
      white:new THREE.MeshStandardMaterial({color:0xe9eff2,roughness:.53}),
      dark:new THREE.MeshStandardMaterial({color:0x101a27,roughness:.69}),
      chrome:new THREE.MeshStandardMaterial({color:0xb2c7d2,roughness:.25,metalness:.75}),
      red:new THREE.MeshStandardMaterial({color:0xd72d42,roughness:.4}),
      yellow:new THREE.MeshStandardMaterial({color:0xe8ba30,roughness:.48}),
      glass:new THREE.MeshPhysicalMaterial({color:0x9ec8db,transparent:true,opacity:.22,roughness:.1,metalness:.05,side:THREE.DoubleSide,depthWrite:false}),
      rus:new THREE.MeshStandardMaterial({map:this.fabric,color:0xb91230,roughness:.88}),
      can:new THREE.MeshStandardMaterial({map:this.fabric,color:0xf4f4ef,roughness:.88}),
      blue:new THREE.MeshStandardMaterial({map:this.fabric,color:0x102858,roughness:.9}),
      black:new THREE.MeshStandardMaterial({color:0x10131b,roughness:.72}),
      skin:new THREE.MeshStandardMaterial({color:0xe0ad8d,roughness:.74}),
      gold:new THREE.MeshStandardMaterial({color:0xe7c778,roughness:.5}),
      visor:new THREE.MeshStandardMaterial({color:0xc2d5df,transparent:true,opacity:.35,metalness:.25,roughness:.1,depthWrite:false}),
      stick:new THREE.MeshStandardMaterial({color:0x202932,roughness:.45}),
    };
    this.geo={box:new THREE.BoxGeometry(1,1,1),roundedBox:roundedBoxGeometry(),torso:torsoGeometry(),sphere:new THREE.SphereGeometry(1,24,18),cylinder:new THREE.CylinderGeometry(1,.94,1,20),capsule:new THREE.CapsuleGeometry(1,1,6,16)};
    this.iceTracks=createIceTracks(THREE);this.iceTrackSampleTime=0;this.iceTrackPoint=new THREE.Vector3();
    this._arena();this._lights();this._puck();this._indicators();this._reflectionSetup();
    this.r34=!!teams?.RUS?.players?.some(p=>p.motion34);
    if(this.r34)this.contacts34=arena34(this);
    this.atmosphere=createMatchAtmosphere(THREE,this.scene);
    this.createHockeyMotion=createHockeyMotion;this.sampleMotionSequence=sampleMotionSequence;
    this.modelReady=this._loadHumanModels();
    this.resize();
  }

  _mesh(geo,mat,parent,x=0,y=0,z=0,sx=1,sy=1,sz=1) {
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;
  }

  _arena() {
    const arena=new THREE.Group();this.scene.add(arena);this.arena=arena;
    const rinkShape=new THREE.Shape(roundedRinkPoints());
    const rinkGeo=new THREE.ShapeGeometry(rinkShape,32);
    const pos=rinkGeo.getAttribute('position'),uv=rinkGeo.getAttribute('uv');
    for(let i=0;i<pos.count;i++)uv.setXY(i,(pos.getX(i)+30)/60,(pos.getY(i)+13)/26);
    const ice=new THREE.Mesh(rinkGeo,this.materials.ice);ice.rotation.x=-Math.PI/2;ice.receiveShadow=true;arena.add(ice);this.ice=ice;
    const surround=this._mesh(this.geo.box,new THREE.MeshStandardMaterial({color:0x152236,roughness:.7}),arena,0,-.42,0,78,.8,46);surround.receiveShadow=true;
    const openings=[[-8.58,-7.42],[7.42,8.58]];
    this.benchDoors={};
    for(const team of ['RUS','CAN']){
      const door=new THREE.Group();door.name=team+' bench door';
      door.position.set(BENCH_LAYOUT[team].x-.58,0,-RINK.halfWidth-.08);
      this.benchDoors[team]=door;this.scene.add(door);
    }
    for(const [offset,bottom,top,color] of [[.08,.02,1.05,0xeaf0f1],[.065,.025,.24,0xf1be28],[.08,1.045,1.105,0x164272]]){
      const mat=new THREE.MeshStandardMaterial({color,roughness:.44,side:THREE.DoubleSide});
      arena.add(band(roundedRinkPoints(offset),bottom,top,mat,openings));
      for(const door of Object.values(this.benchDoors))this._mesh(this.geo.box,mat,door,.58,(bottom+top)/2,.08-offset,1.16,top-bottom,.06);
    }
    const gaps=[[-13,-3],[3,13]];
    const rim=roundedRinkPoints(.08);
    arena.add(band(rim,1.105,3.05,this.materials.glass,gaps));
    const edge=new THREE.MeshBasicMaterial({color:0xbcd8e4,side:THREE.DoubleSide});
    arena.add(band(rim,3.05,3.086,edge,gaps));
    const postPoints=roundedRinkPoints(.08,4);
    for(const side of [-1,1]){
      for(let x=-23;x<=23;x+=2){
        if(side<0 && gaps.some(([a,b])=>x>a&&x<b))continue;
        postPoints.push(new THREE.Vector2(x,side*13.08));
      }
      for(let z=-6;z<=6;z+=2)postPoints.push(new THREE.Vector2(side*30.08,z));
    }
    const posts=new THREE.InstancedMesh(this.geo.box,edge,postPoints.length);
    const dummy=new THREE.Object3D();
    postPoints.forEach((p,i)=>{
      dummy.position.set(p.x,2.0955,p.y);dummy.scale.set(.055,1.981,.055);
      dummy.updateMatrix();posts.setMatrixAt(i,dummy.matrix);
    });
    arena.add(posts);
    this._boardAds(arena);
    this._goal(-26);this._goal(26);
    // One static mesh, one tiled arena texture, no individual fans.
    const texture=new THREE.TextureLoader().load('./assets/arena-crowd.webp');
    texture.wrapS=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;
    const ring=roundedRinkPoints(3.9,8),outer=roundedRinkPoints(17,8);
    const verts=[],coords=[],indices=[];let along=0;
    for(let i=0;i<=ring.length;i++){
      const a=ring[i%ring.length],b=outer[i%ring.length];
      if(i)along+=(a.distanceTo(ring[i-1])+b.distanceTo(outer[i-1]))/40;
      verts.push(a.x,.2,a.y,b.x,9,b.y);coords.push(along,0,along,1);
      const n=i*2;if(i)indices.push(n-2,n-1,n,n,n-1,n+1);
    }
    const stands=new THREE.BufferGeometry();
    stands.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    stands.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));stands.setIndex(indices);
    const crowd=new THREE.Mesh(stands,new THREE.MeshBasicMaterial({map:texture,color:0x9399a8,side:THREE.DoubleSide}));
    crowd.name='Static stands';arena.add(crowd);

    const railMat=new THREE.MeshStandardMaterial({color:0x566b83,roughness:.45,metalness:.6});
    for(const z of [-17.0,17.0])this._mesh(this.geo.box,railMat,arena,0,1.15,z,65,.12,.10);
    const ribbonTexture=this.ribbon59=canvasTexture(3072,96,()=>{});
    arenaRibbon59(ribbonTexture,null);
    const ribbonMat=new THREE.MeshBasicMaterial({map:ribbonTexture});
    for(const z of [-22,22]){const ribbon=this._mesh(new THREE.PlaneGeometry(72,1),ribbonMat,arena,0,5,z);if(z>0)ribbon.rotation.y=Math.PI;}
    // The broadcast camera sits above the arena roof: leave roof geometry open,
    // as a sports-game camera cutaway would, so overhead structures never hide play.
    // Small advertising screens sit beyond the playing area, preserving the ice view.
    const screenMat=new THREE.MeshBasicMaterial({color:0x254e78});
    this.arenaScreens=new THREE.Group();arena.add(this.arenaScreens);
    for(const x of [-35,35])this._mesh(this.geo.box,screenMat,this.arenaScreens,x,9,0,.2,3.2,10);
  }

  _boardAds(parent) {
    const texture=canvasTexture(3072,128,(ctx,w,h)=>{
      ctx.fillStyle='#edf2f4';ctx.fillRect(0,0,w,h);ctx.textAlign='center';ctx.textBaseline='middle';
      const words=['ICE RIVAL','INTERNATIONAL','RUSSIA × CANADA','HOCKEY','ICE RIVAL','WORLD SERIES'];
      words.forEach((s,i)=>{ctx.fillStyle=i%2?'#385474':'#c32843';ctx.font=(i%2?'700':'900')+' 41px Arial';ctx.fillText(s,256+i*512,64,480);});
    });
    const mat=new THREE.MeshStandardMaterial({map:texture,roughness:.64});
    for(const [a,b] of [[-24.5,-8.58],[-7.42,7.42],[8.58,24.5]]){
      const geo=new THREE.PlaneGeometry(b-a,.61),uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setX(i,(a+24.5+(b-a)*uv.getX(i))/49);
      this._mesh(geo,mat,parent,(a+b)/2,.64,-13.095);
    }
    const near=this._mesh(new THREE.PlaneGeometry(49,.61),mat,parent,0,.64,13.095);near.rotation.y=Math.PI;
  }

  _goal(x) {
    const group=new THREE.Group();group.position.x=x;this.scene.add(group);
    const postZ=GOAL_SHAPE.width;
    const outward=x<0?-1:1;
    group.name='IR27 | Goal';
    (this.goalFrames??=[]).push(group);
    const pipeMat=new THREE.MeshStandardMaterial({color:0xc01821,metalness:.27,roughness:.32});
    const pipe=(a,b,r=RINK.goalPostRadius)=>{
      const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),delta=end.clone().sub(start);
      const m=this._mesh(this.geo.cylinder,pipeMat,group);m.position.copy(start).add(end).multiplyScalar(.5);m.scale.set(r,delta.length(),r);m.quaternion.setFromUnitVectors(UP,delta.normalize());m.castShadow=true;return m;
    };
    const pale=new THREE.MeshStandardMaterial({color:0xf9f8ed,roughness:.78});
    for(const [i,[a,b]]of GOAL_FRAME_SEGMENTS.entries()){
      const tube=pipe([outward*a[0],a[1],a[2]],[outward*b[0],b[1],b[2]],i<3?.025:i===GOAL_FRAME_SEGMENTS.length-1?.041:.022);
      if(i===GOAL_FRAME_SEGMENTS.length-1)tube.material=pale;
      if(i>=3&&a[1]<.04&&b[1]<.04&&a[0]>.45&&b[0]>.45&&a[2]*b[2]>0){
        pipe([outward*a[0],.07,a[2]],[outward*b[0],.07,b[2]],.063).material=pale;
      }
    }
    for(const s of [-1,1]){
      this._mesh(new THREE.SphereGeometry(.026,12,10),pipeMat,group,0,GOAL_SHAPE.barY,postZ*s);
      this._mesh(new THREE.CylinderGeometry(.036,.044,.036,16),pipeMat,group,0,.019,postZ*s);
    }
    const cyan=new THREE.MeshStandardMaterial({color:0x00766b,roughness:.44});
    for(const [r,len,dx,mat] of [[.039,.18,0,cyan],[.04,.028,.102,pipeMat],[.011,.032,.13,pale],[.04,.033,-.051,pale]]){
      const o=this._mesh(new THREE.CylinderGeometry(r,r,len,18),mat,group,outward*(.42+dx),1.239-dx*.12,.21);o.rotation.z=outward*(Math.PI/2-.12);
    }
    const netPoints=goalNetLinePoints().map((v,i)=>i%3===0?outward*v:v);
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(netPoints,3));
    const net=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0xeaf0ed,transparent:true,opacity:.62}));group.add(net);
    (this.goalMeshes??=[]).push({outward,base:new Float32Array(netPoints),attr:geometry.attributes.position,age:1});
    const pad=GOAL_BASE_PAD;this._mesh(this.geo.box,new THREE.MeshStandardMaterial({color:0xf6f4e8,roughness:.9}),group,outward*pad.center[0],pad.center[1],pad.center[2],...pad.size);
  }

  _lights() {
    const ambient=new THREE.HemisphereLight(0xcfe6ff,0x142337,1.05);this.scene.add(ambient);this.ambientLight=ambient;
    const key=new THREE.DirectionalLight(0xf3f9ff,3.4);key.position.set(-14,37,12);key.castShadow=true;
    key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=-36;key.shadow.camera.right=36;key.shadow.camera.top=26;key.shadow.camera.bottom=-26;key.shadow.camera.near=1;key.shadow.camera.far=80;key.shadow.normalBias=.035;key.shadow.bias=-.0002;this.scene.add(key);this.keyLight=key;
    const fill=new THREE.DirectionalLight(0xaacbff,.85);fill.position.set(20,18,-15);this.scene.add(fill);this.fillLight=fill;
    const rim=new THREE.DirectionalLight(0xe2edff,1.15);rim.position.set(0,15,-25);this.scene.add(rim);this.rimLight=rim;
  }

  _reflectionSetup() {
    this.reflectionTarget=new THREE.WebGLRenderTarget(1024,576,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:true});
    this.reflectionCamera=new THREE.PerspectiveCamera();
    this.reflectionMatrix=new THREE.Matrix4();
    this.reflectionClip=new THREE.Plane(new THREE.Vector3(0,1,0),-.015);
    this.materials.ice.onBeforeCompile=(shader)=>{
      shader.uniforms.iceReflection={value:this.reflectionTarget.texture};
      shader.uniforms.iceReflectionMatrix={value:this.reflectionMatrix};
      shader.uniforms.iceReflectionStrength={value:.08};
      shader.uniforms.iceTracks={value:this.iceTracks.texture};shader.uniforms.iceTracksStrength={value:0};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 iceReflectionMatrix;\nvarying vec4 vIceReflection;');
      shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvIceReflection = iceReflectionMatrix * modelMatrix * vec4(transformed,1.0);');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D iceReflection;\nuniform float iceReflectionStrength;\nuniform sampler2D iceTracks;\nuniform float iceTracksStrength;\nvarying vec4 vIceReflection;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        if(iceTracksStrength>0.001){
          vec4 wear=texture2D(iceTracks,vMapUv);
          vec2 rinkMetres=(vMapUv-vec2(.5))*vec2(60.,26.);
          float logoProtection=length(rinkMetres)<4.45 ? .12 : .30;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.66,.71),min(logoProtection,wear.a*.30)*iceTracksStrength);
        }
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`#include <tonemapping_fragment>
        vec2 iceUV=vIceReflection.xy/vIceReflection.w;
        vec2 texel=vec2(.0013,.0023);
        vec3 reflectedIce=texture2D(iceReflection,iceUV).rgb*.42;
        reflectedIce+=texture2D(iceReflection,iceUV+vec2(texel.x,0.)).rgb*.145;
        reflectedIce+=texture2D(iceReflection,iceUV-vec2(texel.x,0.)).rgb*.145;
        reflectedIce+=texture2D(iceReflection,iceUV+vec2(0.,texel.y)).rgb*.145;
        reflectedIce+=texture2D(iceReflection,iceUV-vec2(0.,texel.y)).rgb*.145;
        float fresnelIce=.72+.28*pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,reflectedIce,iceReflectionStrength*fresnelIce);
      `);
      this.iceShader=shader;
    };
    this.materials.ice.customProgramCacheKey=()=> 'ice-rival-reflection-tracks-v1';
  }

  prepareVisors(root){
    root.traverse(o=>{
      if(!o.material)return;
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        if(m?.transmission>0){
          m.transmission=0;
          if(!m.transparent){m.transparent=true;m.opacity=.18;m.depthWrite=false;}
          m.needsUpdate=true;
        }
      }
    });
  }

  _renderReflection() {
    if(this.quality==='low'){if(this.iceShader)this.iceShader.uniforms.iceReflectionStrength.value=0;return;}
    if(this.iceShader)this.iceShader.uniforms.iceReflectionStrength.value=this.r34?(this.mode==='nhl'?.085:.126):(this.mode==='nhl'?.045:.08);
    const camera=this.reflectionCamera;
    camera.copy(this.camera);camera.position.y=-this.camera.position.y;
    camera.up.set(0,-1,0);camera.lookAt(this.cameraTarget.x,-this.cameraTarget.y,this.cameraTarget.z);camera.updateMatrixWorld();
    this.reflectionMatrix.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
    this.reflectionMatrix.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    const renderTarget=this.renderer.getRenderTarget(),clipping=this.renderer.clippingPlanes,autoShadow=this.renderer.shadowMap.autoUpdate;
    const hidden=[this.ice,this.selection,this.controlLabel,this.puckMarker,this.puckTrail];

    const visible=hidden.map(m=>m.visible);hidden.forEach(m=>m.visible=false);
    this.renderer.clippingPlanes=[this.reflectionClip];this.renderer.shadowMap.autoUpdate=false;
    try {
      this.renderer.setRenderTarget(this.reflectionTarget);this.renderer.clear();this.renderer.render(this.scene,camera);
    } finally {
      this.renderer.clippingPlanes=clipping;this.renderer.shadowMap.autoUpdate=autoShadow;
      hidden.forEach((m,i)=>m.visible=visible[i]);
      this.renderer.setRenderTarget(renderTarget);
    }
  }

  _puck() {
    this.puckGroup=new THREE.Group();this.scene.add(this.puckGroup);
    const puck=this._mesh(new THREE.CylinderGeometry(RINK.puckRadius,RINK.puckRadius,RINK.puckHalfHeight*2,24),new THREE.MeshStandardMaterial({color:0x07101a,roughness:.7}),this.puckGroup,0,0,0);puck.castShadow=true;
    const top=this._mesh(new THREE.CircleGeometry(RINK.puckRadius*.80,24),new THREE.MeshStandardMaterial({color:0x202b38,roughness:.8}),this.puckGroup,0,RINK.puckHalfHeight+.0002,0);top.rotation.x=-Math.PI/2;
    this.puckShadow=this._mesh(new THREE.CircleGeometry(.24,18),new THREE.MeshBasicMaterial({color:0x15283b,transparent:true,opacity:.27,depthWrite:false}),this.scene,0,.012,0);this.puckShadow.rotation.x=-Math.PI/2;
    const markerGeo=new THREE.RingGeometry(.305,.4,40);
    this.puckMarker=new THREE.Mesh(markerGeo,new THREE.MeshBasicMaterial({color:0x023255,transparent:true,opacity:.85,depthWrite:false,side:THREE.DoubleSide}));this.puckMarker.rotation.x=-Math.PI/2;this.puckMarker.position.y=.024;this.scene.add(this.puckMarker);
    this.puckTrail=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x7a9cae,transparent:true,opacity:.25}));this.scene.add(this.puckTrail);
    this.puckHistory=[];
  }

  _indicators() {
    this.selection=new THREE.Group();this.scene.add(this.selection);
    const ring=new THREE.Mesh(new THREE.RingGeometry(.69,.79,48),new THREE.MeshBasicMaterial({color:0x58d8fc,transparent:true,opacity:.95,depthWrite:false,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.03;this.selection.add(ring);
    const border=new THREE.Mesh(new THREE.RingGeometry(.79,.85,48),new THREE.MeshBasicMaterial({color:0x022247,side:THREE.DoubleSide}));
    border.rotation.x=-Math.PI/2;border.position.y=.03;this.selection.add(border);
    const inner=new THREE.Mesh(new THREE.CircleGeometry(.69,48),new THREE.MeshBasicMaterial({color:0x25b8e5,transparent:true,opacity:.10,depthWrite:false,side:THREE.DoubleSide}));inner.rotation.x=-Math.PI/2;inner.position.y=.027;this.selection.add(inner);
    const arrowShape=new THREE.Shape();arrowShape.moveTo(-.21,-.18);arrowShape.lineTo(.21,-.18);arrowShape.lineTo(0,.2);arrowShape.closePath();
    const arrow=new THREE.Mesh(new THREE.ShapeGeometry(arrowShape),new THREE.MeshBasicMaterial({color:0x77e9ff,side:THREE.DoubleSide}));arrow.rotation.x=-Math.PI/2;arrow.position.set(0,.032,.96);this.selection.add(arrow);
    this.controlLabel=this._label('');this.controlLabel.position.y=2.65;this.scene.add(this.controlLabel);this.labelText='';
  }

  _label(text) {
    const tex=canvasTexture(512,96,(ctx,w,h)=>{ctx.fillStyle='rgba(9,20,36,.87)';ctx.beginPath();ctx.roundRect(2,5,w-4,80,16);ctx.fill();ctx.fillStyle='#f3faff';ctx.font='700 34px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,w/2,47,w-30);});
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false,depthWrite:false}));sprite.scale.set(3.8,.71,1);sprite.renderOrder=20;return sprite;
  }

  async _loadHumanModels() {
    this.modelStatus='loading';
    try {
      const [{GLTFLoader},{clone},{createHockeyEquipment,createGoalieEquipment,createHockeyStick,createGoalieStick}]=await Promise.all([import('./vendor/GLTFLoader.js'),import('./vendor/SkeletonUtils.js'),import('./equipment.js')]);
      this.equipmentFactory=createHockeyEquipment;this.goalieEquipmentFactory=createGoalieEquipment;this.stickFactory=createHockeyStick;this.goalieStickFactory=createGoalieStick;
      if(new URLSearchParams(location.search).get('assets')==='free'){
        const {loadFreeEquipment}=await import('./free-equipment.js');
        this.freeEquipment=await loadFreeEquipment(createHockeyEquipment,this.renderer);
        this.equipmentFactory=this.freeEquipment.factory;
      }
      const loader=new GLTFLoader();
      // Match-camera cloth keeps the same UVs, rig and fitted silhouette. The
      // original 16,776-triangle source remains available in every editor.
      const jerseyDetail=new URLSearchParams(location.search).get('jerseyDetail');
      const matchJersey=this.gameplayOptimizations&&jerseyDetail!=='full'?`free-equipment/jersey-lod${this.quality==='low'?2:1}`:'free-equipment/jersey';
      const [body,jersey,shorts]=await Promise.all(['base_body_anim',this.freeEquipment?matchJersey:'clothing_hoodie','clothing_shorts'].map(name=>loader.loadAsync(`./assets/${name}.glb`)));
      for(const asset of [body,jersey,shorts])asset.scene.traverse(o=>{
        if(o.isMesh){if(o.morphTargetInfluences)o.morphTargetInfluences.fill(0);o.geometry.morphAttributes={};o.morphTargetInfluences=[];o.morphTargetDictionary={};o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}
      });
      if(this.freeEquipment){const {fixHumanEyeMaterials}=await import('./eye-material-fix.js');fixHumanEyeMaterials(body.scene,THREE);}
      // Officials expose their hands. Preserve the complete anatomical source
      // before player-only glove/boot occlusion removes its boundary triangles.
      this.refereeHumanTemplate=clone(body.scene);
      this.refereeHumanTemplate.traverse(o=>{if(o.isMesh){o.geometry=o.geometry.clone();o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();}});
      let bodySkin;body.scene.traverse(o=>{if(o.isSkinnedMesh&&!bodySkin)bodySkin=o.skeleton;});
      const underlayers=[];
      body.scene.traverse(mesh=>{
        if(!mesh.isSkinnedMesh||mesh.material?.name!=='Skin')return;
        const geo=mesh.geometry,skinI=geo.attributes.skinIndex,skinW=geo.attributes.skinWeight,index=geo.index;
        if(!skinI||!skinW||!index)return;
        const colors=new Float32Array(geo.attributes.position.count*3);
        // The waist visible below a lifted hem belongs to the compression
        // base layer. It shares the body deformation, without an inflated copy.
        for(let i=0;i<geo.attributes.position.count;i++){const covered=geo.attributes.position.getY(i)<(this.freeEquipment?1.04:.81);colors.set(covered?[.035,.045,.06]:[1,1,1],i*3);}
        geo.setAttribute('color',new THREE.BufferAttribute(colors,3));mesh.material.vertexColors=true;
        const hidden=new Uint8Array(geo.attributes.position.count);
          for(let i=0;i<hidden.length;i++){let weight=0;for(let j=0;j<4;j++){const n=mesh.skeleton.bones[skinI.array[i*4+j]]?.name||'';if(/^(hand|index|middle|ring|pinky|thumb|foot|ball)_/.test(n)||(this.freeEquipment&&/^(upperarm|lowerarm)_/.test(n)))weight+=skinW.array[i*4+j];}hidden[i]=weight>.2?1:0;}
          // Hands and feet are fully enclosed by fitted equipment. Remove the
          // boundary triangles as well, so open fingers cannot pierce a glove.
          const keep=[];for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);if(!(hidden[a]||hidden[b]||hidden[c]))keep.push(a,b,c);}geo.setIndex(keep);
        const underGeo=geo.clone(),underIndex=[];
        for(let i=0;i<keep.length;i+=3){const ids=keep.slice(i,i+3);if(ids.every(j=>geo.attributes.position.getY(j)>.81&&geo.attributes.position.getY(j)<(this.freeEquipment?1.32:1.415)))underIndex.push(...ids);}
        underGeo.setIndex(underIndex);underGeo.deleteAttribute('color');
        const up=underGeo.attributes.position,un=underGeo.attributes.normal;
        for(let i=0;i<up.count;i++)up.setXYZ(i,up.getX(i)+un.getX(i)*.004,up.getY(i)+un.getY(i)*.004,up.getZ(i)+un.getZ(i)*.004);
        const under=new THREE.SkinnedMesh(underGeo,new THREE.MeshStandardMaterial({color:0xc81838,roughness:.93}));
        under.bind(mesh.skeleton,mesh.bindMatrix.clone());under.userData.hockeyLayer='base';under.name='fitted-protective-underlayer';under.castShadow=true;under.frustumCulled=false;underlayers.push(under);
      });
      underlayers.forEach(mesh=>body.scene.add(mesh));
      const boneByName=new Map(bodySkin.bones.map(b=>[b.name,b]));
      for(const [asset,type]of [[jersey,'jersey'],[shorts,'shorts']]) {
        const meshes=[];asset.scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
        for(const mesh of meshes){
            if(type==='jersey'&&!this.freeEquipment)removeJerseyHood(mesh.geometry);
            const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
          for(let i=0;i<p.count;i++){
            if(type==='jersey'&&this.freeEquipment)continue; // Already fitted and skinned offline.
            let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
            if(type==='jersey'){
              // Large normal offsets fold the original concave underarm faces
              // through each other. Use 3 mm clearance and widen the lower shell
              // smoothly, while preserving the shoulder and wrist attachments.
              x+=n.getX(i)*.003;y+=n.getY(i)*.003;z+=n.getZ(i)*.003;
              const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
              const loose=(1-ease(1.08,1.20,y))*(1-ease(.18,.28,Math.abs(x)));
              x*=1+.14*loose;z=(z-.02)*(1+.16*loose)+.02;
              const cuff=clamp((Math.abs(x)-.36)/.10,0,1);
                // Keep the cuff as one complete ring and fit it to the wrist's
                // rest axis. Global widening used to pull it away from the hand.
                if(cuff>0){
                  const side=Math.sign(x),elbow=new THREE.Vector3(side*.331,1.140,.020),wrist=new THREE.Vector3(side*.453,1.016,.183),axis=wrist.clone().sub(elbow),length=axis.length();axis.normalize();
                  const point=new THREE.Vector3(x,y,z),offset=point.clone().sub(elbow),along=offset.dot(axis),radial=offset.addScaledVector(axis,-along),radius=radial.length();
                  const target=elbow.clone().addScaledVector(axis,Math.min(along,length-.004));
                  target.add(radial.multiplyScalar(Math.min(1,.059/Math.max(.0001,radius))));point.lerp(target,cuff);x=point.x;y=point.y;z=point.z;
                }
              if(y<.92)y-=.025;
            } else {
              // A positive affine fit preserves the crotch winding. Extruding
              // each normal by 65 mm inverted 40 source triangles in this mesh.
              x*=1.15;z=(z-.035)*1.20+.035;
              if(y<.67)y-=.045*(1-clamp((y-.52)/.15,0,1));
            }
            p.setXYZ(i,x,y,z);
          }
            p.needsUpdate=true;if(type==='jersey')smoothJerseySeams(mesh.geometry);else mesh.geometry.computeVertexNormals();
          const skeleton=new THREE.Skeleton(mesh.skeleton.bones.map(b=>boneByName.get(b.name)),mesh.skeleton.boneInverses.map(m=>m.clone()));
          mesh.bind(skeleton,mesh.bindMatrix.clone());mesh.userData.hockeyLayer=type;mesh.userData.garmentShell=true;mesh.removeFromParent();body.scene.add(mesh);
        }
      }
      await Promise.all([preloadHairFibreAtlas(),preloadRussiaUniform(),preloadCanadaUniform(),loadGoalieArchive().catch(e=>console.warn('Goalie archive:',e.message))]);
      this.cloneHuman=clone;this.humanTemplate=body.scene;this.modelStatus='ready';
      for(const rig of this.skaterMeshes.values())this._attachHuman(rig,rig.player);
      const {createRefereeModel}=await import('./referee-model.js');
      this.atmosphere.setRefereeFactory(index=>createRefereeModel(this,index));
    } catch(error){this.modelStatus='error';this.modelError=String(error);console.warn('Hockey human asset fallback:',error);}
  }

  _decorateHumanJersey(material,player) {
    if(player.team==='RUS')return rememberJerseyMaps(material,decorateRussiaJersey(material,player));
    if(player.team==='CAN')return rememberJerseyMaps(material,decorateCanadaJersey(material,player));
    const front=jerseyTexture(player.team,player.number,player.lastName,true),back=jerseyTexture(player.team,player.number,player.lastName,false);
    const primaryBand=player.team==='RUS'?'vec3(.90,.92,.93)':'vec3(.65,.025,.055)';
    const secondaryBand=player.team==='RUS'?'vec3(.018,.040,.09)':'vec3(.018,.022,.028)';
    const russia=player.team==='RUS';
    material.onBeforeCompile=shader=>{
      shader.uniforms.hockeyFront={value:front};shader.uniforms.hockeyBack={value:back};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 hockeyPatternPosition;\nvarying vec3 vHockeyRest;').replace('#include <begin_vertex>','#include <begin_vertex>\nvHockeyRest=hockeyPatternPosition;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vHockeyRest;\nuniform sampler2D hockeyFront;\nuniform sampler2D hockeyBack;');
      // Keep the close-up weave subtle; high-contrast UV threads alias into a
      // coarse checked pattern when this low-resolution garment atlas bends.
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,diffuse,.82);');
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        ${russia?'float yoke=1.320+.08*abs(vHockeyRest.x);if(vHockeyRest.y>yoke&&abs(vHockeyRest.x)<.275)diffuseColor.rgb=vec3(.012,.063,.22);':''}
        vec2 crestUV=vec2((vHockeyRest.x+.17)/.34,(vHockeyRest.y-.995)/.35);
        if(vHockeyRest.z>.10&&crestUV.x>0.&&crestUV.x<1.&&crestUV.y>0.&&crestUV.y<1.){vec4 crest=texture2D(hockeyFront,crestUV);diffuseColor.rgb=mix(diffuseColor.rgb,crest.rgb,crest.a);}
        vec2 numberUV=vec2((.19-vHockeyRest.x)/.38,(vHockeyRest.y-.96)/.44);
        if(vHockeyRest.z<-.025&&numberUV.x>0.&&numberUV.x<1.&&numberUV.y>0.&&numberUV.y<1.){vec4 number=texture2D(hockeyBack,numberUV);diffuseColor.rgb=mix(diffuseColor.rgb,number.rgb,number.a);}
        ${russia?`
        // WCH2016 home color blocking, matched to the official NHL reference.
        // The current emblem remains a simplified project drawing.
        if(vHockeyRest.y>.82&&vHockeyRest.y<1.12&&abs(vHockeyRest.x)>.198&&abs(vHockeyRest.x)<.30){
          float seamAngle=atan(vHockeyRest.z-.025,abs(vHockeyRest.x));
          if(abs(seamAngle)<.185&&mod(seamAngle+.185,.15)<.07)diffuseColor.rgb=vec3(.90,.92,.93);
        }`:`
        if(vHockeyRest.y>.85&&vHockeyRest.y<.88)diffuseColor.rgb=${primaryBand};
        if(vHockeyRest.y>.81&&vHockeyRest.y<.845)diffuseColor.rgb=${secondaryBand};`}
        vec3 sleeveElbow=vec3(sign(vHockeyRest.x)*.331,1.140,.020);
        vec3 sleeveWrist=vec3(sign(vHockeyRest.x)*.453,1.016,.183);
        vec3 sleeveAxis=sleeveWrist-sleeveElbow;
        float cuffDistance=length(sleeveAxis)-dot(vHockeyRest-sleeveElbow,normalize(sleeveAxis));
        if(abs(vHockeyRest.x)>.28&&vHockeyRest.y<1.24){
          ${russia?`
          if(cuffDistance>.17&&cuffDistance<.235)diffuseColor.rgb=vec3(.90,.92,.93);
          if(cuffDistance>.105&&cuffDistance<.17)diffuseColor.rgb=vec3(.012,.063,.22);
          `:`
          if(cuffDistance>.045&&cuffDistance<.070)diffuseColor.rgb=${primaryBand};
          if(cuffDistance>.079&&cuffDistance<.097)diffuseColor.rgb=${secondaryBand};`}
        }
      `);
    };material.customProgramCacheKey=()=>`hockey-human-jersey-${player.team}-${player.number}`;
  }

  _attachHuman(rig,player) {
    if(rig.human||!this.humanTemplate)return;
    const humanRoot=this.cloneHuman(this.humanTemplate);humanRoot.scale.setScalar(1.12);humanRoot.position.y=-.075;
    if(rig.goalie)prepareGoalieUniform(humanRoot,{team:player.team});
    else prepareSkaterUniform(humanRoot,{team:player.team});
    const bones=new Map(),rest=new Map(),source=this.teams[player.team]?.players.find(p=>p.id===player.id);
    humanRoot.traverse(o=>{
      if(o.isBone){bones.set(o.name,o);rest.set(o.name,o.quaternion.clone());}
      if(o.isMesh){o.material=o.material.clone();
        if(o.material.name==='Skin'&&source?.portrait)applyFaceProjection(o.material,{portraitUrl:source.portrait,nhlId:source.nhlId});
        if(source?.portrait&&/Eyebrow|Eyelash/i.test(o.material.name))o.visible=false;
        // These closed pads are entirely inside the game uniform. Keep the
        // separate authored equipment for the workshop without submitting or
        // refitting invisible interior surfaces in a dressed match.
        if(this.gameplayOptimizations&&o.userData.hockeyLayer==='goalie-protection')o.visible=false;
        if(o.userData.hockeyLayer==='jersey'){
          // Keep printed panels attached to the original garment coordinates
          // while pose-space clearance adjusts its evaluated shape.
          if(!o.geometry.getAttribute('hockeyPatternPosition'))o.geometry.setAttribute('hockeyPatternPosition',o.geometry.attributes.position.clone());
          if(player.team==='RUS')prepareRussiaJerseyUV(o);
          if(player.team==='CAN')prepareCanadaJerseyUV(o);
          o.material.color.setHex(player.team==='RUS'?0xc81838:0xf3f4ef);o.material.roughness=.91;o.material.metalness=0;
          o.material.map=this.fabric;o.material.normalMap=null;o.material.roughnessMap=null;o.material.metalnessMap=null;o.material.aoMap=null;o.material.bumpMap=null;
          this._decorateHumanJersey(o.material,player);
          this.freeEquipment?.cloth(o.material,'jersey');
        }
        if(o.userData.hockeyLayer==='base'){
          o.material.color.setHex(player.team==='RUS'?0xc81838:0xf3f4ef);
          // The fitted jersey fully covers this duplicated, expanded torso.
          // Keep its data, but do not draw the old shell through the garment.
          o.visible=!this.freeEquipment;
        }
        if(o.userData.hockeyLayer==='shorts'){
          o.material.color.set(player.team==='RUS'?RUS_HOME.pants:0x111923);o.material.roughness=.9;o.material.metalness=0;
          // The source shorts used a jeans atlas with printed rear pockets.
          // Hockey pants use an unpatterned woven shell over their padding.
          o.material.map=this.fabric;o.material.normalMap=null;o.material.roughnessMap=null;o.material.metalnessMap=null;o.material.aoMap=null;o.material.bumpMap=null;
          this.freeEquipment?.cloth(o.material,'shorts');
          if(player.team==='RUS')decorateRussiaShorts(o.material,createRussiaCrestTexture());
          if(player.team==='CAN')decorateCanadaShorts(o.material);
        }
      }
    });
    if(rig.goalie)addGoalieCompressionLayer(humanRoot,this.freeEquipment?.cloth,player.team);
    // The fallback mannequin is no longer used after the anatomical rig loads.
    // Leaving its hidden meshes parented still walks every matrix on every IK
    // and cloth update: visibility does not stop Object3D matrix traversal.
    const retained=new Set([rig.stick,rig.blade,rig.tape,rig.paddle].filter(Boolean));
    for(const o of [...rig.group.children]){o.visible=false;if(!retained.has(o))rig.group.remove(o);}
    rig.group.scale.set(1,1,1);rig.group.add(humanRoot);
    if(!rig.goalie&&this.stickFactory){
      const stick=this.stickFactory(player);
      for(const [key,item]of [['stick',stick.shaft],['blade',stick.blade],['tape',stick.tape]]){rig.group.remove(rig[key]);rig[key]=item;rig.group.add(item);}
      rig.curvedStick=true;
    }
    rig.stick.visible=rig.blade.visible=rig.tape.visible=true;
    const gear=this.equipmentFactory({team:player.team,number:player.number});if(!gear.helmet.userData.fittedAsset)gear.helmet.scale.set(.87,.94,.91);rig.group.add(gear.helmet);
    gear.gloves.L.scale.setScalar(1);gear.gloves.R.scale.setScalar(1);
    for(const side of ['L','R'])for(const part of ['gloves','skates','shins','elbows','shoulders']){rig.group.add(gear[part][side]);if(part==='elbows'||part==='shoulders')gear[part][side].visible=false;}
    let goalGear=null;
    if(rig.goalie&&this.goalieEquipmentFactory){
      goalGear=this.goalieEquipmentFactory({team:player.team,number:player.number,detail:this.gameplayOptimizations?'game':'full'});
      if(player.team==='RUS')decorateRussiaGoalieGear(goalGear,createRussiaCrestTexture());
      if(player.team==='CAN')decorateCanadaGoalieGear(goalGear);
      if(this.freeEquipment?.environment)for(const part of [goalGear.helmet,goalGear.blocker,goalGear.catcher,goalGear.pads.L,goalGear.pads.R])part.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){m.envMap=this.freeEquipment.environment;m.envMapIntensity=.8;}});
      gear.helmet.visible=gear.gloves.L.visible=gear.gloves.R.visible=false;
      for(const part of [goalGear.helmet,goalGear.blocker,goalGear.catcher,goalGear.pads.L,goalGear.pads.R])rig.group.add(part);
      if(rig.paddle)rig.paddle.visible=true;
      if(this.goalieStickFactory){
        rig.goalieStick=this.goalieStickFactory();rig.group.add(rig.goalieStick);
        for(const part of [rig.stick,rig.blade,rig.tape,rig.paddle])if(part)part.visible=false;
        rig.goalieStickPoints=[];
        rig.goalieStick.updateMatrixWorld(true);
        const inverse=rig.goalieStick.matrixWorld.clone().invert();
        rig.goalieStick.traverse(o=>{if(o.isMesh){const p=o.geometry.attributes.position,m=inverse.clone().multiply(o.matrixWorld);for(let i=0;i<p.count;i++)rig.goalieStickPoints.push(new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(m));}});
      }
    }
    rig.group.updateMatrixWorld(true);
    const headBind=rig.group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bones.get('head').getWorldQuaternion(new THREE.Quaternion()));
    const skateContactPoints={L:this._skateContactPoints(gear.skates.L),R:this._skateContactPoints(gear.skates.R)};
    const armHinges={};
    for(const side of ['l','r']){
      const upper=bones.get('upperarm_'+side),lower=bones.get('lowerarm_'+side),hand=bones.get('hand_'+side);
      if(upper&&lower&&hand)armHinges[side]=armHingeFrame(upper,lower,hand);
    }
    rig.human={root:humanRoot,bones,rest,gear,goalGear,headBind,skateContactPoints,armHinges,footTargets:{},motion:createHockeyMotion({phase:skaterInitialPhase(player)}),lastStatic:false};
    if(this.nativeRigExtension!==false)extendNativeRig(rig.human);
    if(!this.rawHandSkin)this.refereeHumanTemplate?.traverse(o=>{if(!this.rawHandSkin&&o.isSkinnedMesh&&o.material?.name==='Skin')this.rawHandSkin=o;});
    rig.human.anatomicalGloves=bindAnatomicalGloves(rig,{sourceSkin:this.rawHandSkin});
    rig.human.anatomicalGripSide=getGrip(player).shoots;
    rig.human.customizationReady=loadSavedPlayerCustomization(rig,player,this).catch(error=>console.warn('Saved player customization:',error.message));
  }

  _skateContactPoints(skate) {
    skate.updateWorldMatrix(true,true);
    const inverse=skate.matrixWorld.clone().invert(),points=[],v=new THREE.Vector3();
    skate.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const transform=inverse.clone().multiply(mesh.matrixWorld),p=mesh.geometry.attributes.position;
      for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(transform);if(v.y<-.085)points.push(v.x,v.y,v.z);}
    });
    return new Float32Array(points);
  }

  _fitLowerEquipment(rig,side,bodyPose) {
    const h=rig.human,suffix=side.toLowerCase(),knee=this._humanLocal(rig,`calf_${suffix}`),foot=this._humanLocal(rig,`foot_${suffix}`),hip=this._humanLocal(rig,`thigh_${suffix}`);
    if(!h.gaiters&&!rig.goalie){
      let body;h.root.traverse(o=>{if(o.isSkinnedMesh&&o.material?.name==='Skin'&&!o.userData.nativeBareHand)body||=o;});
      if(body){
        const geometry=body.geometry.clone(),p=geometry.attributes.position,n=geometry.attributes.normal,index=geometry.index,keep=[],bodyKeep=[];
        for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);if([a,b,c].every(j=>p.getY(j)>.40&&p.getY(j)<.73))keep.push(a,b,c);if(![a,b,c].every(j=>p.getY(j)>.405&&p.getY(j)<.725))bodyKeep.push(a,b,c);}
        geometry.setIndex(keep);geometry.deleteAttribute('color');
        // A complete knitted layer shares the human's skin weights. Its small
        // seam-consistent allowance follows the bent knee beneath the guard.
        const seamNormals=new Map(),keys=[];
        for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1e5)).join(',');keys.push(key);const sum=seamNormals.get(key)||new THREE.Vector3();sum.add(new THREE.Vector3().fromBufferAttribute(n,i));seamNormals.set(key,sum);}
        for(const sum of seamNormals.values())sum.normalize();
        for(let i=0;i<p.count;i++){const normal=seamNormals.get(keys[i]),allowance=p.getY(i)<.50?-.003:.003;p.setXYZ(i,p.getX(i)+normal.x*allowance,p.getY(i)+normal.y*allowance,p.getZ(i)+normal.z*allowance);n.setXYZ(i,normal.x,normal.y,normal.z);}
        const uv=geometry.attributes.uv;for(let i=0;i<p.count;i++){const legCenter=Math.sign(p.getX(i))*.13;uv.setXY(i,Math.atan2(p.getX(i)-legCenter,p.getZ(i)-.01)/(Math.PI*2),p.getY(i)*1.8);}
        body.geometry=body.geometry.clone();body.geometry.setIndex(bodyKeep);
        let sockMaterial;h.gear.shins.L.getObjectByName('exterior').traverse(o=>{if(o.isMesh&&!sockMaterial)sockMaterial=o.material;});
        const layer=new THREE.SkinnedMesh(geometry,sockMaterial.clone());layer.name='skinned-hockey-gaiters';layer.userData.hockeyLayer='gaiters';layer.position.copy(body.position);layer.quaternion.copy(body.quaternion);layer.scale.copy(body.scale);layer.bind(body.skeleton,body.bindMatrix.clone());layer.castShadow=true;layer.frustumCulled=false;body.parent.add(layer);h.gaiters=layer;
        fitGaiterUnderPants(layer,body.geometry.attributes.position);
      }
    }
    hideCoveredLowerBody(rig);
    const shin=h.gear.shins[side],skate=h.gear.skates[side],leg=knee.clone().sub(foot),length=leg.length(),axis=leg.clone().normalize();
    const shinRotation=new THREE.Quaternion().setFromUnitVectors(UP,axis),upperAxis=hip.sub(knee).normalize().applyQuaternion(shinRotation.clone().invert());
    const bend=new THREE.Quaternion().setFromUnitVectors(UP,upperAxis);
    shin.visible=!rig.goalie;shin.position.copy(knee).add(foot).multiplyScalar(.5);shin.quaternion.copy(shinRotation);shin.scale.setScalar(1);
    const footPose=bodyPose?.feet?.[side];
    placeSkateFromAnkle(skate,foot,footPose);
    const cuffDirection=axis.clone().applyQuaternion(skate.quaternion.clone().invert()),denominator=Math.max(.25,cuffDirection.y);
    const cuffX=clamp(cuffDirection.x/denominator,-.65,.65)*.13,cuffZ=clamp(cuffDirection.z/denominator,-.15,1.15)*.13-.04;
    h.lowerFits||={};const previous=h.lowerFits[side],signature=[length,...upperAxis.toArray(),cuffX,cuffZ];
    if(previous&&signature.every((value,i)=>Math.abs(value-previous[i])<.0008))return;
    h.lowerFits[side]=signature;
    const vertex=new THREE.Vector3(),normal=new THREE.Vector3(),rotation=new THREE.Quaternion(),pivot=new THREE.Vector3(0,length*.5,0);
    const fit=(group,isShin)=>{
      if(this.gameplayOptimizations&&updateGpuLegFit(group,{isShin,length,bend,cuffX,cuffZ,fittedAsset:skate.userData.fittedAsset}))return;
      group.traverse(item=>{
      if(!item.isMesh)return;
      if(!item.userData.legFitRest){item.geometry=item.geometry.clone();item.userData.legFitRest={position:item.geometry.attributes.position.array.slice(),normal:item.geometry.attributes.normal?.array.slice()};}
      const geometry=item.geometry,rest=item.userData.legFitRest,p=geometry.attributes.position,n=geometry.attributes.normal;
      for(let i=0;i<p.count;i++){
        const offset=i*3,x=rest.position[offset],y=rest.position[offset+1],z=rest.position[offset+2];
        vertex.set(x,y,z);if(n)normal.fromArray(rest.normal,offset);
        if(isShin){
          if(skate.userData.fittedAsset)fitSockAnkleVertex(vertex,n?normal:null);
          vertex.y*=length;
          const t=clamp((y-.32)/.35,0,1),weight=t*t*(3-2*t);
          rotation.identity().slerp(bend,weight);vertex.sub(pivot).applyQuaternion(rotation).add(pivot);
          if(n){normal.y/=length;normal.applyQuaternion(rotation).normalize();}
        }else if(y>.05){
          // Only the separately constructed textile cuff, tongue and laces
          // flex. Carbon boot, sole, holder and steel remain one rigid body.
          const t=(y-.05)/.082,weight=t*t,derivative=2*t/.082;
          vertex.x+=cuffX*weight;vertex.z+=cuffZ*weight;
          if(n){normal.y-=(normal.x*cuffX+normal.z*cuffZ)*derivative;normal.normalize();}
        }
        p.setXYZ(i,vertex.x,vertex.y,vertex.z);if(n)n.setXYZ(i,normal.x,normal.y,normal.z);
      }
      p.needsUpdate=true;if(n)n.needsUpdate=true;geometry.computeBoundingSphere();
      });
    };
    if(!rig.goalie)fit(shin,true);const flexibleCuff=skate.getObjectByName('flexible-cuff');if(flexibleCuff)fit(flexibleCuff,false);
  }

  _groundedAnkleTarget(rig,side,target,footPose) {
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(footPose?.pitch||0,footPose?.yaw||0,footPose?.roll||0,'YXZ'));
    const p=rig.human.skateContactPoints[side];
    rig.human.runnerSupportTrees||={};
    const support=rig.human.runnerSupportTrees[side]||(rig.human.runnerSupportTrees[side]=createRigidSupportTree(p));
    const bottom=rigidSupportMinimumY(support,q);
    // Preserve the requested recovery lift while grounding the actual runner,
    // accounting for the skate's rotation, attachment offset and player root.
    const lift=Math.max(0,target.y-.12);
    target.y=.002-rig.group.position.y-skateAttachmentOffset(rig.human.gear.skates[side],footPose).y-bottom+lift;
    const suffix=side.toLowerCase(),hip=this._humanLocal(rig,`thigh_${suffix}`),knee=this._humanLocal(rig,`calf_${suffix}`),ankle=this._humanLocal(rig,`foot_${suffix}`);
    const reach=hip.distanceTo(knee)+knee.distanceTo(ankle)-.006,dy=hip.y-target.y;
    const maxHorizontal=Math.sqrt(Math.max(0,reach*reach-dy*dy)),dx=target.x-hip.x,dz=target.z-hip.z,horizontal=Math.hypot(dx,dz);
    // During a deep turn the outside skate cannot exceed the anatomical leg
    // reach. Shorten that push horizontally instead of lifting the blade.
    if(horizontal>maxHorizontal&&horizontal>0){target.x=hip.x+dx*maxHorizontal/horizontal;target.z=hip.z+dz*maxHorizontal/horizontal;}
    rig.human.footTargets[side]=target.clone();return target;
  }

  _aimBone(root,bone,child,target) {
    if(!bone||!child)return;
    bone.updateWorldMatrix(true,true);
    const start=bone.getWorldPosition(new THREE.Vector3()),end=child.getWorldPosition(new THREE.Vector3());
    const from=end.sub(start).normalize(),to=target.clone().sub(start).normalize();
    const delta=new THREE.Quaternion().setFromUnitVectors(from,to),world=bone.getWorldQuaternion(new THREE.Quaternion());
    world.premultiply(delta);const parent=bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();bone.quaternion.copy(parent.multiply(world));
    bone.updateWorldMatrix(false,true);
  }

  _solveHumanLimb(rig,startName,middleName,endName,targetLocal,poleLocal) {
    const h=rig.human,b0=h.bones.get(startName),b1=h.bones.get(middleName),b2=h.bones.get(endName);
    if(!b0||!b1||!b2)return;
    b0.updateWorldMatrix(true,true);
    const start=b0.getWorldPosition(new THREE.Vector3()),mid=b1.getWorldPosition(new THREE.Vector3()),end=b2.getWorldPosition(new THREE.Vector3());
    const target=rig.group.localToWorld(targetLocal.clone());
    const memory=h.ikBendPlanes||(h.ikBendPlanes=new Map()),last=memory.get(startName);
    let solution=solveTwoBoneTargets(start,mid,end,target,poleLocal.clone().transformDirection(rig.group.matrixWorld),last?.clone().transformDirection(rig.group.matrixWorld));
    if(!solution)return;
    if(startName.startsWith('upperarm')&&h.armTorsoFrame){
      const local={target:rig.group.worldToLocal(solution.target.clone()),middle:rig.group.worldToLocal(solution.middle.clone()),pole:solution.pole.clone().transformDirection(rig.group.matrixWorld.clone().invert())};
      // Keep the goalkeeper's elbow branch through post entry, RVH exit and
      // recovery. The nearest clear branch preserves wrists and bone lengths.
      const elbowConstraint=h.pose?.fieldGrip
        ?fieldElbowConstraint(h.pose.fieldGrip,h.armTorsoFrame,startName.endsWith('_l')?'L':'R')
        :h.armNeutralPose?{side:startName.endsWith('_l')?1:-1,minAcross:.065,maxHeight:h.armTorsoFrame.height-.025}:undefined;
      const fitted=avoidArmTorso(rig.group.worldToLocal(start.clone()),local,h.armTorsoFrame,last,{referencePole:h.armFramePoles?.get(startName)||last,continuous:rig.goalie||h.armUseContinuity,forearmGuide:h.armForearmGuides?.get(startName),elbowConstraint});
      const boundedPole=h.ikBendPlanes.has('field:lift')||h.pose?.fieldGrip?.backhand||
        (h.ikBendPlanes.has('field:dekeArmContinuity')&&!h.armForearmGuides?.has(startName));
      if(boundedPole&&h.armFramePoles?.has(startName)){
        const origin=rig.group.worldToLocal(start.clone()),axis=fitted.target.clone().sub(origin).normalize(),previous=h.armFramePoles.get(startName).clone();
        previous.addScaledVector(axis,-previous.dot(axis));
        if(previous.lengthSq()>1e-8){
          previous.normalize();const turn=Math.atan2(axis.dot(previous.clone().cross(fitted.pole)),previous.dot(fitted.pole)),limit=Math.max(0,h.armFrameDelta)*8;
          if(Math.abs(turn)>limit){
            const offset=fitted.middle.clone().sub(origin),along=offset.dot(axis),radius=offset.addScaledVector(axis,-along).length();
            fitted.pole=previous.applyAxisAngle(axis,clamp(turn,-limit,limit));fitted.middle=origin.addScaledVector(axis,along).addScaledVector(fitted.pole,radius);
          }
        }
      }
      solution={target:rig.group.localToWorld(fitted.target.clone()),middle:rig.group.localToWorld(fitted.middle.clone()),pole:fitted.pole.clone().transformDirection(rig.group.matrixWorld)};
    }
    memory.set(startName,solution.pole.clone().transformDirection(rig.group.matrixWorld.clone().invert()));
    this._aimBone(rig.group,b0,b1,solution.middle);
    const hinge=!rig.goalie&&startName.startsWith('upperarm_')&&h.armHinges?.[startName.slice(-1)];
    const normal=solution.middle.clone().sub(start).cross(solution.target.clone().sub(solution.middle)).normalize();
    const hingeKey='hinge:'+startName,previousHinge=h.armFramePoles?.get(hingeKey),flex=solution.middle.clone().sub(start).angleTo(solution.target.clone().sub(solution.middle));
    const hingeOptions=part=>({delta:h.armFrameDelta,flex,previous:previousHinge?.[part]?{normal:previousHinge[part].normal.clone().transformDirection(rig.group.matrixWorld),axis:previousHinge[part].axis.clone().transformDirection(rig.group.matrixWorld)}:undefined});
    let upperFrame,lowerFrame;
    if(hinge&&normal.lengthSq()>.5)upperFrame=alignArmHinge(b0,b1,hinge.upper,normal,hingeOptions('upper'));
    this._aimBone(rig.group,b1,b2,solution.target);
    if(hinge&&normal.lengthSq()>.5)lowerFrame=alignArmHinge(b1,b2,hinge.lower,normal,hingeOptions('lower'));
    if(upperFrame&&lowerFrame){const inverse=rig.group.matrixWorld.clone().invert(),local=frame=>({normal:frame.normal.clone().transformDirection(inverse),axis:frame.axis.clone().transformDirection(inverse)});memory.set(hingeKey,{upper:local(upperFrame),lower:local(lowerFrame)});}
  }

  _humanLocal(rig,name) {
    return rig.group.worldToLocal(rig.human.bones.get(name).getWorldPosition(new THREE.Vector3()));
  }

  _animateHuman(rig,player,move,dt=1/60) {
    const poseStart=performance.now();
    const h=rig.human;h.ikBendPlanes||=new Map();h.armFramePoles=new Map(h.ikBendPlanes);h.armFrameDelta=dt;
    if(player.action==='slapshot'&&h.armFramePoles.get('action:last')!=='slapshot')h.ikBendPlanes.set('field:preparedSlap',h.armFramePoles.get('action:last')==='windup');
    // A direct AI slapshot selects its established arm pole rather than
    // inheriting the neutral top wrist's different idle elbow branch.
    if(player.action==='slapshot'&&h.armFramePoles.get('action:last')!=='slapshot'&&!h.ikBendPlanes.get('field:preparedSlap')){
      const key='upperarm_'+getGrip(player).topHand.toLowerCase();h.ikBendPlanes.delete(key);h.armFramePoles.delete(key);
    }
    if(player.action==='slapshot'&&!h.ikBendPlanes.get('field:preparedSlap')&&player.shotVariant!=='backhand')h.ikBendPlanes.set('field:slapReach',true);
    else if(player.action!=='idle'||player.shotVariant==='backhand')h.ikBendPlanes.delete('field:slapReach');
    h.ikBendPlanes.set('action:last',player.action);
    if(player.action==='check')h.ikBendPlanes.set('check:lastTimer',player.actionTimer);
    h.fieldStickReach=!rig.goalie&&player.shotVariant!=='backhand'&&h.ikBendPlanes.get('field:slapReach');
    const pureLocomotion=!rig.goalie&&!player.stickShift&&player.shotVariant!=='backhand'&&(!player.action||player.action==='idle'||player.action==='skate'||player.action==='glide');
    if(!pureLocomotion||player.locomotion?.source!=='physics')h.ikBendPlanes.delete('field:brakeArmContinuity');
    else if(player.locomotion.state==='braking')h.ikBendPlanes.set('field:brakeArmContinuity',true);
    // Keep the selected elbow branch through braking -> glide/idle, until a
    // new action/deke or an existing pose reset starts another sequence.
    h.armNeutralPose=!!player.academyPose&&(!player.action||['idle','skate','glide'].includes(player.action))&&!player.celebration?.active;
    h.armUseContinuity=h.armNeutralPose||!!player.stickShift||player.shotVariant==='backhand'||h.fieldStickReach||h.ikBendPlanes.has('field:brakeArmContinuity');let pose=rig.goalie?null:(player.referencePose||h.motion.update(player,dt,{puckOwner:this.currentPuck?.owner}));
    // Carry the same elbow branch through release, regrip and the idle pose
    // that follows. A new unrelated action may select its own established pose.
    if(!rig.goalie&&(pose?.action?.type==='deke'||Object.values(pose?.arms||{}).some(arm=>arm.releaseWeight>0)))h.ikBendPlanes.set('field:dekeArmContinuity',true);
    else if(player.action&&!['idle','skate','glide','deke'].includes(player.action))h.ikBendPlanes.delete('field:dekeArmContinuity');
    h.armUseContinuity||=h.ikBendPlanes.has('field:dekeArmContinuity');
    pose=withGoalCelebrationPose(pose,player);
    if(player.academyPose&&!rig.goalie&&(!player.action||['idle','skate','glide'].includes(player.action)))pose={...pose,...player.academyPose};
    if(player.nativeHandStudy){pose={...pose,...player.nativeHandStudy.bodyPose,arms:Object.fromEntries(Object.entries(player.nativeHandStudy.hands).map(([side,hand])=>[side,{...hand,releaseWeight:1}])),mode:player.nativeHandStudy.id,handStudy:true};h.armUseContinuity=true;}
    if(player.nativeHandStudy?.stickFrame){const frame=player.nativeHandStudy.stickFrame;pose.stick={...pose.stick,top:frame.shaftTop,bottom:frame.shaftBottom,length:frame.shaftLength};}
    if(pose&&h.gear.skates.L.userData.fittedAsset)pose=calibrateLegBootPose(pose);
    if(!rig.goalie)pose=blendFieldRelease(h,fitFieldStance(pose,player),player);
    h.pose=pose;
    const goaliePose=rig.goalie?(h.goalieMotion||(h.goalieMotion=createGoalieMotion())).update({...player,lookTarget:this.currentPuck},dt):null;
    if(goaliePose){h.goaliePose=goaliePose;rig.save=goaliePose.drop;}
    const grip=getGrip(player);
    if(h.anatomicalGloves&&h.anatomicalGripSide!==grip.shoots){
      h.anatomicalGloves.dispose();h.anatomicalGloves=bindAnatomicalGloves(rig,{sourceSkin:this.rawHandSkin});h.anatomicalGripSide=grip.shoots;
    }
    const idle=!pose&&move<.01&&player.action!=='shoot'&&player.action!=='save'&&rig.save<.005;
    if(idle&&h.lastStatic&&!rig.goalie)return;h.lastStatic=idle;h.savedCustomization?.before();
    for(const [name,b]of h.bones)b.quaternion.copy(h.rest.get(name));
    for(const [name,b]of h.bones)if(/^(index|middle|ring|pinky)_0[123]_/.test(name))b.rotateX(.65);
    const bodyPose=goaliePose||pose;
    h.root.position.set(bodyPose?.hipShift?.[0]||0,(bodyPose?.hipHeight??.80)-.979,bodyPose?.hipShift?.[2]||0);
    h.root.rotation.set(0,bodyPose?.pelvisYaw||0,bodyPose?.lean||0);
    const torsoLean=bodyPose?.torsoLean??.34,headCounter=bodyPose?.headCounterLean??-.34;
    h.bones.get('spine_01')?.rotateX(torsoLean*.70);h.bones.get('spine_02')?.rotateX(torsoLean*.30);
    h.bones.get('spine_02')?.rotateY(bodyPose?.torsoYaw||0);
    h.bones.get('neck_01')?.rotateX(headCounter*.70);h.bones.get('head')?.rotateX(headCounter*.30);
    if(bodyPose?.headYaw){h.bones.get('neck_01')?.rotateY(bodyPose.headYaw*.55);h.bones.get('head')?.rotateY(bodyPose.headYaw*.45);}
    for(const side of [-1,1]){
      const suffix=side>0?'l':'r',stride=rig.goalie?0:Math.sin(rig.phase+(side===1?0:Math.PI))*move;
      const footPose=bodyPose?.feet?.[side>0?'L':'R'];
      const target=footPose?new THREE.Vector3(...footPose.position):new THREE.Vector3(side*(rig.goalie?.42+rig.save*.19:.18+Math.max(0,stride)*.24),.12,-.07-stride*.24);
      if(rig.goalie)solveGoalieLegIntoBoot(this,rig,side>0?'L':'R',target,footPose);
      else solveLegIntoBoot(this,rig,side>0?'L':'R',target,footPose);
      const foot=this._humanLocal(rig,`foot_${suffix}`);
      const toeVector=new THREE.Vector3(0,-.045,.15);
      if(footPose)toeVector.applyEuler(new THREE.Euler(footPose.pitch,footPose.yaw,footPose.roll,'YXZ'));
      const toe=rig.group.localToWorld(foot.clone().add(toeVector));
      this._aimBone(rig.group,h.bones.get(`foot_${suffix}`),h.bones.get(`ball_${suffix}`),toe);
    }
    // Build the constraint after the torso pose, before either arm is solved.
    // Live actions and goalkeeper arms need the same chest clearance as the
    // imported preview poses; the constraint keeps both wrist targets fixed.
    h.armTorsoFrame=armTorsoFrame(this._humanLocal(rig,'pelvis'),this._humanLocal(rig,'upperarm_l'),this._humanLocal(rig,'upperarm_r'));
    if(player.referencePose){
      const points=name=>Object.fromEntries(['L','R'].map(side=>[side,this._humanLocal(rig,`${name}_${side.toLowerCase()}`)]));
      const fitted=fitReferenceStick(player.referencePose,{shoulders:points('upperarm'),elbows:points('lowerarm'),wrists:points('hand'),pelvis:this._humanLocal(rig,'pelvis'),length:clamp((player.stick?.shaftLengthMM||1550)/1000,1.2,1.75)});
      pose={...pose,stick:{...pose.stick,...fitted}};h.pose=pose;h.referenceStickFit=fitted;
    }
    const swing=player.action==='shoot'?Math.sin((1-clamp((player.actionTimer||0)/.42,0,1))*Math.PI)*.35:0;
    const stickTop=pose?new THREE.Vector3(...pose.stick.top):new THREE.Vector3(.22,1.12,.34),stickBottom=pose?new THREE.Vector3(...pose.stick.bottom):new THREE.Vector3(-.72,.038,.90+swing);
    const legsDone=performance.now(),bladeHeight=stickBottom.y;
    if(pose&&!player.referencePose&&!pose.celebration&&!pose.handStudy){
      const shoulders=this._humanLocal(rig,'upperarm_l').add(this._humanLocal(rig,'upperarm_r')).multiplyScalar(.5);
      stickTop.x+=shoulders.x;
      stickTop.z+=shoulders.z-.149;
    }
    const topGrip=stickTop.clone().lerp(stickBottom,pose?.stick?.topGripFraction??.04),lowGrip=stickTop.clone().lerp(stickBottom,pose?.stick?.lowerGripFraction??.23);
    let gripL,gripR,shaftDirection;
    const gloveRotations={};
    if(rig.goalie){
      // Elbows sit below the padded shoulders in the ready stance. A mostly
      // lateral pole raised the upper arms and rolled sleeve numbers upward.
      this._solveHumanLimb(rig,'upperarm_l','lowerarm_l','hand_l',new THREE.Vector3(...goaliePose.hands.L),new THREE.Vector3(.42,-1,-.18));
      this._solveHumanLimb(rig,'upperarm_r','lowerarm_r','hand_r',new THREE.Vector3(...goaliePose.hands.R),new THREE.Vector3(-.42,-1,-.18));
      gripL=this._humanLocal(rig,'hand_l');gripR=this._humanLocal(rig,'hand_r');
      const blockerSide=grip.blockerHand,blockerSuffix=blockerSide.toLowerCase(),blockerWrist=blockerSide==='L'?gripL:gripR;
      // The shaft passes through the padded palm, while the hand bone is the
      // anatomical wrist. Fitting the stick to the wrist offset left it outside
      // the fingers whenever the forearm turned or the goalkeeper dropped.
      const blockerDepth=h.anatomicalGloves?.entries[blockerSide]?.calibration.wristAnchor[2]||-.0768;
      const blockerGrip=blockerWrist.clone().add(new THREE.Vector3(0,0,-blockerDepth).applyEuler(new THREE.Euler(...goaliePose.blockerRotation)));
      stickBottom.set(...goaliePose.stickBottom);shaftDirection=blockerGrip.clone().sub(stickBottom).normalize();
      const fitted=solveClosedGrip({glove:h.goalGear.blocker,shaftDirection,grip:blockerGrip,wristRadius:-blockerDepth,wristDepth:h.anatomicalGloves?-blockerDepth:undefined,
        getElbow:()=>this._humanLocal(rig,`lowerarm_${blockerSuffix}`),
        solveWrist:wrist=>this._solveHumanLimb(rig,`upperarm_${blockerSuffix}`,`lowerarm_${blockerSuffix}`,`hand_${blockerSuffix}`,wrist,new THREE.Vector3(blockerSide==='L'?.42:-.42,-1,-.18))});
      gloveRotations[blockerSide]=fitted.quaternion;
      gripL=this._humanLocal(rig,'hand_l');gripR=this._humanLocal(rig,'hand_r');
      h.goaliePalmGrip=blockerGrip;stickTop.copy(blockerGrip).addScaledVector(shaftDirection,.30);
    } else if(player.nativeHandStudy){
      const palms={},wristTargets={},errors={};
      for(const side of ['L','R']){
        const hand=player.nativeHandStudy.hands[side],suffix=side.toLowerCase(),glove=h.gear.gloves[side],calibration=h.anatomicalGloves?.entries[side]?.calibration;
        const quaternion=new THREE.Quaternion().fromArray(hand.palmQuaternion),palm=new THREE.Vector3(...hand.palmTarget),anchor=new THREE.Vector3(...(calibration?.wristAnchor||[0,0,-.111])),wrist=anchor.clone().applyQuaternion(quaternion).add(palm);
        h.armForearmGuides??=new Map();
        if(calibration)h.armForearmGuides.set('upperarm_'+suffix,{axis:new THREE.Vector3(0,1,0).applyQuaternion(quaternion),palm:palm.clone(),forward:calibration.targetForward.clone(),forearmDirection:calibration.targetForward.clone().applyQuaternion(quaternion),maxTurn:Math.PI});
        this._solveHumanLimb(rig,'upperarm_'+suffix,'lowerarm_'+suffix,'hand_'+suffix,wrist,new THREE.Vector3(side==='L'?1:-1,-.25,-.2));
        const error=this._humanLocal(rig,'hand_'+suffix).sub(wrist);errors[side]=error.length();palms[side]=palm.add(error);wristTargets[side]=wrist;gloveRotations[side]=quaternion;glove.userData.wristAnchor=anchor.toArray();
      }
      gripL=palms.L;gripR=palms.R;shaftDirection=stickTop.clone().sub(stickBottom).normalize();h.wristTargets=wristTargets;h.nativeHandStudy={...player.nativeHandStudy,errors};
    } else {
      // Grip centers belong to the shaft; hand bones are anatomical wrists.
      // Placing both at the same point makes the cuffs miss the forearms.
      shaftDirection=stickTop.clone().sub(stickBottom).normalize();
      const stickLength=player.referencePose?pose.stick.length:1.55;
      stickTop.copy(stickBottom).addScaledVector(shaftDirection,stickLength);
      topGrip.copy(stickTop).lerp(stickBottom,pose?.stick?.topGripFraction??.04);
      lowGrip.copy(stickTop).lerp(stickBottom,pose?.stick?.lowerGripFraction??.23);
      const leftShot=getGrip(player).shoots==='L',targets=leftShot?{L:lowGrip,R:topGrip}:{L:topGrip,R:lowGrip},wristTargets={},palmTargets={};
      const releasedArm=side=>(pose?.arms?.[side]?.releaseWeight||0)>1e-7;
      // The top palm passes close to the shoulder during a body check.
      // Bound its roll along the shaft to avoid reversing the elbow branch.
      // A new check starts its own grip even after the IR40 rig was active.
      const continuingCheck=player.action==='check'&&h.armFramePoles.get('action:last')==='check'&&
        player.actionTimer<=h.armFramePoles.get('check:lastTimer');
      const drawChoke=player.action==='faceoff'||player.faceoffReady&&player.drawRole==='C';
      const gripMax=drawChoke?.34+Math.max(0,(pose?.stick?.topGripFraction??.04)-.04):pose?.fieldGrip?.38:.34;
      const gripMin=pose?.fieldGrip ? pose.stick.topGripFraction+.402/stickLength : .14;
      const desiredFraction=player.referencePose?(pose?.stick?.lowerGripFraction??.23):Math.max(.28,pose?.stick?.lowerGripFraction??.23),previousFraction=clamp(h.lowerGripFraction??desiredFraction,.14,gripMax);
      const fractionStep=dt>0?Math.min(.06,dt*.8):.06;
      const fractionMax=Math.min(gripMax,previousFraction+fractionStep);
      const fractionMin=Math.min(fractionMax,Math.max(gripMin,previousFraction-fractionStep));
      let lowerFraction=clamp(desiredFraction,fractionMin,fractionMax);
      lowGrip.copy(stickTop).lerp(stickBottom,lowerFraction);
      for(let iteration=0;iteration<6;iteration++){
        const correction=new THREE.Vector3(),reachConstraints=[],regripConstraints=[];let correctionCount=0,regripWeight=0;
        for(const side of ['L','R']){
          const suffix=side.toLowerCase(),released=releasedArm(side),palm=targets[side].clone();
          if(released&&pose.arms[side].palmTarget)palm.fromArray(pose.arms[side].palmTarget);
          else if(released){
            const offset=new THREE.Vector3(...pose.arms[side].palmOffset);
            if(pose.arms[side].offsetSpace==='glove')offset.applyQuaternion(h.gear.gloves[side].quaternion);
            palm.add(offset);
            if(pose.fieldGrip){
              // A released glove follows the shoulder instead of tracing the
              // entire blade sweep. Ease to zero before closing the fingers.
              const arm=pose.arms[side],frame=h.armTorsoFrame;
              const open=frame.origin.clone().addScaledVector(frame.across,side==='L' ? .40 : -.40)
                .addScaledVector(frame.forward,.32).addScaledVector(frame.up,.23);
              palm.lerp(open,.25*arm.releaseWeight**2);
            }
          }
          const calibration=h.anatomicalGloves?.entries[side]?.calibration,depth=calibration?.wristAnchor[2],guideTop=!released&&!!calibration&&side===grip.topHand&&(!player.action||['idle','skate','glide','deke'].includes(player.action)),guideArm=guideTop||(!released&&!!calibration&&(h.armNeutralPose||!!pose?.fieldGrip));
          // The free hand uses its own palm centre. Its native wrist, cuff and
          // fingers retain one frame, without exerting a second shaft constraint.
          const fitted=solveClosedGrip({glove:h.gear.gloves[side],shaftDirection:released&&pose.arms[side].shaftAxis?new THREE.Vector3(...pose.arms[side].shaftAxis):shaftDirection,grip:palm,wristRadius:depth?-depth:.080,wristDepth:depth?-depth:undefined,wristAlong:guideArm?calibration.wristAnchor[1]:h.ikBendPlanes.has('field:lift')?0:undefined,
            previousFrame:h.armFramePoles?.get('glove:'+side),
            maxTwistStep:(continuingCheck&&side===grip.topHand)||h.ikBendPlanes.has('field:dekeArmContinuity')||h.ikBendPlanes.has('field:lift')?Math.max(0,dt)*6:pose?.fieldGrip?Math.max(0,dt)*8:Infinity,
            getElbow:()=>this._humanLocal(rig,`lowerarm_${suffix}`),
            solveWrist:wrist=>{
              const key=`upperarm_${suffix}`;h.armForearmGuides??=new Map();
              if(guideArm)h.armForearmGuides.set(key,{axis:shaftDirection.clone(),palm:palm.clone(),forward:calibration.targetForward.clone(),maxTurn:Math.max(0,dt)*8});
              else h.armForearmGuides.delete(key);
              this._solveHumanLimb(rig,key,`lowerarm_${suffix}`,`hand_${suffix}`,wrist,new THREE.Vector3(...(pose?.arms?.[side]?.pole||[side==='L'?1:-1,-.25,-.2])));
            } });
          h.ikBendPlanes.set('glove:'+side,fitted.frame);
          gloveRotations[side]=fitted.quaternion;
          const wrist=fitted.wrist;wristTargets[side]=wrist;
          const actualWrist=this._humanLocal(rig,`hand_${suffix}`),error=actualWrist.clone().sub(wrist);
          // An unreachable free-hand request may reach its anatomical limit;
          // keep the glove attached to that wrist rather than pulling the stick.
          palmTargets[side]=released?palm.clone().add(error):palm;
          const shoulder=this._humanLocal(rig,`upperarm_${suffix}`),elbow=this._humanLocal(rig,`lowerarm_${suffix}`);
          if(released){
            // Anticipate the closed grip's reachable shaft direction as the
            // palm approaches it. This uses the future shaft anchor, never the
            // free palm's IK error, so the released hand cannot drag the stick.
            const progress=clamp(1-pose.arms[side].releaseWeight/.5,0,1);
            if(progress>0){
              regripWeight=progress*progress*(3-2*progress);
              regripConstraints.push({shoulder,wristOffset:wrist.clone().sub(palm),distance:targets[side].distanceTo(stickBottom),reach:shoulder.distanceTo(elbow)+elbow.distanceTo(actualWrist)-.003});
            }
            continue;
          }
          reachConstraints.push({shoulder,wristOffset:wrist.clone().sub(palm),distance:palm.distanceTo(stickBottom),reach:shoulder.distanceTo(elbow)+elbow.distanceTo(actualWrist)-.003});
          if(side===(leftShot?'L':'R')&&!player.referencePose){
            // The lower hand may slide a little along the shaft when reaching
            // through a turn; the upper hand and blade stay on their anchors.
            lowerFraction=clamp(lowerFraction-error.dot(shaftDirection)/stickLength,fractionMin,fractionMax);
          }
          if(error.length()>.0002){
            correction.add(error);
            correctionCount++;
          }
        }
        if(regripConstraints.length&&iteration<5){
          const planned=projectStickReach({axis:shaftDirection,heel:stickBottom,constraints:[...reachConstraints,...regripConstraints]});
          if(planned.feasible&&planned.axis.dot(shaftDirection)<1-1e-12){
            shaftDirection.lerp(planned.axis,regripWeight).normalize();stickTop.copy(stickBottom).addScaledVector(shaftDirection,stickLength);
            topGrip.copy(stickTop).lerp(stickBottom,pose?.stick?.topGripFraction??.04);lowGrip.copy(stickTop).lerp(stickBottom,lowerFraction);continue;
          }
        }
        if(!correctionCount||iteration===5)break;
        if(!player.referencePose&&(pose?.fieldGrip||h.fieldStickReach||h.ikBendPlanes.has('field:dekeArmContinuity'))){
          const reach=projectStickReach({axis:shaftDirection,heel:stickBottom,constraints:reachConstraints});
          h.stickReach={feasible:reach.feasible,maxReachError:reach.maxReachError,capCount:reach.capCount};
          if(reach.feasible&&reach.axis.dot(shaftDirection)<1-1e-12){
            shaftDirection.copy(reach.axis);stickTop.copy(stickBottom).addScaledVector(shaftDirection,stickLength);
            topGrip.copy(stickTop).lerp(stickBottom,pose?.stick?.topGripFraction??.04);lowGrip.copy(stickTop).lerp(stickBottom,lowerFraction);continue;
          }
        }
        correction.multiplyScalar(1/correctionCount);
        // Translate the rigid stick toward anatomical reach while keeping its
        // contact height. Neither hand slides independently off the shaft.
        // The procedural blade owns the working point; reach corrections rotate
        // the rigid shaft around it rather than moving contact away from the puck.
        if(player.referencePose){stickTop.add(correction);stickBottom.add(correction);}
        else {stickTop.add(correction);shaftDirection.copy(stickTop).sub(stickBottom).normalize();stickTop.copy(stickBottom).addScaledVector(shaftDirection,stickLength);}
        topGrip.copy(stickTop).lerp(stickBottom,pose?.stick?.topGripFraction??.04);lowGrip.copy(stickTop).lerp(stickBottom,lowerFraction);
      }
      gripL=palmTargets.L;gripR=palmTargets.R;
      if(pose?.fieldGrip){
        // Keep the inspection/export data in the same frame as the mesh.
        Object.assign(pose.stick,{top:stickTop.toArray(),bottom:stickBottom.toArray(),blade:stickBottom.toArray(),
          topGrip:topGrip.toArray(),lowerGrip:lowGrip.toArray(),lowerGripFraction:lowerFraction,
          bladeLift:Math.max(0,stickBottom.y-.038)});
      }
      h.lowerGripFraction=lowerFraction;
      h.wristTargets=wristTargets;
    }
    const gripsDone=performance.now();
    h.gripPoints={L:gripL.clone(),R:gripR.clone(),blade:stickBottom.clone()};
    const shaftQuaternion=new THREE.Quaternion().setFromUnitVectors(UP,shaftDirection);
    for(const side of ['L','R']){const suffix=side.toLowerCase(),glove=h.gear.gloves[side];glove.position.copy(side==='L'?gripL:gripR);glove.quaternion.copy(gloveRotations[side]||shaftQuaternion);
      const cuff=glove.getObjectByName('wrist-cuff');
      if(cuff&&glove.visible){
        const forearm=this._humanLocal(rig,`lowerarm_${suffix}`).sub(this._humanLocal(rig,`hand_${suffix}`)).applyQuaternion(glove.quaternion.clone().invert()).normalize();
        updateGloveWristFit(glove,forearm);
      }
      const knee=this._humanLocal(rig,`calf_${suffix}`),foot=this._humanLocal(rig,`foot_${suffix}`),shin=h.gear.shins[side];
      const legDirection=knee.clone().sub(foot).normalize();
      this._fitLowerEquipment(rig,side,bodyPose);
      h.gear.elbows[side].position.copy(this._humanLocal(rig,`lowerarm_${suffix}`));h.gear.shoulders[side].position.copy(this._humanLocal(rig,`upperarm_${suffix}`));
      if(h.goalGear){
        const pad=h.goalGear.pads[side];
        fitGoaliePad(pad,knee,foot,side);
      }
    }
    const lowerDone=performance.now();
    const head=this._humanLocal(rig,'head'),headRotation=rig.group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(h.bones.get('head').getWorldQuaternion(new THREE.Quaternion())).multiply(h.headBind.clone().invert());
    h.gear.helmet.quaternion.copy(headRotation);h.gear.helmet.position.copy(head).add(new THREE.Vector3(...(h.gear.helmet.userData.headOffset||[0,.052,.015])).applyQuaternion(headRotation));
    if(h.goalGear){
      h.goalGear.helmet.quaternion.copy(headRotation);h.goalGear.helmet.position.copy(head).add(new THREE.Vector3(...(h.goalGear.helmet.userData.headOffset||[0,.015,.015])).applyQuaternion(headRotation));
      for(const [part,wrist,rotation]of [[h.goalGear.catcher,grip.catcherHand==='L'?gripL:gripR,goaliePose.catcherRotation],[h.goalGear.blocker,grip.blockerHand==='L'?gripL:gripR,goaliePose.blockerRotation]]){
        part.scale.x=grip.catcherHand==='R'?-Math.abs(part.scale.x):Math.abs(part.scale.x);
        if(part===h.goalGear.blocker)part.quaternion.copy(gloveRotations[grip.blockerHand]);else part.rotation.set(...rotation);
        if(part===h.goalGear.catcher){const suffix=grip.catcherHand.toLowerCase();limitCatcherWrist(part,h.anatomicalGloves?.entries[grip.catcherHand],h.bones.get('lowerarm_'+suffix).getWorldPosition(new THREE.Vector3()),h.bones.get('hand_'+suffix).getWorldPosition(new THREE.Vector3()),h.bones.get('middle_01_'+suffix));}
        part.position.copy(wrist).sub(new THREE.Vector3(...(part.userData.wristAnchor||[0,0,0])).multiply(part.scale).applyQuaternion(part.quaternion));
      }
    }
    this._limb(rig.stick,stickTop,stickBottom,.014);
    if(rig.curvedStick){
      const yaw=bladeYaw(shaftDirection,player),roll=clamp((bladeHeight-.038)*.40,0,.55)*grip.sign;
      rig.blade.position.copy(stickBottom);rig.blade.rotation.set(0,yaw,roll,'YXZ');
      rig.tape.position.copy(stickBottom);rig.tape.quaternion.copy(rig.blade.quaternion);
    }else{
      rig.blade.position.copy(stickBottom).add(new THREE.Vector3(-.28,-.005,.075));rig.blade.rotation.y=-1.30;
      rig.tape.position.copy(stickBottom).add(new THREE.Vector3(-.48,-.005,.13));rig.tape.rotation.y=-1.30;
    }
    if(rig.goalie&&rig.paddle){rig.paddle.position.copy(stickTop).lerp(stickBottom,.72);rig.paddle.quaternion.copy(rig.stick.quaternion);}
    if(player.nativeHandStudy?.stickFrame){
      const frame=player.nativeHandStudy.stickFrame,q=new THREE.Quaternion().fromArray(frame.quaternion),heel=new THREE.Vector3(...frame.heel),length=frame.shaftLength;
      // The authored equipment stays one rigid stick. The blade cannot tilt
      // independently of the shaft merely to manufacture an egg catch.
      rig.stick.position.copy(heel).add(new THREE.Vector3(0,length/2,0).applyQuaternion(q));rig.stick.quaternion.copy(q);rig.stick.scale.set(.014,length,.014);
      for(const part of [rig.blade,rig.tape]){part.position.copy(heel);part.quaternion.copy(q);}
    }
    if(rig.goalieStick){
      rig.goalieStick.scale.x=grip.catcherHand==='R'?-1:1;
      // One rigid authored stick: the board and blade never stretch. The hand
      // may move along the shaft; the blade remains level across its width.
      const palm=h.goalGear.blocker.position.clone(),heel=stickBottom.clone();heel.y=.048;
      const axis=palm.clone().sub(heel).normalize();
      const xAxis=new THREE.Vector3().crossVectors(UP,axis);
      if(xAxis.lengthSq()<1e-6)xAxis.set(1,0,0);else xAxis.normalize();
      if(xAxis.x<0)xAxis.negate();
      const zAxis=new THREE.Vector3().crossVectors(xAxis,axis).normalize();
      rig.goalieStick.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis,axis,zAxis));
      const scale=rig.goalieStick.scale,cache=h.goalieStickSupport;
      if(!cache||cache.source!==rig.goalieStickPoints||cache.scale.some((v,i)=>v!==[scale.x,scale.y,scale.z][i])){
        const points=new Float64Array(rig.goalieStickPoints.length*3);
        for(let i=0;i<rig.goalieStickPoints.length;i++){const p=rig.goalieStickPoints[i];points.set([p.x*scale.x,p.y*scale.y,p.z*scale.z],i*3);}
        h.goalieStickSupport={source:rig.goalieStickPoints,scale:[scale.x,scale.y,scale.z],tree:createRigidSupportTree(points)};
      }
      let gripDistance=palm.distanceTo(heel),minY=rigidSupportMinimumY(h.goalieStickSupport.tree,rig.goalieStick.quaternion);
      if(axis.y>.05)gripDistance=Math.min(gripDistance,(palm.y+minY-.006)/axis.y);
      gripDistance=clamp(gripDistance,.45,1.30);
      rig.goalieStick.position.copy(palm).addScaledVector(axis,-gripDistance);
      rig.goalieStick.userData.currentGripDistance=gripDistance;
    }
    if(h.anatomicalGloves){
      const closeTarget=rig.goalie&&(player.saveCaught||goaliePose.kind==='hold'||goaliePose.kind==='glove'&&!player.saveAnticipating&&goaliePose.activation>.55)?1:0;
      h.catcherClosure=(h.catcherClosure||0)+(closeTarget-(h.catcherClosure||0))*(1-Math.exp(-(closeTarget?18:10)*dt));
      const closure=h.catcherClosure;
      h.currentGrip=grip;
      if(!h.fingerControlBase?.apply)h.fingerControlBase={L:.65,R:.65,apply:parameters=>{
        for(const side of ['L','R']){
          const catcher=rig.goalie&&side===h.currentGrip.catcherHand,amounts={},arm=!rig.goalie?h.pose?.arms?.[side]:null;
          for(const digit of FINGER_DIGITS){const desired=fingerCurl(parameters,side,digit),requested=typeof arm?.curl==='object'?arm.curl[digit]??.65:arm?.curl;amounts[digit]=catcher?desired+(1-desired)*(h.catcherClosure||0):arm?(h.pose?.celebration||h.pose?.handStudy?requested:Math.min(desired,requested)):desired;}
          h.anatomicalGloves.updateFingerPose(side,amounts);
          if(arm?.objectGrasp)h.anatomicalGloves.updateObjectGrasp(side,arm.objectGrasp);
          if(catcher)h.anatomicalGloves.updateCatcher(Math.max(h.catcherClosure||0,clamp(((parameters['grip'+side]??.25)-.25)/.75,0,1)));
        }
      }};
      for(const side of ['L','R']){
        const catcher=rig.goalie&&side===grip.catcherHand,part=rig.goalie?(catcher?h.goalGear.catcher:h.goalGear.blocker):h.gear.gloves[side];
        const arm=!rig.goalie?pose?.arms?.[side]:null,curl=arm?.curl??.65;
        h.fingerControlBase[side]=catcher?.25:curl;
        h.anatomicalGloves.sync(side,part.getWorldQuaternion(new THREE.Quaternion()),{kind:catcher?'catcher':rig.goalie?'blocker':'field',curl:catcher?.25+closure*.75:curl});
        if(player.nativeHandStudy){
          // The manipulation targets are actor-local. Resolve the native palm
          // in that same frame before applying the object's finger pose.
          const entry=h.anatomicalGloves.entries[side],hand=entry.hand;
          hand.parent.updateWorldMatrix(true,false);
          const parentInActor=rig.group.matrixWorld.clone().invert().multiply(hand.parent.matrixWorld),parentQ=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(parentInActor));
          hand.quaternion.copy(parentQ.invert().multiply(part.quaternion).multiply(entry.calibration.restToGloveQ)).normalize();hand.updateWorldMatrix(false,true);
        }
        if(arm?.objectGrasp)h.anatomicalGloves.updateObjectGrasp(side,arm.objectGrasp);
      }
      h.anatomicalGloves.updateCatcher(closure);
    }
    if(player.nativeHandStudy){
      // Once the fingers have closed, the carried object is constrained by the
      // realized native hand frame, rather than an independently drawn prop.
      // Before pickup and throughout release it remains on its sampled support.
      const study=player.nativeHandStudy;
      h.nativeHandStudy={...h.nativeHandStudy,props:{...study.props,cubes:study.props.cubes.map(cube=>{
        if(!cube.heldBy||cube.supported)return {...cube};
        const hand=study.hands[cube.heldBy],frame=hand.objectGrasp.cube,part=h.gear.gloves[cube.heldBy];
        return {...cube,position:new THREE.Vector3(...frame.center).applyQuaternion(part.quaternion).add(part.position).toArray(),quaternion:part.quaternion.clone().multiply(new THREE.Quaternion().fromArray(frame.quaternion)).toArray()};
      })}};
    }else delete h.nativeHandStudy;
    if(!rig.goalie)for(const part of [rig.stick,rig.blade,rig.tape])if(part)part.visible=!player.nativeHandStudy?.hideStick;
    // Existing clips retain their authored skin deformation. The new hand
    // study exercises the added correction bones without retargeting the match.
    updateNativeRigExtension(h,{enabled:!!player.nativeHandStudy});
    // Cloth reads only anatomical meshes. Rigid attachments receive their
    // final world matrices once in the renderer, rather than on every fit.
    rig.group.updateWorldMatrix(true,false);h.root.updateMatrixWorld(true);
    const clothStart=performance.now();
    if(shouldUpdateGarment(rig,player,dt,{enabled:this.gameplayOptimizations&&(this.fast120||this.quality==='low')}))correctJerseyClearance(rig,{matricesCurrent:true});
    h.clothCpuMs=performance.now()-clothStart;
    const clothDone=performance.now();
    if(rig.goalie&&!this.gameplayOptimizations)updateGoalieUniform(rig);h.savedCustomization?.after(dt);
    h.anatomicalGloves?.setBareHands?.(!!player.nativeHandStudy?.bareHands);
    h.animationStages={legsMs:legsDone-poseStart,gripsMs:gripsDone-legsDone,lowerFitMs:lowerDone-gripsDone,accessoriesMs:clothStart-lowerDone,protectionMs:performance.now()-clothDone};
  }

  _skater(player) {
    const group=new THREE.Group();group.scale.set(.85,1,.90);this.scene.add(group);
    const rus=player.team==='RUS',goalie=!!player.goalie||player.position==='G';
    const jersey=rus?this.materials.rus:this.materials.can, pants=rus?this.materials.rus:this.materials.black;
    const helmet=rus?this.materials.red:this.materials.white, accent=rus?this.materials.gold:this.materials.red;
    const rig={group,goalie,player,phase:(Number(player.number)||7)*.53,save:0,legs:[],arms:[]};
    const bodyMat=new THREE.MeshStandardMaterial({map:jerseyBodyTexture(player),roughness:.86,color:0xffffff});
    const torso=this._mesh(this.geo.torso,bodyMat,group,0,1.24,.08,.9,1,1);torso.rotation.x=.19;torso.castShadow=true;rig.torso=torso;
    const belt=this._mesh(this.geo.roundedBox,pants,group,0,.87,-.04,.63,.28,.42);belt.castShadow=true;
    const headStart=group.children.length;
    const head=this._mesh(this.geo.sphere,this.materials.skin,group,0,1.78,.22,.195,.235,.19);head.castShadow=true;
    this._mesh(this.geo.roundedBox,this.materials.skin,group,0,1.65,.255,.27,.16,.18);
    this._mesh(this.geo.cylinder,this.materials.skin,group,0,1.56,.15,.108,.18,.105);
    const collar=this._mesh(new THREE.TorusGeometry(.137,.023,8,24),rus?jersey:this.materials.black,group,0,1.59,.15);collar.rotation.x=Math.PI/2;
    const helmetShell=this._mesh(new THREE.SphereGeometry(1,28,18,0,TAU,0,Math.PI*.55),helmet,group,0,1.87,.17,.244,.255,.263);helmetShell.castShadow=true;
    this._mesh(this.geo.roundedBox,helmet,group,0,1.90,.387,.40,.042,.074);
    const visorGeo=new THREE.SphereGeometry(1,24,10,Math.PI*.22,Math.PI*.56,Math.PI*.37,Math.PI*.25);
    this._mesh(visorGeo,this.materials.visor,group,0,1.84,.175,.258,.26,.282);
    for(const x of [-.092,0,.092])this._mesh(this.geo.roundedBox,this.materials.black,group,x,2.106,.17,.026,.014,.105);
    for(const side of [-1,1]){
      this._mesh(this.geo.roundedBox,helmet,group,side*.232,1.785,.18,.043,.17,.13);
      this._mesh(this.geo.roundedBox,this.materials.black,group,side*.217,1.66,.22,.021,.22,.022);
    }
    this._portraitFace(player,group);
    const helmetNumber=canvasTexture(128,96,(ctx)=>{ctx.fillStyle=rus?'#fff4dd':'#172132';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 76px Arial';ctx.fillText(String(player.number),64,48);});
    this._mesh(new THREE.PlaneGeometry(.135,.087),new THREE.MeshStandardMaterial({map:helmetNumber,transparent:true,depthWrite:false}),group,0,1.948,.421);
    if(goalie){
      const mask=this._mesh(this.geo.sphere,this.materials.white,group,0,1.76,.27,.238,.255,.17);mask.castShadow=true;
      const cagePositions=[];
      for(let i=0;i<5;i++){let x=(i-2)*.075;cagePositions.push(x,1.59,.453,x,1.91,.453);}
      for(let i=0;i<5;i++){let y=1.62+i*.06;cagePositions.push(-.18,y,.455,.18,y,.455);}
      const cageGeo=new THREE.BufferGeometry();cageGeo.setAttribute('position',new THREE.Float32BufferAttribute(cagePositions,3));group.add(new THREE.LineSegments(cageGeo,new THREE.LineBasicMaterial({color:0x576a7a})));
    }
    const headRoot=new THREE.Group();headRoot.position.set(0,1.65,.15);headRoot.scale.set(.58,.50,.58);
    for(const part of group.children.slice(headStart)){group.remove(part);part.position.sub(new THREE.Vector3(0,1.58,.15));headRoot.add(part);}
    this._batchStatic(headRoot);group.add(headRoot);rig.headRoot=headRoot;
    for(const side of [-1,1]){
      const shoulder=this._mesh(this.geo.sphere,jersey,group,side*.25,1.455,.125,.145,.135,.17);shoulder.castShadow=true;
      const upper=this._mesh(this.geo.cylinder,jersey,group);upper.castShadow=true;
      const lower=this._mesh(this.geo.cylinder,jersey,group);lower.castShadow=true;
      const stripe=this._mesh(this.geo.cylinder,rus?jersey:this.materials.red,group);stripe.scale.set(.098,.038,.098);
      const elbow=this._mesh(this.geo.sphere,jersey,group);elbow.scale.set(.112,.112,.112);elbow.castShadow=true;
      const glove=new THREE.Group();group.add(glove);
      const gloveMat=rus?this.materials.red:this.materials.black;
      this._mesh(this.geo.roundedBox,gloveMat,glove,0,0,0,goalie?.32:.205,goalie?.32:.19,goalie?.23:.23).castShadow=true;
      for(let j=0;j<3;j++)this._mesh(this.geo.roundedBox,goalie&&!rus?this.materials.white:gloveMat,glove,(j-1)*.057,.072,.055,.047,.075,.15);
      this._mesh(this.geo.sphere,gloveMat,glove,-side*.11,-.025,.055,.061,.073,.09);
      this._mesh(this.geo.roundedBox,rus?gloveMat:this.materials.white,glove,0,.071,-.054,.17,.022,.054);
      this._batchStatic(glove);
      rig.arms.push({side,upper,lower,stripe,glove,elbow});
      const thigh=this._mesh(this.geo.roundedBox,pants,group);thigh.userData.widthScale=2;thigh.castShadow=true;
      const shin=this._mesh(this.geo.cylinder,jersey,group);shin.castShadow=true;
      const knee=this._mesh(this.geo.sphere,jersey,group);knee.scale.set(.144,.145,.153);knee.castShadow=true;
      const stripeSock=this._mesh(this.geo.cylinder,rus?jersey:this.materials.red,group);stripeSock.scale.set(.131,.07,.131);
      const sockWhite=this._mesh(this.geo.cylinder,rus?jersey:this.materials.white,group);sockWhite.scale.set(.132,.035,.132);
      const skate=new THREE.Group();group.add(skate);
      this._mesh(this.geo.roundedBox,this.materials.black,skate,0,.005,.06,.212,.16,.405).castShadow=true;
      this._mesh(this.geo.roundedBox,this.materials.black,skate,0,.10,-.065,.185,.255,.20).castShadow=true;
      this._mesh(this.geo.roundedBox,this.materials.chrome,skate,0,.11,.041,.115,.18,.035);
      for(let j=0;j<4;j++)this._mesh(this.geo.roundedBox,this.materials.white,skate,0,.17-j*.036,.068,.117,.012,.015);
      this._mesh(this.geo.roundedBox,this.materials.white,skate,0,-.085,.035,.075,.078,.34);
      const blade=this._mesh(this.geo.box,this.materials.chrome,group);blade.scale.set(.025,.038,.45);
      this._batchStatic(skate);
      const leg={side,thigh,shin,knee,stripeSock,sockWhite,skate,blade};
      if(goalie){leg.pad=this._mesh(this.geo.roundedBox,rus?jersey:this.materials.white,group);leg.pad.scale.set(.38,.69,.20);leg.pad.castShadow=true;leg.padStripe=this._mesh(this.geo.roundedBox,rus?this.materials.red:this.materials.black,group);leg.padStripe.scale.set(.075,.62,.025);}
      rig.legs.push(leg);
    }
    rig.stick=this._mesh(this.geo.cylinder,this.materials.stick,group);rig.stick.castShadow=true;
    rig.blade=this._mesh(this.geo.roundedBox,this.materials.stick,group);rig.blade.scale.set(.046,.095,.64);rig.blade.castShadow=true;
    rig.tape=this._mesh(this.geo.roundedBox,this.materials.white,group);rig.tape.scale.set(.049,.098,.19);
    if(goalie){rig.paddle=this._mesh(this.geo.box,this.materials.white,group);rig.paddle.scale.set(.15,.7,.06);}
    const shadow=this._mesh(new THREE.CircleGeometry(.55,20),new THREE.MeshBasicMaterial({color:0x0a2434,transparent:true,opacity:.13,depthWrite:false}),group,0,.014,0);shadow.rotation.x=-Math.PI/2;shadow.scale.set(1,1.4,1);
    const dynamic=new Set([rig.stick,rig.blade,rig.tape,rig.paddle,...rig.legs.flatMap(l=>Object.values(l)),...rig.arms.flatMap(a=>Object.values(a))]);
    this._batchStatic(group,dynamic);
    this.skaterMeshes.set(player.id,rig);if(this.humanTemplate)this._attachHuman(rig,player);return rig;
  }

  _batchStatic(parent,exclude=new Set()) {
    const buckets=new Map();
    for(const mesh of [...parent.children])if(mesh.isMesh&&!exclude.has(mesh)&&mesh.geometry.attributes.normal&&mesh.geometry.attributes.uv){const list=buckets.get(mesh.material)||[];list.push(mesh);buckets.set(mesh.material,list);}
    for(const [material,list]of buckets){
      if(list.length<2)continue;
      const position=[],normal=[],uv=[];
      for(const mesh of list){mesh.updateMatrix();let g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();g.applyMatrix4(mesh.matrix);position.push(...g.attributes.position.array);normal.push(...g.attributes.normal.array);uv.push(...g.attributes.uv.array);g.dispose();parent.remove(mesh);}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      const merged=new THREE.Mesh(g,material);merged.castShadow=list.some(m=>m.castShadow);merged.receiveShadow=list.some(m=>m.receiveShadow);parent.add(merged);
    }
  }

  _portraitFace(player,parent) {
    const portrait=this.teams[player.team]?.players.find(p=>p.id===player.id)?.portrait;
    const texture=canvasTexture(256,320,(ctx,w,h)=>{ctx.fillStyle='#d4a382';ctx.fillRect(0,0,w,h);});
    const material=new THREE.MeshStandardMaterial({map:texture,roughness:.82,transparent:true,alphaTest:.03});
    const face=this._mesh(faceGeometry(),material,parent);face.castShadow=false;
    if(portrait){const photo=new Image();photo.onload=()=>{
      const c=texture.image,ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);
      ctx.drawImage(photo,photo.width*.33,photo.height*.30,photo.width*.31,photo.height*.38,0,0,c.width,c.height);
      ctx.globalCompositeOperation='destination-in';ctx.beginPath();ctx.ellipse(c.width/2,c.height*.49,c.width*.495,c.height*.495,0,0,TAU);ctx.fill();ctx.globalCompositeOperation='source-over';texture.needsUpdate=true;
    };photo.src=portrait;}
  }

  _limb(mesh,a,b,radius) {
    mesh.position.copy(a).add(b).multiplyScalar(.5);
    this.tempV.copy(b).sub(a);const w=mesh.userData.widthScale||1;mesh.scale.set(radius*w,this.tempV.length(),radius*w);mesh.quaternion.setFromUnitVectors(UP,this.tempV.normalize());
  }

  _animateSkater(rig,player,dt) {
    const speed=Math.hypot(player.vx||0,player.vz||0),move=clamp(speed/6,0,1),goalie=rig.goalie;
    const stanceOnly=!goalie&&player.locomotion?.clipStatus==='blocked-no-verified-skating-clips';
    rig.save+=((goalie&&player.action==='save'?1:0)-rig.save)*Math.min(1,dt*12);
    rig.group.scale.y=1-rig.save*.18;
    if(!stanceOnly)rig.phase+=dt*(3.5+speed*1.65);
    const cycle=stanceOnly?0:Math.sin(rig.phase),bob=stanceOnly?0:move*.035*Math.cos(rig.phase*2);
    rig.group.position.set(player.x,.015+bob,player.z);
    const desired=Math.PI/2-(Number.isFinite(player.heading)?player.heading:player.team==='RUS'?0:Math.PI);
    let delta=desired-rig.group.rotation.y;delta=Math.atan2(Math.sin(delta),Math.cos(delta));rig.group.rotation.y+=delta*Math.min(1,dt*13);
    const stunned=(player.stun||0)>0;
    rig.group.rotation.z=rig.human?0:stunned?.24*Math.sin(this.time*15):0;
    if(rig.human){rig.group.rotation.y=desired;rig.group.scale.set(1,1,1);rig.group.position.y=.015;this._animateHuman(rig,player,move,dt);return;}
    const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    for(const leg of rig.legs) {
      const stride=goalie||stanceOnly?0:Math.sin(rig.phase+(leg.side===1?0:Math.PI))*move;
      const spread=goalie?.32+rig.save*.20:.19;
      a.set(leg.side*.21,.88,-.015);
      b.set(leg.side*(spread+.04*Math.abs(stride)),.49,.21+stride*.15);
      c.set(leg.side*(spread+.12*Math.max(0,stride)),.15,-.10-stride*.33);
      this._limb(leg.thigh,a,b,goalie?.20:.174);this._limb(leg.shin,b,c,.128);leg.knee.position.copy(b);
      leg.stripeSock.position.copy(b).lerp(c,.48);leg.stripeSock.quaternion.copy(leg.shin.quaternion);
      leg.sockWhite.position.copy(b).lerp(c,.63);leg.sockWhite.quaternion.copy(leg.shin.quaternion);
      leg.skate.position.copy(c);leg.skate.position.y=.13;leg.skate.rotation.y=leg.side*.05+stride*.11;
      leg.blade.position.copy(c);leg.blade.position.y=.045;leg.blade.rotation.y=leg.skate.rotation.y;
      if(leg.pad){leg.pad.position.set(c.x,.49-rig.save*.06,c.z+.18);leg.pad.rotation.set(-.08,0,-leg.side*rig.save*.48);leg.padStripe.position.copy(leg.pad.position);leg.padStripe.position.z+=.11;leg.padStripe.rotation.copy(leg.pad.rotation);}
    }
    const shooting=player.action==='shoot'||player.action==='shooting';
    const checking=player.action==='check'||player.action==='checking';
    for(const arm of rig.arms) {
      a.set(arm.side*.27,1.445,.13);
      b.set(arm.side*.36,1.13,.28+cycle*.035*move);
      c.set(arm.side===1?.36:-.04,shooting?1.18:1.02,shooting?.66:.57);
      if(goalie){b.x=arm.side*(.56+rig.save*.1);c.set(arm.side*(.65+rig.save*.13),(arm.side>0?.91:1.05)-rig.save*.1,.37);}
      if(checking){c.x=arm.side*.50;c.y=1.35;c.z=.65;}
      this._limb(arm.upper,a,b,.112);this._limb(arm.lower,b,c,.094);arm.elbow.position.copy(b);
      arm.glove.position.copy(c);arm.glove.rotation.x=.25;
      arm.stripe.position.copy(b).lerp(c,.55);arm.stripe.quaternion.copy(arm.lower.quaternion);
    }
    a.set(goalie?.59:.36,shooting?1.21:1.04,shooting?.66:.57);
    b.set(goalie?.42:.58,.07,shooting?.22+(1-clamp((player.actionTimer||0)/.42,0,1))*.9:.66);
    this._limb(rig.stick,a,b,.0185);
    rig.blade.position.set(b.x-.28,.075,b.z+.075);rig.blade.rotation.y=-1.30;
    rig.tape.position.set(b.x-.48,.075,b.z+.13);rig.tape.rotation.y=-1.30;
    if(rig.paddle){rig.paddle.position.copy(a).lerp(b,.72);rig.paddle.quaternion.copy(rig.stick.quaternion);}
  }

  // Deterministic 60 Hz simulation used by the GLB/Blender animation bake.
  // Sampling backward resets and replays the same clip; no wall clock is read.
  samplePlayerClip(player,time,{reset=false,isolated=true,sampler=this.sampleMotionSequence,clipKey="legacy",duration=10}={}) {
    if(this.modelStatus!=='ready'||!this.sampleMotionSequence)throw new Error('Human and motion assets are still loading');
    const rig=this.skaterMeshes.get(player.id)||this._skater(player),h=rig.human;
    const clipDuration=Number.isFinite(duration)&&duration>0?duration:10;
    time=clamp(Number(time)||0,0,clipDuration);
    const liveMotion=h.motion,liveBendPlanes=h.ikBendPlanes,liveGoalieMotion=h.goalieMotion,livePuck=this.currentPuck,liveCatcherClosure=h.catcherClosure,liveLowerGripFraction=h.lowerGripFraction;
    if(reset||!h.clip||h.clip.key!==clipKey||time<h.clip.time-1e-7){
      const initial=sampler(0,player);
      h.clip={key:clipKey,time:0,motion:createHockeyMotion(),goalieMotion:createGoalieMotion(),ikBendPlanes:new Map(),phase:0,heading:Math.PI/2-initial.heading,lastPlayer:initial,puckOffset:[0,0],catcherClosure:0};
      h.clip.motion.reset(initial);
    }
    h.motion=h.clip.motion;h.goalieMotion=h.clip.goalieMotion;h.ikBendPlanes=h.clip.ikBendPlanes;h.catcherClosure=h.clip.catcherClosure||0;h.lowerGripFraction=h.clip.lowerGripFraction;h.lastStatic=false;rig.phase=h.clip.phase;rig.save=0;rig.group.rotation.set(0,h.clip.heading,0);
    this.currentPuck=h.clip.lastPlayer.puck;this._animateSkater(rig,h.clip.lastPlayer,0);
    while(h.clip.time<time-1e-8){
      const next=Math.min(time,h.clip.time+1/60),dt=next-h.clip.time,sample=sampler(next,player);
      this.currentPuck=sample.puck;this._animateSkater(rig,sample,dt);h.clip.time=next;h.clip.lastPlayer=sample;
      this._updateClipSample(rig,sample,next);
    }
    this._updateClipSample(rig,h.clip.lastPlayer,time);
    h.clip.phase=rig.phase;h.clip.heading=rig.group.rotation.y;h.clip.catcherClosure=h.catcherClosure;h.clip.lowerGripFraction=h.lowerGripFraction;h.lowerGripFraction=liveLowerGripFraction;h.catcherClosure=liveCatcherClosure;h.motion=liveMotion;h.goalieMotion=liveGoalieMotion;h.ikBendPlanes=liveBendPlanes;this.currentPuck=livePuck;
    rig.group.visible=true;
    if(isolated){for(const other of this.skaterMeshes.values())if(other!==rig)other.group.visible=false;this.selection.visible=this.controlLabel.visible=false;}
    this.scene.updateMatrixWorld(true);return rig;
  }

  _updateClipSample(rig,player,time) {
    const h=rig.human,puck={...player.puck};
    if(player.nativeHandStudy&&h.nativeHandStudy)player={...player,nativeHandStudy:h.nativeHandStudy};
    if(puck.held){
      const contact=rig.group.localToWorld(rig.blade.position.clone().add(new THREE.Vector3(0,0,.06)));
      h.clip.puckOffset=[contact.x-puck.x,contact.z-puck.z];puck.x=contact.x;puck.z=contact.z;
      puck.y=.026+Math.max(0,h.gripPoints.blade.y-.038);
    }else{puck.x+=h.clip.puckOffset[0];puck.z+=h.clip.puckOffset[1];}
    rig.clipSample={player,puck,pose:h.pose||h.goaliePose,time};
  }

  render(state,dt=1/60,options={}) {
    const renderStart=performance.now();
    if(this.gameplayOptimizations&&!this.arenaBatched){
      batchStaticChildren(this.arena);
      // Only opaque static tubes. The deforming net is a LineSegments sibling.
      for(const frame of this.goalFrames||[])batchStaticChildren(frame);
      this.arenaBatched=true;
    }
    dt=Math.min(.08,Math.max(0,dt));this.time+=dt;
    const live=state&&Array.isArray(state.players);
    if(this.arenaScreens)this.arenaScreens.visible=!live;
    if(this.ribbon59)arenaRibbon59(this.ribbon59,state);
    this.currentPuck=state?.puck||null;
    for(const g of this.goalMeshes||[]){
      const hit=this.currentPuck?.netPulse;
      if(hit&&Math.sign(hit.x)===g.outward&&hit.seq!==g.seq){g.hit=hit;g.age=0;g.seq=hit.seq;}
      if(g.age>.64)continue;
      g.age+=dt;
      const a=g.attr.array,v=g.hit,amp=Math.min(.21,.006*v.speed)*Math.sin(31*g.age)*Math.exp(-7*g.age);
      for(let j=0;j<a.length;j+=3){
        const x=g.base[j],y=g.base[j+1],z=g.base[j+2],dist=(x+26*g.outward-v.x)**2+(y-v.y)**2+(z-v.z)**2;
        const w=g.age>.64?0:amp*Math.exp(-dist*5)*Math.min(1,Math.abs(x)*4,y*5);
        a[j]=x+w*g.outward;a[j+2]=z+w*z*.55;
      }
      g.attr.needsUpdate=true;
    }
    const replaying=!!options.camera;
    for(const [team,door] of Object.entries(this.benchDoors||{})){
      const d=state?.delayedPenalty;
      const open=state?.warmup?.gate??(d&&d.team!==team?d.gate:0);
      door.rotation.y=1.48*open;
    }
    if(replaying){if(options.camera.cut||!this.wasReplay)this.replayAtmosphereState={};Object.assign(this.replayAtmosphereState,state);}
    this.atmosphere?.update(replaying?this.replayAtmosphereState:state,dt);
    const atmosphereDone=performance.now();
    const practice=state?.shootout,shootoutCut=!!practice&&(practice!==this.lastShootoutState||practice.poseRevision!==this.lastShootoutRevision);
    this.targetPracticeGroup.visible=!!practice?.targetPractice;
    if(practice?.targetPractice){const dir=state.attack[state.playerTeam]||1;this.targetPracticeGroup.position.x=dir*(RINK.goalLineX+RINK.puckRadius);this.targetAimReticle.position.set(-dir*.03,practice.aimY??.60,practice.aimZ??0);for(let i=0;i<this.targetPracticeMeshes.length;i++){const {mesh,rings}=this.targetPracticeMeshes[i],hit=practice.targetsHit.includes(i);mesh.material.color.setHex(hit?0x418c5d:i===practice.selectedTarget?0xffd35c:0xe8eef4);mesh.material.opacity=hit?.65:1;for(const ring of rings)ring.material.color.setHex(hit?0x245a36:0xb72b2b);}}
    const trail=practice?.targetPractice?practice.trajectory:null;this.targetTrail.visible=!!trail&&trail.length>1;
    if(trail&&(trail!==this.targetTrailSource||trail.length!==this.targetTrailLength)){this.targetTrail.geometry.setFromPoints(trail.map(p=>new THREE.Vector3(p.x,p.y+.02,p.z)));this.targetTrailSource=trail;this.targetTrailLength=trail.length;}
    this.lastShootoutState=practice;this.lastShootoutRevision=practice?.poseRevision;
    const resetPose=options.camera?.cut||this.wasReplay&&!replaying||shootoutCut;
    this.wasReplay=replaying;
    this.attackDirection=state?.attack?.[state?.playerTeam||'RUS']||1;
    this.viewTeam=state?.playerTeam||'RUS';
    let players=live?state.players:[];
    if(live&&!replaying&&state.phase!=='playing'&&state.penaltyTransit?.length){
      const moving=state.penaltyTransit.map(t=>t.skater).filter(Boolean);
      players=[...players,...moving];
    }
    if(!live&&this.teams) {
      players=[];
      for(const [team,x] of [['RUS',-1],['CAN',1]]) {
        const roster=this.teams[team]?.players||[];
        const exhibition=[...roster.filter(p=>p.position!=='G').slice(0,5),...roster.filter(p=>p.position==='G').slice(0,1)];
        exhibition.forEach((p,i)=>players.push({...p,team,goalie:p.position==='G',x:p.position==='G'?x*24:x*(i<3?4+i*.8:13),z:p.position==='G'?0:[-5,0,5,-5,5][i],vx:0,vz:0,heading:x<0?0:Math.PI}));
      }
    }
    const drawShot=live&&!replaying&&!state.warmup?drawView(state,this.mode,this.camera.aspect):null;
    begin40(this);
    const activeIds=new Set(),animatedHumans=[],animationStart=performance.now(),benchHidden=this.atmosphere?.playerBenches?.hiddenActiveIds;let patchBudget=1;
    for(const player of shiftDrawList75(players,state,this)){activeIds.add(player.id);const rig=this.skaterMeshes.get(player.id)||this._skater(player);rig.group.visible=!benchHidden?.has(player.id);
      if(live&&draw40(this,rig,player,state)){
        // Scene.updateMatrixWorld also visits invisible descendants.
        // Keep the alternate skeleton cached but outside this frame's tree.
        if(this.gameplayOptimizations&&rig.group.parent===this.scene)rig.group.removeFromParent();
        continue;
      }
      if(rig.group.parent!==this.scene)this.scene.add(rig.group);
      if(resetPose){rig.human?.motion?.reset(player);rig.human?.goalieMotion?.reset();rig.human?.ikBendPlanes?.clear();rig.group.rotation.y=Math.PI/2-(player.heading||0);rig.phase=0;}
      // A crouched center's bent thighs extend far in front of the waistband.
      // Keep the actual shorts surface through the sweep, even in a wide shot.
      const drawing=!player.goalie&&(player.faceoffReady||player.action==='faceoff'||drawShot);
      const braking=Math.max(player.skateBrake||0,player.brake33||0,player.edge34?.decel||0);
      rig.brakeTail=braking>.035?.46:Math.max(0,(rig.brakeTail||0)-dt);
      rig.gameplayDetail=!drawing&&!rig.brakeTail&&this.gameplayOptimizations&&this.camera.position.distanceTo(rig.group.position)>8?'far':'full';
      this._animateSkater(rig,player,dt);if(rig.human)animatedHumans.push(rig.human);if(this.freeEquipment?.updateLOD){const distance=this.camera.position.distanceTo(rig.group.position),performanceMode=this.gameplayOptimizations&&(this.fast120||this.quality==='low');this.freeEquipment.updateLOD(rig.group,distance,{performanceMode});updateGameHelmetDetail(rig.human?.gear.helmet,distance,{enabled:performanceMode});}
      if(live&&rig.human&&rig.group.visible&&syncMatchSewnPatches(rig,player,{near:this.camera.position.distanceTo(rig.group.position)<12,budget:patchBudget,subdivisions:this.quality==='low'?1:2}))patchBudget--;
    }
    if(this.gameplayOptimizations&&this.irActors)for(const a of this.irActors.values()){
      if(a&&!a.mesh.visible&&a.mesh.parent===this.scene)a.mesh.removeFromParent();
    }
    if(players.some(p=>p.motion33))this.spray33??=spray33(this.scene);
    this.spray33?.(dt,players,this.irActors,live&&!replaying&&this.quality!=='low');
    if(this.iceTracks.enabled&&live&&!replaying&&dt>0&&!state.paused){
      this.iceTrackSampleTime+=dt;if(this.iceTrackSampleTime>=(this.quality==='high'?.10:.20)){
        this.iceTrackSampleTime=0;
        for(const player of players){
          const actor=player.motion33&&this.irActors?.get(player.ir40);
          if(actor?.mesh.visible&&!player.goalie){
            for(const j of [15,16]){
              const pt=runner33(actor,j);
              this.iceTracks.sample(player.id+':'+j,pt.x,pt.z,{speed:player.irSpeed,brake:player.brake33||0,contact:pt.y<.026});
            }
            continue;
          }
          const rig=this.skaterMeshes.get(player.id),h=rig?.human;if(!h||rig.goalie||!rig.group.visible)continue;
          for(const side of ['L','R']){const foot=h.pose?.feet?.[side],skate=h.gear.skates[side];if(!foot||!skate)continue;
            skate.getWorldPosition(this.iceTrackPoint);this.iceTracks.sample(`${player.id}:${side}`,this.iceTrackPoint.x,this.iceTrackPoint.z,{contact:foot.contact!==false,speed:Math.hypot(player.vx||0,player.vz||0),brake:player.skateBrake||0});}
        }
      }
    }else this.iceTracks.reset();
    this.iceTracks.advance(options.iceRefreshDt||dt,{paused:!!options.iceRefreshDt});
    if(this.iceShader)this.iceShader.uniforms.iceTracksStrength.value=this.iceTracks.enabled?1:0;
    this.animationCpuMs=performance.now()-animationStart;this.clothCpuMs=animatedHumans.reduce((sum,h)=>sum+(h.clothCpuMs||0),0);
    for(const [id,rig]of this.skaterMeshes)if(!activeIds.has(id)){rig.group.visible=false;if(this.gameplayOptimizations)rig.group.removeFromParent();}
    this.puckGroup.visible=this.puckShadow.visible=this.puckMarker.visible=!state?.warmup;
    // The line camera uses physics coordinates even during a stick carry.
    // The ordinary broadcast marker can obscure the last centimetres.
    const puck=live?(options.camera?.line?state.puck:puckView33(state.puck,players,this.irActors)):{x:0,z:0,y:0,vx:0,vz:0};
    if(options.camera?.net)this.puckMarker.visible=false;
    const px=puck?.x||0,pz=puck?.z||0,py=Math.max(0,puck?.y||0);
    this.puckGroup.position.set(px,py,pz);this.puckShadow.position.set(px,.012,pz);this.puckShadow.scale.setScalar((this.r34?.52:1)*(1+py*.3));
    this.puckMarker.position.set(px,.025,pz);this.puckMarker.material.opacity=drawShot?.19+.46*drawShot.out:live?.87:.28;
    this.puckMarker.scale.setScalar(drawShot?.49+.51*drawShot.out:(this.r34&&options.camera?.position?.[1]<7?.57:1)*(py>.2?1.2:1));
    if(resetPose)this.puckHistory=[];
    this.puckHistory.unshift(new THREE.Vector3(px,py+.07,pz));if(this.puckHistory.length>8)this.puckHistory.pop();
    while(this.puckHistory.length<8)this.puckHistory.push(this.puckHistory.at(-1).clone());
    const fast=Math.hypot(puck?.vx||0,puck?.vz||0)>11;
    this.puckTrail.visible=fast&&live&&!options.camera?.line;if(fast)this.puckTrail.geometry.setFromPoints(this.puckHistory);
    const controlled=live?players.find(p=>p.id===state.controlledId):null;
    this.selection.visible=!!controlled;this.controlLabel.visible=false;
    if(controlled){
      this.selection.position.set(controlled.x,0,controlled.z);this.selection.rotation.y=(this.attackDirection||1)*Math.PI/2;
    }
    const practiceCamera=practice&&this.mode.startsWith('shootout-')?shootoutCamera(state,this.mode,this.camera.aspect):null;
    const transit=state?.phase==='penaltyStop'&&state.penaltyTransit?.[0];
    const pending=state?.phase==='playing'&&state.delayedPenalty;
    const change=pending&&(pending.leavingId||pending.seatedFor<.85)
      ?players.find(p=>p.id===(pending.leavingId||pending.extraId)):null;
    const off=transit&&players.find(p=>p.id===transit.playerId);
    if(off&&!replaying&&this.mode!=='bench'){
      const d=Math.max(1,1.35/this.camera.aspect);
      this.cameraDesired.set(off.x*.94+2.3,4.2*d,off.z+7*d);
      this.camera.position.lerp(this.cameraDesired,1-Math.exp(-dt*3.2));
      this.cameraTarget.lerp(this.tempV.set(off.x,.88,off.z),1-Math.exp(-dt*5));
    }
    const entryCamera=arenaShow59(this,state,!options.camera&&!practiceCamera);
    const activeCamera=options.camera||practiceCamera||entryCamera||freezeCamera59(state,this.mode,this.camera.aspect)||(state?.warmup?lapCamera(state.warmup,this.camera.aspect):null);
    const rinkView=live && this.mode==='broadcast' && !practiceCamera && !options.camera;
    const fov=rinkView?42:(activeCamera?.fov||42);if(this.camera.fov!==fov){this.camera.fov=fov;this.camera.updateProjectionMatrix();}
    this.iceTracking=live&&this.mode==='ice73'&&!activeCamera&&!off&&!change&&(!drawShot||drawShot.out>.78);
    if(this.mode!=='ice73'||activeCamera||off||change)this.iceZoom=0;
    // Keep the rink-space puck ring in tracking view too.
    if(rinkView){
      this._rinkView(px,pz,dt,puck);
    }else if(activeCamera){
      if(practiceCamera&&!options.camera&&!shootoutCut){this.camera.position.lerp(new THREE.Vector3(...activeCamera.position),1-Math.exp(-dt*5));this.cameraTarget.lerp(new THREE.Vector3(...activeCamera.target),1-Math.exp(-dt*5));}
      else{this.camera.position.set(...activeCamera.position);this.cameraTarget.set(...activeCamera.target);}
      this.camera.up.set(0,1,0);this.camera.lookAt(this.cameraTarget);
    }else if(off&&this.mode!=='bench'){this.camera.up.set(0,1,0);this.camera.lookAt(this.cameraTarget);}
    else if(change&&['ice73','nhl','broadcast','close','top'].includes(this.mode)){
      // Preserve the user's view axis. Expand only during the trip to the bench.
      const hx=(px+change.x)*.5,hz=(pz+change.z)*.5;
      const spanX=Math.abs(px-change.x),spanZ=Math.abs(pz-change.z);
      const axis=this.mode==='nhl'||this.mode==='ice73',top=this.mode==='top',d=Math.max(1,1.66/this.camera.aspect);
      const zoom=Math.max(1,axis?(spanX+9)/28:(spanX+10)/34,(spanZ+8)/23)*d;
      this.cameraDesired.set(hx-(axis?this.attackDirection*25*zoom:0), (top?42:25)*zoom,hz+(axis?0:(top?9:24)*zoom));
      this.camera.position.lerp(this.cameraDesired,1-Math.exp(-dt*3.4));
      this.cameraTarget.lerp(this.tempV.set(hx,.62,hz),1-Math.exp(-dt*4.1));
      this.camera.up.set(0,1,0);this.camera.lookAt(this.cameraTarget);
    }
    else if(live&&this.mode==='ice73')followIce(this,puck,state.cpuMatch?null:controlled,dt,drawShot,resetPose);
    else this._camera(this.mode==='showcase'&&controlled?controlled.x:px,this.mode==='showcase'&&controlled?controlled.z:pz,live,dt,drawShot,puck);
    // Choose hair detail against the final camera and the animated head, not
    // the player's feet. A face close-up must not show distant clump cards.
    for(const player of players){const rig=this.skaterMeshes.get(player.id),head=rig?.human?.bones?.get('head');if(!head||!rig.group.visible)continue;head.getWorldPosition(this.tempV);setPlayerGroomDetail(rig,this.camera.position.distanceTo(this.tempV),{quality:this.quality});}
    // The shot camera may have cut from high ice to a single wrist
    // after draw40. Use the final camera for the first frame of a cut.
    for(const p of players){
      const a=this.irActors?.get(p.ir40);
      if(!a?.mesh.visible||!a.detailWear)continue;
      this.tempV.copy(a.wrists.upper.grip).lerp(a.wrists.lower.grip,.5);
      a.mesh.localToWorld(this.tempV);
      a.detailWear(this.tempV.distanceTo(this.camera.position));
    }
    const submitStart=performance.now();
    // A single refractive visor (including an official) repeats the opaque pass.
    if(this.fast120 && this.visorSceneSize!==this.scene.children.length){
      this.visorSceneSize=this.scene.children.length;
      this.prepareVisors(this.scene);
    }
    this.contacts34?.();
    const bodies=live&&!replaying&&state.phase==='playing'&&players.length===12?[]:null;
    const offscreen=offscreenGoalKits(this,players,options.camera,bodies);
    try {
    if(bodies)for(const body of bodies)body.layers.mask=0;
    if(offscreen)for(const kit of offscreen)kit.visible=false;
    let reflected=false;const now120=performance.now();
    if(!this.fast120 || !this.lastMirror || now120-this.lastMirrorTime>=50 ||
       this.camera.position.distanceToSquared(this.lastMirror)>4 ||
       this.camera.quaternion.angleTo(this.mirrorRotation)>.1){
      this._renderReflection();reflected=this.fast120&&this.quality!=='low';
      if(this.fast120){
        this.lastMirrorTime=now120;
        this.lastMirror=(this.lastMirror||new THREE.Vector3()).copy(this.camera.position);
        this.mirrorRotation=(this.mirrorRotation||new THREE.Quaternion()).copy(this.camera.quaternion);
      }
    }
    this.atmosphere?.cullAudience(this.camera);
    // The mirror already propagated this frame's transforms.
    const autoWorld=this.scene.matrixWorldAutoUpdate;
    if(reflected)this.scene.matrixWorldAutoUpdate=false;
    const edge=this.iceTracking&&!state.cpuMatch&&state.phase==='playing'&&controlled&&showEdge74(this,controlled);
    try{this.renderer.render(this.scene,this.camera);}
    finally{if(edge)edge.visible=false;this.scene.matrixWorldAutoUpdate=autoWorld;}
    } finally {
      if(bodies)for(const body of bodies)body.layers.mask=1;
      if(offscreen)for(const kit of offscreen)kit.visible=true;
    }
    this.performanceStages={atmosphereMs:atmosphereDone-renderStart,animationMs:this.animationCpuMs,clothMs:this.clothCpuMs,renderSubmitMs:performance.now()-submitStart,totalMs:performance.now()-renderStart};
    for(const h of animatedHumans)for(const [key,value]of Object.entries(h.animationStages||{}))this.performanceStages[key]=(this.performanceStages[key]||0)+value;
  }

  _rinkView(px,pz,dt,puck){
    // Fit the far corners to the boards, maintaining a margin for the puck.
    const aspect=this.camera.aspect, slope=Math.tan(Math.PI*42/360);
    const height=Math.min(27.8,19/(aspect*slope)), tilt=.16;
    const far=height*slope*(1+tilt*tilt)/(1-tilt*slope);
    const near=height*slope*(1+tilt*tilt)/(1+tilt*slope);
    const half=height*slope*aspect*Math.sqrt(1+tilt*tilt);
    const limit=31.6-half;
    const x=clamp(px*.82+clamp((puck?.vx||0)*.14,-2,2),-limit,limit);
    const z=clamp(pz*.62,far-14.5,14.5-near);
    const k=this.rinkTracking?1-Math.exp(-dt*6):1;
    this.rinkTracking=true;
    const t=this.cameraTarget;
    t.set(clamp(t.x+(x-t.x)*k,-limit,limit),0,clamp(t.z+(z-t.z)*k,far-14.5,14.5-near));
    this.camera.position.set(t.x,height,t.z+height*tilt);
    this.camera.up.set(0,1,0);this.camera.lookAt(t);
  }

  _frameDraw(drawShot,target){
    frameDraw(drawShot,this.cameraDesired,target);
    this.camera.position.copy(this.cameraDesired);
    this.cameraTarget.copy(target);this.camera.up.set(0,1,0);this.camera.lookAt(this.cameraTarget);
  }

  _camera(px,pz,live,dt,drawShot=null,puck=null) {
    const aspect=this.camera.aspect;
    if(this.mode==='bench'&&live){
      const x=this.viewTeam==='CAN'?8:-8;
      this.cameraDesired.set(x,4.5,-3.8);this.camera.position.lerp(this.cameraDesired,1-Math.exp(-dt*4));
      this.cameraTarget.lerp(new THREE.Vector3(x,1.0,-14.2),1-Math.exp(-dt*4));this.camera.up.set(0,1,0);this.camera.lookAt(this.cameraTarget);return;
    }
    if(this.mode==='nhlNear'&&live){
      // Same attack axis as NHL. Track the lateral position without rolling
      // the view or flipping the controls near the boards.
      const dir=this.attackDirection||1,scale=Math.max(1,1.42/aspect);
      const focus=clamp(px+(puck?.vx||0)*.095,-28.5,28.5);
      const z=clamp(pz*.62,-8,8);
      this.cameraDesired.set(focus-dir*18.6*scale,18.9*scale,z);
      const target=new THREE.Vector3(focus+dir*1.9,0,z);
      if(drawShot)return this._frameDraw(drawShot,target);
      const mix=1-Math.exp(-dt*5);
      this.camera.position.lerp(this.cameraDesired,mix);
      this.cameraTarget.lerp(target,mix);
      this.camera.up.set(0,1,0);this.camera.lookAt(this.cameraTarget);return;
    }
    if(this.mode==='nhl'&&live){
      const dir=this.attackDirection||1,focus=clamp(px,-30,30),narrow=Math.max(1,1.45/aspect);
      this.cameraDesired.set(focus-dir*25*narrow,25*narrow,0);
      const target=new THREE.Vector3(focus+dir*3,0,pz*.18);
      if(drawShot)return this._frameDraw(drawShot,target);
      this.camera.position.lerp(this.cameraDesired,1-Math.exp(-dt*3));
      this.cameraTarget.lerp(target,1-Math.exp(-dt*3.5));this.camera.up.set(0,1,0);this.camera.lookAt(this.cameraTarget);return;
    }
    let x=0,y=43,z=46,targetZ=0,targetY=0;
    if(this.mode==='showcase'&&live){x=px;y=4.6;z=6.8;targetZ=pz;targetY=1.0;}
    else if(this.mode==='close'&&live){x=clamp(px*.88,-20,20);y=20;z=22;targetZ=clamp(pz*.4,-4,4);}
    else if(this.mode==='top'){x=live?clamp(px*.5,-11,11):0;y=live?43:66;z=live?12:19;targetZ=live?pz*.13:0;}
    else if(live){
      // Ease toward the attack, give a flying puck more room in front.
      // Hold the same side of the rink through changes of possession.
      const lead=clamp((puck?.vx||0)*.21,-3.2,3.2),depth=clamp((Math.abs(px)-9)/12,0,1);
      x=clamp(.92*px+lead,-21.3,21.3);y=21.8-depth*2.7;z=23.1-depth*2.9;
      targetZ=clamp(.39*pz+(puck?.vz||0)*.10,-5,5);
    }
    else{x=Math.sin(this.time*.06)*1.5;}
    // Horizontal field of view stays wide enough for a full rink on narrow screens.
    const narrow=Math.max(1,1.65/aspect);
    y*=narrow;z*=narrow;
    this.cameraDesired.set(x+(this.mode==='showcase'?2.2:0),y,z+targetZ);
    const target=new THREE.Vector3(x,targetY,targetZ);
    if(drawShot)return this._frameDraw(drawShot,target);
    this.camera.position.lerp(this.cameraDesired,1-Math.exp(-dt*2.5));
    this.cameraTarget.lerp(target,1-Math.exp(-dt*3.1));this.camera.lookAt(this.cameraTarget);
  }

  resize() {
    const width=Math.max(1,this.canvas.clientWidth||window.innerWidth),height=Math.max(1,this.canvas.clientHeight||window.innerHeight);
    this.renderer.setSize(width,height,false);this.camera.aspect=width/height;this.camera.updateProjectionMatrix();
  }

  setCamera(mode) { if(['broadcast','close','top','showcase','ice73','nhl','nhlNear','bench','shootout-behind','shootout-side','shootout-player','shootout-goal'].includes(mode))this.mode=mode; }
  setLook(mode) {
    const looks={
      broadcast:this.r34?look34:{exposure:1.08,key:3.4,ambient:1.05,fill:.85,rim:1.15,tint:0xf3f9ff,ice:0xf6fcff,glow:.12,fog:.006},
      cinematic:{exposure:1.03,key:2.65,ambient:.46,fill:.42,rim:1.65,tint:0xd9eaff,ice:0xcce3f5,glow:.18,fog:.008},
      contrast:{exposure:1.0,key:3.75,ambient:.58,fill:.46,rim:.95,tint:0xfff2df,ice:0xf1f5f3,glow:.10,fog:.005}
    };
    const look=looks[mode];if(!look)return;this.look=mode;
    this.renderer.toneMappingExposure=look.exposure;this.keyLight.intensity=look.key;this.keyLight.color.setHex(look.tint);
    this.ambientLight.intensity=look.ambient;this.fillLight.intensity=look.fill;this.rimLight.intensity=look.rim;
    this.materials.ice.color.setHex(look.ice);this.materials.ice.emissiveIntensity=look.glow;this.scene.fog.density=look.fog;
  }
  setQuality(quality) {
    this.quality=['low','medium','high'].includes(quality)?quality:'high';this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,this.quality==='high'?2:this.quality==='medium'?1.5:1));
    if(this.r34&&this.reflectionTarget){
      const size=this.quality==='high'?2048:640;
      this.reflectionTarget.setSize(size,size*9/16);
    }
    this.iceTracks?.setQuality(this.quality);
    this.atmosphere?.setQuality(this.quality);
    this.renderer.shadowMap.enabled=this.quality==='high';this.resize();
  }
  setIceTracksEnabled(enabled){this.iceTracks?.setEnabled(enabled);if(this.iceShader)this.iceShader.uniforms.iceTracksStrength.value=this.iceTracks.enabled?1:0;}
  dispose() {
    this.atmosphere?.dispose();
    const geometries=new Set(),materials=new Set(),textures=new Set();
    this.scene.traverse(obj=>{if(obj.geometry)geometries.add(obj.geometry);if(obj.material){for(const m of Array.isArray(obj.material)?obj.material:[obj.material]){materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}}});
    geometries.forEach(g=>g.dispose());textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());this.iceTracks?.dispose();this.reflectionTarget?.dispose();this.renderer.dispose();
  }
}
