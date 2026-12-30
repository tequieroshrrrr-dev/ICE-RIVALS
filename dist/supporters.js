import * as T from './vendor/three.module.js';
import {createCrowdReactions,sectionReaction} from './crowd-reactions59.js';

// Each section uses the same slope as the arena shell. Leave stairwells free.
export function seats(gallery=false){
 const result=[];
 let seed=gallery?489:43;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let row=gallery?17:0;row<(gallery?19:17);row++){
  const t=gallery?1.026+.059*(row-17):(row+.68)/17,dx=14.2*t,dz=14.8*t,y=gallery?9.14+.51*(row-17):.365+t*8.5;
  function seat(x,z,yaw){
   // Five contiguous sectors at either end. Each has five different ages,
   // cuts and apparel styles, and a separate near/far timing envelope.
   const sector=Math.abs(z)<16?2:z<0?(Math.abs(x)<16?0:1):Math.abs(x)<16?4:3;
   // Do not place identical silhouettes in neighbouring seats. Walk the row
   // with a seeded, irregular step to avoid a repeated five-person pattern.
   const rank=((result.at(-1)?.rank??0)+1+Math.floor(rand()*4))%5;
   const style=(x>0?25:0)+rank*5+(sector+2*rank)%5;
   result.push({row,x,y,z,sector,rank,yaw:yaw+(rand()-.5)*.40,
    width:.89+.265*rand(),height:.89+.215*rand(),style,team:x>0?'CAN':'RUS',
    light:.47+.59*rand(),warmth:rand()-.5});
  }
  for(const s of [-1,1]){
   // Leave the press-box glazing clear on the back wall.
   if(!gallery||s>0||row===17)for(let j=-49;j<=49;j++){
    const x=j*.68;
    if(Math.abs(x-Math.round(x/15)*15)>.94){
     const stagger=(row%2?1:-1)*.115;
     seat(x+stagger,s*(16+dz),s>0?Math.PI:0);
    }
   }
   for(let j=-23;j<=23;j++)if(Math.abs(j)>1)seat(s*(33.8+dx),j*.68+(row%2?1:-1)*.09,-s*Math.PI/2);
   for(const a of [-1,1]){
    const count=Math.floor(dx*1.57/.71);
    for(let k=0;k<count;k++){
     const angle=(k+.5)*Math.PI/(2*count);
     seat(s*(33.8+dx*Math.cos(angle)),a*(16+dz*Math.sin(angle)),Math.atan2(-s*Math.cos(angle),-a*Math.sin(angle)));
    }
   }
  }
 }
 return result;
}

