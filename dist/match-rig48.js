import {sleeveConstraints} from './jersey-fit55.js';
import * as T from './vendor/three.module.js';
import {openingShift33,draw40} from './ir-player.js';
import {tick40} from './ir-motion.js';
import {fitKit,pelvisWeight} from './match-jersey49.js';
import {fitGloves} from './match-gloves50.js';
import {fitHelmet} from './match-helmet50.js';
import {fitFace} from './match-face50.js';

const V=T.Vector3, M=T.Matrix4, smooth=T.MathUtils.smoothstep;
const player8=8471214;

// All attachment measurements are made in player space, before skating,
// turning the rink camera or rescaling the actor to the roster height.
export function fitPose(p){
 const rest={...p,kit:p.team==='RUS'?'home':'away',heading:Math.PI/2,x:0,z:0,
  stamina:1,action:'skate',irStep:0,clock33:0,vx:0,vz:0,skateDrive:0,skateBrake:0};
 for(let j=0;j<75;j++)tick40(rest,1/90,{puck:{owner:null}});
 return rest;
}

// Sleeve guide bones go from the pads through the solved elbow to the cuff.
// The torso, thighs, skates and shin guards use the existing game bones.
// Meshes, UVs and weights are generated only on loading the player's kit.
function bindClothes(actor){
 const {bones,mesh,kitFit}=actor;
 const guides=[],count=12;
 for(let side of [-1,1])for(let i=0;i<=count;i++){
  const bone=new T.Bone();bone.matrixAutoUpdate=false;
  bone.name='Sleeve '+(side<0?'R':'L')+' '+i;
  mesh.add(bone);guides.push(bone);
 }
 function track(){
  const arms=kitFit.arms();
  let k=0;
  for(const side of [-1,1])for(let i=0;i<=count;i++){
   const {o,dir,f,u}=arms[side][i*8],b=guides[k++];
   b.matrix.makeBasis(f,u,dir).setPosition(o);b.matrixWorldNeedsUpdate=true;
  }
 }
 track();
 const all=[...bones,...guides];
 const rig=new T.Skeleton(all,all.map(b=>b.matrix.clone().invert()));
 const clothing=kitFit.root;
 for(const part of [...clothing.children]){
  if(!part.isMesh)continue;
  const name=part.name,g=part.geometry,{position,uv}=g.attributes;
  const ids=new Uint16Array(4*position.count),weights=new Float32Array(ids.length);
  const side=position.getX(0)>0?1:-1,leg=side===(actor.profile.hand==='R'?1:-1)?11:12;
  for(let i=0;i<position.count;i++){
   const k=4*i,u=uv.getX(i),v=uv.getY(i);
   function pair(j,a,b,w){
    ids[k+j]=a;ids[k+j+1]=b;weights[k+j]=1-w;weights[k+j+1]=w;
   }
   if(name==='Match jersey'){
    if(v>.5)pair(0,1,2,smooth((v-.502)/.496,.035,.50));
    else{
     const t=T.MathUtils.clamp((.498-v)/.496,0,1),x=t*count,n=Math.min(count-1,Math.floor(x));
     const q=(u>.5?u-.501:u-.001)/.498*2*Math.PI-Math.PI/4;
     const axilla=smooth(-Math.sin(q),.18,.93);
     const base=bones.length+(u>.5?count+1:0)+n,w=smooth(t,0,.26+.099*axilla);
     pair(0,base,base+1,x-n);
     weights[k]*=w;weights[k+1]*=w;
     ids[k+2]=2;weights[k+2]=1-w;
    }
   }else if(name.startsWith('Shorts')||name==='Leg detail'||name.startsWith('Thigh')){
    let t=v,angle=(u-.5)*Math.PI*2;
    if(name==='Leg detail'){t=u;angle=side*1.31}
    if(name==='Thigh patch'){t=.244+.215*(v-.5);angle=-.08+.53*(u-.5)}
    if(name==='Thigh monogram'){t=.213+.117*(v-.5);angle=.16+.48*(u-.5)}
    pair(0,leg,1,pelvisWeight(t,-side*Math.sin(angle)));
   }else if(name.startsWith('Sock')){
    if(v<.46)pair(0,leg+4,leg+2,smooth(v,.078,.44));
    else pair(0,leg+2,leg,smooth(v,.758,.96));
   }else if(name==='Binding')pair(0,leg,leg,0);
   else if(name==='Низ')pair(0,1,1,0);
   else if(name==='Защита шеи')pair(0,2,3,v);
   else if(name==='Подкладка'||name==='Шов защиты')pair(0,3,3,0);
   else pair(0,2,2,0);
  }
  g.setAttribute('skinIndex',new T.BufferAttribute(ids,4));
  g.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
  const fitted=new T.SkinnedMesh(g,part.material);
  fitted.name=name;fitted.bind(rig,new M());fitted.frustumCulled=false;
  fitted.castShadow=!fitted.material.alphaTest;fitted.receiveShadow=true;
  part.removeFromParent();clothing.add(fitted);
 }
 const fit=sleeveConstraints(clothing.getObjectByName('Match jersey'));
 return ()=>{track();fit()};
}

