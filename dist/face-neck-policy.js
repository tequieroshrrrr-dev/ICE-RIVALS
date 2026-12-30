const smooth=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function faceNeckFade(x,y,z){return Math.abs(x)>.13?0:Math.max(smooth(y,1.46,1.485),smooth(y,1.425,1.45)*smooth(z,.075,.105));}
