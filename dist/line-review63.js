import {RINK} from './rink.js';
import {entryRunner} from './line-rules63.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const names={goal:'Гол',near:'Нет гола',icing:'Проброс',offside:'Офсайд'};
const length=5.8;

// Presentation only. Never infer a close goal from margin (always zero at crossing).
export function disputed(type,d,s){
  switch(type){
    case 'offside': return d.margin>=0 && d.margin<=.15;
    case 'near': return d.margin<0 && d.margin>=-.04;
    case 'goal': return RINK.goalHalfWidth-RINK.puckRadius-Math.abs(d.z)<=.04 ||
      RINK.goalHeight-RINK.puckHalfHeight-d.y<=.04 ||
      Math.abs(s.puck.vx)<2;
    case 'icing': return s.players.some(p=>!p.goalie && p.team!==d.team &&
      Math.hypot(p.x-d.line,p.z-d.z)<=1.2);
    default: return false;
  }
}
const cm=v=>(Math.abs(v)*100).toFixed(1).replace('.',',')+' см';

// Keep the final continuous approach in the goal lens. Large empty spans
// are common after a long shot. Do not edit the source recording or ruling.
export function reviewStart73({frames,start,end},line){
 let time=end;
 for(let i=frames.length-2;i>=0;i--){
   const frame=frames[i],q=frame.state.puck;
   if(Math.abs(q.x-line)>1.15||Math.abs(q.z)>1.32)break;
   time=frame.time;
 }
 return time<end?time:Math.max(start,end-1/90);
}

