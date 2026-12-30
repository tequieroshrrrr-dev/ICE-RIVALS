// The last visible segment of flight and the physics sweep use the same
// frontal plane, measured from the goalkeeper along the coverage heading.
const depth=.495;
const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v));
function smooth(v){v=clamp(v);return v*v*(3-2*v)}

// Restrict the sweep to an existing hand candidate. A post, an earlier
// deflection, a goal or another player can end the flight before this call.
export function handEntry70(p,q,contact,oldX,oldY,oldZ){
 if(!contact?.gloveReach||!p.motion33||!p.ir40||!p.keeper68)return null;
 const {cosine:c,sine:s,forward:f}=contact;
 const vn=c*q.vx+s*q.vz;
 if(vn>=-4)return null;
 const start=(oldX-p.x)*c+(oldZ-p.z)*s;
 if(start<depth||f>=depth||start-f<1e-6)return null;
 const u=(start-depth)/(start-f),x=oldX+(q.x-oldX)*u,z=oldZ+(q.z-oldZ)*u,y=oldY+(q.y-oldY)*u;
 const lateral=(x-p.x)*s-(z-p.z)*c;
 if(Math.abs(lateral)<=.23||Math.abs(lateral)>=.72||y<.43||y>1.25||lateral*contact.lateral<=0)return null;
 return {x,y,z,forward:depth,lateral,u};
}

// A cut across the slot may change the required hand before the original
// arm has settled. Keep both envelopes independent. Record only scalars so
// a seek in the replay does not require the preceding animation frames.
const catcher=['meet','markX','markY','markZ','retain','braceHand'];
const blocker=['deflect','deflectX','deflectY','deflectZ','blockTail','braceBlock'];
function trackHand(k,fields,dt,catching){
 const [amount,mx,my,mz,tail,braceKey]=fields;
 const w=k[amount];
 if(!w&&!k[tail]&&!goal.weight)return;
 if(goal.weight){
  const limit=w?dt*(goal.impact?8.8:6.7):Infinity;
  k[mx]+=clamp(goal.x-k[mx],-limit,limit);
  k[my]+=clamp(goal.y-k[my],-limit,limit);
  k[mz]+=clamp(goal.z-k[mz],-limit,limit);
  if(goal.impact)k[tail]=.17;
 }
 let weight=goal.weight,brace=goal.brace;
 if(!goal.impact&&k[tail]>0){
  k[tail]=Math.max(0,k[tail]-dt);
  weight=Math.max(weight,smooth(k[tail]/.17));
  brace=Math.max(brace,smooth(k[tail]/.17));
 }
 k[braceKey]=brace;
 k[amount]+=clamp(weight-w,-dt*(catching?6:4.7),dt*(catching?11:8.6));
 if(k[amount]<1e-6)k[amount]=0;
}
const goal={x:0,y:0,z:0,weight:0,brace:0,impact:false};
export function followHand70(p,s,k,dt,hit){
 if(k.meet===undefined)for(const key of [...catcher,...blocker])k[key]=0;
 k.contact70=0;
 const q=s.puck,c=Math.cos(p.heading),sn=Math.sin(p.heading);
 const vx=q.vx*c+q.vz*sn;
 let mark=null,eta=0;
 const actual=hit===1&&p.saveTarget&&p.action==='save'&&!p.saveAnticipating;
 if(actual){
  mark=p.saveTarget;
 }else if(!p.saveCaught&&p.action!=='pass'&&s.phase==='playing'&&!q.owner&&!p.goalieScreened&&vx< -2&&q.vx*q.vx+q.vz*q.vz>4.5*4.5){
  const reach=(q.x-p.x)*c+(q.z-p.z)*sn;
  eta=(depth-reach)/vx;
  if(eta>0&&eta<.205)mark={x:q.x+eta*q.vx,y:q.y+eta*(q.vy-4.905*eta),z:q.z+eta*q.vz};
 }
 if(!mark&&!k.meet&&!k.deflect)return;
 const side=p.shootsCatches==='R'?-1:1;
 let useCatcher=true;
 goal.weight=0;goal.brace=0;goal.impact=false;
 if(mark){
  const x=mark.x-p.x,z=mark.z-p.z;
  const lateral=x*sn-z*c,w=Math.abs(lateral);
  if(w>.12&&w<.93&&mark.y>.37&&mark.y<1.38&&(x*c+z*sn)>.1){
   useCatcher=lateral*side>0;
   goal.weight=smooth((.205-eta)/.12)*smooth((w-.12)/.085)*smooth((.93-w)/.20)*
     smooth((mark.y-.37)/.06)*smooth((1.38-mark.y)/.13);
   goal.x=x;goal.y=mark.y;goal.z=z;
   goal.brace=goal.weight*smooth((.042-eta)/.04);
   goal.impact=actual&&w>.23&&w<.72&&mark.y>=.43&&mark.y<=1.25;
   if(goal.impact)k.contact70=1;
  }
 }
 trackHand(k,useCatcher?catcher:blocker,dt,useCatcher);
 goal.weight=0;goal.brace=0;goal.impact=false;
 trackHand(k,useCatcher?blocker:catcher,dt,!useCatcher);
}
