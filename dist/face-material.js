import * as THREE from './vendor/three.module.js';

// Official NHL/FHR photographs projected onto the existing anatomical skin mesh.
// This changes albedo only. The human mesh, its normal map, eyes, teeth, shadows,
// and skeletal deformation remain real 3D. It is not a recovered face scan.
const cache = new Map();
const states = new WeakMap();
const loader = new THREE.TextureLoader();

// Pixel landmarks, measured in the original local headshots. Horizontal scale
// uses eye separation; vertical segments align eyes, nose, mouth, and chin to
// the corresponding surfaces of the CC0 Base_body_anim head.
export const NHL_FACE_LANDMARKS = Object.freeze({
  8471214: {width:336,height:336,cx:166.5,eyeSpan:46,chin:218,mouth:184,nose:162,eyes:141,brow:128,forehead:102,top:81},
  8471675: {width:336,height:336,cx:166.5,eyeSpan:43,chin:229,mouth:190,nose:170,eyes:146,brow:133,forehead:109,top:77},
  8471215: {width:336,height:336,cx:171,eyeSpan:42,chin:225,mouth:186,nose:166,eyes:143,brow:131,forehead:108,top:75},
  8476453: {width:336,height:336,cx:168,eyeSpan:43,chin:207,mouth:164,nose:147,eyes:127,brow:115,forehead:94,top:72},
  8473419: {width:336,height:336,cx:168,eyeSpan:43,chin:229,mouth:192,nose:173,eyes:150,brow:138,forehead:109,top:76},
  8470638: {width:336,height:336,cx:164,eyeSpan:57,chin:227,mouth:175,nose:150,eyes:121,brow:107,forehead:75,top:26},
  8475200: {width:336,height:336,cx:169,eyeSpan:40,chin:217,mouth:186,nose:171,eyes:143,brow:132,forehead:110,top:74},
  8479458: {width:336,height:336,cx:173,eyeSpan:50,chin:230,mouth:188,nose:165,eyes:131,brow:115,forehead:80,top:28},
  8475683: {width:336,height:336,cx:166,eyeSpan:38,chin:217,mouth:188,nose:172,eyes:146,brow:136,forehead:115,top:72},
  8474563: {width:336,height:336,cx:169,eyeSpan:45,chin:225,mouth:184,nose:164,eyes:140,brow:128,forehead:105,top:75},
  8470642: {width:336,height:336,cx:166,eyeSpan:44,chin:223,mouth:176,nose:153,eyes:124,brow:112,forehead:85,top:30},
  8471679: {width:336,height:336,cx:172,eyeSpan:60,chin:247,mouth:191,nose:161,eyes:124,brow:108,forehead:78,top:11},
  8478550: {width:336,height:336,cx:164,eyeSpan:38,chin:223,mouth:185,nose:169,eyes:148,brow:137,forehead:110,top:75},
  8475744: {width:336,height:336,cx:177,eyeSpan:54,chin:222,mouth:171,nose:145,eyes:117,brow:103,forehead:75,top:25},
  8475765: {width:336,height:336,cx:171,eyeSpan:46,chin:234,mouth:193,nose:177,eyes:149,brow:137,forehead:108,top:70},
  8473579: {width:336,height:336,cx:161,eyeSpan:58,chin:245,mouth:195,nose:165,eyes:128,brow:113,forehead:85,top:22},
  8467514: {width:336,height:336,cx:171,eyeSpan:66,chin:255,mouth:199,nose:173,eyes:128,brow:110,forehead:77,top:6},
  8474149: {width:336,height:336,cx:171,eyeSpan:42,chin:216,mouth:180,nose:157,eyes:132,brow:120,forehead:97,top:46},
  8473573: {width:336,height:336,cx:168,eyeSpan:50,chin:222,mouth:177,nose:155,eyes:123,brow:110,forehead:80,top:26},
  8476480: {width:336,height:336,cx:169,eyeSpan:39,chin:218,mouth:186,nose:172,eyes:148,brow:136,forehead:112,top:72},
  8479650: {width:336,height:336,cx:163,eyeSpan:60,chin:246,mouth:199,nose:168,eyes:130,brow:115,forehead:90,top:16},
  8467496: {width:336,height:336,cx:165,eyeSpan:66,chin:254,mouth:192,nose:165,eyes:129,brow:112,forehead:72,top:28},
  8471296: {width:336,height:336,cx:164,eyeSpan:60,chin:248,mouth:196,nose:168,eyes:129,brow:114,forehead:80,top:25},
  8475179: {width:336,height:336,cx:169,eyeSpan:40,chin:221,mouth:179,nose:162,eyes:140,brow:128,forehead:106,top:73},
  8476289: {width:336,height:336,cx:168,eyeSpan:57,chin:241,mouth:193,nose:166,eyes:129,brow:113,forehead:75,top:5},
  8476300: {width:336,height:336,cx:168,eyeSpan:60,chin:262,mouth:210,nose:183,eyes:144,brow:127,forehead:88,top:32},
  8473575: {width:336,height:336,cx:169,eyeSpan:36,chin:222,mouth:193,nose:175,eyes:151,brow:140,forehead:124,top:73},
  8476883: {width:336,height:336,cx:172,eyeSpan:40,chin:212,mouth:175,nose:157,eyes:135,brow:124,forehead:103,top:73},
  // Telegin is the actual 200px FHR portrait, not the NHL silhouette placeholder.
  8475828: {width:200,height:200,cx:104,eyeSpan:27,chin:125,mouth:100,nose:88,eyes:73,brow:65,forehead:43,top:21},
  8475166: {width:336,height:336,cx:166,eyeSpan:38,chin:217,mouth:185,nose:167,eyes:143,brow:132,forehead:113,top:74},
  8470612: {width:336,height:336,cx:164,eyeSpan:55,chin:233,mouth:175,nose:152,eyes:117,brow:103,forehead:65,top:24},
  8470621: {width:336,height:336,cx:166,eyeSpan:35,chin:218,mouth:185,nose:167,eyes:143,brow:131,forehead:106,top:73},
  8474053: {width:336,height:336,cx:173,eyeSpan:45,chin:241,mouth:191,nose:166,eyes:134,brow:121,forehead:91,top:37},
  8473604: {width:336,height:336,cx:168,eyeSpan:40,chin:209,mouth:174,nose:155,eyes:132,brow:122,forehead:98,top:51},
  8474564: {width:336,height:336,cx:170,eyeSpan:36,chin:221,mouth:187,nose:173,eyes:145,brow:134,forehead:109,top:74},
  8475168: {width:336,height:336,cx:166,eyeSpan:42,chin:217,mouth:184,nose:163,eyes:135,brow:122,forehead:102,top:46},
  8466138: {width:336,height:336,cx:159,eyeSpan:48,chin:242,mouth:189,nose:166,eyes:129,brow:115,forehead:87,top:25},
  8475158: {width:336,height:336,cx:167,eyeSpan:36,chin:211,mouth:168,nose:150,eyes:130,brow:118,forehead:97,top:74},
  8473512: {width:336,height:336,cx:171,eyeSpan:42,chin:223,mouth:184,nose:162,eyes:135,brow:123,forehead:98,top:59},
  8470151: {width:336,height:336,cx:167,eyeSpan:58,chin:212,mouth:167,nose:139,eyes:106,brow:91,forehead:60,top:7},
  8474565: {width:336,height:336,cx:163,eyeSpan:52,chin:246,mouth:193,nose:169,eyes:134,brow:121,forehead:88,top:33},
  8471709: {width:336,height:336,cx:168,eyeSpan:46,chin:229,mouth:183,nose:164,eyes:134,brow:120,forehead:91,top:39},
  8470613: {width:336,height:336,cx:167,eyeSpan:42,chin:229,mouth:187,nose:169,eyes:143,brow:131,forehead:111,top:75},
  8474162: {width:336,height:336,cx:180,eyeSpan:48,chin:270,mouth:208,nose:183,eyes:150,brow:135,forehead:105,top:54},
  8470645: {width:336,height:336,cx:163,eyeSpan:51,chin:240,mouth:190,nose:166,eyes:134,brow:121,forehead:88,top:34},
  8474651: {width:336,height:336,cx:174,eyeSpan:68,chin:278,mouth:210,nose:177,eyes:136,brow:118,forehead:78,top:12},
});

