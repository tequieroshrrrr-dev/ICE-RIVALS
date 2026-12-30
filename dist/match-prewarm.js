import * as THREE from './vendor/three.module.js';
import {getFaceProjectionState} from './face-material.js';
import {updateGameHelmetDetail} from './game-render-detail.js';
import {syncMatchSewnPatches} from './match-sewn-patches.js';

const active=new WeakMap();
const nextTurn=()=>new Promise(resolve=>setTimeout(resolve,0));
function abortError(){const e=new Error('Match model preparation cancelled');e.name='AbortError';return e;}
function check(signal){if(signal?.aborted)throw abortError();}
async function wait(promise,signal){
  check(signal);if(!signal)return promise;
  let aborted;const cancellation=new Promise((_,reject)=>{aborted=()=>reject(abortError());signal.addEventListener('abort',aborted,{once:true});});
  try{return await Promise.race([promise,cancellation]);}finally{signal.removeEventListener('abort',aborted);}
}
function memory(renderer){
  const gpu=renderer.renderer;
  return {heapBytes:globalThis.performance?.memory?.usedJSHeapSize??null,geometries:gpu.info?.memory?.geometries??null,textures:gpu.info?.memory?.textures??null,programs:gpu.info?.programs?.length??null};
}
function delta(a,b){return Object.fromEntries(Object.keys(a).map(key=>[key,a[key]===null||b[key]===null?null:b[key]-a[key]]));}
function roster(teams){
  const players=[],ids=new Set();
  for(const [team,data]of Object.entries(teams||{}))for(const player of data.players||[]){
    if(!player?.id)throw new Error(`Cannot prepare ${team} player without an id`);
    if(ids.has(player.id))throw new Error(`Duplicate match player id: ${player.id}`);ids.add(player.id);
    players.push({team,player});
  }
  return players;
}
async function faceReady(group,signal){
  const promises=new Set();group.traverse(object=>{
    if(!object.material)return;for(const material of Array.isArray(object.material)?object.material:[object.material]){const ready=getFaceProjectionState(material)?.ready;if(ready)promises.add(ready);}
  });
  await wait(Promise.all(promises),signal);
}

// One synchronous draw uploads buffers/textures without flashing every roster
// player on the visible canvas. No await occurs while target/visibility differ.
function upload(renderer,rigs,matchPasses=null){
  const gpu=renderer.renderer,camera=renderer.camera,scene=renderer.scene;
  const target=new THREE.WebGLRenderTarget(64,64,{depthBuffer:true,stencilBuffer:false});
  const previous={target:gpu.getRenderTarget(),face:gpu.getActiveCubeFace?.()||0,mip:gpu.getActiveMipmapLevel?.()||0,
    viewport:gpu.getViewport?.(new THREE.Vector4()),scissor:gpu.getScissor?.(new THREE.Vector4()),scissorTest:gpu.getScissorTest?.()};
  const visibility=rigs.map(rig=>[rig.group,rig.group.visible,rig.group.parent]);
  try{
    for(const [group]of visibility){if(group.parent!==scene)scene.add(group);group.visible=true;}
    gpu.setRenderTarget(target);gpu.setViewport?.(0,0,64,64);gpu.setScissorTest?.(false);
    if(matchPasses){
      // Three r170 updates its global clipping counter in render(), not
      // compile(). Use the reflection variant while the tiny target is bound.
      // No await or visible draw between changing and restoring GPU state.
      const planes=gpu.clippingPlanes,auto=gpu.shadowMap.autoUpdate;
      try{
        gpu.shadowMap.autoUpdate=false;
        if(renderer.quality!=='low')gpu.clippingPlanes=[renderer.reflectionClip];
        gpu.clear?.(true,true,true);gpu.render(scene,camera);
        matchPasses.push(gpu.compileAsync(scene,camera));
        // r170 selects the display tone mapping and output transfer function
        // for an XR target. Exercise the same GPU pipelines, still offscreen.
        const display=new THREE.WebGLRenderTarget(64,64,{depthBuffer:true,stencilBuffer:false});
        display.isXRRenderTarget=true;
        display.texture.colorSpace=gpu.outputColorSpace;
        try{
          gpu.clippingPlanes=planes;
          gpu.setRenderTarget(display);
          gpu.clear(true,true,true);gpu.render(scene,camera);
        }finally{
          gpu.setRenderTarget(target);display.dispose();
        }
      }finally{
        gpu.clippingPlanes=planes;gpu.shadowMap.autoUpdate=auto;
        gpu.render(new THREE.Scene(),camera);
      }
    }else{gpu.clear?.(true,true,true);gpu.render(scene,camera);}
  }finally{
    for(const [group,visible,parent]of visibility){group.visible=visible;if(parent&&group.parent!==parent)parent.add(group);else if(!parent)group.removeFromParent();}
    gpu.setRenderTarget(previous.target,previous.face,previous.mip);
    if(previous.viewport)gpu.setViewport(previous.viewport);
    if(previous.scissor)gpu.setScissor(previous.scissor);
    if(previous.scissorTest!==undefined)gpu.setScissorTest(previous.scissorTest);
    target.dispose();
  }
}

