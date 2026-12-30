import {recomputeFaceNormals} from './face-surface-normals.js';

const fitted=new WeakMap();
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=(x,a,b)=>{
 const u=clamp((x-a)/(b-a),0,1);
 return u*u*(3-2*u);
};

// Front portraits can pull the scalp in towards the eyebrows. Reconstruct
// its lateral contour from the untouched bind head and the player's own
// fitted cheek width. Keep the original crown height and helmet depth.
export function fitCranium56(root,player){
 if(!root?.traverse||!player?.id)return null;
 let skin;
 root.traverse(mesh=>{
  if(mesh.isSkinnedMesh&&mesh.material?.name==='Skin'&&
     mesh.geometry?.attributes.faceReferencePosition?.count===14517)skin=mesh;
 });
 if(!skin)return null;
 const g=skin.geometry,{position:p,faceReferencePosition:ref}=g.attributes;
 if(p===ref||p.count!==ref.count||Math.abs(ref.getZ(5512)-.15973)>.0001)return null;
 if(fitted.has(p))return fitted.get(p);
 const cheeks=p.getX(12787)-p.getX(5640);
 const width=clamp((cheeks-.122)*.28,-.0018,.0018);
 let changedVertices=0,maxShiftMM=0;
 for(let i=0;i<ref.count;i++){
  const y=ref.getY(i);
  if(y<=1.539)continue;
  const x=ref.getX(i),z=ref.getZ(i),a=Math.abs(x);
  if(z<=-.020||p.getZ(i)<=-.020||a<=.004)continue;
  // Keep the pinna, orbital rim and brow attachment in their original
  // positions. Blend above the ear and across the lateral forehead.
  const ear=smooth(z,.012,.029)*(1-smooth(z,.059,.077));
  const front=smooth(z,.080,.104);
  const lower=1.539+.023*ear+.034*front;
  const upper=1.572+.009*ear+.036*front;
  const w=smooth(y,lower,upper)*smooth(z,-.020,.004)*smooth(a,.004,.042);
  if(!w)continue;
  const cap=smooth(y,1.58,1.622)*(1-smooth(y,1.622,1.66));
  const target=x*((.0709+width)/.0697+.051*cap);
  const old=p.getX(i);
  p.setX(i,old+(target-old)*w);
  maxShiftMM=Math.max(maxShiftMM,1000*Math.abs(p.getX(i)-old));
  changedVertices++;
 }
 p.needsUpdate=true;
 recomputeFaceNormals(skin,player.id);
 g.computeBoundingBox();g.computeBoundingSphere();
 const report={playerId:player.id,changedVertices,maxShiftMM};
 fitted.set(p,report);
 return report;
}