// Rows contain 25 distinct cuts per side. The two sectors have their own helmets,
// supporters' colours and clothing details, and use the same motion library.
export const models=Array.from({length:50},(_,id)=>{
 const i=id%25,can=id>=25,cut=i%5,age=Math.floor(i/5);
 return {id,team:can?'CAN':'RUS',cut,age,
  stature:[.79,.96,1.055,1,.94][age]+.011*cut,
  build:[.86,1.05,.96,1.16,.91][cut]+age*.017,
  jaw:.085+.005*((i*3+Number(can))%5),hair:i%5,hat:(i+2*age+Number(can))%6,
   coat:(can?[0xbf1727,0x7b1724,0xf2efeb,0x292b32,0xf1efe9]:[0xc72234,0xf2eee3,0x781827,0xdf1e2e,0x3e414c])[(i+age)%5],
   trim:can?((i+age)%5===2||(i+age)%5===4?0xc31432:0xfff2e7):((i+age)%5===1?0xb81020:0xf9ece4)};
});
// Name, stand, forward lean, left/right hand (spread,height,reach) relative
// to shoulder line, angular frequency in rad/s, motion type, head tilt.
export const clips=[
 ['watch',0,.035,.15,-.31,.34,.15,-.31,.34,1,'rest',0],
 ['nod',0,.06,.18,-.34,.32,.14,-.27,.34,4,'nod',0],
 ['turn',0,.018,.22,-.27,.24,.13,-.32,.32,2,'turn',0],
 ['lean',0,.14,.12,-.32,.43,.12,-.32,.43,2,'lean',-.02],
 ['applause',0,.07,.07,-.04,.42,.07,-.04,.42,12,'clap',0],
 ['chant',.4,.05,.22,.21,.23,.22,.21,.23,7,'pump',.02],
 ['rise',.76,.11,.14,-.24,.4,.14,-.24,.4,3,'rise',.02],
 ['edge',.22,.14,.05,.02,.33,.05,.02,.33,5,'tense',0],
 ['point',.34,.08,.19,-.25,.25,.24,.08,.61,4,'point',.03],
 ['cover-mouth',0,.05,.055,.09,.22,.055,.09,.22,6,'tense',.02],
 ['recoil',0,-.055,.27,.12,.33,.27,.12,.33,5,'lean',-.02],
 ['gasp',.35,.04,.12,.16,.23,.12,.16,.23,3,'nod',-.025],
 ['double-V',1,0,.32,.52,.11,.32,.52,.11,8,'jump',.02],
 ['fist',.98,.04,.18,-.14,.28,.26,.51,.17,10,'pump',.02],
 ['overhead-clap',1,0,.06,.48,.14,.06,.48,.14,13,'clap',.035],
 ['wave',.96,.025,.27,.4,.18,.27,.39,.18,6,'wave',.035],
 ['both-fists',1,.035,.26,.29,.26,.26,.29,.26,11,'pump',.01],
 ['victory',1,-.025,.42,.34,.14,.18,.5,.1,9,'jump',.04],
 ['head-in-hands',.03,.12,.105,.17,.21,.105,.17,.21,3,'shake',-.05],
 ['slump',0,.15,.13,-.34,.42,.13,-.34,.42,2,'nod',-.085],
 ['disbelief',0,-.04,.14,.215,.08,.14,.215,.08,4,'shake',0],
 ['shrug',.12,.03,.35,.10,.26,.35,.10,.26,4,'shrug',-.02],
 ['save-clap',.65,.04,.06,.13,.4,.06,.13,.4,15,'clap',.015],
 ['salute',.76,0,.28,.42,.14,.16,-.19,.25,7,'pump',.015],
 ['flinch',.07,-.06,.24,.01,.32,.15,.14,.27,9,'tense',-.03],
 ['protest',.91,.12,.33,.15,.36,.33,.17,.38,8,'shrug',-.01],
 ['appeal',.6,.09,.19,.04,.49,.19,.04,.49,5,'point',0],
 ['boo',.55,.09,.23,-.16,.25,.24,.13,.41,9,'shake',0],
 ['stand-watch',1,.055,.19,-.35,.17,.19,-.35,.17,3,'turn',0],
 ['final-cheer',1,.02,.14,.52,.15,.38,.37,.14,6,'wave',.02]
];
function motion(index,wave){
 const [,stand,lean,lx,ly,lz,rx,ry,rz,,kind,tilt]=clips[index];
 const beat=(1+wave)*.5;
 const a=[stand,lean,lx,ly,lz,rx,ry,rz,tilt,0];
 switch(kind){
  case 'nod':a[8]+=.027*wave;break;
  case 'turn':a[9]=.038*wave;break;
  case 'lean':a[1]+=.04*wave;break;
  case 'clap':a[2]=a[5]=.052+.14*beat;break;
  case 'pump':a[3]-=ly>0?.16*beat:0;a[6]-=ry>0?.16*beat:0;break;
  case 'rise':a[0]-=.24*beat;break;
  case 'tense':a[1]+=.014*wave;break;
  case 'point':a[6]+=.09*wave;break;
  case 'jump':a[0]-=.18*beat;a[8]+=.017*wave;break;
  case 'wave':a[2]+=.13*wave;a[5]-=.13*wave;break;
  case 'shake':a[9]=.039*wave;break;
  case 'shrug':a[3]+=.1*wave;a[6]+=.1*wave;break;
  default:a[1]+=.009*wave;
 }
 return a;
}
const skins=[0xd69972,0xe9b58e,0x935e44,0xd39872,0xad7553,0xe3aa83,0xc58963];
const hair=[0x302320,0x895435,0x201e20,0xd3a35f,0xaaa19b];
function shape(id,near,pose,positionsOnly=false){
 const p=[],c=[],idx=[],model=models[id],{coat,trim,build,jaw}=model,face=skins[id%7];
 const [rise,lean,lx,ly,lz,rx,ry,rz,tilt,turn]=pose;
 const denim=0x1b2537,boot=0x111823;
 // Cross sections follow the local limb axis. All poses share vertex order.
 function part(a,b,w,d,color,top=1,N=near?7:4){
  const first=p.length/3,axis=new T.Vector3().subVectors(b,a).normalize();
  const side=new T.Vector3(1,0,0).cross(axis).normalize(),right=axis.clone().cross(side);
  const col=positionsOnly?null:new T.Color(color);
  for(const [center,r] of [[a,1],[b,top]])for(let j=0;j<N;j++){
   const h=(j+.5)*Math.PI*2/N,x=Math.cos(h)*w*r,z=Math.sin(h)*d*r;
   p.push(center.x+right.x*x+side.x*z,center.y+right.y*x+side.y*z,center.z+right.z*x+side.z*z);
   if(col)c.push(col.r,col.g,col.b);
  }
  if(positionsOnly)return;
  for(let j=0;j<N;j++){
   const l=first+j,k=first+(j+1)%N;
   // right x axis = side, so the ring runs clockwise when seen from its
   // top. Wind both caps and the side outward for front-face culling.
   idx.push(l,k+N,k,l,l+N,k+N);
   if(j>0&&j<N-1)idx.push(first,l,k,first+N,k+N,l+N);
  }
 }
 const v=(...a)=>new T.Vector3(...a);
 function band(x,y,z,w,d,h,color,t=1,n){part(v(x,y,z),v(x,y+h,z),w,d,color,t,n);}
 function patch(points,color,luminance=.83){
  const first=p.length/3,ink=positionsOnly?null:new T.Color(color).multiplyScalar(luminance);
  for(const pt of points){
   p.push(...pt);
   if(ink)c.push(ink.r,ink.g,ink.b);
  }
  if(ink)for(let j=2;j<points.length;j++)idx.push(first,first+j-1,first+j);
 }
 // Adjoining elliptical sections shape the padded coat and jaw without
 // drawing internal caps or adding separate meshes for individual people.
 function profile(rows,N){
  const first=p.length/3;
  for(let i=0;i<rows.length;i++){
   const [y,z,w,d,color,exposure=1]=rows[i],col=positionsOnly?null:new T.Color(color);
   for(let j=0;j<N;j++){
    const theta=j*Math.PI*2/N,forward=Math.sin(theta);
    p.push(Math.cos(theta)*w,y,z+forward*d);
    if(!col)continue;
    // Baked cloth occlusion at the waist, beneath the jaw and under hats.
    const shade=exposure*(.77+.23*Math.max(0,forward));
    c.push(col.r*shade,col.g*shade,col.b*shade);
    const l=first+i*N+j,k=first+i*N+(j+1)%N;
    if(i<rows.length-1)idx.push(l,k+N,k,l,l+N,k+N);
    if(i===0&&j>0&&j<N-1)idx.push(first,l,k);
    if(i===rows.length-1&&j>0&&j<N-1)idx.push(first+i*N,k,l);
   }
  }
 }
 const hip=.45+.36*rise,neck=hip+.52,m=model.hat;
 band(0,.35,-.04,.29,.26,.08,0x263955,1,4);
 if(near)band(0,.4,-.23,.29,.06,.43,0x243b59,1,4);
 const shoulderColor=id%4===1?trim:coat;
 const jacket=[[hip-.037,0,.199*build,.16,coat,.29],
  [neck-.135,lean*.83,.233*build,.18,coat,.89],
  [neck-.067,lean*.95,.257*build,.156,shoulderColor,.80],
  [neck+.018,lean,.132,.111,shoulderColor,.47]];
 if(near)jacket.splice(1,0,[neck-.334,lean*.36,.205*build,.171,coat,.60]);
 profile(jacket,near?10:6);
 band(0,neck+.006,lean,.096,.082,.098,face,.85,near?7:5);
 const scarf=model.cut===0||model.cut===2||model.hat===4;
 const accent=model.team==='CAN'?0x1b1b22:0xbe172c;
 if(scarf)band(0,neck-.01,lean,.163,.153,.077,trim,.84,near?8:5);
 // Small sewn emblems remain part of the animated coat and never add
 // their own draw calls. The leaf and star are drawn from simple facets.
 if(id%3!==1){
  const chest=(x,y)=>[x,neck-.231+y,.184+lean*(.613+y*2.12)-.48*x*x];
  const points=[chest(0,0)],can=model.team==='CAN';
  const outline=can?[1,.54,.8,.43,.86,.54,.8,.32,.49,.32,.8,.54,.86,.43,.8,.54]:[1,.46,1,.46,1,.46,1,.46,1,.46];
  for(let i=0;i<=outline.length;i++){
   const angle=Math.PI*2*i/outline.length,r=outline[i%outline.length]*.074;
   points.push(chest(-Math.sin(angle)*r,Math.cos(angle)*r));
  }
  patch(points,trim);
 }
 if(scarf&&!near){
  const panel=(a,b,color)=>{
   const at=(x,t)=>[x,neck+.024-t,.171+lean*(1-1.5*t)];
   patch([at(.07,a),at(.07,b),at(.135,b),at(.135,a)],color,.76);
  };
  panel(0,.206,trim);panel(.206,.242,accent);panel(.242,.31,trim);
 }
 const skull=p.length,cap=m===1||m===2?trim:model.age===4?0x807367:hair[model.hair];
 // One connected dome, without intersecting horizontal caps. Keep the
 // forehead in shadow and close the crown down to a small final loop.
 const crown=m===1?.356:m===2?.32:.301;
 const head=[[neck+.064,lean+.04,jaw*.57,.063,face,.36],
  [neck+.139,lean+.016,jaw*1.05,.108,face,.77],
  [neck+.197,lean+.008,.104,.111,face,.49],
  [neck+.218,lean+.004,.116,.122,cap,.46],
  [neck+crown-.046,lean,.102,.111,cap,.64],
  [neck+crown,lean-.005,.024,.028,cap,.56]];
 if(near){
  head.splice(1,0,[neck+.102,lean+.032,jaw*.92,.096,face,.61]);
  head.splice(-1,0,[neck+crown-.015,lean-.004,.07,.078,cap,.62]);
 }
 profile(head,near?10:6);
 if(near){
  if(m===1){
   band(0,neck+.347,lean,.034,.034,.041,coat,.55,6);
   band(0,neck+.208,lean+.005,.134,.144,.035,coat,.98,9);
  }
  if(m===2)band(0,neck+.208,lean+.106,.115,.092,.019,cap);
  if(m===3||m===5)band(0,neck+.026,lean-.075,.13,.087,.23,cap,.92);
  for(const s of [-1,1]){
   band(s*.039,neck+.16,lean+.116,.015,.012,.013,boot,.91,4);
   band(s*.041,neck+.18,lean+.116,.024,.007,.009,hair[model.hair],.96,4);
  }
  band(0,neck+.127,lean+.123,.017,.024,.048,face,.56,5);
  band(0,neck+.106,lean+.122,.03,.009,.008,0x773d39,1,4);
  if(m===4)band(0,neck+.064,lean+.046,.098,.092,.057,cap,.96);
  if(m===5||m===2)for(const d of [-1,1])band(.048*d,neck+.16,lean+.126,.04,.012,.038,0x263344,1,6);
  for(const d of [-1,1])band(.112*d,neck+.139,lean,.021,.027,.059,face);
 }else{
  // At the far tier the eye line is only a few pixels tall. Keep it
  // readable with recessed dark shapes instead of separate eyeball meshes.
  for(const side of [-1,1]){
   const x=side*.04;
   patch([[x-.015,neck+.167,lean+.116],[x,neck+.155,lean+.116],
    [x+.015,neck+.167,lean+.116]],hair[model.hair],.44);
  }
  if(m===2)band(0,neck+.207,lean+.103,.11,.083,.017,accent,1,5);
 }
 const headEnd=p.length;
 for(let i=skull;i<headEnd;i+=3){p[i]+=turn;p[i+1]+=tilt*.36;p[i+2]-=tilt;}
 if(near){
  if(scarf){
   const side=id%2?1:-1;
   const a=v(.084*side,neck+.046,lean+.112),b=v(.12*side,neck-.29,lean*.5+.164);
   part(a,b,.054,.027,trim,.97,5);
   for(const t of [.66,.85])part(a.clone().lerp(b,t),a.clone().lerp(b,t+.095),.057,.029,accent,1,5);
   band(0,neck+.027,lean,.151,.155,.017,accent,.96,8);
  }else{
   band(0,hip+.064,lean*.15,.223*build,.17,.046,trim,1.01,10);
   if(id%2)part(v(0,neck-.04,lean+.14),v(0,hip+.06,lean*.13+.159),.009,.014,0x342933,1,4);
  }
 }
 for(const s of [-1,1]){
  const knee=v(.125*s,.43,.33-.23*rise),ankle=v(.125*s,.08,.28-.26*rise);
  part(v(.11*s,hip,0),knee,.099,.098,denim,.86,4);
  part(knee,ankle,.084,.085,denim,.82,4);
  if(near)band(.125*s,.014,ankle.z+.054,.099,.165,.11,boot,1,4);
  const palm=s<0?v(-lx,neck+ly,lz):v(rx,neck+ry,rz);
  const shoulder=v(s*.192*build,neck-.071,lean);
  const elbow=shoulder.clone().lerp(palm,.5);
  const bend=Math.sqrt(Math.max(.004,.32**2-shoulder.distanceToSquared(palm)*.25));
  elbow.x+=s*bend*.52;elbow.y-=bend*.72;elbow.z+=bend*.34;
  part(shoulder,elbow,near?.094:.105,near?.097:.107,coat,.81,near?6:4);
  if(near)part(elbow.clone().lerp(palm,.52),elbow.clone().lerp(palm,.72),.075,.077,trim,.96,6);
  part(elbow,palm,.074,.076,coat,.76,near?6:4);
  band(palm.x,palm.y-.045,palm.z,.059,.054,.11,face,.91,5);
  if(near)band(palm.x-s*.04,palm.y-.022,palm.z+.03,.021,.026,.061,face,.85,4);
 }
 return {p,c,idx,skull,headEnd};
}