async function prepare(renderer,teams,onProgress,{signal,deferPasses=false}={}){
  if(renderer.modelStatus!=='ready')throw new Error('Player source models must finish loading before match preparation');
  if(!renderer.skaterMeshes||!renderer._skater||!renderer._animateSkater)throw new Error('Match renderer does not expose actor preparation');
  check(signal);
  const players=roster(teams),before=memory(renderer),started=performance.now(),rigs=[];
  const result={players:players.length,created:0,reused:0,createMs:0,poseMs:0,compileMs:0,uploadMs:0,elapsedMs:0,memoryBefore:before,memoryAfter:null,memoryDelta:null};
  const notify=(phase,completed,player)=>{check(signal);onProgress?.({phase,completed,total:players.length,playerId:player?.id||null,name:player?.name||'',elapsedMs:performance.now()-started});check(signal);};
  notify('models',0);
  for(let i=0;i<players.length;i++){
    check(signal);const {team,player}=players[i];let rig=renderer.skaterMeshes.get(player.id),created=false;
    if(!rig){
      const children=new Set(renderer.scene.children),at=performance.now();
      try{
        rig=renderer._skater({...player,team,goalie:!!player.goalie||player.position==='G'});
        // The preview's stationary x/z/action fields must never replace the
        // roster identity subsequently used by customization/export.
        rig.player=player;created=true;result.created++;
      }catch(error){
        // _skater adds its group before attaching assets. Remove a partial
        // failed actor, without disposing shared template geometry/materials.
        const partial=renderer.skaterMeshes.get(player.id);renderer.skaterMeshes.delete(player.id);
        partial?.group?.removeFromParent();for(const child of [...renderer.scene.children])if(!children.has(child))child.removeFromParent();throw error;
      }finally{result.createMs+=performance.now()-at;}
    }else result.reused++;
    const previousVisibility=rig.group.visible;
    try{
      // If the renderer exposes saved-customization readiness, prepare those
      // replacement materials/meshes as well. qa=1 has no saved alterations.
      if(rig.human?.customizationReady)await wait(rig.human.customizationReady,signal);
      const poseAt=performance.now(),sample={...player,team,goalie:!!player.goalie||player.position==='G',x:0,z:0,vx:0,vz:0,heading:team==='RUS'?0:Math.PI,action:'idle',actionTimer:0,stun:0};
      rig.gameplayDetail=renderer.gameplayOptimizations?'far':'full';
      renderer._animateSkater(rig,sample,0);
      // Construct raised insignia while the loading screen is shown, one rig
      // per yielded iteration, instead of causing first-frame gameplay stalls.
      syncMatchSewnPatches(rig,sample,{near:true,budget:1,subdivisions:(renderer.fast120||renderer.quality==='low')?1:2});
      renderer.freeEquipment?.updateLOD?.(rig.group,100,{performanceMode:(renderer.fast120||renderer.quality==='low')});
      updateGameHelmetDetail(rig.human?.gear?.helmet,100,{enabled:renderer.gameplayOptimizations&&(renderer.fast120||renderer.quality==='low')});
      result.poseMs+=performance.now()-poseAt;
      rig.group.visible=created?false:previousVisibility;rigs.push(rig);
      await faceReady(rig.group,signal);
      const compileAt=performance.now();
      // r170 compile() uses traverse(), including hidden actor meshes, and
      // takes light/environment state from targetScene. Visibility need not
      // change while parallel compilation yields to the ordinary menu frame.
      if(!deferPasses){
        if(renderer.renderer.compileAsync)await wait(renderer.renderer.compileAsync(rig.group,renderer.camera,renderer.scene),signal);
        else renderer.renderer.compile(rig.group,renderer.camera,renderer.scene);
      }
      result.compileMs+=performance.now()-compileAt;
      notify('models',i+1,player);
    }finally{if(created)rig.group.visible=false;}
    await wait(nextTurn(),signal);
  }
  notify('upload',players.length);
  check(signal);const uploadAt=performance.now();if(!deferPasses)upload(renderer,rigs);result.uploadMs=performance.now()-uploadAt;
  result.elapsedMs=performance.now()-started;result.memoryAfter=memory(renderer);result.memoryDelta=delta(before,result.memoryAfter);
  notify('done',players.length);return result;
}

