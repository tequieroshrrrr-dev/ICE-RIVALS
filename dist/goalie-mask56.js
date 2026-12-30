import * as T from './vendor/three.module.js';

// Two disconnected islands in each IR40 capture: exterior composite and
// backplate. No interior foam, hardware, bars or straps belong to either.
const panels={
 Sorokin:     [25745,28073,34196,34942,0],
 Vasilevskiy: [25700,27989,34125,34864,1],
 Shesterkin:  [25727,27996,34183,34923,2],
 Binnington:  [27017,29447,35554,36301,0],
 Kuemper:     [26802,29146,35235,35985,1],
 Thompson:    [26880,29234,35350,36099,2]
};
const size=1024;

// Block numerals. A second path cuts the counter out of the ink.
const loop=[[5,0],[23,0],[28,5],[28,39],[23,44],[5,44],[0,39],[0,5]];
const glyph={
 0:[loop,[[9,8],[19,8],[19,36],[9,36]]],
 1:[[[2,8],[13,0],[20,0],[20,36],[26,36],[26,44],[2,44],[2,36],[10,36],[10,12],[2,16]]],
 3:[[[0,0],[23,0],[28,5],[28,17],[24,22],[28,26],[28,39],[23,44],[0,44],[0,36],
    [18,36],[18,26],[6,26],[6,18],[18,18],[18,8],[0,8]]],
 4:[[[13,0],[24,0],[24,25],[28,25],[28,33],[24,33],[24,44],[15,44],[15,33],[0,33],[0,23]],
    [[15,11],[7,25],[15,25]]],
 5:[[[0,0],[27,0],[27,8],[9,8],[9,17],[23,17],[28,22],[28,39],[23,44],[0,44],
    [0,36],[18,36],[18,25],[0,25]]],
 8:[[[5,0],[23,0],[28,5],[28,17],[24,22],[28,27],[28,39],[23,44],[5,44],[0,39],
    [0,27],[4,22],[0,17],[0,5]],[[9,8],[19,8],[19,18],[9,18]],[[9,26],[19,26],[19,36],[9,36]]]
};
const leafSide=[[0,-55],[11,-34],[22,-40],[17,-9],[34,-26],[37,-18],[52,-22],[47,-6],[54,-2],
 [30,16],[34,26],[4,22],[5,44]];
const leaf=leafSide.concat(leafSide.slice(1).reverse().map(([x,y])=>[-x,y]));
const star=Array.from({length:10},(_,i)=>{
 const r=i%2?23:56,angle=i*Math.PI/5;
 return [r*Math.sin(angle),-r*Math.cos(angle)];
});

