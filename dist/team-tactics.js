import {RINK} from './rink.js';
import {readRush,rushFeed} from './rush-ai63.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const distance=(p,x,z)=>Math.hypot(p.x-x,p.z-z);
const free=(p,s,now)=>!p.stun && !(p.shiftEntryUntil>now) &&
  (!p.lineChangeId || s.lineChanges.some(c=>c.id===p.lineChangeId && c.suspended));

// Decisions are made from a single snapshot, before any of the ten skaters
// moves. Only the player winning the race is allowed to pursue the puck.
export class FiveManTactics {
  rush(s,carrier,now){
    if(this.rushTime!==now||this.rushOwner!==carrier){
      this.rushTime=now;this.rushOwner=carrier;
      this.rushPlan=readRush(s,carrier,now);
    }
    return this.rushPlan;
  }
  canFeed(s,p,rush){return rushFeed(s,p,rush)}
  constructor(){
    this.roles=new Map();
    this.side={RUS:1,CAN:-1};
    this.due=0;
  }
  plan(s,carrier,chasers,now,pass,screen){
    const puck=s.puck;
    const manual=s.cpuMatch?null:s.controlledId;
    if(now<this.due && this.owner===puck.owner && this.control===manual &&
       this.end===s.attack.RUS && this.feed===pass &&
       chasers.RUS.every(p=>this.roles.has(p)===free(p,s,now)) &&
       chasers.CAN.every(p=>this.roles.has(p)===free(p,s,now)))return this.roles;
    const prior=this.roles;
    this.roles=new Map();
    this.owner=puck.owner;this.control=manual;this.end=s.attack.RUS;this.feed=pass;
    this.due=now+.10;
    for(const team of ['RUS','CAN']){
      const dir=s.attack[team],attack=carrier?.team===team;
      const pool=chasers[team].filter(p=>free(p,s,now));
      const take=(p,target)=>{
        pool.splice(pool.indexOf(p),1);
        this.roles.set(p,target);
      };
      // Keep the side of play stable through stickhandling near centre ice.
      const z=carrier?carrier.z:puck.z;
      if(Math.abs(z)>1.65)this.side[team]=Math.sign(z);
      const side=this.side[team],u=dir*(carrier?carrier.x:puck.x);
      const assign=(role,depth,lane,defence=false)=>{
        if(!pool.length)return;
        let x=dir*clamp(depth,-24,24),tz=clamp(side*lane,-10.7,10.7);
        let best,cost=Infinity;
        for(const p of pool){
          const prev=prior.get(p);
          const d=Math.hypot(x-p.x-.28*p.vx,tz-p.z-.28*p.vz)
            + ((p.position==='D')!==defence?3:0) - (prev?.role===role?2.3:0);
          if(d<cost){best=p;cost=d;}
        }
        take(best,{role,x,z:tz,support:attack});
      };
      if(attack){
        if(pool.includes(carrier))take(carrier,{role:'carrier'});
        // Keep the existing screen and blue-line entry rules in supportPosition.
        const center=screen?.enabled&&screen.team===team&&pool.find(p=>p.id===screen.centerId);
        if(center)take(center,{role:'screen',support:true});
        if(u>RINK.blueLineX+1){
          if(!center)assign('slot',u>17?20.5:Math.min(21,u+4.8),Math.abs(z)<3?-5.7:-2.2);
          assign('circle',clamp(u-1,14.4,18.3),Math.abs(z)>3?-7.7:7);
          assign('point',11.9,6.1,true);
          assign('cover',10.6,-5.7,true);
        }else{
          // On the breakout offer a short outlet, stretch the opposite wing
          // and leave a staggered pair behind the play through neutral ice.
          if(!center)assign('outlet',u+4.5,Math.abs(z)>4?.6:7);
          assign('wing',u+(u<-9?7:3.3),-7.5);
          assign('cover',Math.max(-23,u-5.8),-4.9,true);
          assign('point',Math.max(-21,u-3.8),Math.abs(z)>5?2.5:6.5,true);
        }
        continue;
      }
      if(!pool.length)continue;
      const lead=carrier ? .18 : .24;
      const target=carrier||puck;
      const px=clamp(target.x+lead*target.vx,-28,28),pz=clamp(target.z+lead*target.vz,-11.7,11.7);
      let press,best=Infinity;
      for(const p of pool){
        const d=distance(p,px,pz);
        const receiver=!carrier && pass?.team===team && pass.targetId===p.id &&
          now-pass.releasedAt<1.6 && (p.x-puck.x)*puck.vx+(p.z-puck.z)*puck.vz>0;
        const score=receiver?-100:d-(prior.get(p)?.pressure?1.35:0)
          +(p.id===manual?(distance(p,puck.x,puck.z)<3?-3:10):0);
        if(score<best){best=score;press=p;}
      }
      take(press,{role:carrier?'pressure':'retrieve',pressure:true});
      if(!carrier){
        // The second forward waits for a bounce on a different passing lane.
        assign('support',u-2.8,Math.abs(z)>4?Math.abs(z)-4.5:Math.abs(z)+4.2);
        assign('high',Math.max(-23,u-8.5),-4.2,true);
        assign('low',Math.max(-22,u-7.2),5.5,true);
        assign('wide',u+1.6,-7.2);
      }else if(u < -12){
        // Protect the slot and the far post, keep two high outlets covered.
        assign('slotDefence',-22.1,Math.abs(z)>3?1.9:3.5,true);
        assign('farPost',-20.6,-3.1,true);
        assign('strong',-15.5,Math.abs(z)>4?3.2:6.6);
        assign('weak',-14.2,-5.1);
      }else{
        // 1-2-2: one pressure skater, two deny lanes, two cover depth.
        assign('strong',u-4.9,clamp(Math.abs(z)*.6+3.1,4,8.5));
        assign('weak',u-5.9,-4.4);
        assign('low',u-10.1,4.7,true);
        assign('high',u-11.9,-3.8,true);
      }
    }
    return this.roles;
  }
}

