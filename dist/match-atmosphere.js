

// Match-only presentation. Does not own the puck, alter simulation, or emit audio.
// Integration: createMatchAtmosphere(THREE, scene).update(engine.state, dt).
import {RINK} from './rink.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};

export function createMatchAtmosphere(THREE,scene) {
  const group=new THREE.Group();group.name='Match atmosphere';group.visible=false;scene.add(group);
  let playerBenches=null;
  const geometries=new Set(),materials=new Set(),textures=new Set();
  const geometry=g=>{geometries.add(g);return g;};
  const material=(color,extra={})=>{const m=new THREE.MeshStandardMaterial({color,roughness:.83,...extra});materials.add(m);return m;};
  const up=new THREE.Vector3(0,1,0),vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3();
  const geo={sphere:geometry(new THREE.SphereGeometry(1,12,8)),
    limb:geometry(new THREE.CylinderGeometry(.82,1,1,10)),
    box:geometry(new THREE.BoxGeometry(1,1,1)),
    helmet:geometry(new THREE.SphereGeometry(1,16,10,0,Math.PI*2,0,Math.PI*.68)),
    blade:geometry(new THREE.BoxGeometry(1,1,1))};
  const mat={black:material(0x11161c),pants:material(0x121820),skin:material(0xc29272),
    holder:material(0xaeb9c2),steel:material(0x75828b,{metalness:.72,roughness:.25}),
    orange:material(0xf58920),white:material(0xcbd1d5)};

  // Vertical stripes follow the shirt/sleeve UVs. DataTexture needs no DOM canvas.
  const stripePixels=new Uint8Array(128*32*4);
  for(let y=0;y<32;y++)for(let x=0;x<128;x++){
    const k=(y*128+x)*4,base=Math.floor(x/8)%2?24:220,weave=y%4===0?-7:0;
    stripePixels[k]=stripePixels[k+1]=stripePixels[k+2]=base+weave;stripePixels[k+3]=255;
  }
  const stripes=new THREE.DataTexture(stripePixels,128,32,THREE.RGBAFormat);
  stripes.colorSpace=THREE.SRGBColorSpace;stripes.needsUpdate=true;textures.add(stripes);
  mat.shirt=material(0xffffff,{map:stripes});

  function torsoGeometry(){
    const rings=[[0,.17,.115],[.10,.185,.12],[.31,.235,.13],[.46,.245,.13],[.51,.19,.105],[.55,.075,.07]];
    const p=[],uv=[],idx=[],n=20;
    rings.forEach(([y,rx,rz],j)=>{for(let i=0;i<=n;i++){
      const a=i/n*Math.PI*2;p.push(Math.cos(a)*rx,y,Math.sin(a)*rz);uv.push(i/n,y/.55);
      if(j<rings.length-1&&i<n){const k=j*(n+1)+i;idx.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);}
    }});
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return geometry(g);
  }
  geo.torso=torsoGeometry();
  function mesh(g,m,parent,position=[0,0,0],scale=[1,1,1]){
    const o=new THREE.Mesh(g,m);o.position.set(...position);o.scale.set(...scale);parent.add(o);return o;
  }
  function limb(o,a,b,radius){
    o.position.copy(a).add(b).multiplyScalar(.5);vC.copy(b).sub(a);const length=vC.length();
    o.scale.set(radius,length,radius);if(length>1e-6)o.quaternion.setFromUnitVectors(up,vC.multiplyScalar(1/length));
  }
  function makeReferee(index){
    const root=new THREE.Group();root.name=`Official ${index+1}`;group.add(root);
    const body=new THREE.Group();root.add(body);
    const torso=mesh(geo.torso,mat.shirt,body,[0,.96,0]);torso.castShadow=true;
    mesh(geo.sphere,mat.pants,body,[0,.94,0],[.185,.12,.12]);
    mesh(geo.limb,mat.black,body,[0,1.516,0],[.071,.035,.071]);
    mesh(geo.limb,mat.skin,body,[0,1.57,.003],[.043,.10,.043]);
    const head=mesh(geo.sphere,mat.skin,body,[0,1.68,.008],[.091,.12,.089]);
    mesh(geo.sphere,mat.skin,body,[0,1.68,.092],[.022,.028,.022]);
    mesh(geo.helmet,mat.black,body,[0,1.72,.006],[.108,.11,.113]);
    mesh(geo.box,mat.black,body,[0,1.55,.025],[.008,.045,.055]);
    const arms=[],legs=[];
    for(const side of [-1,1]){
      const upper=mesh(geo.limb,mat.shirt,body),lower=mesh(geo.limb,mat.shirt,body);
      const hand=mesh(geo.sphere,mat.skin,body,[0,0,0],[.045,.055,.034]);
      const band=index<2?mesh(geo.limb,mat.orange,body):null;
      arms.push({side,upper,lower,hand,band});
      const thigh=mesh(geo.limb,mat.pants,root),shin=mesh(geo.limb,mat.pants,root);
      const boot=new THREE.Group();root.add(boot);
      mesh(geo.sphere,mat.black,boot,[0,.115,.035],[.075,.095,.155]);
      mesh(geo.box,mat.holder,boot,[0,.047,.025],[.035,.045,.235]);
      mesh(geo.blade,mat.steel,boot,[0,.018,.025],[.014,.020,.29]);
      mesh(geo.box,mat.white,boot,[0,.186,.055],[.08,.008,.10]);
      legs.push({side,thigh,shin,boot});
    }
    const ref={root,body,head,arms,legs,x:0,z:0,heading:0,phase:index*1.7,speed:0};
    root.position.set((index-1.5)*10,0,index%2?9:-9);ref.x=root.position.x;ref.z=root.position.z;
    return ref;
  }
  const referees=Array.from({length:4},(_,i)=>makeReferee(i));

  const lamps=[];
  for(const side of [-1,1]){
    const root=new THREE.Group();root.name=`Goal lamp ${side>0?'+X':'-X'}`;
    // Keep the stand beyond the end boards/glass, on the surrounding floor.
    root.position.set(side*(RINK.halfLength+.75),-.02,0);group.add(root);
    mesh(geo.limb,mat.black,root,[0,.74,0],[.035,1.48,.035]);
    mesh(geo.box,mat.black,root,[0,.035,0],[.27,.07,.27]);
    mesh(geo.limb,mat.black,root,[0,1.48,0],[.14,.055,.14]);
    const glass=material(0x4a0710,{emissive:0xff0011,emissiveIntensity:0,roughness:.24,toneMapped:false});
    const lens=mesh(geo.sphere,glass,root,[0,1.59,0],[.115,.14,.115]);
    const light=new THREE.PointLight(0xff182b,0,5,2);light.position.set(0,1.68,0);root.add(light);
    lamps.push({side,root,glass,lens,light});
  }

  const spectators=[];
  const activeCount=spectators.length;
  let clock=0,goalRemaining=0,goalSide=0,goalTeam=null;
  let lastState=null,lastEventId=null,lastPhase=null,lastFaceoff=null,retreat=0,signalRemaining=0,disposed=false;
  let previousScore={RUS:0,CAN:0},lastDrop=false;


  function walkRef(ref,target,dt,snap=false){
    let tx=clamp(target.x,-27.8,27.8),tz=clamp(target.z,-11.8,11.8);
    if(Math.abs(tx)>24&&Math.abs(tz)>8){tx=clamp(tx,-26.4,26.4);tz=clamp(tz,-10.1,10.1);}
    const dx=tx-ref.x,dz=tz-ref.z,dist=Math.hypot(dx,dz),step=snap?dist:Math.min(dist,dt*(dist>5?5.8:3.8));
    ref.speed=dt>0&&!snap?step/dt:0;
    if(dist>.001){ref.x+=dx/dist*step;ref.z+=dz/dist*step;}
    const targetHeading=target.heading??(dist>.12?Math.atan2(dx,dz):ref.heading);
    const turn=Math.atan2(Math.sin(targetHeading-ref.heading),Math.cos(targetHeading-ref.heading));
    ref.heading+=turn*(snap?1:Math.min(1,dt*7));
    ref.root.position.set(ref.x,0,ref.z);ref.root.rotation.y=ref.heading;ref.phase+=dt*(3.1+ref.speed*1.5);
  }
  function poseRef(ref,dt,{drop=false,faceoff=null,puck=null,signal=false,penaltySignal=false,pointGoal=false}={}){
    const moving=clamp(ref.speed/4,0,1),bob=Math.cos(ref.phase*2)*.014*moving;
    const dropBeat=drop&&faceoff?smooth((faceoff.elapsed-faceoff.dropTime+.22)/.22)*(1-smooth((faceoff.elapsed-faceoff.dropTime)/.37)):0;
    ref.body.position.y=bob;ref.body.rotation.x=drop?.13+.085*dropBeat:.045*moving;
    for(const leg of ref.legs){
      const t=Math.sin(ref.phase+(leg.side<0?Math.PI:0))*moving;
      const spread=.13+Math.max(0,t)*.12,footZ=-t*.17;
      const hip=new THREE.Vector3(leg.side*.11,.95+bob,0);
      const knee=new THREE.Vector3(leg.side*(.12+Math.max(0,t)*.07),.53,footZ*.45+.055);
      const foot=new THREE.Vector3(leg.side*spread,.16,footZ);
      limb(leg.thigh,hip,knee,.092);limb(leg.shin,knee,foot,.070);
      leg.boot.position.set(leg.side*spread,0,footZ);leg.boot.rotation.y=leg.side*Math.max(0,t)*.35;
    }
    for(const arm of ref.arms){
      const s=arm.side,a=new THREE.Vector3(s*.226,1.43,0),b=new THREE.Vector3(s*.27,1.14,.10),c=new THREE.Vector3(s*.22,.94,.17);
      if(drop&&s===-1&&faceoff){
        const hold=faceoff.elapsed<=faceoff.dropTime;
        const retract=hold?0:smooth((faceoff.elapsed-faceoff.dropTime)/.33);
        const cos=Math.cos(ref.heading),sin=Math.sin(ref.heading),dx=faceoff.x-ref.x,dz=faceoff.z-ref.z;
        const target=new THREE.Vector3(dx*cos-dz*sin,faceoff.handHeight??1.08,dx*sin+dz*cos);
        // body lean transforms a child hand, so convert the actual puck position
        // into body local space rather than leaving a visible wrist/puck gap.
        ref.root.updateMatrixWorld(true);ref.body.updateMatrixWorld(true);
        target.set(faceoff.x,hold?(puck?.y??faceoff.handHeight??1.08):(faceoff.handHeight??1.08),faceoff.z);
        ref.body.worldToLocal(target);c.copy(target).lerp(new THREE.Vector3(-.26,1.03,.25),retract);
        // Pull the open palm up and clear of the puck before returning to the hip.
        const lift=Math.sin(Math.PI*retract);
        c.y+=.105*lift;c.z-=.075*lift;
        b.copy(a).lerp(c,.52);b.x-=.09;b.z-=.045;
      }else if(penaltySignal&&s===-1){b.set(-.30,1.72,.02);c.set(-.31,2.05,.03);}
      else if(signal){b.set(s*.49,1.43,.02);c.set(s*.73,1.43,.025);}
      else if(pointGoal&&s===-1){b.set(-.22,1.41,.31);c.set(-.20,1.40,.60);}
      else{b.z+=Math.sin(ref.phase+s)*.06*moving;c.z-=Math.sin(ref.phase+s)*.10*moving;}
      limb(arm.upper,a,b,.065);limb(arm.lower,b,c,.052);arm.hand.position.copy(c);
      if(arm.band){vA.copy(a).lerp(b,.38);vB.copy(a).lerp(b,.61);limb(arm.band,vA,vB,.068);}
    }
  }

  function update(state,dt=0){
    if(disposed)return;
    group.visible=!!state;playerBenches?.update(state,dt);
    if(playerBenches)playerBenches.group.visible=!!state&&state.mode!=='shootout';
    for(const referee of referees)referee.root.visible=!!state&&!state.warmup&&state.mode!=='shootout';
    if(!state)return;
    dt=state.paused?0:clamp(Number.isFinite(dt)?dt:0,0,.1);clock+=dt;
    if(lastState!==state){lastState=state;lastEventId=null;lastPhase=null;lastFaceoff=null;goalRemaining=0;goalSide=0;goalTeam=null;previousScore={...state.score};retreat=0;signalRemaining=0;}
    const event=state.event||{},newEvent=event.id!==lastEventId;
    const scored=state.score&&(['RUS','CAN'].find(team=>(state.score[team]||0)>(previousScore[team]||0)));
    if((newEvent&&event.type==='goal')||scored){
      goalTeam=event.type==='goal'&&event.team?event.team:scored;
      const explicit=event.goalX??event.goalSide??state.lastGoal?.goalX;
      goalSide=Math.sign(explicit??state.attack?.[goalTeam]??state.puck?.x??1)||1;
      goalRemaining=5.8;
    }else goalRemaining=Math.max(0,goalRemaining-dt);
    signalRemaining=newEvent&&['icing','offside'].includes(event.type)?1.6:Math.max(0,signalRemaining-dt);
    if(state.score)previousScore={...state.score};lastEventId=event.id;
    const faceoff=state.faceoff||((state.phase==='faceoff')?{x:state.puck?.x||0,z:state.puck?.z||0,elapsed:0,dropTime:Infinity,handHeight:1.08,active:true}:null);
    const dropping=state.phase==='faceoff'&&faceoff?.active!==false;
    const entering=dropping&&(lastPhase!=='faceoff'||lastFaceoff!==faceoff);
    if(dropping)lastFaceoff=faceoff;
    if(lastPhase==='faceoff'&&!dropping)retreat=1.25;
    retreat=Math.max(0,retreat-dt);lastDrop=!!dropping;
    const px=state.puck?.x||0,pz=state.puck?.z||0;
    const targets=[{x:clamp(px-6,-24,24),z:-8.6},
      {x:clamp(px+9,-24,24),z:8.8},
      {x:-RINK.blueLineX-1.2,z:10.6},{x:RINK.blueLineX+1.2,z:-10.6}];
    if(dropping){targets[0]={x:faceoff.x+.35,z:faceoff.z-.54,heading:-.21};
      targets[1]={x:clamp(faceoff.x+9,-24,24),z:8.8};}
    else if(retreat>0&&lastFaceoff)targets[0]={x:clamp(lastFaceoff.x+1.55,-25,25),z:clamp(lastFaceoff.z-3.85,-11,11)};
    if(goalRemaining>0&&!dropping)targets[0]={x:goalSide*22.4,z:5.3,heading:goalSide>0?Math.PI/2:-Math.PI/2};
    for(let i=0;i<4;i++){
      const target=targets[i];
      // Officials are visual, so keep them outside player traffic rather than
      // introducing invisible physics obstacles. Faceoff drop has fixed staging.
      if(!(i===0&&dropping))for(const player of state.players||[]){
        const dx=target.x-player.x,dz=target.z-player.z,d=Math.hypot(dx,dz);
        if(d<1.75){target.z+=Math.sign(dz||((i%2)*2-1))*(1.75-d);}
      }
      // The other three officials also start at their marks, clear of the draw.
      walkRef(referees[i],target,dt,entering);
      poseRef(referees[i],dt,{drop:i===0&&dropping,faceoff,puck:state.puck,
        signal:i>1&&signalRemaining>0,penaltySignal:i===1&&!!state.delayedPenalty&&state.phase==='playing',pointGoal:i===0&&goalRemaining>0&&!dropping});
      referees[i].visual?.update(referees[i],dt);
    }
    for(const lamp of lamps){const on=goalRemaining>0&&lamp.side===goalSide;
      const glow=on?(1.6+.25*Math.sin(clock*7)):0;lamp.glass.emissiveIntensity=glow;lamp.light.intensity=on?2.0:0;
      lamp.glass.color.setHex(on?0x6e030b:0x4a0710);}
    lastPhase=state.phase;
  }
  function setQuality(quality){
    
  }
  function dispose(){
    if(disposed)return;disposed=true;playerBenches?.dispose();group.removeFromParent();
    for(const referee of referees)referee.visual?.dispose?.();
    for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();
    
  }
  function setRefereeFactory(factory){
    referees.forEach((referee,index)=>{
      referee.visual?.group.removeFromParent();referee.visual?.dispose?.();
      const visual=factory(index);if(!visual)return;
      for(const child of referee.root.children)child.visible=false;
      referee.visual=visual;referee.root.add(visual.group);visual.update(referee,0);
    });
  }
  function setPlayerBenches(system){playerBenches?.dispose();playerBenches=system;if(system)group.add(system.group);}
  return {group,update,cullAudience(){},setQuality,setRefereeFactory,setPlayerBenches,dispose,get playerBenches(){return playerBenches;},debug:{
    get refereeCount(){return referees.length;},get crowdCount(){return activeCount;},get totalCrowdCount(){return 0;},
    get goalSide(){return goalSide;},get goalRemaining(){return goalRemaining;},
    get faceoffActive(){return lastDrop;},get refereePositions(){return referees.map(r=>({x:r.x,z:r.z}));},
    get dropHand(){referees[0].root.updateMatrixWorld(true);return referees[0].arms[0].hand.getWorldPosition(new THREE.Vector3()).toArray();},
    get lamps(){return lamps.map(l=>({side:l.side,intensity:l.light.intensity}));},
    get crowdPositions(){return spectators.slice(0,activeCount).map(({x,y,z})=>({x,y,z}));}
  }};
}
