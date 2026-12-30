import * as THREE from './vendor/three.module.js';
let rearWordmark;
function wordmark(){if(rearWordmark)return rearWordmark;const c=document.createElement('canvas');c.width=512;c.height=160;const x=c.getContext('2d');x.font='900 90px Arial';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#fff4de';x.fillText('РОССИЯ',256,80,480);rearWordmark=new THREE.CanvasTexture(c);rearWordmark.colorSpace=THREE.SRGBColorSpace;rearWordmark.anisotropy=8;return rearWordmark;}

// Printed panels stay in each rigid piece's authored coordinates. These
// surface finishes do not move a vertex or alter the attachment/collision fit.
function print(material,kind,crest,side=1){
  const previous=material.onBeforeCompile;
  material.onBeforeCompile=shader=>{
    previous?.(shader);
    shader.uniforms.russiaGearCrest={value:crest};
    shader.uniforms.russiaRearWordmark={value:wordmark()};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRussiaGearPosition;\nvarying vec3 vRussiaGearNormal;\nvarying vec2 vRussiaGearUV;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvRussiaGearPosition=position;vRussiaGearNormal=normal;vRussiaGearUV=uv;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRussiaGearPosition;\nvarying vec3 vRussiaGearNormal;\nvarying vec2 vRussiaGearUV;\nuniform sampler2D russiaGearCrest,russiaRearWordmark;\nfloat russiaPaintBand(float p,float halfWidth){float aa=max(fwidth(p)*.65,.00020);return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(p));}');
    const body=kind==='pad'?`
      if(vRussiaGearNormal.z>.50&&abs(p.x)<.119){
        // A tapered PU reinforcement follows the mirrored medial welt.
        float s=${side.toFixed(1)}*p.x;
        float rise=clamp((p.y+.34)/.655,0.,1.);
        float run=s-(-.101+.136*rise+.032*smoothstep(.50,.96,rise));
        float halfBand=.033*sin(3.14159265*rise);
        float relief=russiaPaintBand(run,halfBand)*smoothstep(0.,.06,rise)*(1.-smoothstep(.94,1.,rise));
        diffuseColor.rgb=mix(diffuseColor.rgb,shadowRed,.56*relief);
        diffuseColor.rgb=mix(diffuseColor.rgb,highlightRed,
          .55*russiaPaintBand(run-halfBand-.003,.0012)*sin(3.14159265*rise));
      }`:
      kind==='blocker'?`
      if(p.z>.099&&vRussiaGearNormal.z>.5){
        float t=clamp((p.y+.097)/.155,0.,1.);
        float curve=p.x-(-.071+.135*t);
        float taper=sin(3.14159265*t);
        diffuseColor.rgb=mix(diffuseColor.rgb,shadowRed,.62*russiaPaintBand(curve,.023*taper)*taper);
        diffuseColor.rgb=mix(diffuseColor.rgb,highlightRed,.6*russiaPaintBand(curve+.028*taper+.003,.0014)*taper);
        crestUV=vec2((p.x+.052)/.104,(p.y-.070)/.110);
      }`:
      kind==='mask'?`
      diffuseColor.rgb=red;
      float shellAngle=abs(vRussiaGearUV.x*4.48-2.24);
      // Tone-on-tone lacquer follows the shell UVs. Crests use their own coordinates.
      float paintY=vRussiaGearUV.y*.360-.190;
      float slash=paintY+.073*shellAngle;
      if(shellAngle>.43){
        diffuseColor.rgb=mix(diffuseColor.rgb,highlightRed,max(russiaPaintBand(slash-.1465,.0165),russiaPaintBand(slash+.065,.015)));
        diffuseColor.rgb=mix(diffuseColor.rgb,shadowRed,max(russiaPaintBand(slash-.1065,.0185),russiaPaintBand(slash+.029,.016)));
        diffuseColor.rgb=mix(diffuseColor.rgb,red,max(russiaPaintBand(slash-.128,.002),russiaPaintBand(slash+.048,.002)));
      }
      if(shellAngle>.94&&shellAngle<2.04&&p.y>-.082&&p.y<.088&&p.z>-.110){
        float sideSweep=p.y+.040*(shellAngle-1.42);
        if(sideSweep>-.074&&sideSweep<.072)diffuseColor.rgb=shadowRed;
        crestUV=vec2((shellAngle-.99)/1.02,(p.y+.068)/.151);
      }
      if(p.z>.045&&p.y>.080&&shellAngle<.95)crestUV=vec2((p.x+.043)/.086,(p.y-.083)/.073);
      // The long chin guard has its own undistorted emblem, clear of the
      // aperture and lower rolled edge; it is not stretched from a side panel.
      if(p.z>.113&&p.y<-.101)crestUV=vec2((p.x+.037)/.074,(p.y+.182)/.076);
      if(p.z<-.125){
        if(abs(p.x)>.046)diffuseColor.rgb=red;
        if(abs(p.x)>.055)diffuseColor.rgb=shadowRed;
        crestUV=vec2((p.x+.043)/.086,(p.y-.015)/.086);
        vec2 letters=vec2((.054-p.x)/.108,(p.y+.040)/.031);
        if(letters.x>0.&&letters.x<1.&&letters.y>0.&&letters.y<1.){vec4 ink=texture2D(russiaRearWordmark,letters);diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb,ink.a);}
      }
      diffuseColor.rgb*=.994+.006*sin(p.x*2400.+p.y*1300.)*sin(p.z*1700.);
      `:
      kind==='shorts'?`
      if(p.z>.07){crestUV=vec2((abs(p.x)-.065)/.090,(p.y-.585)/.100);}
      `:'';
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=vRussiaGearPosition;
      vec3 red=vec3(.631,.0075,.024),shadowRed=vec3(.343,.004,.012),highlightRed=vec3(.795,.026,.047);
      vec2 crestUV=vec2(-2.);
      ${body}
      if(crestUV.x>0.&&crestUV.x<1.&&crestUV.y>0.&&crestUV.y<1.){vec4 stamp=texture2D(russiaGearCrest,crestUV);diffuseColor.rgb=mix(diffuseColor.rgb,stamp.rgb,stamp.a);}
    `);
  };
  material.customProgramCacheKey=()=>`russia-gear-red-r52-${kind}-${side}`;
  material.needsUpdate=true;
}

export function decorateRussiaGoalieGear(gear,crest){
  for(const side of ['L','R']){
    const pad=gear.pads[side],clones=new Map();
    pad.traverse(o=>{if(!o.isMesh)return;const source=o.material;
      if(source.userData.goalieLeather){
        if(!clones.has(source)){const m=source.clone();print(m,'pad',crest,side==='L'?1:-1);clones.set(source,m);}o.material=clones.get(source);
      }
    });
  }
  const board=gear.blocker.getObjectByName('blocker-board'),clones=new Map();
  board?.traverse(o=>{if(o.isMesh&&o.material.userData.goalieLeather){const source=o.material;if(!clones.has(source)){const m=source.clone();print(m,'blocker',crest);clones.set(source,m);}o.material=clones.get(source);}});
  gear.helmet.traverse(o=>{if(!o.isMesh)return;const materials=Array.isArray(o.material)?o.material:[o.material];
    const copies=materials.map(m=>{
      if(m.isMeshPhysicalMaterial){const copy=m.clone();print(copy,'mask',crest);return copy;}
      if(m.metalness>.85){const copy=m.clone();copy.color.set('#c5cbd0');copy.metalness=.94;copy.roughness=.23;return copy;}
      return m;
    });o.material=Array.isArray(o.material)?copies:copies[0];
  });
}

export function decorateRussiaShorts(material,crest){print(material,'shorts',crest);}