// The physics callback bookmarks the measurement. A delayed offside, an
// icing candidate or a close save alone must never stop the live rush.
export class LineReview {
  constructor(replay){this.replay=replay;this.reset();}
  reset(){
    this.pending={};this.current=null;this.last=null;this.elapsed=0;this.seen=-1;
    if(this.box)this.box.hidden=true;
  }
  bind(engine){
    this.reset();this.engine=engine;
    engine.onRuling=(type,data)=>{
      if(engine!==this.engine||engine.state.shootout||engine.state.phase!=='playing')return;
      if(!disputed(type,data,engine.state)){delete this.pending[type];return;}
      const older=this.pending[type];
      if(type==='near'&&older&&engine.elapsed-older.at<1&&older.data.margin>=data.margin)return;
      this.pending[type]={type,data,at:engine.elapsed,period:engine.state.period,
        clip:this.replay.lineClip(engine.state,data)};
    };
  }
  get active(){return !!this.current;}
  observe(){
    const e=this.engine,s=e.state;
    if(this.current||s.shootout||s.phase==='playing'||s.event?.id===this.seen)return;
    this.seen=s.event?.id;
    const type=s.event?.type;
    let item=this.pending[type];
    if(item&&item.data.team!==s.event.team)item=null;
    if(!item&&s.phase==='goalieStop')item=this.pending.near;
    if(!item&&s.phase==='penaltyStop')item=this.pending.near;
    this.pending={};
    if(!item||item.period!==s.period||item.type==='near'&&e.elapsed-item.at>1.5)return;
    if(item.type==='goal'||item.type==='near')item.showFrom=reviewStart73(item.clip,item.data.line);
    this.elapsed=0;this.current=item;this.last={type:item.type,...item.data};
  }
  skip(){
    if(!this.current)return false;
    this.current=null;if(this.box)this.box.hidden=true;return true;
  }
  update(dt){
    if(!this.current)return null;
    this.elapsed+=dt;
    if(this.elapsed>=length){this.skip();return null;}
    const {type,data:d,clip}=this.current;
    const progress=clamp((this.elapsed-.65)/3.2,0,1);
    const start=this.current.showFrom??clip.start;
    const time=start+(clip.end-start)*progress;
    const state=this.replay._sample(time,clip.frames);
    const skater=d.runner&&state.players.find(p=>p.id===d.runner.id);
    const runner=progress===1?d.runner:skater?entryRunner(skater,d.dir):null;
    const zone=type==='offside',net=type==='goal'||type==='near';
    const focus=zone?(d.runner.z+d.z)*.5:d.z;
    // The lens sits on the same x-plane as the line, looking along it.
    // For goal decisions a steep overhead view keeps both posts visible.
    // Leave the verdict panel clear of the far post in a nearly square window.
    const aspect=globalThis.innerWidth/globalThis.innerHeight;
    const shift=aspect>=1&&aspect<1.46?.37*d.dir:0;
    const camera=net?{position:[d.line-1.08*d.dir+shift,5.1,2.4*d.dir+shift*.45],target:[d.line+shift,0,shift*.45],fov:32,line:true,net:true}:
      {position:[d.line,zone?8.7:5.5,focus+d.dir*(zone?10:7)],target:[d.line,.08,focus],fov:zone?46:43,line:true};
    const view={active:true,state,camera,progress:this.elapsed/length,
      label:'ВИДЕОПРОСМОТР · '+names[type].toUpperCase(),playbackRate:progress===1||progress===0?0:(clip.end-start)/3.2,
      angleIndex:0,angleCount:1,line:true,runner,focus:progress,data:d,type};
    return view;
  }
  draw(view,hidden){
    if(!view?.line||hidden){if(this.box)this.box.hidden=true;return;}
    if(!this.box){
      this.box=document.createElement('aside');this.box.id='line-review63';
      this.box.innerHTML='<header><b>ICE RIVAL　/　ВИДЕОПРОСМОТР</b><span></span></header><strong></strong><canvas width="680" height="232"></canvas><p></p><button>Продолжить　›</button>';
      this.box.querySelector('button').onclick=()=>this.skip();
      document.body.append(this.box);
    }
    const box=this.box,{type,data:d,focus,runner,state}=view;
    box.hidden=false;
    const off=type==='offside',icing=type==='icing',frozen=focus===1;
    box.querySelector('span').textContent=frozen?'СТОП-КАДР':focus===0?'ЛИНИЯ':'× '+view.playbackRate.toFixed(3).replace('.',',');
    box.querySelector('strong').textContent=frozen?names[type]:off?'Вход в зону':icing?'Проброс':'Линия ворот';
    const reason=off?'№ '+d.runner.number+' · '+(d.runner.estimated?'оценка по корпусу':'край заднего конька')+' за синей на '+cm(d.margin):
      icing?'Шайба отправлена со своей половины. Первым коснулся соперник. Смена запрещена.':
      type==='near'?'До полного пересечения не хватило '+cm(d.margin):'Задний край шайбы пересёк линию в створе ворот.';
    box.querySelector('p').textContent=frozen?reason:off?'Сравниваем последний конёк и шайбу при входе в зону.':icing?'Камера вдоль лицевой линии. Смотрим путь шайбы.':'Проверяем, прошла ли шайба целиком.';
    const c=box.querySelector('canvas').getContext('2d');
    const net=!off&&!icing,puck=state.puck;
    const scale=net?(frozen?775:242):off?Math.min(150,270/Math.max(.4,d.margin)):55;
    const X=x=>340+(x-d.line)*d.dir*scale;
    const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
    const text=(s,x,y,color='#152c46')=>{c.font='bold 22px system-ui';c.fillStyle=color;c.fillText(s,x,y)};
    rect('#eaf3fa',0,0,680,232);rect('#d5e6f4',340,0,340,232);
    for(let x=40;x<680;x+=30)rect('#bcceda',x,221,2,11);
    rect(off?'#2672cb':'#cf1e43',336,0,4,232);
    text(off?'СРЕДНЯЯ ЗОНА':'ЛЁД',16,32);
    text(off?'ЗОНА АТАКИ':icing?'ЗА ЛИНИЕЙ':'ВОРОТА',362,32);
    const center=clamp(X(puck.x),-60,740),r=net?RINK.puckRadius*scale:10;
    const y=off?164:124;
    if(runner){
      const x=clamp(X(runner.x),4,663);
      rect('#182c48',x,76,Math.max(14,.28*scale),13);
      rect('#e26b1e',x-2,57,4,50);text('№ '+runner.number,clamp(x+6,10,593),65);
      if(frozen)rect('#e26b1e',344,97,Math.max(1,x-344),3);
    }
    c.beginPath();c.arc(center,y,r,0,Math.PI*2);c.fillStyle='#0a1628';c.fill();
    if(net){rect('#f27b27',center-r-2,y-40,4,80);}
    text(net?'ЗАДНИЙ КРАЙ':'ШАЙБА',clamp(center-48,12,net?482:560),y+(net?73:46));
    text(net&&frozen?'× 3,2':'СХЕМА',578,207,'#57718b');
  }
}
