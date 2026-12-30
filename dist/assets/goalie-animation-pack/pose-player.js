const mix=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const toYUp=([x,y,z])=>[y,z,x];
export function samplePose(data,id,time,{loop=false,inPlace=false}={}) {
 const c=data.clips.find(c=>c.id===id);if(!c)throw new Error('Unknown clip: '+id);
 const t=loop?((time%c.duration)+c.duration)%c.duration:Math.max(0,Math.min(c.duration,time));
 const position=t*c.fps;const i=Math.min(Math.floor(position),c.frames.length-1);
 const a=c.frames[i],b=c.frames[Math.min(i+1,c.frames.length-1)],u=position-i;
 const root=inPlace?[0,0,0]:mix(a.root,b.root,u);
 const joints=a.joints.map((p,j)=>mix(p,b.joints[j],u));
 return {jointNames:data.joint_names,parents:data.parents,root,joints,worldJoints:joints.map(p=>add(p,root)),
 segments:a.segments.map((s,j)=>({a:add(mix(s[0],b.segments[j][0],u),root),b:add(mix(s[1],b.segments[j][1],u),root),color:s[2],width:s[3]})),
 pads:a.pads.map((p,j)=>p.map((v,k)=>add(mix(v,b.pads[j][k],u),root))),
 puck:a.puck&&b.puck?mix(a.puck,b.puck,u):(u<.5?a.puck:b.puck)};
}
