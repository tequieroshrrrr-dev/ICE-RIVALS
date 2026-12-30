// Short-lived audio events stay outside saved state, replays and gameplay RNG.
const queues=new WeakMap();
export function cue(state,type,detail='',source=state.puck){
 let q=queues.get(state);
 if(!q)queues.set(state,q=[]);
 if(q.length>=32)q.shift();
 q.push({type,detail,team:state.event?.team,id:state.event?.id,x:source?.x||0,z:source?.z||0,speed:Math.hypot(source?.vx||0,source?.vz||0),vx:source?.vx||0,vz:source?.vz||0});
}
export function drain(state){
 const q=queues.get(state);
 return q?.length?q.splice(0):[];
}
const chosen=new WeakMap();
const priority=['faceoff','freeze','shot','hit','shot-block','save','post','delayed-penalty','offside','icing','penalty','goal','final'];
// A dump-in, shot into the corner or slow clearance can still make stick
// contact noise. Only a credible threat gets the collective intake of breath.
export function danger59(state,ev){
 const attack=state.attack?.[ev.team];
 if(ev.type!=='shot'||!attack)return true;
 const distance=26-attack*ev.x,forward=ev.vx*attack;
 return distance>0&&distance<=26&&forward>8&&Math.abs(ev.z+ev.vz*distance/forward)<2.7;
}
export function selectReaction(state,events){
 let best;
 for(const ev of events)if(priority.includes(ev.type)&&danger59(state,ev)&&(!best||priority.indexOf(ev.type)>=priority.indexOf(best.type)))best=ev;
 if(best){best.frameId=state.event?.id;chosen.set(state,best);}
 else if(events.some(ev=>ev.type==='shot'))chosen.set(state,{frameId:state.event?.id,type:'quiet'});
 return best;
}
export function crowdEvent(state){
 const v=chosen.get(state);
 return v&&v.frameId===state.event?.id?v:state.event;
}
