/** Replay and the live goal stoppage are independently skippable. */
export function skipGoalPresentation({engine,replay,kind='auto'}={}){
  if(kind!=='celebration'&&replay?.active){replay.skip();return 'replay';}
  if(kind==='replay')return null;
  if(engine?.state.phase!=='goal'||!engine.state.goalCelebration?.active)return null;
  // Clear the queued replay too, so it cannot appear after the next draw.
  replay?.skip();
  return engine.skipGoalCelebration()?'celebration':null;
}

/** Sample every frame, including normal play: a held action cannot skip a goal. */
export function readGamepadPresentationSkip(pads,wasHeld=false){
 const held=Array.from(pads||[]).some(p=>p?.connected&&p.mapping==='standard'&&[0,1,9].some(n=>p.buttons?.[n]?.pressed));
 return {held,pressed:held&&!wasHeld};
}
