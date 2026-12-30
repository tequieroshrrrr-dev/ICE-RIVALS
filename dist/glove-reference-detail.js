import * as T from './vendor/three.module.js';

const V=(...p)=>new T.Vector3(...p),TAU=2*Math.PI;
const signedPower=(n,p)=>Math.sign(n)*Math.pow(Math.abs(n),p);

// Sewn leather follows the glove's curved surface. These are closed, softly
// crowned sections, not boxes or free-standing straps. Coordinates are metres
// in the native anatomical bind pose, with the same phalanx weights as the hand.
export function addReferenceGloveDetails({frame,source,side,handIndex,armIndex,dorsal,bodyRings,add}){
  const suffix=side.toLowerCase(),ids=new Map(source.skeleton.bones.map((b,i)=>[b.name,i]));
  const rest=name=>source.skeleton.boneInverses[ids.get(name)].clone().invert();
  const handWeights=[[handIndex,1]],armWeights=[[armIndex,1]];
  const transform=p=>p.applyMatrix4(frame);
  function profile(y){
    let a=bodyRings[0],b=bodyRings.at(-1);
    for(let i=1;i<bodyRings.length;i++)if(y<=bodyRings[i].y){a=bodyRings[i-1];b=bodyRings[i];break;}
    const t=T.MathUtils.clamp((y-a.y)/(b.y-a.y),0,1);
    return {rx:T.MathUtils.lerp(a.rx,b.rx,t),back:T.MathUtils.lerp(a.back,b.back,t),palm:T.MathUtils.lerp(a.palm,b.palm,t)};
  }
  function bodyPoint(x,y,palm=false){
    const p=profile(y),width=T.MathUtils.clamp(Math.abs(x)/p.rx,0,.997),height=Math.pow(1-Math.pow(width,2/.72),.74/2);
    return V(x,y,(palm?-p.palm:p.back)*height);
  }
  function tube(points,material,weights,radius=.00030,closed=false){
    const curve=new T.CatmullRomCurve3(points,closed,'centripetal');
    add(new T.TubeGeometry(curve,Math.max(12,points.length*2),radius,4,closed),material,weights);
  }
  function crown(sample,material,weights,{height=.0055,edge=true,redEdge=false}={}){
    const positions=[],uv=[],indices=[],n=16,rows=4;
    // A concentric rounded rectangle, slightly domed at the centre. The
    // perimeter is embedded in the textile shell; there is no exposed gap.
    for(let r=0;r<=rows;r++)for(let i=0;i<=n;i++){
      const angle=i/n*TAU,s=r/rows,u=signedPower(Math.sin(angle),.45)*s,v=signedPower(Math.cos(angle),.45)*s;
      const p=sample(u,v,.00015+height*Math.pow(Math.max(0,Math.cos(s*Math.PI/2)),.75));positions.push(...p);uv.push((u+1)/2,(v+1)/2);
      if(r&&i<n){const a=r*(n+1)+i,b=a-n-1;indices.push(b,b+1,a,b+1,a+1,a);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);add(g,material,weights);
    if(edge){
      const seam=[];for(let i=0;i<16;i++){const a=i/16*TAU;seam.push(sample(signedPower(Math.sin(a),.45)*.90,signedPower(Math.cos(a),.45)*.90,height*.23+.00035));}
      tube(seam,0,weights,.00027,true);
    }
    if(redEdge){const line=[];for(let i=0;i<=10;i++)line.push(sample(-.91+i/10*1.82,-.98,.00075));tube(line,4,weights,.00075);}
  }
  // Nine curved dorsal sections, with the off-white side column and narrow
  // red flex seams from the supplied reference. The continuous shell remains
  // underneath every stitch and flex channel.
  for(let column=0;column<3;column++)for(let row=0;row<3;row++){
    const x=(column-1)*.0315,y=.026+row*.029,width=column===1?.036:.024,height=row===2?.030:.027;
    const white=column===0&&row>0||column===2&&row===0;
    crown((u,v,lift)=>{const p=bodyPoint(x+u*width/2+(column-1)*v*.003,y+v*height/2+u*(column-1)*.0025);p.z+=lift;return transform(p);},white?3:0,handWeights,{height:column===1?.012:.008,redEdge:row===0&&column!==1});
  }
  // Palm heel / thenar stitching is shallow, curved and wholly on the suede.
  const palmPath=coordinates=>coordinates.map(([x,y])=>{const p=bodyPoint(x,y,true);p.z-=.00045;return transform(p);});
  tube(palmPath([[-.029,.018],[-.025,.043],[-.012,.060],[.011,.071],[.032,.090]]),5,handWeights,.00024);
  tube(palmPath([[-.036,.086],[-.021,.077],[0,.076],[.022,.081],[.035,.091]]),5,handWeights,.00023);
  tube(palmPath([[-.023,.006],[-.012,.011],[.007,.012],[.027,.021]]),5,handWeights,.00025);

  // Closed piping around the open cuff, attached to the forearm rather than
  // finger bones. It stays an actual opening when the wrist turns.
  for(const [y,rx,back,palm,material,radius]of [[-.072,.0635,.049,.044,3,.0010],[-.025,.051,.045,.039,0,.0012]]){
    const points=[];for(let i=0;i<40;i++){const a=i/40*TAU,c=Math.cos(a),s=Math.sin(a);points.push(transform(V(rx*signedPower(s,.72),(y+Math.max(0,s)*.006)*.75,(c>=0?back:palm)*signedPower(c,.74))));}
    tube(points,material,armWeights,radius,true);
  }

  for(const digit of ['index','middle','ring','pinky','thumb']){
    const matrices=[1,2,3].map(n=>rest(`${digit}_0${n}_${suffix}`)),points=matrices.map(m=>V().setFromMatrixPosition(m));
    const tipLength=digit==='pinky'?.022:digit==='thumb'?.027:.029;points.push(V(0,tipLength,0).applyMatrix4(matrices[2]));
    for(let segment=0;segment<3;segment++){
      const start=points[segment],end=points[segment+1],axis=end.clone().sub(start).normalize(),z=dorsal.clone().addScaledVector(axis,-dorsal.dot(axis)).normalize(),x=axis.clone().cross(z).normalize();
      const weights=[[ids.get(`${digit}_0${segment+1}_${suffix}`),1]],radius=digit==='thumb'?.015:digit==='pinky'?.0115:.013,depth=digit==='thumb'?.0155:.0186;
      const sample=(u,v,lift)=>{
        const t=.50+v*.395,taper=segment===2?1-.28*t:1,angle=u*1.13,c=Math.cos(angle),s=Math.sin(angle),flex=.84+.16*Math.min(1,Math.min(t,1-t)/.12);
        return start.clone().lerp(end,t).addScaledVector(x,signedPower(s,.65)*radius*flex*taper).addScaledVector(z,signedPower(c,.70)*depth*flex*taper+lift);
      };
      const white=digit==='middle'||digit==='thumb'&&segment===0;
      crown(sample,white?3:0,weights,{height:digit==='thumb'?.00035:.0026,redEdge:segment===0&&digit!=='thumb'});
    }
  }
}
