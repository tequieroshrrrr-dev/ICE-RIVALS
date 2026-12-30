import * as T from './vendor/three.module.js';

const collars=new WeakSet(),weighted=new WeakSet(),bindings=new WeakMap();
const V=()=>new T.Vector3();

// The sweater was decimated one panel at a time. Reconnect the two open
// contours that were under the chest trim using the original knit vertices.
function joinChest(body){
 const {position:p,normal:n,color:c,skinIndex:j}=body.attributes;
 const ix=body.index.array,border=new Map(),inside=new Uint8Array(p.count);
 for(let i=0;i<p.count;i++)inside[i]=j.getX(i)===2&&c.getX(i)>.60&&
   Math.abs(p.getX(i))<.198&&Math.abs(p.getY(i)-1.383)<.014&&p.getZ(i)>.22;
 for(let k=0;k<ix.length;k+=3)for(let t=0;t<3;t++){
  const a=ix[k+t],b=ix[k+(t+1)%3];
  if(!inside[a]||!inside[b])continue;
  const key=Math.min(a,b)*p.count+Math.max(a,b);
  if(border.has(key))border.delete(key);else border.set(key,[a,b]);
 }
 const links=new Map();
 for(const [a,b] of border.values())for(const [i,v] of [[a,b],[b,a]]){
  if(!links.has(i))links.set(i,[]);
  links.get(i).push(v);
 }
 const rows=[],seen=new Set();
 for(const [start,adj] of links){
  if(adj.length!==1||seen.has(start))continue;
  const row=[];
  for(let i=start;i!==undefined;i=links.get(i).find(q=>!seen.has(q))){
   seen.add(i);row.push(i);
  }
  if(p.getX(row[0])>p.getX(row.at(-1)))row.reverse();
  rows.push(row);
 }
 const [a,b]=rows.sort((x,y)=>x.length-y.length);
 if(rows.length!==2||!(a.length===14&&b.length===22||a.length===15&&b.length===16))return [];
 const point=i=>V().fromBufferAttribute(p,i),out=[];
 // Split seam vertices share a position and normal so the cloth shader
 // cannot separate them again as its time-dependent displacement changes.
 for(const x of a)for(const y of b){
  if(point(x).distanceToSquared(point(y))>1e-7)continue;
  const normal=V().fromBufferAttribute(n,x).add(V().fromBufferAttribute(n,y)).normalize();
  p.setXYZ(y,...point(x));n.setXYZ(x,...normal);n.setXYZ(y,...normal);
 }
 function bridge(i,j,k){
  const v=point(i),area=point(j).sub(v).cross(point(k).sub(v));
  if(area.lengthSq()>1e-20)out.push(i,...(area.z<0?[k,j]:[j,k]));
 }
 let u=0,v=0;
 while(u+1<a.length||v+1<b.length){
  if(v+1===b.length||u+1<a.length&&p.getX(a[u+1])<=p.getX(b[v+1])){
   bridge(a[u],a[u+1],b[v]);u++;
  }else{
   bridge(a[u],b[v+1],b[v]);v++;
  }
 }
 return out;
}

