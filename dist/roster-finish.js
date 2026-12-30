// Material and jaw adjustments against the roster photographs. Keyed by ID, never by line or seat.
// Facial hair density and pigment, ice bounce, brow contrast, lower face width.
export const finishing={
 'rus-kucherov':[.75,0x4c382d,.34,.78,1.05], // KUCHEROV
 'rus-malkin':[.15,0x392321,.25,.64,1.04], // MALKIN
 'rus-8478864':[.02,0xa88169,.27,.40,1.07], // KAPRIZOV
 'rus-8479410':[.36,0x59423a,.38,.43,1.03], // SERGACHEV
 'rus-orlov':[.10,0x302827,.32,.76,1.06], // ORLOV
 'rus-8478009':[.54,0x593a2c,.31,.64,1], // SOROKIN
 'rus-ovechkin':[.81,0x665145,.25,.54,1.05], // OVECHKIN
 'rus-panarin':[.60,0x54352a,.56,.53,1.03], // PANARIN
 'rus-8480830':[.36,0x594640,.64,.61,1.05], // SVECHNIKOV
 'rus-8484387':[0,0xb47750,.40,.40,1.05], // MICHKOV
 'rus-8483525':[.06,0x704e39,.36,.67,1.02], // YUROV
 'rus-8477501':[.57,0x65442f,.35,.59,1.04], // NICHUSHKIN
 'rus-8477402':[.47,0x453027,.46,.62,1.03], // BUCHNEVICH
 'rus-8477964':[.26,0x6d5544,.48,.50,1.06], // BARBASHEV
 'rus-8481617':[.40,0x6b4935,.27,.55,1.02], // PODKOLZIN
 'rus-8482177':[.28,0x39241b,.21,.58,1.01], // KHUSNUTDINOV
 'rus-8481721':[.06,0x9c6c51,.42,.48,1.02], // GRITSYUK
 'rus-8478500':[.92,0x332720,.52,.76,1.045], // PROVOROV
 'rus-8477507':[.07,0x5b4339,.39,.72,1.04], // ZADOROV
 'rus-8478882':[.70,0x90502e,.39,.54,1.05], // GAVRIKOV
 'rus-8482100':[.07,0x513733,.32,.53,1.04], // NIKISHIN
 'rus-8482245':[.34,0x43291e,.40,.69,1.01], // ZUB
 'rus-8483490':[0,0x95765b,.36,.48,1.04], // MINTYUKOV
 'rus-vasilevskiy':[.02,0x755138,.35,.40,1.00], // VASILEVSKIY
 'rus-8478048':[.43,0x644639,.27,.59,1.00], // SHESTERKIN
 'can-8478402':[.62,0x84472a,.34,.57,1.03], // MCDAVID
 'can-8477492':[.02,0x8c6545,.42,.45,1.06], // MACKINNON
 'can-crosby':[.21,0x422c20,.31,.86,1.08], // CROSBY
 'can-8480069':[.17,0x986d48,.48,.39,1.065], // MAKAR
 'can-8478038':[.22,0x4b3830,.38,.58,1.03], // TOEWS
 'can-8476412':[0,0x623e2f,.35,.55,1], // BINNINGTON
 'can-8477948':[.29,0x76452c,.36,.56,1.02], // SANHEIM
 'can-8477935':[.76,0x754128,.32,.47,1.07], // BENNETT
 'can-8480018':[.46,0x2c1f1b,.30,.82,1.06], // SUZUKI
 'can-8477933':[.10,0x6f4930,.34,.56,1.045], // REINHART
 'can-8477500':[.18,0x4d3328,.47,.71,1.025], // HORVAT
 'can-8484801':[.01,0x60402d,.34,.65,1.05], // CELEBRINI
 'can-8481581':[.05,0x684230,.60,.71,1.04], // HARLEY
 'can-8482093':[.88,0x34241e,.42,.74,1.015,.15], // JARVIS
 'can-8477447':[.73,0x463730,.49,.66,1.04], // THEODORE
 'can-8479542':[.34,0x72503a,.49,.57,1.04], // HAGEL
 'can-8476880':[.86,0x3a231b,.35,.71,1.06], // WILSON
 'can-8477504':[.67,0x633c26,.37,.54,1.035], // MORRISSEY
 'can-8476892':[.03,0x9e795c,.33,.40,1.045], // PARAYKO
 'can-8475913':[.56,0x483229,.40,.72,1.055], // STONE
 'can-marchand':[.35,0x483127,.60,.68,1.03], // MARCHAND
 'can-doughty':[.96,0x31231b,.45,.71,1.07], // DOUGHTY
 'can-8478483':[.04,0x60402d,.42,.61,1.055], // MARNER
 'can-8475311':[.06,0x8c6240,.27,.43,1], // KUEMPER
 'can-8480313':[.83,0x543325,.34,.56,1], // THOMPSON
};

