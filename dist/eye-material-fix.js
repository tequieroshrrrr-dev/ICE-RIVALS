const eyeAtlasSources=new WeakMap();
// Source Eye and Iris share one grayscale atlas, but only Iris was tinted.
// Bake one consistent iris tint into a normal sRGB texture for both materials.
// This keeps the source geometry, UVs, portrait projection and ordinary GLB export.
const correctedEyeMaps = new WeakMap();

export function fixHumanEyeMaterials(root, THREE) {
  let sourceMap;
  root.traverse(mesh => {
    if (mesh.isMesh && mesh.material?.name === 'Eye') sourceMap = mesh.material.map;
  });
  if (!sourceMap?.image) return false;
  sourceMap=eyeAtlasSources.get(sourceMap)||sourceMap;
  let atlas = correctedEyeMaps.get(sourceMap);
  if (!atlas) {
    const image = sourceMap.image;
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', {willReadFrequently: true});
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const srgbToLinear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    const linearToSrgb = value => value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055;
    const tint = [.258, .188, .109]; // Neutral hazel, not a claim of the player's measured eye colour.
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const u = (x + .5) / canvas.width, v = (y + .5) / canvas.height;
        const radius = Math.min(Math.hypot(u - .707, v - .298), Math.hypot(u - .292, v - .703));
        const t = Math.max(0, Math.min(1, (radius - .119) / .020));
        const weight = 1 - t * t * (3 - 2 * t);
        if (weight <= 0) continue;
        const index = (y * canvas.width + x) * 4;
        for (let channel = 0; channel < 3; channel++) {
          const linear = srgbToLinear(pixels.data[index + channel] / 255);
          pixels.data[index + channel] = Math.round(255 * linearToSrgb(linear * (1 - weight + weight * tint[channel])));
        }
      }
    }
    context.putImageData(pixels, 0, 0);
    atlas = new THREE.CanvasTexture(canvas);
    atlas.name = 'eye-consistent-hazel';
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.flipY = sourceMap.flipY;
    atlas.wrapS = sourceMap.wrapS;
    atlas.wrapT = sourceMap.wrapT;
    atlas.anisotropy = 8;
    eyeAtlasSources.set(atlas,sourceMap);
    correctedEyeMaps.set(sourceMap, atlas);
    correctedEyeMaps.set(atlas, atlas); // Repeated application must not tint twice.
  }
  root.traverse(mesh => {
    const material = mesh.material;
    if (!mesh.isMesh || !['Eye', 'Iris', 'Cornea'].includes(material?.name)) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (material.name === 'Cornea') return;
    material.map = atlas;
    material.color.setHex(0xffffff);
    material.roughness = material.name === 'Iris' ? .28 : .19;
    material.userData.eyeAtlasCorrection = true;
    material.needsUpdate = true;
  });
  return true;
}

const playerEyeMaps=new WeakMap();
export function setPlayerIrisColor(root,THREE,colour){
 let source;root.traverse(o=>{if(o.isMesh&&o.material?.name==='Eye')source=o.material.map;});
 source=eyeAtlasSources.get(source)||source;if(!source?.image||!/^#[0-9a-f]{6}$/i.test(colour))return;
 let variants=playerEyeMaps.get(source);if(!variants){variants=new Map();playerEyeMaps.set(source,variants);}let atlas=variants.get(colour);
 if(!atlas){
  const canvas=document.createElement('canvas');canvas.width=source.image.width;canvas.height=source.image.height;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(source.image,0,0);const pixels=context.getImageData(0,0,canvas.width,canvas.height),tint=new THREE.Color(colour);
  const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,srgb=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
   const u=(x+.5)/canvas.width,v=(y+.5)/canvas.height,r=Math.min(Math.hypot(u-.707,v-.298),Math.hypot(u-.292,v-.703)),a=1-THREE.MathUtils.smoothstep(r,.119,.139);if(a<=0)continue;
   const i=(y*canvas.width+x)*4;for(let c=0;c<3;c++){const l=linear(pixels.data[i+c]/255);pixels.data[i+c]=Math.round(255*srgb(l*(1-a+a*[tint.r,tint.g,tint.b][c])));}
  }
  context.putImageData(pixels,0,0);atlas=new THREE.CanvasTexture(canvas);atlas.colorSpace=THREE.SRGBColorSpace;atlas.flipY=source.flipY;atlas.wrapS=source.wrapS;atlas.wrapT=source.wrapT;atlas.anisotropy=4;eyeAtlasSources.set(atlas,source);variants.set(colour,atlas);
 }
 root.traverse(o=>{if(!o.isMesh||!['Eye','Iris'].includes(o.material?.name))return;if(!o.userData.personalIris){o.material=o.material.clone();o.userData.personalIris=true;}o.material.map=atlas;o.material.color.setHex(0xffffff);o.material.metalness=0;o.material.roughness=o.material.name==='Iris'?.28:.19;o.material.needsUpdate=true;});
}

