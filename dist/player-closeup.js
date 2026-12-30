import * as T from './vendor/three.module.js';
import {createGroomedHair} from './groomed-hair.js';
import {setHair56} from './roster-hair56.js';
import {cuts56} from './cuts56.js';

const visible=o=>{for(let node=o;node;node=node.parent)if(!node.visible)return false;return true;};
const angles={front:0,back:Math.PI,quarterleft:.65,quarterright:-.65,left:.65,right:-.65,profile:Math.PI/2,profileleft:Math.PI/2,profileright:-Math.PI/2};

function gripViews(s){
 const w=s?.actor?.wrists;
 return !s?.goalie&&w?.upper?.group&&w.lower?.group?w:null;
}

// The mask is part of the goalie's skinned mesh. Only the temporary
// index buffer belongs to this view. All animated attributes stay live.
function shellOff(s){
 const {actor,id}=s,head=actor.head;
 if(!cuts56[id]||!head?.children.some(o=>o.material?.name==='Skin'))return false;
 const shells=head.children.filter(o=>o.name.includes('Helmet'));
 const saved=shells.map(o=>[o,o.visible]);
 let borrow=null;
 if(s.goalie){
  const g=actor.mesh.geometry,idx=g.index?.array,skin=g.attributes.skinIndex;
  if(!idx||!skin)return false;
  const keep=[];
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],c=idx[i+2];
   if(skin.getX(a)!==3&&skin.getX(b)!==3&&skin.getX(c)!==3)keep.push(a,b,c);
  }
  if(!keep.length||keep.length===idx.length)return false;
  const tmp=new T.BufferGeometry();
  tmp.attributes=g.attributes;tmp.setIndex(keep);
  borrow={tmp,g};
 }else if(!shells.length)return false;
 const existing=head.getObjectByName('scalp-full56');
 const full=setHair56(head,id,false);
 if(!full&&cuts56[id].style!=='bald'){setHair56(head,id,true);return false}
 if(borrow)actor.mesh.geometry=borrow.tmp;
 for(const [o] of saved)o.visible=false;
 s.restoreShell=()=>{
  for(const [o,visible] of saved)o.visible=visible;
  if(borrow){
   const {tmp,g}=borrow;
   if(actor.mesh.geometry===tmp)actor.mesh.geometry=g;
   tmp.attributes={};tmp.dispose();
  }
  setHair56(head,id,true);
  if(full&&!existing){head.remove(full);full.geometry.dispose()}
  s.restoreShell=null;
 };
 return true;
}

function disposeOwnGroom(groom){
 const geometries=new Set(),materials=new Set();
 groom.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)materials.add(m);});
 groom.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
 // Body skeleton and atlas textures are shared with the live match.
}

function headCenter(body,head){
 const reference=body.geometry.attributes.faceReferencePosition||body.geometry.attributes.scanBasePosition||body.geometry.attributes.position;
 const bounds=new T.Box3(),point=new T.Vector3();
 for(let i=0;i<reference.count;i++)if(reference.getY(i)>1.475&&Math.abs(reference.getX(i))<.125){
  body.getVertexPosition(i,point);bounds.expandByPoint(point.applyMatrix4(body.matrixWorld));
 }
 if(bounds.isEmpty())throw Error('Не найдена поверхность головы игрока');
 // Capture a centre from this fitted, currently skinned head, then follow its
 // existing head joint. No neutral model or replacement face is introduced.
 return head.worldToLocal(bounds.getCenter(point));
}