// Do not bake another pair of eyes or a smile into the albedo. Blend the
// existing sockets into the cheeks under the helmet and keep the live eyelids.
export function finishSurface(shader,profile,THREE){
 const [density,pigment,bounce,brow,jaw,chin=1]=profile;
 Object.assign(shader.uniforms,{
   irFace:{value:new THREE.Vector4(density,bounce,brow,jaw)},
   irPigment:{value:new THREE.Color(pigment)},irChin:{value:chin}
 });
 shader.vertexShader='uniform vec4 irFace;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float jawFalloff=smoothstep(1.425,1.455,position.y)*(1.-smoothstep(1.473,1.544,position.y))*smoothstep(.064,.12,position.z);
   transformed.x*=1.+jawFalloff*(irFace.w-1.);
 `);
 shader.fragmentShader='uniform float irChin; uniform vec3 irPigment; uniform vec4 irFace;\n'+shader.fragmentShader
 .replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 fp=vNhlFacePosition;
   float front=smoothstep(.072,.124,fp.z)*(1.-smoothstep(.062,.079,abs(fp.x)));
   float across=abs(fp.x);
   float socket=(1.-smoothstep(.45,1.42,length(vec2((across-.029)/.020,(fp.y-1.553)/.013))))*front;
   float skinZone=smoothstep(1.415,1.46,fp.y)*(1.-smoothstep(1.595,1.65,fp.y));
   vec3 iceTone=vec3(.54,.332,.235);
   diffuseColor.rgb=mix(diffuseColor.rgb,iceTone,skinZone*(.066+.21*socket));
   float browArch=1.567+.005*sin((across-.013)*78.);
   float brow=(1.-smoothstep(.0008,.005,abs(fp.y-browArch)))*smoothstep(.007,.018,across)*(1.-smoothstep(.037,.052,across));
   diffuseColor.rgb=mix(diffuseColor.rgb,irPigment,irFace.z*brow*front*.83);
   float cheek=1.469+across*.84;
   float beard=(1.-smoothstep(cheek-.008,cheek+.009,fp.y))*smoothstep(1.418,1.443,fp.y);
   float upper=(1.-smoothstep(.002,.008,abs(fp.y-1.502+.13*across)))*(1.-smoothstep(.024,.037,across));
   float gap=smoothstep(.76,1.18,length(vec2(fp.x/.029,(fp.y-1.487)/.008)));
   float fibre=fract(sin(dot(floor(fp.xy*vec2(890.,585.)+fp.z*240.),vec2(33.62,43.13)))*3754.);
   float mask=max(upper,beard*irChin)*gap*front;
   float visibleHair=1.-smoothstep(.0008,.003,length(fwidth(fp.xy)));
   diffuseColor.rgb=mix(diffuseColor.rgb,irPigment,clamp(irFace.x*(1.02+visibleHair*.25*(fibre-.5))*mask,0.,.97));
 `)
 .replace('#include <opaque_fragment>',`
   outgoingLight+=diffuseColor.rgb*irFace.y*skinZone*(.48+.38*socket);
   #include <opaque_fragment>
 `);
}

// Use the original roster portrait where the neutral crop showed split illumination.
export const rosterLight=new Set(["rus-panarin","can-8478402","can-8475913","rus-kucherov", "rus-8478864", "rus-orlov", "rus-8480830", "rus-8477501", "rus-8477964", "rus-8481721", "rus-8478500", "rus-8477507", "rus-8482245", "rus-8478048", "can-crosby", "can-8480069", "can-8478038", "can-8476412", "can-8477935", "can-8480018", "can-8477500", "can-8484801", "can-8481581", "can-8476880", "can-8476892", "can-marchand", "can-8480313"]);
