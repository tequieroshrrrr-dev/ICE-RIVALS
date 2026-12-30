// Project camera right and up onto the ice, preserving stick magnitude.
export function cameraRelativeStick(x,y,quaternion){
 const mag=Math.min(1,Math.hypot(x,y));if(!mag)return {x:0,z:0};
 const q=quaternion;if(!q||![q.x,q.y,q.z,q.w].every(Number.isFinite))return {x,z:y};
 let rx=1-2*(q.y*q.y+q.z*q.z),rz=2*(q.x*q.z-q.y*q.w);
 let ux=2*(q.x*q.y-q.z*q.w),uz=2*(q.y*q.z+q.x*q.w);
 let rl=Math.hypot(rx,rz),ul=Math.hypot(ux,uz);if(rl<1e-6)return {x,z:y};rx/=rl;rz/=rl;
 if(ul<1e-6){ux=-2*(q.x*q.z+q.y*q.w);uz=-(1-2*(q.x*q.x+q.y*q.y));ul=Math.hypot(ux,uz);}
 if(ul<1e-6)return {x,z:y};ux/=ul;uz/=ul;
 const dx=rx*x-ux*y,dz=rz*x-uz*y,d=Math.hypot(dx,dz);return d>1e-6?{x:dx/d*mag,z:dz/d*mag}:{x:0,z:0};
}