/** Prepare the selected rosters before enabling Start. Optional 4th arg: {signal}. */
export function prewarmMatchModels(renderer,teams,onProgress,options={}){
  if(active.has(renderer))return active.get(renderer);
  const promise=prepare(renderer,teams,onProgress,options).finally(()=>active.delete(renderer));active.set(renderer,promise);return promise;
}
export function uploadPreparedGroup(renderer,group){upload(renderer,[{group}]);}

// Include contact/celebration rigs, every dressed line and the bench.
// The canvas uses different output colour space and tone mapping than ice.
// compileAsync traverses hidden LOD children as well as today's visible kit.
export async function warmMatchPasses(renderer,benches){
  const at=performance.now(),gpu=renderer.renderer;
  const rigs=[...renderer.skaterMeshes.values(),{group:benches}];
  for(const a of renderer.irActors?.values()||[])if(a)rigs.push({group:a.mesh});
  if(renderer.fast120)for(const {group} of rigs)renderer.prepareVisors(group);
  // Even when dark, both goal lamps count as point lights in live play.
  // The menu hides their parent. Warming with zero lights creates entirely
  // different programs. Always restore visibility before yielding to the UI.
  const arena=renderer.atmosphere.group,visible=arena.visible,passes=[],culled=[];
  try{
    arena.visible=true;
    // At boot the menu camera looks above centre ice. compileAsync visits
    // every material, but render() skips the GPU upload for culled equipment.
    // Submit the dressed IR actors in both offscreen passes, with LOD intact.
    for(const actor of renderer.irActors?.values()||[])actor?.mesh.traverse(o=>{
      if(o.isMesh&&o.frustumCulled){culled.push(o);o.frustumCulled=false;}
    });
    upload(renderer,rigs,passes);
  }finally{
    for(const mesh of culled)mesh.frustumCulled=true;
    arena.visible=visible;
  }
  await Promise.all(passes);
  const canvas=[];
  try{
    arena.visible=true;
    canvas.push(gpu.compileAsync(renderer.scene,renderer.camera));
    for(const {group} of rigs)if(!group.parent)canvas.push(gpu.compileAsync(group,renderer.camera,renderer.scene));
  }finally{arena.visible=visible;}
  await Promise.all(canvas);
  // In the bundled Three r170, compileAsync waits for linking but the
  // attribute and uniform tables are built on first use (including driver
  // diagnostics). Resolve those once here without painting on the canvas.
  const linked=performance.now();
  for(const program of gpu.info.programs||[])program.getUniforms?.();
  return {ms:performance.now()-at,groups:rigs.length,programs:gpu.info.programs?.length,
    bindingsMs:performance.now()-linked};
}
