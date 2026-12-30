// Coordinates are from the immutable source head. Shape edits move sampled
// skin vertices, so a wider jaw cannot move follicles onto the lips or nose.
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};

export function facialHairRegion(point,normal,style='beard'){
 const {x,y,z}=point,ax=Math.abs(x);
 if(![x,y,z].every(Number.isFinite)||ax>.074||y<1.443||y>1.543||z<.045)return null;
 // Reject the inward facing mouth/neck shell as well as the back of the head.
 const outward=normal.x*x/.065+normal.z*.65-normal.y*(y<1.465?.4:0);
 if(normal.z<-.08||normal.y>.68||outward<.16)return null;
 // Two moustache wings stop below the nostrils and above the lip vermilion.
 const moustacheTop=1.5065-.0018*smooth(.010,.0315,ax),
  moustache=ax>.0005&&ax<.0325&&y>1.4975&&y<moustacheTop&&z>.132&&normal.z>.3;
 if(moustache){const edge=smooth(1.4975,1.499,y)*smooth(moustacheTop,moustacheTop-.0015,y)*smooth(.0325,.026,ax);
  return {name:'moustache',density:.96*edge*smooth(.0005,.0026,ax),lengthScale:.52+.48*edge,lane:6};}
 if(style==='moustache'||style==='mustache')return null;
 const lipDistance=Math.hypot(x/.034,(y-1.486)/.0115);
 if(lipDistance<1)return null;
 // The nose and high cheek remain bare. The cheek line rises to the sideburn.
 // Stay in front of the tragus: the folds at z < .065 belong to the ear.
 const sideburn=ax>.054&&y>1.500&&y<1.541&&z>.065&&z<.104;
 // A softly irregular cheekline and broad density falloff avoid a barber's
 // straight cut. Sideburn density fades across every edge, not just its top.
 const top=1.4815+ax*.61+smooth(.038,.064,ax)*.005+.0013*Math.sin(x*330+z*95),
  cheekDensity=smooth(top+.002,top-.011,y)*smooth(.065,.075,z),
  sideDensity=sideburn?smooth(.054,.063,ax)*smooth(.065,.073,z)*smooth(.104,.094,z)*smooth(1.541,1.531,y):0;
 if(cheekDensity<=0&&sideDensity<=0)return null;
 if(style==='goatee'&&ax>.027)return null;
 const neckFade=smooth(1.443,1.452,y),edgeFade=smooth(.074,.064,ax),coverage=Math.max(cheekDensity,sideDensity),
  patch=.88+.10*Math.sin(x*510+y*174)*Math.sin(z*370-x*90);
 const chin=ax<.029&&y<1.4745;
 const name=sideDensity>cheekDensity?'sideburn':chin?'chin':'cheek';
 return {name,density:neckFade*edgeFade*coverage*smooth(1,1.22,lipDistance)*patch*(chin?1:.83),
  lengthScale:name==='sideburn'?.48+.24*coverage:.48+.52*Math.sqrt(coverage),lane:style==='stubble'?7:4};
}