// Predict closest approach along the two paths. Bias the steering input
// only. The regular skate controller still enforces turning and acceleration.
export function steerTraffic(s,p,mx,mz,sprint,now,pass){
  const puck=s.puck;
  const carrying=puck.owner===p.id;
  const receiving=!puck.owner&&pass?.targetId===p.id&&now-pass.releasedAt<1.6;
  const nearPlay=distance(p,puck.x,puck.z)<3.3;
  if(carrying||p.action==='check'||(receiving&&nearPlay))return [mx,mz];
  const cap=sprint?8.7:6.6;
  const vx=.7*p.vx+.3*mx*cap,vz=.7*p.vz+.3*mz*cap;
  let ax=0,az=0,brake=0;
  for(const q of s.players){
    if(q===p || q.benchVaultUntil>now)continue;
    const same=q.team===p.team;
    if(!same&&(nearPlay||q.id===puck.owner||q.action==='check'||distance(q,puck.x,puck.z)<3))continue;
    const dx=q.x-p.x,dz=q.z-p.z,r2=dx*dx+dz*dz;
    if(r2>64||r2<.00001)continue;
    const ux=vx-q.vx,uz=vz-q.vz,approach=dx*ux+dz*uz;
    if(approach<=0&&r2>1.8)continue;
    const t=clamp(approach/(ux*ux+uz*uz+.01),0,same ? .62 : .47);
    const cx=dx-t*ux,cz=dz-t*uz;
    const clearance=same?1.65:1.28;
    if(cx*cx+cz*cz>=clearance*clearance)continue;
    const d=Math.sqrt(r2);
    const priority=q.goalie||q.id===puck.owner||(!s.cpuMatch&&q.id===s.controlledId)||
      q.id===pass?.targetId||q.shiftEntryUntil>now;
    // At a head-on meeting both take the same relative side. When the
    // paths already miss, widen that gap instead of crossing over.
    const cross=(dx*uz-dz*ux)/d;
    const side=Math.abs(cross)<.25?1:Math.sign(cross);
    const risk=(1-Math.hypot(cx,cz)/clearance)*(1-.55*t);
    const amount=risk*(priority?1.5:1.12);
    const back=clamp((1.72-d)/.86,0,1);
    ax+=(-dz*side*amount-dx*back)/d;
    az+=( dx*side*amount-dz*back)/d;
    if(mx*dx+mz*dz>0)brake=Math.max(brake,risk*(priority ? .91 : .64),back);
  }
  return [mx*(1-brake)+ax,mz*(1-brake)+az];
}
