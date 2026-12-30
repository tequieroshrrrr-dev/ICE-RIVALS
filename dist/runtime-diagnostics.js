const SAMPLE_LIMIT=180,WARMUP_MS=5000,UPDATE_MS=1000,SCENE_SCAN_MS=5000;
const round=value=>Number.isFinite(value)?+value.toFixed(2):0;

// Called at the beginning of the existing animation frame. Timings describe
// completed frames; loading, background tabs and paused matches are excluded.
export function createPerformancePanel(){
  const query=new URLSearchParams(location.search),diagnostics=query.has('diagnostics');
  if(!diagnostics&&!query.has('fps'))return ()=>{};
  const container=document.createElement('section');container.id='runtime-performance';
  container.style.cssText='position:fixed;right:12px;bottom:12px;z-index:100;max-width:min(460px,90vw);max-height:75vh;overflow:auto;background:#07131fee;color:#bcebd6;padding:10px;font:11px monospace';
  const controls=document.createElement('div');controls.style.cssText='display:flex;gap:12px;align-items:center;margin-bottom:6px';
  const reset=document.createElement('button');reset.id='reset-performance-sample';reset.textContent='Новый замер';
  const label=document.createElement('label'),detail=document.createElement('input');
  detail.id='detailed-performance';detail.type='checkbox';detail.checked=query.get('profile')==='1';
  label.append(detail,document.createTextNode(' Подробный профиль'));
  controls.append(reset,label);container.append(controls);
  const panel=document.createElement('pre');panel.id='runtime-diagnostics';panel.style.cssText='margin:0;white-space:pre-wrap;pointer-events:none';
  container.append(panel);document.body.append(container);
  if(diagnostics){
    const button=document.createElement('button');button.id='record-match';button.textContent='Записать матч · 30 с';
    button.style.cssText='position:fixed;right:12px;top:110px;z-index:100';document.body.append(button);
    let capture,starting=false;
    button.onclick=async()=>{
      if(starting)return;starting=true;
      try{
        if(!capture){
          const {createCanvasRecorder}=await import('./canvas-recording.js');
          capture=createCanvasRecorder(document.querySelector('canvas'),{filename:'ice-rival-live-match',onState:(active,error)=>button.textContent=error||(active?'Остановить запись':'Записать матч · 30 с')});
        }
        capture.toggle();
      }catch(error){button.textContent=error.message;}finally{starting=false;}
    };
  }
  const samples=[];let last=performance.now(),tick=0,warmup=0,wasActive=false,previousClock=0;
  let scanAt=-Infinity,sceneDetails=null,gpu=null,ownCpu=0,lastPanelUpdateMs=0;
  const clearSample=()=>{samples.length=0;warmup=0;last=performance.now();tick=0;ownCpu=0;};
  reset.onclick=clearSample;
  detail.onchange=()=>{sceneDetails=null;scanAt=-Infinity;clearSample();};
  return (renderer,clock)=>{
    const began=performance.now(),ms=began-last;last=began;
    const ready=renderer?.modelStatus==='ready',match=document.body.classList.contains('playing');
    const modal=document.getElementById('modalRoot');
    const active=ready&&match&&!document.hidden&&(!modal||modal.hidden);
    const restarted=clock&&clock.elapsed+1e-6<previousClock;previousClock=clock?.elapsed||0;
    const transition=active!==wasActive||restarted;
    if(transition){samples.length=0;warmup=0;wasActive=active;}
    if(active&&!transition){
      warmup+=Math.max(0,ms);
      if(warmup>=WARMUP_MS&&ms>0&&Number.isFinite(ms)){
        samples.push({ms,animation:renderer.animationCpuMs||0,cloth:renderer.clothCpuMs||0,stages:{...renderer.performanceStages}});
        if(samples.length>SAMPLE_LIMIT)samples.shift();
      }
    }
    if(began-tick<UPDATE_MS){ownCpu+=performance.now()-began;return;}
    const elapsed=Math.max(1,began-tick);tick=began;
    const info=renderer?.renderer?.info;
    const status=!ready?'loading':!match?'menu':document.hidden?'background':!active?'paused':warmup<WARMUP_MS?'warmup':'measuring';
    const report={status,visibility:document.visibilityState,detailedProfiling:detail.checked,window:'last 180 active frames',warmupRemainingMs:Math.max(0,Math.ceil(WARMUP_MS-warmup)),frames:samples.length};
    if(samples.length){
      const sorted=samples.map(sample=>sample.ms).sort((a,b)=>a-b);
      const average=key=>samples.reduce((sum,sample)=>sum+sample[key],0)/samples.length;
      const mean=average('ms'),stageNames=new Set(samples.flatMap(sample=>Object.keys(sample.stages)));
      const stages=Object.fromEntries([...stageNames].map(key=>[key,round(samples.reduce((sum,sample)=>sum+(sample.stages[key]||0),0)/samples.length)]));
      Object.assign(report,{fps:round(1000/mean),meanMs:round(mean),p95Ms:round(sorted[Math.ceil(sorted.length*.95)-1]),animationCpuMs:round(average('animation')),clothCpuMs:round(average('cloth')),pipelineCpuMs:stages});
    }
    // Existing renderer counters do not traverse or render the scene.
    if(info)Object.assign(report,{viewport:[innerWidth,innerHeight],quality:renderer.quality,calls:info.render.calls,triangles:info.render.triangles,geometries:info.memory.geometries,textures:info.memory.textures});
    if(renderer?.prewarmReport)report.preparedPlayers=renderer.prewarmReport.players;
    const bench=renderer?.atmosphere?.playerBenches?.debug;
    if(bench)report.benches={seated:bench.activeBenchPlayers,coaches:bench.coaches,vaulting:bench.hiddenActiveIds.length};
    if(detail.checked&&info){
      if(gpu===null){
        const gl=renderer.renderer.getContext(),extension=gl.getExtension('WEBGL_debug_renderer_info');
        gpu=String(extension?gl.getParameter(extension.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER));
      }
      if(began-scanAt>=SCENE_SCAN_MS){
        const scanStart=performance.now(),geometryCounts=new Map(),callRoots=new Map(),callParents=new Map(),transmissionMeshes=[];
        const rigNames=new Map(renderer.skaterMeshes?[...renderer.skaterMeshes.values()].map(rig=>[rig.group,`${rig.goalie?'Goalie':'Skater'} ${rig.player?.id||rig.player?.name||rig.group.id}`]):[]);
        let visibleMeshDrawCandidates=0;
        const addCalls=(map,key,calls,triangles)=>{
          const value=map.get(key)||{meshes:0,drawCandidates:0,triangles:0};
          value.meshes++;value.drawCandidates+=calls;value.triangles+=triangles;map.set(key,value);
        };
        renderer.scene.traverseVisible(object=>{
          if(!object.isMesh)return;
          const geometry=object.geometry,triangles=(geometry.index?.count||geometry.attributes.position?.count||0)/3*(object.isInstancedMesh?object.count:1);
          const name=object.name||geometry.type;geometryCounts.set(name,(geometryCounts.get(name)||0)+triangles);
          const materials=Array.isArray(object.material)?geometry.groups.map(group=>object.material[group.materialIndex]):[object.material];
          const calls=triangles>0?materials.filter(material=>material&&material.visible!==false).reduce((sum,material)=>sum+(material.transparent&&material.side===2&&!material.forceSinglePass?2:1),0):0;
          visibleMeshDrawCandidates+=calls;
          let root=object;while(root.parent&&root.parent!==renderer.scene)root=root.parent;
          addCalls(callRoots,rigNames.get(root)||root.name||`${root.type} #${root.id}`,calls,triangles);
          addCalls(callParents,object.parent?.name||'(unnamed parent)',calls,triangles);
          if(materials.some(material=>material?.transmission>0))transmissionMeshes.push({name,transmission:Math.max(...materials.map(material=>material?.transmission||0))});
        });
        const rigs=renderer.skaterMeshes?[...renderer.skaterMeshes.values()].filter(rig=>rig.group.visible):[];
        sceneDetails={topMeshes:[...geometryCounts].sort((a,b)=>b[1]-a[1]).slice(0,12),visibleMeshDrawCandidates,callRoots:[...callRoots].sort((a,b)=>b[1].drawCandidates-a[1].drawCandidates).slice(0,16),callParents:[...callParents].sort((a,b)=>b[1].drawCandidates-a[1].drawCandidates).slice(0,16),transmissionMeshes,drawCandidateNote:'Visible hierarchy before frustum culling; excludes shadows, reflections and transmission prepasses',clothStages:rigs.reduce((sum,rig)=>sum.map((value,index)=>value+(rig.human?.jerseyClearance?.profile?.[index]||0)),[0,0,0,0]).map(round),goalieAnimations:rigs.filter(rig=>rig.goalie).map(rig=>({player:rig.player?.id,clip:rig.human?.goaliePose?.archiveId||null}))};
        scanAt=began;sceneDetails.sceneScanCpuMs=round(performance.now()-scanStart);
      }
      Object.assign(report,{gpu,...sceneDetails,sceneScanAgeMs:Math.round(began-scanAt)});
    }
    Object.assign(report,{droppedSimulationSeconds:round(clock?.dropped||0),diagnosticsCpuMsPerSecond:round(ownCpu*1000/elapsed),previousPanelUpdateMs:round(lastPanelUpdateMs)});
    panel.textContent=JSON.stringify(report,null,2);
    lastPanelUpdateMs=performance.now()-began;ownCpu=lastPanelUpdateMs;
  };
}