// Scan-convert vector paths once. The regular sRGB material then takes
// care of filtering, mip levels and arena lighting, including in replays.
function livery(russia,number,variant){
 const pixels=new Uint8Array(size*size*4);
 function fill(rgb,paths){
  const ys=paths.flat().map(p=>p[1]);
  const first=Math.max(0,Math.floor(Math.min(...ys))),last=Math.min(size,Math.ceil(Math.max(...ys)));
  for(let row=first;row<last;row++){
   const y=row+.5,cuts=[];
   for(const path of paths)for(let i=0;i<path.length;i++){
    const [x1,y1]=path[i],[x2,y2]=path[(i+1)%path.length];
    if((y1>y)!==(y2>y))cuts.push(x1+(x2-x1)*(y-y1)/(y2-y1));
   }
   cuts.sort((a,b)=>a-b);
   for(let i=0;i<cuts.length;i+=2){
    const end=Math.min(size,Math.round(cuts[i+1]));
    for(let x=Math.max(0,Math.round(cuts[i]));x<end;x++){
     const k=(row*size+x)*4;
     pixels[k]=rgb>>16;pixels[k+1]=rgb>>8;pixels[k+2]=rgb;pixels[k+3]=255;
    }
   }
  }
 }
 const shape=(color,path)=>fill(color,[path]);
 const box=(color,x,y,w,h)=>shape(color,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);
 const ribbon=(color,points)=>{for(const sign of [-1,1])shape(color,points.map(([x,y])=>[512+sign*x,y]));};
 const stamp=(color,x,y,r)=>shape(color,(russia?star:leaf).map(([a,b])=>[x+r*a,y+r*b]));
 const digits=(color,y,r)=>{
  for(const [i,d] of [...String(number)].entries()){
   fill(color,glyph[d].map(path=>path.map(([x,b])=>[512+(x-31+34*i)*r,y+(b-22)*r])));
  }
 };
 const base=russia?[0xcc0c20,0xd41122,0xbb0018][variant]:[0xf7f5ee,0xea1423,0x19191e][variant];
 const shade=russia?0x780919:0x17191e,bright=russia?0xf22a27:0xd40c20;
 const trim=russia?[0xffcf68,0xf9df93,0xeab74d][variant]:0xfffcf6;
 const centre=russia?0xa5051b:0xc30018;
 const lean=[0,-37,34][variant];
 box(base,0,0,size,size);
 // Crown rails and forward sweeps follow the curvature of the dome.
 ribbon(shade,[[34,0],[141+lean,0],[94,213],[68,327],[41,383]]);
 ribbon(trim,[[47,0],[66,0],[51,258],[41,353]]);
 ribbon(bright,[[70,0],[114+lean,0],[67,222],[49,315]]);
 ribbon(trim,[[171+lean,0],[179+lean,0],[104,211],[69,294]]);
 ribbon(shade,[[440,89+lean],[426,251],[248,379],[88,414],[180,339]]);
 ribbon(trim,[[460,124+lean],[459,147+lean],[210,351],[114,387],[203,343]]);
 ribbon(bright,[[460,155+lean],[460,206+lean],[247,362],[133,393],[213,353]]);
 ribbon(shade,[[451,316+lean],[451,527],[201,632],[78,638],[191,569]]);
 ribbon(trim,[[460,502+lean],[447,525+lean],[209,622],[126,630]]);
 ribbon(bright,[[451,546+lean],[438,630],[243,642],[171,638]]);
 ribbon(trim,[[431,612+lean],[437,619+lean],[279,636],[198,640]]);
 // A high-contrast national mark on each temple and a smaller chin badge.
 for(const sign of [-1,1]){
  const x=512+sign*(275+lean*.28),y=426+lean*.47;
  stamp(shade,x,y,1.57);stamp(trim,x,y,1.42);
  stamp(centre,x,y,1.23);
  if(russia)stamp(trim,x,y,.97);
  for(let k=0;k<=variant;k++)stamp(trim,512+sign*(350+27*k),533-k*12,.18);
 }
 ribbon(shade,[[0,557],[174,587],[123,637],[0,710]]);
 ribbon(trim,[[0,575],[173,598],[161,603],[0,583]]);
 ribbon(centre,[[0,591],[143,609],[0,690]]);
 stamp(trim,512,626,.55);
 // Forehead and backplate numbers stay upright from their own side.
 box(centre,464,359,96,97);
 ribbon(trim,[[42,358],[49,358],[49,440],[0,462],[0,455],[42,436]]);
 digits(trim,399,1.13);
 box(shade,294,719,436,305);
 ribbon(trim,[[0,835],[161,743],[161,757],[0,847]]);
 ribbon(centre,[[0,851],[161,761],[161,854],[0,942]]);
 ribbon(trim,[[0,939],[161,851],[161,867],[0,956]]);
 box(centre,452,836,120,73);digits(trim,872,1.52);
 stamp(trim,512,783,.65);
 // All unpainted triangles sample a constant neutral swatch.
 box(0xffffff,0,896,128,128);
 const texture=new T.DataTexture(pixels,size,size);
 texture.name='IR56 mask '+number;
 texture.colorSpace=T.SRGBColorSpace;
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
 texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;
 return texture;
}

export function finishGoalieMask56(actor){
 const profile=actor?.profile,kit=profile?.stick_profile,parts=panels[profile?.key];
 if(!kit?.goal||!parts)return;
 const {geometry:g,material}=actor.mesh;
 if(material.map||g.attributes.uv)return;
 const {position:p,color:c,skinIndex:j}=g.attributes;
 const [start,end,rear,back,variant]=parts;
 // Validate the layout before touching the shared vertex colours.
 if(back>=p.count||![...String(profile.number)].every(d=>glyph[d]))return;
 for(let i=start;i<=back;i++)if((i<=end||i>=rear)&&(j.getX(i)!==3||actor.fabric[i]))return;
 const uv=new T.BufferAttribute(new Uint16Array(p.count*2),2,true);
 for(let i=0;i<p.count;i++)uv.setXY(i,64/size,960/size);
 // Equidistant, forward-facing projection. There is no seam over the
 // forehead or on the curved sides. The rear plate uses its own UV island.
 for(let i=start;i<=end;i++){
  const x=p.getX(i)/.108,y=(p.getY(i)-1.67)/.15,z=(p.getZ(i)-.22)/.13;
  const r=Math.hypot(x,y),k=180*Math.atan2(r,z)/Math.max(r,1e-8);
  uv.setXY(i,(512+x*k)/size,(512-y*k)/size);c.setXYZ(i,1,1,1);
 }
 for(let i=rear;i<=back;i++){
  uv.setXY(i,(512-1500*p.getX(i))/size,(862-1450*(p.getY(i)-1.68))/size);
  c.setXYZ(i,1,1,1);
 }
 g.setAttribute('uv',uv);c.needsUpdate=true;
 material.map=livery(kit.team==='Russia',profile.number,variant);
 material.needsUpdate=true;
}
