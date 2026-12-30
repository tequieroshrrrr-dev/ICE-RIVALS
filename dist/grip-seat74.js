// Metres. The little finger's inner roll is centred 41 mm from the
// grip, splayed by 1 mm. Seat the lining on tape before the flared knob.
// In a blended swing the projected shaft is shorter than its bind pose.
// The reach solver and the glove sockets must use the same axial stop.
export function gripSeat74(actor,slide){
 const knob=actor.handleStop74;
 let stop=.004;
 if(knob){
  const m=actor.bones[10].matrix.elements;
  const {x,y,z}=knob.axis;
  const scale=Math.hypot(m[0]*x+m[4]*y+m[8]*z,m[1]*x+m[5]*y+m[9]*z,m[2]*x+m[6]*y+m[10]*z);
  stop=Math.min(stop,knob.start*scale-.0515);
 }
 return Math.max(actor.drawGrip56?-.359:-.014,Math.min(slide,stop));
}