export function createSupporters(scene){
 const fans=seats(),gallery=seats(true),root=new T.Group(),balcony=new T.Group();
 root.name='Supporters';balcony.name='Upper gallery';scene.add(root,balcony);
 const mat=new T.MeshLambertMaterial({vertexColors:true});
 // The end mezzanines have a second row, the press side only one. The
 // stepped base sits behind the arena's continuous concrete balustrade.
 const risers=new T.InstancedMesh(new T.BoxGeometry(.76,1,1.07),
  new T.MeshLambertMaterial({color:0x1c2633}),gallery.length);
 const dummy=new T.Object3D();
 gallery.forEach((f,i)=>{
  const h=f.y-8.5;
  dummy.position.set(f.x,8.5+h*.5,f.z);dummy.rotation.y=f.yaw;dummy.scale.set(1,h,1);
  dummy.updateMatrix();risers.setMatrixAt(i,dummy.matrix);
 });
 risers.name='Gallery steps';balcony.add(risers);
 const batches=[],visibleGroups=[];
 function place(container,geo,list,id){
  if(!list.length)return null;
  const mesh=new T.InstancedMesh(geo,mat,list.length),order=new Uint16Array(list.length);
  list.forEach((f,i)=>{
   dummy.position.set(f.x,f.y,f.z);dummy.rotation.y=f.yaw;dummy.scale.set(f.width,f.height*models[id].stature,1);dummy.updateMatrix();
   // Vary exposure and tint at individual seats, while keeping team whites
   // below the moving players' level on the ice.
   const pool=.5+.5*Math.cos(f.x*.43+f.z*.4);
   const rowLight=1+.14*Math.sin(f.row*1.88+f.x*.13);
   const light=f.light*(.60-.018*f.row)*(.72+.28*pool)*rowLight;
   mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new T.Color(
    light*(1+.33*f.warmth),light,light*(1-.36*f.warmth)));
   order[i]=i;
  });
  mesh.computeBoundingSphere();mesh.boundingSphere.radius+=1;
  mesh.userData.model=id;mesh.userData.team=models[id].team;mesh.userData.sector=list[0].sector;
  container.add(mesh);visibleGroups.push({mesh,list,order,matrices:mesh.instanceMatrix.array.slice(),colors:mesh.instanceColor.array.slice()});
  return mesh;
 }
 for(let id=0;id<50;id++)for(const near of [true,false]){
  const list=fans.filter(f=>f.style===id&&(f.row<4)===near);
  const base=shape(id,near,motion(0,0));
  const geo=new T.BufferGeometry();
  geo.setIndex(base.idx);geo.setAttribute('position',new T.Float32BufferAttribute(base.p,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(base.c,3));geo.computeVertexNormals();
  const mesh=place(root,geo,list,id);
  // Share all pose, normal, material and geometry updates with the last
  // tier. The gallery needs no additional skeleton or clip evaluation.
  const top=near?null:place(balcony,geo,gallery.filter(f=>f.style===id),id);
  const x=list.reduce((s,f)=>s+f.x,0)/list.length,z=list.reduce((s,f)=>s+f.z,0)/list.length;
  const sx=list.reduce((v,f)=>v+Math.sin(f.yaw),0),sz=list.reduce((v,f)=>v+Math.cos(f.yaw),0);
  batches.push({mesh,top,id,near,x,z,team:models[id].team,cache:new Map(),last:-1,
   yaw:Math.atan2(sx,sz),look:0,litYaw:0,skull:base.skull,headEnd:base.headEnd});
 }
 const reactions=createCrowdReactions();
 let low=false,lastTime=null;
 function reset(){
  reactions.reset();lastTime=null;
  for(const b of batches){b.wave=null;b.last=-1;b.look=0;}
 }
 function update(time,remaining,team,late=false,state){
  if(lastTime!==null&&time<lastTime)reset();
  const dt=lastTime===null?1:Math.max(0,time-lastTime);lastTime=time;
  const event=reactions.eventAt(time,remaining,team,state);
  for(const b of batches){
   const {mesh,id,near,top}=b,phase=id*2.39+(near?0:1.55);
   if(event&&b.wave?.serial!==event.serial)b.wave=sectionReaction(event,b);
   // Stagger quiet looks and small posture shifts. Applause belongs to a
   // play on the ice, not to a five-second idle loop.
   let clip=late?28:(id+Math.floor((time+(id*7%11)*.24)/5))%4;
   if(b.wave&&time>=b.wave.at&&time<b.wave.until)clip=b.wave.clip;
   if(low&&!near&&clip===b.last&&b.blend>=1)continue;
   const attr=mesh.geometry.attributes.position;
   const changed=b.last!==clip;
   if(changed){
    b.from=attr.array.slice();b.blend=0;b.last=clip;mesh.userData.clip=clips[clip][0];
    if(top)top.userData.clip=mesh.userData.clip;
   }
   b.blend=Math.min(1,b.blend+dt*4);
   const blend=b.blend*b.blend*(3-2*b.blend);
   const omega=clips[clip][9];
   if(!b.cache.has(clip)){
    const pose=sign=>new Float32Array(shape(id,near,motion(clip,sign),true).p);
    b.cache.set(clip,[pose(-1),pose(1)]);
   }
   const [lo,hi]=b.cache.get(clip),beat=.5+.5*Math.sin(time*omega+phase);
   for(let j=0;j<lo.length;j++)attr.array[j]=b.from[j]*(1-blend)+blend*(lo[j]+beat*(hi[j]-lo[j]));
   // Near spectators turn toward the live play independently of the torso.
   // The face, ears, hair and hat share one pivot so they cannot drift apart.
   if(near&&state?.puck){
    const d=Math.atan2(state.puck.x-b.x,state.puck.z-b.z)-b.yaw;
    const angle=Math.max(-.71,Math.min(.71,Math.atan2(Math.sin(d),Math.cos(d))));
    b.look+=(angle-b.look)*(1-Math.exp(-dt*(3.8+id%4)));
    const cs=Math.cos(b.look),sn=Math.sin(b.look),v=attr.array;
    // Opposite points of the ten-vertex chin ring. Only the destination
    // is turned, since the previous pose already includes its own yaw.
    const j=b.skull,opposite=j+15;
    const px=.5*((1-beat)*(lo[j]+lo[opposite])+beat*(hi[j]+hi[opposite]));
    const pz=lo[j+2]+beat*(hi[j+2]-lo[j+2])-.04;
    for(let i=b.skull;i<b.headEnd;i+=3){
     const x=lo[i]+beat*(hi[i]-lo[i])-px,z=lo[i+2]+beat*(hi[i+2]-lo[i+2])-pz;
     v[i]+=blend*(x*(cs-1)+z*sn);v[i+2]+=blend*(z*(cs-1)-x*sn);
    }
   }
   attr.needsUpdate=true;
   if(changed||blend<1||b.dirty||Math.abs(b.look-b.litYaw)>.09||(near&&omega>=6)){
    mesh.geometry.computeVertexNormals();b.litYaw=b.look;
   }
   b.dirty=blend<1;
  }
 }
 // Reuse compacted instance buffers while a camera stays on the same seats.
 const frustum=new T.Frustum(),vp=new T.Matrix4(),bounds=new T.Sphere(new T.Vector3(),1.24);
 function cull(camera){
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  for(const {mesh,list,order,matrices,colors} of visibleGroups){
   let n=0,dirty=false;
   for(let j=0;j<list.length;j++){
    const f=list[j];bounds.center.set(f.x,f.y+.96,f.z);
    if(!frustum.intersectsSphere(bounds))continue;
    if(order[n]!==j){
     for(let k=0;k<16;k++)mesh.instanceMatrix.array[n*16+k]=matrices[j*16+k];
     for(let k=0;k<3;k++)mesh.instanceColor.array[n*3+k]=colors[j*3+k];
     order[n]=j;dirty=true;
    }
    n++;
   }
   mesh.count=n;mesh.visible=n>0;
   if(dirty)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  }
 }
 return {fans,gallery,capacity:fans.length+gallery.length,update,react:reactions.react,reset,cull,setQuality(q){low=q==='low';},dispose(){
  root.removeFromParent();balcony.removeFromParent();mat.dispose();
  risers.geometry.dispose();risers.material.dispose();risers.dispose();
  for(const {mesh,top} of batches){mesh.geometry.dispose();mesh.dispose();top?.dispose();}
 }};
}
