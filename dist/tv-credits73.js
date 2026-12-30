// Capture only confirmed touches, on the simulation clock. The broadcast can
// pause, replay a shot several times or skip the celebration without ever
// writing into the game or mistaking a replay frame for a new possession.
function credit(p){
 return {id:p.id,team:p.team,nhlId:p.nhlId,portrait:p.portrait,name:p.name||p.lastName,number:p.number,position:p.position};
}

export function tvCredits73(){
 let match,starters,goal,owner,last,penalties,chain=[];
 function reset(){
  match=starters=goal=owner=last=penalties=null;
  chain.length=0;
 }
 function touch(e,id){
  if(!id||chain.at(-1)?.id===id)return;
  const p=e.player(id);
  if(!p||p.team!==chain.at(-1)?.team)chain.length=0;
  if(!p)return;
  chain.push(credit(p));
  if(chain.length>3)chain.shift();
 }
 function observe(e){
  const s=e?.state;
  if(!s||s.shootout||s.academy)return;
  if(s!==match){
   reset();
   match=s;
   if(s.warmup||s.phase==='faceoff'&&s.period===1&&s.timeLeft===e.periodSeconds){
    const players=e.opening?.players||s.players;
    starters=['RUS','CAN'].map(team=>players.filter(p=>p.team===team).map(credit));
   }
  }
  if(s.phase==='playing'){
   starters=goal=null;
   penalties=s.penalties;
   const id=s.puck.owner,t=e.lastTouch;
   if(id!==owner){owner=id;touch(e,id);}
   // A one-timer or a deflection may never have a tick of ownership.
   // A poke or rebound without control does not establish possession.
   if(last!==t){
    last=t;
    if(t&&(e.passContext?.passerId===t||e.shotTeam&&e.lastShooter===t||e.tipContact?.id===t))touch(e,t);
   }
  }else if(s.phase==='goal'){
   if(goal)return;
   const team=s.event?.team||s.goalCelebration?.team;
   const p=e.player(e.lastTouch);
   // The celebration's lead skater is sometimes just the closest player.
   // Require the same evidence used by scoreGoal before crediting anyone.
   const scorer=p&&p.team===team&&s.scorer&&(p.lastName||p.name)===s.scorer?credit(p):null;
   const assists=[];
   if(scorer){
    touch(e,scorer.id);
    for(let i=chain.length-2;i>=0;i--){
     const a=chain[i];
     if(a.id!==scorer.id&&!assists.some(b=>b.id===a.id))assists.push(a);
    }
   }
   // Mirror the scoreboard's round-up of time left, even at 0:00.
   const elapsed=Math.round(e.periodSeconds*e.clockScale)-Math.ceil(s.timeLeft*e.clockScale);
   // expirePenalty replaces the array. A minor removed with time still
   // left means the goal ended that penalty. Expiry on the same tick
   // sets remaining to zero first, and must not generate a power-play tag.
   const powerPlay=!!penalties?.some(p=>p.team!==team&&!p.waiting&&p.remaining>0&&!s.penalties.includes(p));
   goal={team,scorer,assists,period:s.period,elapsed,powerPlay};
  }else{
   owner=last=goal=penalties=null;
   chain.length=0;
  }
 }
 return {observe,reset,get starters(){return starters;},get goal(){return goal;}};
}
