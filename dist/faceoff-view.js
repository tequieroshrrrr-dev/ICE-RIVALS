// The draw uses the simulation clock, including pauses and the live skaters'
// release. Leave shootouts, inspections, explicit replay shots and the bench alone.
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
export function drawView(state,mode,aspect){
 const f=state?.faceoff;
 if(!f||state.shootout||state.penaltyTransit?.length||!['broadcast','close','top','nhl','ice73'].includes(mode))return null;
 const waiting=state.phase==='faceoff'&&f.active;
 const since=waiting?0:f.clockAtContact-state.timeLeft;
 if(!waiting&&!(state.phase==='playing'&&f.released&&since>=0&&since<.91))return null;
 const out=smooth((since-.10)/.81);
 // Settle on the circle, then ease in the last few metres as the linesman lets go.
 const remaining=waiting?f.duration-f.elapsed:0;
 const setup=smooth((remaining-.69)/Math.max(.3,Math.min(1.05,f.duration-.69)));
 const approach=smooth((remaining-.07)/.85);
 const scale=Math.max(1,1.04/aspect)*(mode==='close'?.88:1);
 const d=(5.24+2.75*approach+5.25*setup)*scale;
 const playerEnd=mode==='nhl'||mode==='ice73',top=mode==='top';
 const dir=state.attack?.[state.playerTeam]||1;
 const pitch=(playerEnd?.90:top?1.19:.44)+.12*setup;
 const yaw=playerEnd?-dir*.98:top?0:.24;
 const reach=d*Math.cos(pitch);
 const x=f.x, y=.68+.09*setup, z=f.z;
 return {out,x,y,z,dx:Math.sin(yaw)*reach,dy:Math.sin(pitch)*d,dz:Math.cos(yaw)*reach};
}

// Blend the target and the camera boom separately to avoid flying through the
// players on the way out. Get back to the user's normal tracking shot in <1 s.
export function frameDraw(view,eye,target){
 const {x,y,z,dx,dy,dz,out}=view;
 eye.sub(target);
 const end=eye.length(),start=Math.hypot(dx,dy,dz);
 const ax=eye.x/(end||1),ay=eye.y/(end||1),az=eye.z/(end||1);
 target.set(x+(target.x-x)*out,y+(target.y-y)*out,z+(target.z-z)*out);
 eye.set((1-out)*dx/start+out*ax,(1-out)*dy/start+out*ay,(1-out)*dz/start+out*az);
 eye.setLength(start*Math.pow(Math.max(1,end)/start,out)).add(target);
}
