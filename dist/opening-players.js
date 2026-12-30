import * as T from './vendor/three.module.js';
import {clone} from './vendor/SkeletonUtils.js';

// Keep the match scene intact. SkeletonUtils shares the geometry, textures
// and shaders while posing a private copy of the actor's current hierarchy.
function portraits([russia,canada]){
 const scene=new T.Scene(),cards=[];
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 try{
  const width=960,height=1200;
  renderer.setSize(width,height,false);
  renderer.setClearColor(0,0);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.06;
  scene.add(new T.HemisphereLight(0xe6f4ff,0xb7d0ea,1.49));
  const key=new T.DirectionalLight(0xfff6ed,2.35);
  const fill=new T.DirectionalLight(0xdbeeff,.98);
  const rim=new T.DirectionalLight(0xf6fbff,3.28);
  scene.add(key,fill,rim);
  for(const [actor,side] of [[canada,-1],[russia,1]]){
   const copy=clone(actor.mesh);
   copy.visible=true;
   scene.add(copy);
   copy.updateMatrixWorld(true);
   try{
    // Positive X appears to the right of a camera facing the players.
    // Opposing three-quarter cameras turn both players towards the title.
    key.position.set(side*-.16,1.22,1.35);
    fill.position.set(side*1.65,.09,.51);
    rim.position.set(-side*1.15,1.3,-1.15);
    const camera=new T.OrthographicCamera(-.492,.492,.615,-.615,.1,12);
    const center=new T.Vector3(side*-.035,1.254,.16);
    camera.position.set(side*2.85,1.62,5).add(new T.Vector3(center.x,0,center.z));
    camera.lookAt(center);
    renderer.render(scene,camera);
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    canvas.getContext('2d').drawImage(renderer.domElement,0,0);
    cards.push(canvas);
   }finally{
    scene.remove(copy);
    copy.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose()});
   }
  }
 }finally{
  renderer.dispose();
  renderer.forceContextLoss();
 }
 return cards;
}

export function attachPlayers(art,backdrop){
 let ready=false;
 const accept=actors=>{
  if(ready||!actors?.[0]?.mesh||!actors[1]?.mesh)return;
  ready=true;
  try{
   const cards=portraits(actors);
   // Keep the WebGL context out of the menu after the two stills. Redraw
   // only the transparent 2D layers when the available screen size changes.
   for(const host of [art,backdrop]){
    if(!host)continue;
    const layer=document.createElement('div');
    layer.className='opening-players';
    layer.setAttribute('aria-hidden','true');
    const canvases=cards.map((source,index)=>{
     const image=document.createElement('canvas');
     image.className=index?'rus-player':'can-player';
     layer.append(image);
     return image;
    });
    host.prepend(layer);
    const draw=()=>{
     const dpr=Math.min(2,window.devicePixelRatio||1);
     for(const [i,image] of canvases.entries()){
      const w=Math.min(cards[i].width,Math.ceil(image.clientWidth*dpr));
      if(!w||w===image.width&&image.dataset.painted)continue;
      image.width=w;image.height=Math.round(w*1.25);
      const ctx=image.getContext('2d');
      ctx.imageSmoothingQuality='high';ctx.drawImage(cards[i],0,0,w,image.height);
      image.dataset.painted='1';
     }
    };
    const observer=new ResizeObserver(draw);
    observer.observe(layer);
    draw();
    host.classList.add('has-players');
   }
  }catch(error){
   console.warn('Opening line-up unavailable',error);
  }
 };
 window.addEventListener('ice:players',event=>accept(event.detail),{once:true});
 if(window.hockey?.readyActors)Promise.resolve(window.hockey.readyActors).then(accept).catch(error=>console.warn('Opening line-up unavailable',error));
}
