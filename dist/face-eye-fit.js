import {sculptFaceVertex} from './face-anatomy.js';
// Eyeballs move rigidly with their sockets; eyelid opening must not squash them.
export function fitEyeVertex(x,y,z,params,iris=false){
 const side=x<0?-1:1,c=[side*.029,1.553,.119],socket=sculptFaceVertex(...c,{...params,eyeOpening:1,mouthOpening:1}),size=params.eyeSize??1;
 let dx=(x-c[0])*size,dy=(y-c[1])*size,dz=(z-c[2])*size;
 if(iris){dx*=params.irisSize??1;dy*=params.irisSize??1;dz+=(params.irisForwardMM??0)*.001;}
 const yaw=(params.gazeYaw??0)*Math.PI/180,pitch=(params.gazePitch??0)*Math.PI/180,xx=dx*Math.cos(yaw)+dz*Math.sin(yaw),zz=-dx*Math.sin(yaw)+dz*Math.cos(yaw),yy=dy*Math.cos(pitch)-zz*Math.sin(pitch);
 return [socket[0]+xx,socket[1]+yy,socket[2]+dy*Math.sin(pitch)+zz*Math.cos(pitch)];
}
