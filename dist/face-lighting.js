// Existing face editor lighting presets. Materials remain the same in all views.
export const FACE_LIGHTING=Object.freeze({
 day:{label:'Дневной свет',sky:0xf4f8ff,ground:0x7c8793,ambient:1.8,key:0xfff2df,keyPower:2.3,fill:0xc7ddff,fillPower:.9,exposure:1,background:0x283646},
 evening:{label:'Вечерний свет',sky:0x8b9bb8,ground:0x393448,ambient:.8,key:0xffba7b,keyPower:2.6,fill:0x8ba7ec,fillPower:1.1,exposure:1,background:0x242335},
 arena:{label:'Освещение арены',sky:0xeaf3ff,ground:0x687d96,ambient:1.5,key:0xe8f1ff,keyPower:3,fill:0xf6faff,fillPower:1.3,exposure:.9,background:0x182638}
});
export function applyFaceLighting(preset,{hemi,key,fill,scene,renderer}){
 const p=FACE_LIGHTING[preset];if(!p)throw Error('Неизвестное освещение лица');
 hemi.color.setHex(p.sky);hemi.groundColor.setHex(p.ground);hemi.intensity=p.ambient;
 key.color.setHex(p.key);key.intensity=p.keyPower;fill.color.setHex(p.fill);fill.intensity=p.fillPower;
 scene.background.setHex(p.background);renderer.toneMappingExposure=p.exposure;
}
