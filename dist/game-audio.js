import {IntervalMusic} from './interval-music63.js';
import {clips} from './sound-bank.js';
const groups={iron:'metal',release:'stick',slap:'stick',back:'stick',pass:'stick',tap:'stick',stick:'stick',pocket:'mitt',pad:'mitt',block:'mitt',rink:'mitt',check:'body',boards:'body',wood:'body',glass:'body',edge:'edge',brake:'edge',horn:'siren',buzzer:'siren',short:'ref',long:'ref',whistle:'ref',home:'fans',away:'fans',rinksides:'fans',reaction:'fans',voice:'call',ambience:'room'};
import {drain,selectReaction} from './rink-cues.js';

// All club, arena and vehicle audio is local. See assets/rink28/CREDITS.txt.
export const bank='iron short whistle long release slap back pass tap rink pocket pad block stick glass wood boards check horn home away stands glide edge brake chant bench buzzer rinksides motor'.split(' ');
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
export class GameAudio {
 constructor(){
  this.interval=new IntervalMusic();this.seq={};this.buffers={};this.loops={};this.active=new Set();this.after={};this.pan=0;
  this.nextChant=17;this.duck=0;this.nextEdge=0;this.alternate=0;
 }
 unlock(){
  if(!this.ctx){
   const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
   try{this.prepare(new C());}catch(e){console.warn('Звук арены',e);return;}
  }
  if(['suspended','interrupted'].includes(this.ctx.state))this.ctx.resume().catch(()=>{});
 }
 prepare(c,load=async name=>{
  const r=await fetch(new URL((name.startsWith('@')?'./assets/sound2/'+name.slice(1):'./assets/rink28/'+name)+'.mp3',import.meta.url));
  if(!r.ok)throw Error(r.status);
  return r.arrayBuffer();
 }){
  this.ctx=c;this.master=c.createGain();
  const limit=c.createDynamicsCompressor();
  limit.threshold.value=-9;limit.knee.value=6;limit.ratio.value=8;limit.attack.value=.004;limit.release.value=.15;
  // Reserve headroom for short transients that get through the compressor attack.
  const trim=c.createGain(),peak=c.createWaveShaper();trim.gain.value=.42;
  peak.curve=Float32Array.from({length:4097},(_,i)=>{
   const x=(i-2048)/1024;
   return Math.abs(x)<=.62?x:Math.sign(x)*(.62+.28*Math.tanh((Math.abs(x)-.62)/.28));
  });
  this.mix=peak;this.master.connect(limit).connect(trim).connect(peak).connect(c.destination);
  this.master.gain.value=this.muted?0:.86;
  this.ready=Promise.all([...bank,...Object.keys(clips).map(k=>"@"+k)].map(async k=>{
   try{
    this.buffers[k]=await c.decodeAudioData(await load(k));
    if(['stands','glide','motor'].includes(k))this.loops[k]=this.sample(k,0,0,1,true);
   }catch(e){console.warn('Не загрузился звук',k,e);}
  }));
  return this.ready;
 }
 setMuted(v){
  if(this.muted===!!v)return;
  this.muted=!!v;
  if(v&&this.ctx){this.interval.stop();this.fade();}
  if(this.master)this.master.gain.setTargetAtTime(v?0:.86,this.ctx.currentTime,.015);
 }
 setPlaying(v){this.playing=!!v;}
 sample(key,vol,pan=0,rate=1,loop=false,delay=0,range=null){
  const c=this.ctx,group=groups[key],data=!loop&&this.buffers['@'+group];
  if(!c||(!data&&!this.buffers[key]))return;
  let segment;
  if(data){
   const list=clips[group], [start,n]=range||[0,list.length],id=group+':'+start;
   const index=this.seq[id]||0;this.seq[id]=index+1;segment=list[start+index%n];
  }
  const src=c.createBufferSource(),g=c.createGain(),p=c.createStereoPanner();
  src.buffer=data||this.buffers[key];src.loop=loop;src.playbackRate.value=rate;
  g.gain.value=vol;p.pan.value=pan;src.connect(g).connect(p).connect(this.master);
  if(!loop){
   const voice={src,g,key};this.active.add(voice);
   src.onended=()=>this.active.delete(voice);
  }
  if(segment)src.start(c.currentTime+delay,...segment);
  else src.start(c.currentTime+delay);return {src,g};
 }
 fade(keys){
  const now=this.ctx.currentTime;
  for(const v of this.active)if(!keys||keys.includes(v.key)){
   v.g.gain.setTargetAtTime(0,now,.035);v.src.stop(now+.16);this.active.delete(v);
  }
 }
 level(k,value,rate=1){
  const loop=this.loops[k];if(!loop)return;
  if(loop.vol!==value){loop.vol=value;loop.g.gain.setTargetAtTime(value,this.ctx.currentTime,k==='stands'?.32:.085);}
  if(loop.rate!==rate){loop.rate=rate;loop.src.playbackRate.setTargetAtTime(rate,this.ctx.currentTime,.12);}
 }
 frame(s,camera,dt=0,vehicle=null){
  this.interval.sync(this,s);
  const events=s?drain(s):[],reaction=s?selectReaction(s,events):null;
  if(!this.ctx)return;
  const now=this.ctx.currentTime,e=camera?.matrixWorld?.elements;
  const pan=q=>clamp(((q?.x||0)*(e?.[0]??1)+(q?.z||0)*(e?.[8]||0))/29,-.79,.79);
  if(this.state!==s){
   this.wasPaused=false;this.fade();this.after={};this.duck=0;this.nextChant=now+16;this.state=s;this.danger=0;this.opening59=null;this.lastReaction=null;
  }
  const live=s?.phase==='playing'&&!s.paused&&!vehicle;
  this.pan=pan(s?.puck);
  if(s?.paused&&!this.wasPaused)this.fade();
  this.wasPaused=!!s?.paused;
  if(!s?.paused&&!this.muted){
   for(const ev of events)this.play(ev.type,pan(ev),ev.detail,ev.speed);
   // Use the existing crowd recordings. During the entrance the aperture
   // opens first by one gate, then by the other, never after a skip.
   const entry=s?.warmup?.shot59;
   if(entry&&this.opening59!==entry.id&&this.buffers['@fans']){
    if(entry.id==='home'||entry.id==='away'){
     this.fade(['reaction']);
     this.sample('reaction',.23,entry.team==='CAN'?.45:-.45,1,false,.09,[6,6]);
    }
    this.opening59=entry.id;
   }else if(!entry&&this.opening59){
    this.opening59=null;this.fade(['reaction']);
   }
   const side=reaction?.team==='CAN'?.45:-.45;
   const type=reaction?.type;
   if(type&&type!=='goal'&&(now>=(this.after.fans||0)||(['save','post'].includes(type)&&this.lastReaction!==type))&&now>=this.duck-0.01&&this.buffers['@fans']){
    const ranges={save:[6,6],shot:[18,6],post:[12,6],hit:[6,6],'shot-block':[6,6]};
    if(ranges[type]){
     const volume=type==='post'?.31:type==='save'?clamp(reaction.speed*.013,.12,.36):type==='shot'?.115:.17;
     this.fade(['reaction']);this.sample('reaction',volume,side,1,false,.11,ranges[type]);this.lastReaction=type;this.after.fans=now+1.35;
    }
   }
   if(s&&!vehicle&&this.buffers['@room']&&now>=(this.after.room||0)){
    this.sample('ambience',.075);this.after.room=now+5.25;
   }
   if(live&&this.buffers['@call']&&now>=this.duck&&now>=(this.after.call||0)){
    const call=events.find(v=>['pass','shot','save','hit','poke'].includes(v.type));
    if(call){const start={pass:0,shot:10,save:20,hit:15,poke:5}[call.type];
     this.sample('voice',.24,pan(call),1,false,.08,[start,5]);this.after.call=now+5.5;}
   }
  }
  const speed=(live||s?.warmup&&!s.paused&&!vehicle)?Math.max(0,...s.players.map(p=>Math.hypot(p.vx,p.vz))):0;
  const drive=Math.round(clamp(speed/9,0,1)*16)/16;
  this.level('glide',drive*.19,.84+drive*.26);
  const motor=Math.round(clamp((vehicle?.speed||0)/11,0,1)*16)/16;
  this.level('motor',vehicle?.running?.17+motor*.19:0,.74+motor*.42);
  const danger=live&&Math.abs(s.puck.x)>19&&Math.abs(s.puck.z)<7;
  if(danger&&!this.danger&&now>=(this.after.rush||0)){
   this.after.rush=now+10;
   if(!this.buffers['@call']&&now>=this.duck&&!this.muted)this.sample('bench',.17,this.pan*.25);
  }
  this.danger=danger;
  const volume=vehicle?.07:!s ? .09:s.paused?.05:now<this.duck?.12:danger?.55:live?.37:.25;
  this.level('stands',volume);
  if(!live||this.muted)return;
  if(now>this.nextChant&&now>=Math.max(this.duck,this.after.fans||0)&&!danger&&
     s.puck.owner&&!s.delayedPenalty&&!s.delayedOffside&&!s.goaliePossession&&s.timeLeft>4){
   this.nextChant=now+35+Math.random()*20;this.sample('chant',.23);
  }
  if(now>=this.nextEdge){
   const skater=s.players.find(p=>!p.goalie&&p.skateBrake>.55&&Math.hypot(p.vx,p.vz)>1.5);
   if(skater){this.sample(this.alternate++%2?'edge':'brake',.4,pan(skater));this.nextEdge=now+.46;}
  }
 }
 play(type,pan=this.pan,detail='',speed=0){
  if(!this.ctx||this.muted)return;
  const now=this.ctx.currentTime;
  const allow=(key,seconds)=>{
   if((this.after[key]||0)>now)return false;
   this.after[key]=now+seconds;return true;
  };
  const at=(key,v,r=1)=>this.sample(key,v,pan,r);
  const force=clamp(.65+speed*.016,.65,1.12);
  switch(type){
   case 'goal':
    if(!allow('goal',1))break;
    this.fade(['reaction','voice','chant','bench','rinksides','short','long','whistle']);
    this.duck=now+4.5;
    this.sample(detail==='CAN'?'away':'home',.68,detail==='CAN'?.42:-.42,1,false,.06,[0,6]);
    this.sample('horn',.42,0,1,false,.24);break;
   case 'period':case 'overtime':case 'final':
    this.fade(['chant','bench','voice','reaction']);if(type==='final'&&this.buffers['@fans'])this.sample('reaction',.64,detail==='CAN'?.45:-.45);this.duck=now+3;
    if(allow('buzzer',2))this.sample('buzzer',.55);break;
   case 'post':
    if(!allow('metal',.12))break;
    at('iron',1.22,detail==='bar'?1.105:1);
    if(!this.buffers['@fans']&&now>=this.duck)this.sample('bench',.23,0,1,false,.14);break;
   case 'whistle':case 'freeze':case 'icing':case 'offside':case 'penalty':
    if(allow('ref',.8)){
     this.fade(['chant','rinksides','voice','reaction']);if(type==='penalty'&&this.buffers['@fans'])this.sample('reaction',.26,detail==='CAN'?-.45:.45,1,false,.14,[12,6]);this.duck=now+1.4;
     this.sample(type==='penalty'?'long':type==='freeze'?'short':'whistle',.44,0);
    }break;
   case 'shot':
    if(allow('shot',.06))at(detail==='slapshot'?'slap':detail==='backhand'?'back':'release',force);break;
   case 'board':
    if(allow('boards',.13))at(detail==='glass'?'glass':speed>14?'wood':'boards',force*.86);break;
   case 'save':
    if(allow('save',.095)){
     at(detail==='blocker'?'rink':(['stick','pad','pocket','block'].includes(detail)?detail:'pad'),force);
     if(!this.buffers['@fans']&&speed>18&&allow('spectators',3))this.sample('rinksides',.125,pan*.2,1,false,.12);
    }break;
   case 'shot-block':at('block',.71);break;
   case 'hit':case 'check':if(allow('check',.19))at('check',.81);break;
   case 'pass':case 'poke':case 'deflection':case 'play':
    if(allow('sticks',.052))at(type==='pass'?'pass':'tap',type==='play'?.39:.57);break;
   case 'menu':this.sample('tap',.2);break;
  }
 }
}