// Both lines and both handedness variants use the same grip solver.
export function rosterHands(actor){
 return fitGloves(actor,{ir40:actor.profile.key==='Ovechkin'?player8:null});
}
async function dressSkater(actor,p,rig){
 actor.mesh.updateMatrixWorld(true);actor.mesh.skeleton.update();
 actor.reference=actor.bones.map(b=>b.matrix.clone().invert());
 rig.human.root.traverse(m=>{
  if(/^Eye(brow|lash)$/.test(m.material?.name)&&!actor.head.children.some(o=>o.material?.name===m.material.name)){
   actor.head.add(new T.Mesh(m.geometry,m.material));
  }
 });
 actor.wrists=await fitGloves(actor,p);
 if(p.ir40===player8||p.ir40===8478402){
  await fitFace(actor,p,rig);
 }
 await fitHelmet(actor,p);
 actor.kitFit=await fitKit(actor,actor.wrists,p);
 actor.kitFit.update(p.ir40===player8||p.ir40===8478402?2:4);
 const track=bindClothes(actor),beard=actor.head.getObjectByName('Ovi • beard');
 let level=-1;
 actor.detailWear=distance=>{
  const next=distance>11?2:distance>4?1:0;
  if(next!==level){beard?.setDetail?.(next);actor.wrists.detail(next===0);level=next}
 };
 actor.updateWear=(distance=0)=>{
  actor.spineFit.align();
  actor.wrists.update();track();actor.detailWear(distance);
 };
 actor.updateWear();
 actor.mesh.traverse(o=>{if(o.isMesh){o.castShadow=!o.material.transparent&&!o.material.alphaTest&&!o.name.includes('beard');o.receiveShadow=!o.material.transparent}});
 actor.mesh.updateMatrixWorld(true);
}

export async function prepareMatchSkaters(renderer,teams){
 const chosen=[['RUS',player8],['CAN',8478402]].map(([team,id])=>{
  const roster=teams[team]?.players;
  const pl=roster?.find(x=>x.ir40===id)||roster?.find(x=>x.ir40&&x.position!=='G');
  return pl?fitPose({...pl,team}):null;
 }).filter(Boolean);
 if(!chosen.length||typeof DecompressionStream==='undefined')return [];
 const lead=chosen.length,ids=new Set(chosen.map(p=>p.ir40));
 for(const team of ['RUS','CAN'])for(const pl of teams[team]?.players||[]){
  if(!pl.ir40||ids.has(pl.ir40)||teams[team].goalies.includes(pl.id)||!renderer.skaterMeshes.get(pl.id)?.human)continue;
  ids.add(pl.ir40);chosen.push(fitPose({...pl,team}));
 }
 await openingShift33(renderer,chosen.map(p=>({...p,motion33:true})));
 const actors=[];
 for(const [index,p] of chosen.entries()){
  const source=renderer.skaterMeshes.get(p.id),a=renderer.irActors?.get(p.ir40);
  if(!source?.human||!a)continue;
  // draw40 uses the cached match actor and the exact roster face. Its normal
  // visibility change must not affect the fallback skater in the arena.
  const rig={human:source.human,group:new T.Group()};
  if(!draw40(renderer,rig,p))continue;
  a.mesh.visible=false;
  if(!a.updateWear){
   const ix=a.mesh.geometry.index,head=a.head,children=new Set(a.mesh.children),nested=a.bones.map(b=>new Set(b.children));
   try{
    await dressSkater(a,p,rig);
    // The opening pair is cloned before the first faceoff. Solve the
    // newly fitted shoulders and hands once before the clone is taken.
    draw40(renderer,rig,p);a.mesh.visible=false;
   }
   catch(err){
    // Leave an intact native red actor on platforms without a required asset.
    a.mesh.geometry.setIndex(ix);
    a.mesh.children.slice().forEach(o=>{if(!children.has(o))o.removeFromParent()});
    a.bones.forEach((b,i)=>b.children.slice().forEach(o=>{if(!nested[i].has(o))o.removeFromParent()}));
    head.removeFromParent();a.head=null;a.updateWear=null;
    draw40(renderer,rig,p);a.mesh.visible=false;console.error('Equipment',err);
   }
  }
  a.mesh.updateMatrixWorld(true);a.mesh.skeleton.update();if(index<lead)actors.push(a);
  else if(index%4===0)await new Promise(r=>setTimeout(r,0));
 }
 return actors;
}