// The six captured goalie bodies have different vertex offsets. Find the
// detached neck panel by its material and its chest/head joints, and the
// actual inside edge of the knitted collar by its centre-front stitch.
export function fitGoalieCollar(body,mask){
 const {position:p,normal:n,color:c,skinIndex:j,skinWeight:w}=body.attributes;
 if(!j||!w||!c)return [];
 const neck=[],oldTrim=[],chestTrim=[],shoulderTrim=[];
 const piping=i=>[2,4,6].includes(j.getX(i))&&Math.abs(c.getX(i)-.184)<.001&&
  Math.abs(c.getY(i)-.002)<.001&&Math.abs(c.getZ(i)-.006)<.001;
 let front=-1;
 for(let i=0;i<p.count;i++){
  if(mask[i])continue;
  const joint=j.getX(i);
  if((joint===2||joint===3)&&p.getY(i)>1.40&&p.getY(i)<1.65&&Math.abs(c.getX(i)-.389)<.003&&
    Math.abs(c.getY(i)-.18)<.003&&Math.abs(c.getZ(i)-.119)<.003)neck.push(i);
  // A detached, dark-red piping strip used to run along the old V. It
  // protrudes through the rolled edge in fragments as the fabric moves.
  if(piping(i)){
   const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
   if(joint===2&&x<.105&&y>1.48&&y<1.56&&z>.2&&z<.26)oldTrim.push(i);
   if(joint===2&&x<.17&&y>1.38&&y<1.40&&z>.25)chestTrim.push(i);
   // Fragments at the back of the collar and at both armholes. Only
   // the latter cross the shoulder and chest joints on the captured rig.
   const back=joint===2&&x<.105&&y>1.565&&y<1.60&&z>.08&&z<.17;
   const arm=x>.183&&x<.33&&y>1.386&&y<1.48&&z>.09&&z<.26&&
    ([2,4,6].includes(j.getY(i))||x<.214&&y<1.412&&z>.23);
   if(back||arm)shoulderTrim.push(i);
  }
  if(j.getX(i)===2&&Math.abs(p.getX(i))<.001&&Math.abs(p.getY(i)-1.481)<.001&&
    Math.abs(p.getZ(i)-.250)<.001)front=i;
 }
 if(front<0||neck.length!==891)return [];
 // The captured front stitch starts a contiguous block of 128 vertices
 // containing the opening and the previous row. Interior edges occur twice.
 const ix=body.index.array,edge=new Map();
 for(let k=0;k<ix.length;k+=3)for(let t=0;t<3;t++){
  const a=ix[k+t],b=ix[k+(t+1)%3];
  if(a<front||b<front||a>=front+128||b>=front+128)continue;
  const key=Math.min(a,b)*p.count+Math.max(a,b);
  if(edge.has(key))edge.delete(key);else edge.set(key,[a,b]);
 }
 const next=new Map(edge.values()),rim=[];
 let cursor=front;
 do{
  if(cursor===undefined||rim.length>=68)return [];
  rim.push(cursor);cursor=next.get(cursor);
 }while(cursor!==front);
 if(rim.length!==68)return [];
 for(const i of neck)mask[i]=1;
 if(oldTrim.length===30||oldTrim.length===32)for(const i of oldTrim)mask[i]=1;
 // A second, double-sided piping strip intersects the intact sweater
 // across the chest. Retire only triangles entirely made from that trim.
 if(chestTrim.length===23||chestTrim.length===26){
  const selected=new Set([...chestTrim,...shoulderTrim]);
  for(let k=0;k<ix.length;k+=3){
   const a=ix[k],b=ix[k+1],d=ix[k+2];
   if(!selected.has(a)&&!selected.has(b)&&!selected.has(d))continue;
   if(!piping(a)||!piping(b)||!piping(d)){
    selected.delete(a);selected.delete(b);selected.delete(d);
   }
  }
  for(const i of selected)mask[i]=1;
 }

 // Reuse the retired panel's storage for a rolled fabric edge. Its outside
 // shares the shirt's real seam. Its inside tucks beneath the moving skin.
 // The entire insert stays in the body draw call, with the same cloth shader.
 const triangles=joinChest(body),tint=V().fromBufferAttribute(c,front);
 const rows=[
  // width, depth, height, fall towards the chin, colour, mix with existing seam
  [.074,.065,1.539,.021,.86,.48],
  [.071,.062,1.541,.020,.78,0],
  [.068,.059,1.543,.020,.94,0],
  [.065,.056,1.542,.020,.74,0],
  [.062,.053,1.537,.019,.49,0],
  [.028,.024,1.519,.009,.32,0]
 ];
 const center=.166,angles=rim.map(i=>Math.atan2(-p.getX(i),p.getZ(i)-center));
 for(let i=1;i<angles.length;i++)if(angles[i]<angles[i-1]-Math.PI)angles[i]+=2*Math.PI;
 const rings=[rim];
 let prev=rim;
 for(const [r,[width,depth,height,fall,shade,mix]] of rows.entries()){
  const ring=neck.slice(r*rim.length,(r+1)*rim.length);
  for(const [k,i] of ring.entries()){
   const angle=(2*angles[k]+(angles[k-1]??angles.at(-1)-2*Math.PI)+(angles[k+1]??2*Math.PI))/4;
   const x=-Math.sin(angle),z=Math.cos(angle);
   const point=new T.Vector3(width*x,height-fall*z,center+depth*z).lerp(V().fromBufferAttribute(p,rim[k]),mix);
   p.setXYZ(i,...point);
   c.setXYZ(i,tint.x*shade,tint.y*shade,tint.z*shade);
   j.setXYZW(i,2,0,0,0);w.setXYZW(i,1,0,0,0);
   const l=(k+1)%rim.length;
   triangles.push(prev[l],prev[k],ring[k],prev[l],ring[k],ring[l]);
  }
  rings.push(ring);prev=ring;
 }
 // The front of this collar slopes much more steeply than the back.
 // Follow the actual knit with a tangent on each side of the roll.
 const get=i=>V().fromBufferAttribute(p,i);
 for(let r=1;r<rings.length;r++){
  const row=rings[r],before=rings[r-1],after=rings[r+1]||row;
  for(let k=0;k<row.length;k++){
   const across=get(row[(k+row.length-1)%row.length]).sub(get(row[(k+1)%row.length]));
   const towardsNeck=get(after[k]).sub(get(before[k]));
   n.setXYZ(row[k],...across.cross(towardsNeck).normalize());
  }
 }
 for(const attr of [p,n,c,j,w])attr.needsUpdate=true;
 collars.add(body);
 return triangles;
}

