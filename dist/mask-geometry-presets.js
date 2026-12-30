import {MASK_DEFAULTS} from './mask-canada-reference.js';
const reference={...MASK_DEFAULTS,shellWidthMM:200,domeHeightMM:88,depthMM:250,openingWidthMM:160,openingHeightMM:118,chinHeightMM:65,chinRoundness:.55,cageOffsetMM:10,cageInsetMM:4,barCurvature:1,rodDiameterMM:4.5,mountOffsetMM:0,ventAngleDegrees:0,ventHeightMM:0};
export const MASK_PRESETS=[
 {id:'reference',name:'1. По последнему фото',description:'Подбор по пропорциям фото: проём 160 × 118 мм, утопление 4 мм. Основа для дальнейшей ручной настройки.',parameters:reference},
 {id:'compact',name:'2. Меньше лицевой проём',description:'Проём 150 × 110 мм. Корпус и подбородок сохраняют пропорции первого шаблона.',parameters:{...reference,openingWidthMM:150,openingHeightMM:110}},
 {id:'recessed',name:'3. Решётка ближе к корпусу',description:'Проём 160 × 118 мм. Вынос дуг 6 мм, утопление всей решётки 8 мм.',parameters:{...reference,cageOffsetMM:6,cageInsetMM:8}},
 {id:'base',name:'4. Исходные настройки редактора',description:'Вернуть исходные параметры новой модели: подбородок 70 мм, утопление 0 мм.',parameters:{...MASK_DEFAULTS}}
];
export function matchingPreset(parameters){return MASK_PRESETS.find(p=>Object.keys(MASK_DEFAULTS).every(key=>Math.abs(parameters[key]-p.parameters[key])<1e-6));}
