/** RAF timestamps can precede a UI event's performance.now() after play/record. */
export function motionFrameTiming(now,last){
 const current=Number.isFinite(now)?now:last,previous=Number.isFinite(last)?last:current;
 return {last:Math.max(current,previous),dt:Math.max(0,Math.min(.1,(current-previous)/1000))};
}
