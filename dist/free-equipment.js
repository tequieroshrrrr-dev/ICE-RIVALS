import {tagEquipmentLOD} from './equipment-lod-key.js';
import * as THREE from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';

// Author-made CC BY assets, acquired through AllenAI's public Objaverse mirror.
// Source attribution and unchanged originals are kept outside the game bundle.
// This library is opt-in while the user reviews the fitted character.
export async function loadFreeEquipment(originalFactory,renderer) {
  const loader=new GLTFLoader();
  const [helmetFile,skatesFile]=await Promise.all([
    loader.loadAsync('./assets/free-equipment/helmet.glb'),
    loader.loadAsync('./assets/free-equipment/skates.glb'),
  ]);
  const lodSources=new Map(),lodMeshes=new WeakMap(),originalMeshes=new Map();
  // These rigid assets have the same local coordinates on every player. Share
  // converted LOD buffers, while keeping material instances and attachments local.
  const convertedLODs=new Map(),lodTargets=new WeakMap(),transmissionSettings=new WeakMap();
  for(const file of [helmetFile,skatesFile]){tagEquipmentLOD(file.scene);file.scene.updateMatrixWorld(true);file.scene.traverse(o=>{if(o.isMesh&&o.userData.equipmentLODKey)originalMeshes.set(o.userData.equipmentLODKey,o);});}
  Promise.all(['helmet','skates'].flatMap(asset=>[1,2].map(async level=>{const gltf=await loader.loadAsync('./assets/free-equipment/'+asset+'-lod'+level+'.glb');gltf.scene.updateMatrixWorld(true);tagEquipmentLOD(gltf.scene);gltf.scene.traverse(o=>{if(o.isMesh&&o.userData.equipmentLODKey)lodSources.set(o.userData.equipmentLODKey+':'+level,o);});}))).catch(error=>console.warn('LOD assets unavailable; original geometry retained',error));
  const helmetSource=helmetFile.scene.getObjectByName('Helmet_SkullOrigin')||helmetFile.scene;
  const leftSource=skatesFile.scene.getObjectByName('SkateLeft');
  const rightSource=skatesFile.scene.getObjectByName('SkateRight');
  if(!leftSource||!rightSource)throw new Error('Downloaded skate pair has no named attachment roots');
  const textureLoader=new THREE.TextureLoader();
  // Metallic runners need reflected light, not just direct lamps. A small
  // neutral studio environment makes their steel visible without a fake glow.
  let environment=null;
  if(renderer){
    const room=new THREE.Scene();room.background=new THREE.Color(.36,.40,.45);
    for(const [position,scale,intensity] of [[[0,5,0],[6,6],3.2],[[4,2,3],[3,4],2.4],[[-4,2,-2],[2,4],1.8]]){
      const card=new THREE.Mesh(new THREE.PlaneGeometry(...scale),new THREE.MeshBasicMaterial({color:new THREE.Color(intensity,intensity,intensity),side:THREE.DoubleSide,toneMapped:false}));
      card.position.set(...position);card.lookAt(0,1,0);room.add(card);
    }
    const pmrem=new THREE.PMREMGenerator(renderer);environment=pmrem.fromScene(room,.06).texture;pmrem.dispose();
    room.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  }
  const [normal,roughness]=await Promise.all([
    textureLoader.loadAsync('./assets/free-equipment/fabric-normal.jpg'),
    textureLoader.loadAsync('./assets/free-equipment/fabric-roughness.jpg'),
  ]);
  for(const map of [normal,roughness]){map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(10,10);map.anisotropy=8;map.flipY=false;}
  function ready(source,name){
    const root=source.clone(true);root.name=name;root.position.set(0,0,0);root.scale.setScalar(1);
    root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;o.material=o.material.clone();if(environment){o.material.envMap=environment;o.material.envMapIntensity=.65;}}});
    return root;
  }
  function factory(options){
    const original=originalFactory(options),helmet=ready(helmetSource,'downloaded-hockey-helmet');
    helmet.userData.fittedAsset=true;
    helmet.scale.set(.86,.90,.90);helmet.userData.headOffset=[0,.086,.008];
    helmet.userData.source='Digital Army / Hockey / CC BY 4.0';
    // Retain only the existing transparent half visor. The source helmet has
    // an authored shell, ear pieces, straps and fasteners but no face shield.
    original.helmet.updateMatrixWorld(true);
    const inv=original.helmet.matrixWorld.clone().invert();
    original.helmet.traverse(o=>{
      if(!o.isMesh||!o.material?.transparent||o.material.opacity>.8)return;
      const visor=o.clone();visor.geometry=o.geometry.clone();
      visor.geometry.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      visor.position.set(0,0,0);visor.quaternion.identity();visor.scale.setScalar(1);
      visor.material=o.material.clone();visor.material.opacity=.13;visor.material.roughness=.08;
      visor.position.set(0,-.045,.006);
      visor.name='retained-half-visor';visor.castShadow=false;helmet.add(visor);
    });
    helmet.traverse(o=>{
      if(!o.isMesh)return;
      if(/^HelmetShell_/.test(o.name)){
        o.material.color.setHex(options.team==='RUS'?0x9c1029:0x111317);
        o.material.map=null; // Original albedo is black; national paint replaces its colour only.
        o.material.roughness=.34;o.material.metalness=.04;
      }
      if(o.name==='Chinstrap_Original'){
        o.material.color.setHex(0x252a30);o.geometry=o.geometry.clone();
        const p=o.geometry.attributes.position;
        for(let i=0;i<p.count;i++)p.setY(i,-.07726777+(p.getY(i)+.07726777)*.80);
        p.needsUpdate=true;o.geometry.computeVertexNormals();o.geometry.computeBoundingSphere();
      }
    });
    const skates={L:ready(leftSource,'downloaded-skate-L'),R:ready(rightSource,'downloaded-skate-R')};
    for(const skate of Object.values(skates)){skate.userData.fittedAsset=true;skate.userData.source='Lassi Kaukonen / Ice Hockey Skate / CC BY 4.0';}
    return {...original,helmet,skates};
  }
  function cloth(material,kind){
    material.normalMap=normal;material.normalScale.setScalar(kind==='shorts'?.18:.22);
    material.roughnessMap=roughness;material.roughness=.94;material.needsUpdate=true;
  }
  function sharedLOD(key,level){
    const cacheKey=key+':'+level;
    if(convertedLODs.has(cacheKey))return convertedLODs.get(cacheKey);
    const source=lodSources.get(cacheKey),original=originalMeshes.get(key);
    if(!source||!original)return null; // A later call retries asynchronous loading.
    const geometry=source.geometry.clone();
    geometry.applyMatrix4(original.matrixWorld.clone().invert().multiply(source.matrixWorld));
    if(key.startsWith('Chinstrap_Original|')){
      const positions=geometry.attributes.position;
      for(let i=0;i<positions.count;i++)positions.setY(i,-.07726777+(positions.getY(i)+.07726777)*.80);
      geometry.computeVertexNormals();geometry.computeBoundingSphere();
    }
    convertedLODs.set(cacheKey,geometry);return geometry;
  }
  function updateLOD(root,distance,{performanceMode=false}={}){
    const desired=distance<5?0:distance<12?1:2,now=performance.now();
    let cached=lodTargets.get(root);
    // Attachment roots can arrive after the first loading-screen frame. Refresh
    // on a direct hierarchy change, and periodically for nested custom replacements.
    if(!cached||now-cached.scannedAt>1000||cached.children.length!==root.children.length||cached.children.some((child,index)=>child!==root.children[index])){
      const targets=[],transmissionMaterials=new Set();root.traverse(object=>{
        if(!object.isMesh)return;
        if(object.userData.equipmentLODKey)targets.push(object);
        for(const material of Array.isArray(object.material)?object.material:[object.material]){
          if(material?.transmission>0||transmissionSettings.has(material))transmissionMaterials.add(material);
        }
      });
      cached={targets,transmissionMaterials,children:root.children.slice(),scannedAt:now};lodTargets.set(root,cached);
    }
    if(cached.performanceMode!==performanceMode){
      for(const material of cached.transmissionMaterials){
        if(!transmissionSettings.has(material))transmissionSettings.set(material,material.transmission);
        const transmission=performanceMode?0:transmissionSettings.get(material);
        // The alpha visor remains transparent. Game performance mode skips the
        // physical refraction prepass, which otherwise redraws the whole arena.
        if(material.transmission!==transmission){material.transmission=transmission;material.needsUpdate=true;}
      }
      cached.performanceMode=performanceMode;
    }
    for(const object of cached.targets){
      const key=object.userData.equipmentLODKey;
      let entry=lodMeshes.get(object);
      if(!entry){
        const low1=sharedLOD(key,1),low2=sharedLOD(key,2);
        if(!low1||!low2)continue;
        entry=[object.geometry,low1,low2];lodMeshes.set(object,entry);
      }
      if(object.geometry!==entry[desired])object.geometry=entry[desired];
      object.userData.currentEquipmentLOD=desired;
    }
  }
  return {factory,cloth,environment,updateLOD,status:'ready',sources:[
    {name:'Ice Hockey Skate',author:'Lassi Kaukonen',license:'CC BY 4.0',url:'https://sketchfab.com/3d-models/eb2f87f7efc74cfd91167bbf91be186b'},
    {name:'Hockey',author:'Digital Army',license:'CC BY 4.0',url:'https://sketchfab.com/3d-models/fab58a64dd5f4f05bdbebdb997299e35'},
    {name:'T-shirt - Lengan Panjang',author:'Ikal.Ichwan',license:'CC BY 4.0',url:'https://sketchfab.com/3d-models/86d4292baa6c489ab5fab374bf803106'},
    {name:'Fabric030',author:'ambientCG',license:'CC0',url:'https://ambientcg.com/view?id=Fabric030'},
  ]};
}