// The original neck is short. Stretching the vertices without fitting the
// normals leaves them facing the ice under the jaw. Accumulate the normals
// of the stretched triangles across both sides of each split UV edge.
function fitNeckNormals(g,origin,fit){
 const {position:p,faceReferencePosition:ref,skinWeight:w}=g.attributes;
 const normal=g.attributes.normal.clone(),ao=g.attributes.creaseAO?.clone();
 const groups=new Map(),seam=[],points=[],indices=g.index.array;
 for(const i of new Set(indices)){
  const y=ref.getY(i),z=ref.getZ(i);
  if(y>=1.486||z>=.122)continue;
  const key=[ref.getX(i),y,z].map(x=>Math.round(x*1e6)).join(',');
  if(!groups.has(key))groups.set(key,{members:[],area:V(),rest:V(),shade:0});
  const group=seam[i]=groups.get(key);
  group.members.push(i);group.rest.add(V().fromBufferAttribute(normal,i));
  if(ao)group.shade+=ao.getX(i);
 }
 function point(i){
  if(points[i])return points[i];
  const v=V().fromBufferAttribute(p,i).add(origin);
  return points[i]=v.lerp(v.clone().applyMatrix4(fit),w.getY(i));
 }
 const edge=V(),area=V();
 for(let k=0;k<indices.length;k+=3){
  const a=indices[k],b=indices[k+1],c=indices[k+2];
  if(!seam[a]&&!seam[b]&&!seam[c])continue;
  area.subVectors(point(b),point(a)).cross(edge.subVectors(point(c),point(a)));
  seam[a]?.area.add(area);seam[b]?.area.add(area);seam[c]?.area.add(area);
 }
 const scale=new T.Matrix3(),identity=new T.Matrix3();
 for(const {members,area,rest,shade} of groups.values()){
  if(area.lengthSq()<1e-20)continue;
  const i=members[0],amount=w.getY(i);
  // Three transforms vertex normals by the same blend of bone matrices
  // as positions. Undo that blend here so the bind-pose result is correct.
  scale.setFromMatrix4(fit);
  for(let k=0;k<9;k++)scale.elements[k]=T.MathUtils.lerp(identity.elements[k],scale.elements[k],amount);
  const mix=(1-T.MathUtils.smoothstep(ref.getY(i),1.46,1.486))*
            (1-T.MathUtils.smoothstep(ref.getZ(i),.101,.122));
  rest.normalize().lerp(area.applyMatrix3(scale.invert()).normalize(),mix).normalize();
  for(const j of members){
   normal.setXYZ(j,...rest);
   if(ao)ao.setX(j,shade/members.length);
  }
 }
 g.setAttribute('normal',normal);
 if(ao)g.setAttribute('creaseAO',ao);
}

// In bind space the lower neck was cut straight across the source body.
// Only this end follows the breastbone. All facial vertices retain the exact
// head-bone transform of the rigid eyes, beard and mask, including on turns.
export function bindGoalieNeck(head,bone,body){
 const chest=bone.parent?.skeleton?.bones[2];
 if(!chest||!collars.has(body))return;
 const skin=head.children.find(m=>m.material?.name==='Skin');
 const g=skin.geometry,ref=g.attributes.faceReferencePosition;
 if(!weighted.has(g)){
  // This cropped geometry shares its position, UVs and material with the
  // bench. The seated Mesh ignores weights. Never write the source GLB.
  const joints=new T.BufferAttribute(new Uint8Array(ref.count*4),4);
  const weights=new T.BufferAttribute(new Float32Array(ref.count*4),4);
  for(let i=0;i<ref.count;i++){
   const amount=(1-T.MathUtils.smoothstep(ref.getY(i),1.431,1.461))*
                (1-T.MathUtils.smoothstep(ref.getZ(i),.08,.10));
   joints.setXY(i,0,1);weights.setXY(i,1-amount,amount);
  }
  g.setAttribute('skinIndex',joints);g.setAttribute('skinWeight',weights);
 }
 const origin=head.position;
 if(!bindings.has(bone)){
  // Move the anatomical cut centre (0,1.423,.028) to the chest under
  // the opening (0,1.472,.166). Broaden the base and lower it in front.
  const fit=new T.Matrix4().set(
   1.12,0,0,-1.12*origin.x,
   0,.5,-.20,1.472-.5*(origin.y+1.423)+.20*(origin.z+.028),
   0,0,1.16,.166-1.16*(origin.z+.028),
   0,0,0,1
  );
  bindings.set(bone,new T.Skeleton([bone,chest],[new T.Matrix4(),fit]));
 }
 if(!weighted.has(g)){
  fitNeckNormals(g,origin,bindings.get(bone).boneInverses[1]);
  weighted.add(g);
 }
 const mesh=new T.SkinnedMesh(g,skin.material);
 mesh.bind(bindings.get(bone),new T.Matrix4().makeTranslation(...origin));
 mesh.frustumCulled=false;
 mesh.userData=skin.userData;mesh.name=skin.name;
 head.remove(skin);head.add(mesh);
}
