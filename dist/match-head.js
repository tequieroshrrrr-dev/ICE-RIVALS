import * as T from './vendor/three.module.js';
import {sockets} from './face-sockets.js';
import {knit69} from './keeper-mesh69.js';
import {fitGoalieCollar,bindGoalieNeck} from './goalie-neck55.js';
import {setHair56} from './roster-hair56.js';
import {cuts56} from './cuts56.js';
const templates=new WeakMap(),trimmed=new WeakSet();
function groom(m){
 for(let a=m.parent;a;a=a.parent)if(['roster-hair','facial-hair'].includes(a.name))return true;
 return false;
}
// Keep bind-space vertices, projection shader and original UVs. Only the
// motion skeleton supplies movement, avoiding a second skinning transform.
function template(h){
 if(templates.has(h))return templates.get(h);
 const group=new T.Group();
 let skin=false;
 h.root.traverse(m=>{
  if(!m.isMesh||!m.visible||m.userData.nativeBareHand)return;
  if(m.name.startsWith('scalp-')&&cuts56[h.rosterFace.playerId])return;
  const name=m.material?.name;
  let geometry=m.geometry;
  if(name==='Skin'&&!skin&&geometry.attributes.faceReferencePosition){
   const p=geometry.attributes.faceReferencePosition,t=geometry.index.array,out=[];
   const keep=i=>p.getY(i)>1.415&&Math.abs(p.getX(i))<.145&&p.getZ(i)<.21;
   for(let i=0;i<t.length;i+=3)if(keep(t[i])&&keep(t[i+1])&&keep(t[i+2]))out.push(t[i],t[i+1],t[i+2]);
   if(!out.length)return;
   geometry=new T.BufferGeometry();
   for(const [key,a] of Object.entries(m.geometry.attributes))geometry.setAttribute(key,a);
   geometry.setIndex(out);skin=true;
  }else if(!/^(Eye|Iris|Cornea|Eyebrow|Eyelash|Teeth|Tongue)$/.test(name)&&!groom(m))return;
  const part=new T.Mesh(geometry,m.material);
  part.name=m.name;part.userData.sharedFace=true;
  group.add(part);
 });
 if(!skin)return null;
 group.name='Match head '+h.rosterFace.playerId;
 templates.set(h,group);return group;
}
export function mountHead(h,player,parent,geometry,mode){
 const fit=sockets[player.ir40]?.[mode];
 if(!fit||!h?.rosterFace||h.rosterFace.playerId!==player.id)return null;
 const source=template(h);if(!source)return null;
 const goalie=mode==='ice'&&(player.goalie||player.position==='G')&&parent.parent?.skeleton?.bones[2];
 if(!trimmed.has(geometry)){
  const mask=new Uint8Array(geometry.attributes.position.count),r=fit.ranges;
  for(let i=0;i<r.length;i+=2)mask.fill(1,r[i],r[i+1]+1);
  const insert=goalie?fitGoalieCollar(geometry,mask):[];
  const old=geometry.index.array,out=[];
  for(let i=0;i<old.length;i+=3)if(!mask[old[i]]&&!mask[old[i+1]]&&!mask[old[i+2]])out.push(old[i],old[i+1],old[i+2]);
  for(const i of insert)out.push(i);
  geometry.setIndex(out);
  if(goalie&&player.ir40&&player.motion33)knit69(geometry);
  trimmed.add(geometry);
 }
 const head=source.clone();
 head.position.fromArray(fit.anchor).sub(new T.Vector3(0,1.5535,.1215));
 if(goalie)bindGoalieNeck(head,parent,geometry);
 setHair56(head,player.id,true);
 parent.add(head);return head;
}