/** Temporary inspection of an existing match actor; caller owns pause/UI. */
export function createPlayerCloseup(renderer,{getState}={}){
 if(typeof getState!=='function')throw TypeError('Player close-up needs the current match state');
 let session=null,generation=0;
 const restore=()=>{
  if(!session)return;const current=session;session=null;
  if(current.actor){current.restoreShell?.();return}
  for(const [object,wasVisible]of current.visibility)object.visible=wasVisible;
  disposeOwnGroom(current.groom);current.rig.human.groomLOD=null;
 };
 const close=()=>{generation++;restore();};
 const isLive=(state,rig,id)=>{
  try{return getState()===state&&state?.players?.some(p=>p.id===id)
   &&renderer.skaterMeshes.get(id)===rig&&rig.group.parent===renderer.scene&&visible(rig.group);}
  catch{return false;}
 };
 const current=()=>{
  if(session){
   const {actor,state,id,rig}=session;
   if(actor?getState()!==state||!actor.mesh.visible||actor.mesh.parent!==renderer.scene||!state.players.some(p=>p.id===id):!isLive(state,rig,id))close();
  }
  return session;
 };
 const api={
  async open(playerId){
   close();const request=generation,state=getState(),rig=renderer.skaterMeshes.get(playerId);
   const pl=state?.players?.find(p=>p.id===playerId),actor=renderer.irActors?.get(pl?.ir40);
   if(actor?.mesh.visible&&actor.head&&actor.mesh.parent===renderer.scene){
    session={id:playerId,state,rig,actor,goalie:pl.goalie||pl.position==='G',firstCamera:true};
    return true;
   }
   if(!rig?.human?.root||!isLive(state,rig,playerId))throw Error('Игрок сейчас не находится на льду');
   await rig.human.customizationReady;
   if(request!==generation)return false;
   if(!isLive(state,rig,playerId))throw Error('Матч изменился во время подготовки крупного плана');
   const h=rig.human,head=h.bones?.get('head'),helmet=h.goalGear?.helmet||h.gear?.helmet;
   if(!head||!helmet||!h.headBind||!h.groomParameters)throw Error('Модель игрока ещё не готова к крупному плану');
   let body;h.root.traverse(o=>{if(!body&&o.isSkinnedMesh&&o.material?.name==='Skin')body=o;});
   if(!body)throw Error('Не найдена кожа игровой модели');
   rig.group.updateWorldMatrix(true,true);
   const targetOffset=headCenter(body,head);
   const groom=createGroomedHair(body,{...h.groomParameters,helmeted:false,hairStrands:900,hairSteps:7});
   groom.name='player-closeup-hair';
   const originalHair=h.root.children.filter(o=>o.name==='roster-hair'||o.name.startsWith('groomed-hair-')).map(object=>({object,wasVisible:object.visible}));
   const visibility=new Map();
   for(const root of [helmet,...originalHair.map(entry=>entry.object)])root.traverse(o=>visibility.set(o,o.visible));
   session={id:playerId,state,rig,head,helmet,groom,originalHair,visibility,targetOffset,firstCamera:true};
   for(const {object}of originalHair)object.visible=false;
   helmet.visible=false;h.root.add(groom);h.groomLOD=null;
   return true;
  },
  close,
  get active(){return !!current();},
  get playerId(){return current()?.id||null;},
  get hasGripViews(){return !!gripViews(current());},
  setHelmetVisible(value){
   const s=current();if(!s)return false;
   if(s.actor){
    if(value){s.restoreShell?.();return true}
    return !!s.restoreShell||shellOff(s);
   }
   const on=!!value;s.helmet.visible=on;s.groom.visible=!on;
   for(const {object,wasVisible}of s.originalHair)object.visible=on&&wasVisible;
   s.rig.human.groomLOD=null;return true;
  },
  camera({angle='front',distance=.68}={}){
   const s=current();if(!s)return null;
   if(s.actor){
    const a=s.actor;
    a.mesh.updateWorldMatrix(true,true);
    const wrists=gripViews(s);
    const hands=angle==='hands'&&wrists;
    const glove=wrists&&(angle==='upper'?wrists.upper:angle==='lower'?wrists.lower:null);
    const zoom=T.MathUtils.clamp(Number.isFinite(distance)?distance:.68,.45,1.1);
    if(glove){
     // Each wrist has its own moving frame, including the player's grip side.
     // Look from the butt end at the upper hand and along the lower thumb.
     const m=glove.group.matrixWorld;
     const target=new T.Vector3(0,.028,0).applyMatrix4(m);
     const dir=(angle==='upper'?new T.Vector3(1.45,-.34,-.44):new T.Vector3(.95,-.22,-.81)).transformDirection(m);
     const position=target.clone().addScaledVector(dir,zoom*(.58/.68));
     const result={position:position.toArray(),target:target.toArray(),fov:29,cut:s.firstCamera,mode:'player-closeup'};
     s.firstCamera=false;return result;
    }
    const yaw=hands?(a.profile.hand==='R'?.24:-.24):(angles[String(angle).toLowerCase()]??0);
    const radius=zoom*(hands?2.16:1.22);
    const target=hands?hands.upper.grip.clone().lerp(hands.lower.grip,.5).applyMatrix4(a.mesh.matrixWorld):
     new T.Vector3(0,s.restoreShell?1.549:1.514,.068).applyMatrix4(a.head.matrixWorld);
    const dir=new T.Vector3(Math.sin(yaw),hands?.28:.066,Math.cos(yaw)).transformDirection((hands?a.mesh:a.head).matrixWorld);
    const result={position:target.clone().addScaledVector(dir,radius).toArray(),target:target.toArray(),fov:35,cut:s.firstCamera,mode:'player-closeup'};
    s.firstCamera=false;return result;
   }
   s.rig.group.updateWorldMatrix(true,true);
   const rotation=s.head.getWorldQuaternion(new T.Quaternion()).multiply(s.rig.human.headBind.clone().invert());
   const target=s.head.localToWorld(s.targetOffset.clone());
   const yaw=Number.isFinite(angle)?angle:(angles[String(angle).toLowerCase().replace(/[-_ ]/g,'')]??0);
   const radius=T.MathUtils.clamp(Number.isFinite(distance)?distance:.68,.45,1.1);
   const direction=new T.Vector3(Math.sin(yaw),.07,Math.cos(yaw)).normalize().applyQuaternion(rotation);
   const result={position:target.clone().addScaledVector(direction,radius).toArray(),target:target.toArray(),fov:35,cut:s.firstCamera,mode:'player-closeup'};
   s.firstCamera=false;return result;
  }
 };
 return api;
}