const DEFAULT_LANDMARKS = {width:336,height:336,cx:168,eyeSpan:44,chin:225,mouth:185,nose:164,eyes:141,brow:129,forehead:103,top:74};
export const BASE_HEAD_LANDMARKS = Object.freeze({
  chin:1.445, mouth:1.490, nose:1.517, eyes:1.553,
  brow:1.568, forehead:1.612, top:1.655, eyeSpan:.058,
});

export function preparePortraitTexture(texture,region,maxSize=1024){
 const image=texture.image,w=image?.naturalWidth||image?.width,h=image?.naturalHeight||image?.height;
 if(!w||!h||!Array.isArray(region)||region.length!==4||!region.every(Number.isFinite))return texture;
 const [x,y,rw,rh]=region;if(x<0||y<0||rw<=0||rh<=0||x+rw>w+1||y+rh>h+1)throw Error('Неверная область нейтрального портрета');
 const scale=Math.min(1,maxSize/Math.max(rw,rh)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(rw*scale));canvas.height=Math.max(1,Math.round(rh*scale));
 const context=canvas.getContext('2d');if(!context)throw Error('Не удалось подготовить портрет');context.drawImage(image,x,y,rw,rh,0,0,canvas.width,canvas.height);
 texture.image=canvas;texture.needsUpdate=true;return texture;
}
function loadPortrait(url,region) {
  const key=url+'|'+JSON.stringify(region||null);if (cache.has(key)) return cache.get(key);
  let texture;
  const ready = new Promise((resolve, reject) => {
    texture = loader.load(url, loaded => {try{resolve(preparePortraitTexture(loaded,region));}catch(error){reject(error);}}, undefined, reject);
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  const entry = {texture, ready};
  cache.set(key, entry);
  return entry;
}

function getLandmarks(options) {
  const id = options.nhlId || Number(String(options.portraitUrl).match(/(\d{7})(?:\.[a-z]+)?(?:\?.*)?$/i)?.[1]);
  const landmarks = {...DEFAULT_LANDMARKS, ...NHL_FACE_LANDMARKS[id], ...options.landmarks};
  // Optional normalized rectangular crop. Explicit landmarks remain preferable
  // because rectangular stretching cannot independently align eyes and mouth.
  if (options.crop) {
    const {left,top,width,height} = options.crop;
    if ([left,top,width,height].every(Number.isFinite) && width > 0 && height > 0) {
      landmarks.cx = (left + width * .5) * landmarks.width;
      landmarks.eyeSpan = width * .46 * landmarks.width;
      const segment = {chin:.98,mouth:.76,nose:.60,eyes:.43,brow:.33,forehead:.15,top:0};
      for (const key of Object.keys(segment)) landmarks[key] = (top + height * segment[key]) * landmarks.height;
    }
  }
  return {id, landmarks};
}

/**
 * Apply to a CLONED Skin MeshStandardMaterial belonging to the Body mesh only.
 * options: {portraitUrl,nhlId?,landmarks?,crop?,strength?,headBounds?,beardMask?,mouthWidthScale?}
 * mouthWidthScale defaults to 1; .75–1.25 keeps its local sampling map monotonic.
 * Returns the same material immediately. Await getFaceProjectionState(m).ready
 * before taking a close-up screenshot. Do not apply to Eyes/Teeth/Eyebrows.
 * With a portrait applied, hide the generic Eyebrows/Eyelashes meshes: the
 * source photograph already supplies those features and doubling them creates
 * a conspicuous dark outline. Keep all three actual Eyes meshes visible.
 * Coordinates are the unscaled Base_body_anim mesh coordinates, front = +Z.
 */
export function applyFaceProjection(material, options = {}) {
  if (!material || !options.portraitUrl) return material;
  const old = states.get(material);
  if (old) { old.update(options); return material; }
  const uniforms = {
    nhlEyeMask:{value:0},nhlMouthMask:{value:0},nhlBeardMask:{value:1},nhlDeLight:{value:0},nhlFaceMap: {value:null}, nhlFaceReady: {value:0}, nhlFaceStrength: {value:1}, nhlMultiViewSheet:{value:0},
    nhlPhotoX: {value:new THREE.Vector2()},
    nhlPhotoRoll: {value:new THREE.Vector4(1,0,0,0)},
    nhlPhotoMouthWidthScale: {value:1},
    nhlPhotoYLow: {value:new THREE.Vector4()}, nhlPhotoYHigh: {value:new THREE.Vector3()},
    nhlHeadMask: {value:new THREE.Vector4(1.435,1.655,.061,.088)},
  };
  const state = {ready:Promise.resolve(), uniforms, update:null};
  state.update = next => {
    const {id,landmarks:l} = getLandmarks(next);
    const entry = loadPortrait(next.portraitUrl,next.textureRegion);
    uniforms.nhlFaceMap.value = entry.texture;
    uniforms.nhlFaceReady.value = 0;
    uniforms.nhlMultiViewSheet.value=next.multiViewSheet?1:0;
    uniforms.nhlEyeMask.value=Math.max(0,Math.min(1,next.eyeMask||0));uniforms.nhlMouthMask.value=Math.max(0,Math.min(1,next.mouthMask||0));uniforms.nhlDeLight.value=Math.max(0,Math.min(1,next.deLight||0));
    uniforms.nhlBeardMask.value=Number.isFinite(next.beardMask)?Math.max(0,Math.min(1,next.beardMask)):1;
    uniforms.nhlFaceStrength.value = Math.max(0,Math.min(1,next.strength ?? 1));
    uniforms.nhlPhotoX.value.set(l.cx / l.width, (l.eyeSpan / l.width) / BASE_HEAD_LANDMARKS.eyeSpan);
    uniforms.nhlPhotoYLow.value.set(l.chin/l.height,l.mouth/l.height,l.nose/l.height,l.eyes/l.height);
    uniforms.nhlPhotoYHigh.value.set(l.brow/l.height,l.forehead/l.height,l.top/l.height);
    // Rotate in source pixels, not normalized UV: rectangular crops otherwise
    // skew the photograph. Landmarks describe the aligned eye-axis frame.
    const roll=Number.isFinite(next.rollDegrees)?next.rollDegrees*Math.PI/180:0;
    uniforms.nhlPhotoRoll.value.set(Math.cos(roll),Math.sin(roll)*l.height/l.width,Math.sin(roll)*l.width/l.height,l.eyes/l.height);
    uniforms.nhlPhotoMouthWidthScale.value=Number.isFinite(next.mouthWidthScale)?Math.max(.75,Math.min(1.25,next.mouthWidthScale)):1;
    const b = next.headBounds;
    if (b) uniforms.nhlHeadMask.value.set(b.minY ?? 1.435,b.maxY ?? 1.655,b.innerHalfWidth ?? .061,b.halfWidth ?? .088);
    material.userData.nhlFace = {nhlId:id || null, portraitUrl:next.portraitUrl, photographicProjection:true, faceScan:false};
    state.ready = entry.ready.then(() => {
      if (uniforms.nhlFaceMap.value === entry.texture) uniforms.nhlFaceReady.value = 1;
      return material;
    }).catch(error => {
      material.userData.nhlFace.error = String(error?.message || 'Portrait could not load');
      return material; // Original skin remains visible if a source is unavailable.
    });
  };
  const before = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile = function(shader,renderer) {
    before?.call(this,shader,renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vNhlFacePosition;
      varying vec3 vNhlFaceNormal;`);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vNhlFacePosition = position;
      vNhlFaceNormal = normal;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vNhlFacePosition;
      varying vec3 vNhlFaceNormal;
      uniform sampler2D nhlFaceMap;
      uniform float nhlFaceReady;
      uniform float nhlFaceStrength;
      uniform float nhlEyeMask;
      uniform float nhlMouthMask;
      uniform float nhlBeardMask;
      uniform float nhlDeLight;
      uniform float nhlMultiViewSheet;
      uniform vec2 nhlPhotoX;
      uniform vec4 nhlPhotoRoll;
      uniform float nhlPhotoMouthWidthScale;
      uniform vec4 nhlPhotoYLow;
      uniform vec3 nhlPhotoYHigh;
      uniform vec4 nhlHeadMask;
      float nhlPhotoRow(float y) {
        if (y < 1.490) return mix(nhlPhotoYLow.x,nhlPhotoYLow.y,clamp((y-1.445)/.045,0.0,1.0));
        if (y < 1.517) return mix(nhlPhotoYLow.y,nhlPhotoYLow.z,(y-1.490)/.027);
        if (y < 1.553) return mix(nhlPhotoYLow.z,nhlPhotoYLow.w,(y-1.517)/.036);
        if (y < 1.568) return mix(nhlPhotoYLow.w,nhlPhotoYHigh.x,(y-1.553)/.015);
        if (y < 1.612) return mix(nhlPhotoYHigh.x,nhlPhotoYHigh.y,(y-1.568)/.044);
        return mix(nhlPhotoYHigh.y,nhlPhotoYHigh.z,clamp((y-1.612)/.043,0.0,1.0));
      }
      vec2 nhlPhotoUV(vec2 p) {
        float dx=p.x*nhlPhotoX.y;
        float dy=nhlPhotoRow(p.y)-nhlPhotoRoll.w;
        return vec2(nhlPhotoX.x+nhlPhotoRoll.x*dx-nhlPhotoRoll.y*dy,
          1.-(nhlPhotoRoll.w+nhlPhotoRoll.z*dx+nhlPhotoRoll.x*dy));
      }
      float nhlPhotoMouthX(vec3 p) {
        if (nhlPhotoMouthWidthScale == 1.) return p.x;
        // Inverse sample scaling narrows the photographed lips with the fitted
        // mouth. Smooth, bounded shoulders keep the map monotonic and leave
        // nose, eyes, outer cheeks and chin on their original coordinates.
        float band=smoothstep(1.465,1.478,p.y)*(1.-smoothstep(1.497,1.508,p.y));
        float width=1.-smoothstep(.036,.062,abs(p.x));
        float front=smoothstep(.085,.115,p.z);
        return p.x/mix(1.,nhlPhotoMouthWidthScale,band*width*front);
      }
      vec2 nhlFacePhotoUV(vec3 p) {
        return nhlPhotoUV(vec2(nhlPhotoMouthX(p),p.y));
      }
      float nhlPhotoBeardRegion(vec3 p) {
        float ax=abs(p.x);
        float cheekTop=1.483+ax*.50;
        float lowerFace=1.-smoothstep(cheekTop-.004,cheekTop+.008,p.y);
        float moustache=smoothstep(1.4955,1.499,p.y)*(1.-smoothstep(1.5055,1.508,p.y))
          *(1.-smoothstep(.030,.037,ax));
        float sideburn=smoothstep(.048,.059,ax)*smoothstep(1.498,1.511,p.y)
          *(1.-smoothstep(1.529,1.541,p.y))*(1.-smoothstep(.097,.115,p.z));
        // Preserve lip vermilion and mouth corners. Nose/nostrils and eyebrows
        // lie above the mask; broad feathers avoid a visible shaved rectangle.
        float lipClearance=smoothstep(.90,1.20,length(vec2(p.x/.035,(p.y-1.4865)/.0105)));
        return max(lowerFace,max(moustache,sideburn))*lipClearance
          *smoothstep(1.436,1.448,p.y)*(1.-smoothstep(.058,.074,ax))*smoothstep(.075,.115,p.z);
      }
      vec3 nhlCleanBeardSkin(vec3 p,vec3 baseSkin) {
        // Borrow the same portrait's clean upper cheeks, below the eye sockets
        // and above beard growth. Sampling both sides avoids a centre seam and
        // preserves the subject's complexion instead of painting on flat skin.
        float cheekX=clamp(.028+abs(p.x)*.20,.030,.045);
        float cheekY=mix(1.525,1.538,smoothstep(1.445,1.515,p.y));
        vec3 leftSkin=texture2D(nhlFaceMap,clamp(nhlPhotoUV(vec2(-cheekX,cheekY)),vec2(0.),vec2(1.))).rgb;
        vec3 rightSkin=texture2D(nhlFaceMap,clamp(nhlPhotoUV(vec2(cheekX,cheekY)),vec2(0.),vec2(1.))).rgb;
        return mix(mix(leftSkin,rightSkin,smoothstep(-.018,.018,p.x)),baseSkin,.12);
      }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 faceP = vNhlFacePosition;
      float faceY = smoothstep(nhlHeadMask.x,nhlHeadMask.x+.016,faceP.y)
        * (1.0-smoothstep(nhlHeadMask.y-.024,nhlHeadMask.y,faceP.y));
      float temple=smoothstep(1.565,1.600,faceP.y);float faceSide = 1.0-smoothstep(mix(nhlHeadMask.z,.032,temple),mix(nhlHeadMask.w,.052,temple),abs(faceP.x));
      float faceFront = smoothstep(-.08,.55,normalize(vNhlFaceNormal).z)
        * smoothstep(.065,.115,faceP.z);
      float eyeExclusion=1.-smoothstep(.60,1.35,length(vec2((abs(faceP.x)-.029)/.019,(faceP.y-1.553)/.011)));
      float mouthExclusion=1.-smoothstep(.65,1.35,length(vec2(faceP.x/.039,(faceP.y-1.490)/.014)));
      float faceWeight = (1.-nhlEyeMask*eyeExclusion)*(1.-nhlMouthMask*mouthExclusion)*faceY * faceSide * faceFront * nhlFaceReady * nhlFaceStrength;
      if (faceWeight > .001) {
        vec2 faceUv = nhlFacePhotoUV(faceP);
        vec4 faceSample = texture2D(nhlFaceMap,clamp(faceUv,vec2(0.0),vec2(1.0)));
        if(nhlDeLight>.001){vec3 low=(texture2D(nhlFaceMap,clamp(faceUv+vec2(.045,0.),vec2(0.),vec2(1.))).rgb+texture2D(nhlFaceMap,clamp(faceUv-vec2(.045,0.),vec2(0.),vec2(1.))).rgb+texture2D(nhlFaceMap,clamp(faceUv+vec2(0.,.045),vec2(0.),vec2(1.))).rgb+texture2D(nhlFaceMap,clamp(faceUv-vec2(0.,.045),vec2(0.),vec2(1.))).rgb)*.25;float light=dot(low,vec3(.2126,.7152,.0722));faceSample.rgb*=mix(1.,clamp(.38/max(.08,light),.7,1.35),nhlDeLight);}
        float photoBeardBlend=nhlBeardMask*nhlPhotoBeardRegion(faceP);
        if(photoBeardBlend>.001)faceSample.rgb=mix(faceSample.rgb,nhlCleanBeardSkin(faceP,diffuseColor.rgb),photoBeardBlend);
        diffuseColor.rgb = mix(diffuseColor.rgb,faceSample.rgb,faceWeight*faceSample.a);
      }
      if(nhlMultiViewSheet>.5){
        vec3 restN=normalize(vNhlFaceNormal);float headRegion=faceY*nhlFaceReady*nhlFaceStrength;
        // Supplied sheet: one visible profile and a rear reference. These are
        // controlled projections on the shared mesh, not independent models.
        float sideWeight=smoothstep(.20,.75,-restN.x)*headRegion*(1.-smoothstep(.35,.85,restN.z));
        vec2 sideUV=vec2(clamp((730.+(faceP.z-.075)*800.)/1141.,654./1141.,822./1141.),1.-clamp(nhlPhotoRow(faceP.y)*.45,10./760.,205./760.));
        vec4 sidePixel=texture2D(nhlFaceMap,sideUV);diffuseColor.rgb=mix(diffuseColor.rgb,sidePixel.rgb,sideWeight*sidePixel.a);
        float rearWeight=smoothstep(.15,.65,-restN.z)*headRegion;
        vec2 rearUV=vec2(clamp((902.-faceP.x*800.)/1141.,825./1141.,980./1141.),1.-clamp(nhlPhotoRow(faceP.y)*.45,8./760.,207./760.));
        vec4 rearPixel=texture2D(nhlFaceMap,rearUV);diffuseColor.rgb=mix(diffuseColor.rgb,rearPixel.rgb,rearWeight*rearPixel.a);
      }`);
  };
  material.customProgramCacheKey = () => `${cacheKey?.() || ''}|nhl-anatomical-face-v7-photo-mouth-geometric-beard`;
  states.set(material,state);
  state.update(options);
  material.needsUpdate = true;
  return material;
}

export function getFaceProjectionState(material) { return states.get(material) || null; }

export function clearFaceTextureCache() {
  for (const {texture} of cache.values()) texture.dispose();
  cache.clear();
}
