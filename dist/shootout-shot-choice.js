// Shootout CPU choices: three lanes, three heights and a quick low shot.
// Weights are gameplay heuristics, not measured NHL probabilities.
export const SHOOTOUT_SHOTS=Object.freeze([
  ...[-1,0,1].flatMap(lane=>['low','mid','high'].map(level=>Object.freeze({
    id:`${lane<0?'left':lane>0?'right':'center'}-${level}`,lane,level,
    aim:lane*.82,height:{low:.16,mid:.55,high:.96}[level],quick:false,
  }))),
  Object.freeze({id:'center-low-quick',lane:0,level:'low',aim:0,height:.12,quick:true}),
]);

export function chooseShootoutShot({shooter,goalie,goalX,random}){
  const depth=Math.max(1,Math.abs(goalX-shooter.x));
  const lateral=Number(shooter.vz)||0, side=Number(shooter.z)||0;
  const goalieZ=Number(goalie?.z)||0, goalieVZ=Number(goalie?.vz)||0;
  const speed=Math.hypot(shooter.vx||0,lateral);
  // Give open lanes a modest preference, but retain all choices so the
  // attacking player cannot become a deterministic shot-selection machine.
  const weights=SHOOTOUT_SHOTS.map(v=>{
    const target=v.aim*.82;
    const uncovered=Math.min(1,Math.abs(target-(goalieZ+goalieVZ*.08))/.9);
    const anglePenalty=Math.min(.6,Math.abs(side)/depth*.35);
    const acrossMotion=v.lane&&Math.sign(lateral)===v.lane?.12:0;
    const heightBias=v.level==='high'&&depth<5?.2:v.level==='low'&&depth>8?.2:0;
    const opportunity=1+uncovered*.45+acrossMotion+heightBias-(v.lane&&Math.sign(side)===-v.lane?anglePenalty:0);
    // A covered central lane is a poor default against a set goalie. Leave it
    // possible for five-hole attempts or when a lateral move opens the middle.
    const centerFactor=v.lane===0?(Math.abs(goalieZ+goalieVZ*.08)>.4?.8:.24):1;
    const levelFactor=v.level==='low'?1.45:1;
    return Math.max(.12,opportunity*centerFactor*levelFactor*(v.quick?.7:1));
  });
  const total=weights.reduce((a,b)=>a+b,0);let roll=Math.max(0,Math.min(.999999999,random()))*total,index=weights.length-1;
  for(let i=0;i<weights.length;i++){roll-=weights[i];if(roll<0){index=i;break;}}
  const shot=SHOOTOUT_SHOTS[index];
  const power=Math.min(.92,Math.max(.45,.58+speed*.025+(shot.quick?-.08:0)));
  const type=depth>9&&speed<2&&!shot.quick&&random()>.55?'slapshot':'shoot';
  const suffix=shot.quick?'quick':shot.level==='high'?'high':shot.level==='low'?'compact':Math.abs(lateral)>2?'sweep':'standard';
  const variant=`shot-${type==='slapshot'?'slap':'wrist'}-${suffix==='quick'&&type==='slapshot'?'compact':suffix}`;
  // Continuous small variations prevent ten templates from becoming ten
  // perfectly repeatable paths. They remain attempts, not guaranteed goals.
  const aim=Math.max(-.95,Math.min(.95,shot.aim+(random()-.5)*.10));
  const height=Math.max(.10,Math.min(1.06,shot.height+(random()-.5)*.14));
  return {...shot,aim,height,power,type,variant};
}
