// The two studio views share one native state and never advance it separately.
export function goalCelebrationInspectionViews(state,{scorerId,participantIds=[],seats=[],aspect=1.4}={}){
  const players=state?.players||[],ids=new Set(participantIds),line=players.filter(p=>ids.has(p.id));
  const scorer=players.find(p=>p.id===scorerId)||line[0]||players[0]||{x:0,z:0};
  const points=[...line,...seats];if(!points.length)points.push(scorer);
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
  const spanX=Math.max(...xs)-Math.min(...xs)+4,spanZ=Math.max(...zs)-Math.min(...zs)+4;
  const distance=Math.max(17,spanZ*1.35,spanX/(Math.max(.6,aspect)*.65));
  return {
    side:{position:[scorer.x-4,3.8,scorer.z+5.8],target:[scorer.x,1.35,scorer.z-.25],fov:35},
    nhl:{position:[cx-distance*.25,distance*.8,cz+distance],target:[cx,.65,cz],fov:42},
  };
}

export function goalCelebrationInspectionStages(trace,fps=30){
  return trace.stages.map(stage=>({...stage,time:stage.time===0?0:Math.min(Math.ceil(trace.duration*fps)/fps,Math.ceil((stage.time+1e-8)*fps)/fps)}));
}

/** Warm only the complete active lines and actual front-row contact actors. */
export function goalCelebrationPreparationTeams(trace,rosters){
  const wanted=new Set([...trace.frames[0].state.players.map(p=>p.id),...trace.metrics.seats]);
  return Object.fromEntries(Object.entries(rosters).map(([team,data])=>[team,{...data,players:data.players.filter(p=>wanted.has(p.id))}]));
}
