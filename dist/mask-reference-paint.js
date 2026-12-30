import * as THREE from './vendor/three.module.js';
// Authored UV artwork traced as a symmetric silhouette, not a photo projection.
const leaf=[[0.0, 1.0], [0.16327, 0.66667], [0.30612, 0.73684], [0.2449, 0.31579], [0.57143, 0.52632], [0.67347, 0.38596], [0.95918, 0.4386], [0.85714, 0.07018], [1.0, -0.01754], [0.5102, -0.36842], [0.59184, -0.57895], [0.10204, -0.50877], [0.12245, -1.0], [-0.10204, -1.0], [-0.08163, -0.50877], [-0.57143, -0.57895], [-0.4898, -0.36842], [-0.97959, -0.01754], [-0.83673, 0.07018], [-0.93878, 0.4386], [-0.65306, 0.38596], [-0.55102, 0.52632], [-0.22449, 0.31579], [-0.28571, 0.73684], [-0.14286, 0.66667]];
function inLeaf(x,y){let inside=false;for(let i=0,j=leaf.length-1;i<leaf.length;j=i++){const a=leaf[i],b=leaf[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
export const CANADA_LIVERIES=[
 {id:'reference',name:'01 · Кленовый шторм',description:'Белая основа, красные листья, чёрные и серебристые росчерки.',base:'#e9eae6'},
 {id:'redline',name:'02 · Красная линия',description:'Красный корпус, белая центральная полоса и белые листья.',base:'#b90921'},
 {id:'blackice',name:'03 · Чёрный лёд',description:'Чёрная основа, красная центральная полоса и серебряные акценты.',base:'#11151a'},
 {id:'flag',name:'04 · Флаг Канады',description:'Белая центральная зона и широкие красные боковые панели.',base:'#eeeae2'},
 {id:'heritage',name:'05 · Наследие',description:'Тёплая белая основа, бордовые двойные полосы и бордовые листья.',base:'#e8dfc9'},
 {id:'arctic',name:'06 · Арктика',description:'Серебряные ледяные грани, белая основа и красные кончики.',base:'#d5dde2'},
 {id:'speed',name:'07 · Скорость',description:'Диагональные красно-чёрные молнии на белом корпусе.',base:'#f0efeb'},
 {id:'chevron',name:'08 · Северный щит',description:'Красные и белые V-образные полосы на тёмном корпусе.',base:'#161a20'},
 {id:'mapleforest',name:'09 · Кленовый лес',description:'Небольшие кленовые листья на красном фоне и чёрная продольная полоса.',base:'#a90a21'},
 {id:'chrome',name:'10 · Серебряный лист',description:'Серебристый металлик, тонкие красные линии и тёмные листья.',base:'#bfc6cf'}
];
const cache=new Map();
export function referenceTextures(liveryId='reference'){if(!CANADA_LIVERIES.some(l=>l.id===liveryId))liveryId='reference';if(cache.has(liveryId))return cache.get(liveryId);const w=1024,h=1024,colors=new Uint8Array(w*h*4),rough=new Uint8Array(w*h*4),metal=new Uint8Array(w*h*4),normal=new Uint8Array(w*h*4),ao=new Uint8Array(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const u=(i/(w-1)*2-1)*2.24,y=j/(h-1)*.36-.190,a=Math.abs(u),n=(j*w+i)*4;let c=[233,234,230],m=5,r=61;const stripe=a<.155&&y>.075;
  const slash=y+.092*a,slash2=y-.075*a;
  if(a>.30){if(Math.abs(slash+.025)<.020||Math.abs(slash2-.093)<.013)c=[17,19,23];if(Math.abs(slash-.004)<.009){c=[157,164,173];m=145;}if(Math.abs(slash-.028)<.014||Math.abs(slash2-.114)<.012)c=[187,9,29];}
  if(stripe)c=[190,8,29];
  const RED=[188,8,28],WHITE=[238,239,235],BLACK=[17,21,27],SILVER=[174,184,196];
  if(liveryId==='redline'){c=RED;r=56;if(a<.21)c=WHITE;if(a>.85&&Math.abs(y+.065*a)<.010)c=BLACK;}
  if(liveryId==='blackice'){c=BLACK;r=92;if(a<.19)c=RED;if(Math.abs(y+.082*a-.038)<.007)c=SILVER;if(Math.abs(y+.082*a-.055)<.010)c=RED;}
  if(liveryId==='flag'){c=a>.70?RED:WHITE;r=58;if(a>.61&&a<.67)c=BLACK;}
  if(liveryId==='heritage'){c=[232,223,201];r=88;if((a>.16&&a<.25)||(a>.32&&a<.37))c=[119,15,30];if(y<-.08&&Math.abs(y+.10*a)<.006)c=[119,15,30];}
  if(liveryId==='arctic'){const facet=Math.floor((u+y*4)*10)+Math.floor(y*85);c=facet%3===0?SILVER:facet%3===1?[220,226,231]:WHITE;m=70;r=48;if(a<.10||Math.abs(y+.085*a+.015)<.008)c=RED;}
  if(liveryId==='speed'){c=WHITE;const zig=y+.067*a+.014*Math.sin(a*12),phase=((zig+.3)%.073+.073)%.073;if(phase<.022)c=BLACK;else if(phase<.039)c=RED;else if(phase<.044){c=SILVER;m=130;}}
  if(liveryId==='chevron'){c=BLACK;r=74;const phase=((y+.072*a+.40)%.065+.065)%.065;if(phase<.016)c=RED;else if(phase<.022)c=WHITE;if(a<.045)c=SILVER;}
  if(liveryId==='mapleforest'){c=[169,10,33];const lx=(((u+.14)%.34+.34)%.34-.17)/.13,ly=(((y+.03)%.045+.045)%.045-.0225)/.021;if(inLeaf(lx,ly))c=[220,40,55];if(a<.18)c=BLACK;r=78;}
  if(liveryId==='chrome'){c=SILVER;m=185;r=41;if(a<.045||(a>.22&&a<.27)||Math.abs(y+.075*a-.006)<.005){c=RED;m=15;}if(a>.9&&Math.abs(y-.035*a)<.013){c=BLACK;m=10;}}
  let stamp=null;if(y>.082&&y<.151&&a<.70)stamp=[u/.64,(y-.111)/.031,true];if(y<-.074&&y>-.143&&a<.77)stamp=[u/.73,(y+.107)/.028,false];if(a>1.05&&a<2.2&&y>-.065&&y<.085)stamp=[(a-1.60)/.53,(y-.005)/.077,false];
  if(stamp){const [x,z,originalSilver]=stamp,silver=(liveryId==='blackice'||liveryId==='arctic')?true:liveryId==='reference'?originalSilver:false;if(inLeaf(x/1.075,z/1.075)){c=[74,78,85];m=100;}if(inLeaf(x/1.045,z/1.045)){c=[231,234,233];m=70;}if(inLeaf(x,z)){c=silver?[170,179,187]:[184,7,25];m=silver?160:15;if(liveryId==='redline'||liveryId==='mapleforest')c=WHITE;if(liveryId==='chrome')c=BLACK;if(liveryId==='heritage')c=[119,15,30];const vein=Math.abs(x)<.018||Math.abs(z-(.50-Math.abs(x)*1.1))<.017;if(vein)c=silver?[218,223,225]:(liveryId==='redline'||liveryId==='mapleforest')?[193,199,205]:liveryId==='chrome'?[65,73,83]:[213,31,45];}}
  const grain=((Math.imul(i+1,73856093)^Math.imul(j+1,19349663))>>>0)%13-6;for(let k=0;k<3;k++){colors[n+k]=Math.max(0,Math.min(255,c[k]+grain));rough[n+k]=r+Math.abs(grain);metal[n+k]=m;normal[n+k]=k===2?255:128;ao[n+k]=255;}for(const map of [colors,rough,metal,normal,ao])map[n+3]=255;
 }
 const tex=(p,color=false)=>{const t=new THREE.DataTexture(p,w,h);t.flipY=false;t.wrapS=THREE.ClampToEdgeWrapping;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;if(color)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;};
 const textures={map:tex(colors,true),roughnessMap:tex(rough),metalnessMap:tex(metal),normalMap:tex(normal),aoMap:tex(ao)};cache.set(liveryId,textures);return textures;
}
export function applyReferencePaint(group,liveryId='reference'){const livery=CANADA_LIVERIES.find(l=>l.id===liveryId)||CANADA_LIVERIES[0];liveryId=livery.id;const shell=group.getObjectByName('perforated-composite-shell');if(!shell)return;const material=Array.isArray(shell.material)?shell.material[0]:shell.material;Object.assign(material,referenceTextures(liveryId));delete material.userData.art;material.color.set('#ffffff');material.metalness=1;material.roughness=1;material.normalScale.set(.14,.14);material.needsUpdate=true;const back=group.getObjectByName('curved-occipital-plate');if(back){const old=Array.isArray(back.material)?back.material[0]:back.material;if(old===material){const copy=old.clone();copy.map=copy.roughnessMap=copy.metalnessMap=copy.normalMap=copy.aoMap=null;copy.color.set(livery.base);copy.metalness=liveryId==='chrome'?.7:.02;copy.roughness=.3;if(Array.isArray(back.material))back.material=[copy,...back.material.slice(1)];else back.material=copy;}else old.color.set(livery.base);}group.userData.liveryId=liveryId;group.userData.paint=livery.name;}
