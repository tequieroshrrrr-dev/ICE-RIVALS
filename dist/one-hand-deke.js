// Original procedural targets for a top-hand-only puck sweep. This is not MoCap.
// Canonical right shot, rig local +X anatomical left, +Z forward, metres.
// Motion and native owned-puck contact consume this same blade working point.
export const ONE_HAND_DEKE_DURATION=1.45;
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
const ease=n=>{n=clamp(n);return n*n*n*(n*(n*6-15)+10);};
const TOP=[.22,1.12,.34],BOTTOM=[-.72,.038,.90];
const keys=[
  {time:0,top:TOP,bottom:BOTTOM},
  {time:.30,top:TOP,bottom:BOTTOM},
  {time:.62,top:[.12,1.12,.44],bottom:[-1.02,.038,.98]},
  {time:.98,top:[.22,1.12,.24],bottom:[-.12,.038,1.34]},
  {time:1.22,top:TOP,bottom:BOTTOM},
  {time:ONE_HAND_DEKE_DURATION,top:TOP,bottom:BOTTOM},
];

export function sampleOneHandDeke(elapsed=0,{duration=ONE_HAND_DEKE_DURATION,entryShift=0,exitShift=entryShift}={}){
  duration=Number.isFinite(duration)&&duration>0?duration:ONE_HAND_DEKE_DURATION;
  const t=clamp((Number.isFinite(elapsed)?elapsed:0)/duration)*ONE_HAND_DEKE_DURATION;
  let index=0;while(index<keys.length-2&&t>keys[index+1].time)index++;
  const a=keys[index],b=keys[index+1],weight=ease((t-a.time)/(b.time-a.time));
  const blend=name=>a[name].map((value,i)=>value+(b[name][i]-value)*weight);
  const bottom=blend('bottom'),desiredTop=blend('top');
  const safeShift=value=>clamp(Number.isFinite(value)?value:0,-.25,.84);
  const shift=safeShift(entryShift)*(1-ease(t/.30))+safeShift(exitShift)*ease((t-1.18)/.27);
  bottom[0]+=shift;desiredTop[0]+=shift*.14;desiredTop[2]+=shift*.20;
  const axis=desiredTop.map((value,i)=>value-bottom[i]),length=Math.hypot(...axis);
  const top=bottom.map((value,i)=>value+axis[i]*1.55/length);
  const releaseWeight=ease((t-.06)/.24)*(1-ease((t-1.18)/.27));
  const palmWeight=ease((t-.14)/.16)*(1-ease((t-1.18)/.20));
  const fingerWeight=ease((t-.06)/.08)*(1-ease((t-1.38)/.07));
  return {top,bottom,releaseWeight,
    // Open before withdrawing through the open side of the actual glove;
    // return the palm before closing. Reflect local X once for a left shot.
    palmOffset:[-.34,-.09,-.22].map(value=>value*palmWeight),offsetSpace:'glove',
    curl:.65-.47*fingerWeight,
    phase:t<.30?'Освободить нижнюю руку':t<.62?'Вынос шайбы одной рукой':t<.98?'Обманная перекладка одной рукой':t<1.22?'Возврат клюшки':'Вернуть нижнюю руку в хват',
    elapsed:t/ONE_HAND_DEKE_DURATION*duration,duration,progress:t/ONE_HAND_DEKE_DURATION,shaftLength:1.55};
}

/** The same native and rendered blade return after retained-possession cancel. */
export function sampleOneHandDekeRecovery(recovery){
  if(!recovery)return null;
  const duration=Number.isFinite(recovery.duration)&&recovery.duration>0?recovery.duration:.30;
  const elapsed=clamp(Number.isFinite(recovery.elapsed)?recovery.elapsed:0,0,duration),weight=ease(elapsed/duration);
  const from=sampleOneHandDeke(recovery.elapsedAtCancel,{duration:recovery.actionDuration,entryShift:recovery.entryShift,exitShift:recovery.cancelledExitShift??recovery.exitShift});
  const to=sampleOneHandDeke(ONE_HAND_DEKE_DURATION,{entryShift:recovery.exitShift,exitShift:recovery.exitShift});
  const mix=(a,b)=>a.map((value,i)=>value+(b[i]-value)*weight),bottom=mix(from.bottom,to.bottom),target=mix(from.top,to.top);
  const axis=target.map((value,i)=>value-bottom[i]),length=Math.hypot(...axis),top=bottom.map((value,i)=>value+axis[i]*1.55/length);
  const progress=elapsed/duration,palmWeight=1-ease(progress/.72),fingerWeight=ease((progress-.72)/.28);
  return {...from,top,bottom,releaseWeight:from.releaseWeight*(1-weight),palmOffset:from.palmOffset.map(value=>value*palmWeight),curl:from.curl+(.65-from.curl)*fingerWeight,elapsed,duration,progress,phase:'Вернуть клюшку и нижнюю руку после отмены'};
}
