import {MCDAVID_IDENTITY_FIELD as field} from './mcdavid-identity-field.js';
// A baked sculpt field; evaluated only when geometry is edited/loaded.
export function applyIdentityFit(position,rest,strength=0){
 if(!strength||rest[1]<1.425||Math.abs(rest[0])>.13)return position;
 const fade=Math.max(0,Math.min(1,(rest[1]-1.425)/.035)),d=[0,0,0],r2=2*field.radius**2;
 for(let i=0;i<field.centers.length;i++){const c=field.centers[i],w=field.weights[i],k=Math.exp(-((rest[0]-c[0])**2+(rest[1]-c[1])**2+(rest[2]-c[2])**2)/r2);for(let j=0;j<3;j++)d[j]+=w[j]*k;}
 const size=Math.hypot(...d),limit=size>field.maxDisplacement?field.maxDisplacement/size:1;
 return position.map((v,i)=>v+d[i]*limit*fade*Math.max(0,Math.min(1,strength)));
}
