// Artistic editable presets, not claimed to be factory CAD or player equipment.
export const STICK_DESIGNS=Object.freeze([
 {id:'ice-navy',label:'01 · Тёмный композит',brand:'Без бренда',model:'composite-a',shaftColor:'#182433',bladeCurveMM:16,bladeLengthMM:300,lie:60},
 {id:'ice-red',label:'02 · Красный акцент',brand:'Без бренда',model:'composite-b',shaftColor:'#ab2734',bladeCurveMM:21,bladeLengthMM:300,lie:60},
 {id:'ice-graphite',label:'03 · Графит',brand:'Без бренда',model:'composite-a',shaftColor:'#383a3e',bladeCurveMM:12,bladeLengthMM:295,lie:59},
 {id:'ice-blue',label:'04 · Синий композит',brand:'Без бренда',model:'composite-a',shaftColor:'#184b81',bladeCurveMM:18,bladeLengthMM:310,lie:60},
 {id:'ice-silver',label:'05 · Серебро',brand:'Без бренда',model:'composite-a',shaftColor:'#89929c',bladeCurveMM:15,bladeLengthMM:305,lie:61},
 {id:'ice-black',label:'06 · Чёрный матовый',brand:'Без бренда',model:'composite-a',shaftColor:'#121417',bladeCurveMM:23,bladeLengthMM:300,lie:59},
 {id:'ice-gold',label:'07 · Золотой акцент',brand:'Без бренда',model:'composite-b',shaftColor:'#8d7137',bladeCurveMM:19,bladeLengthMM:295,lie:60},
 {id:'ice-white',label:'08 · Светлый композит',brand:'Без бренда',model:'composite-a',shaftColor:'#d4d9dd',bladeCurveMM:14,bladeLengthMM:310,lie:61},
 {id:'ice-green',label:'09 · Зелёный акцент',brand:'Без бренда',model:'composite-b',shaftColor:'#295346',bladeCurveMM:26,bladeLengthMM:295,lie:59},
 {id:'ice-wood',label:'10 · Деревянная классика',brand:'Без бренда',model:'wood',shaftColor:'#b0834f',bladeCurveMM:10,bladeLengthMM:315,lie:60},
].map(Object.freeze));
export const STICK_BRANDS=Object.freeze(['Без бренда','Bauer','CCM','Warrior','TRUE','Sherwood']);
export function stickDesign(id){return STICK_DESIGNS.find(d=>d.id===id)||null;}
export function applyStickDesign(existing,id){const design=stickDesign(id);if(!design)return {...existing};const {label,...fields}=design;return {...existing,...fields,preset:id};}
