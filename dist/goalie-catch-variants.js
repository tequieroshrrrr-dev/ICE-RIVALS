import {getGrip} from './handedness.js';

// Procedural preview targets in goalie-local metres. These are not MoCap and
// are opt-in in Motion Lab; they do not change the match controller.
export const GOALIE_CATCH_VARIANTS=Object.freeze([
 {id:'catch-high-outside',name:'Высоко · в сторону',height:1.42,side:.64,forward:.43,drop:0},
 {id:'catch-high-close',name:'Высоко · рядом с лицом',height:1.35,side:.36,forward:.36,drop:0},
 {id:'catch-shoulder-wide',name:'На уровне плеча · в сторону',height:1.20,side:.63,forward:.40,drop:0},
 {id:'catch-shoulder-front',name:'На уровне плеча · вперёд',height:1.18,side:.45,forward:.52,drop:0},
 {id:'catch-mid-outside',name:'На уровне груди · в сторону',height:1.00,side:.64,forward:.38,drop:0},
 {id:'catch-mid-close',name:'На уровне груди · рядом',height:1.00,side:.37,forward:.45,drop:0},
 {id:'catch-waist-wide',name:'На уровне пояса · в сторону',height:.78,side:.64,forward:.40,drop:.08},
 {id:'catch-waist-front',name:'На уровне пояса · вперёд',height:.76,side:.40,forward:.52,drop:.08},
 {id:'catch-low-wide',name:'Низко · в сторону',height:.50,side:.62,forward:.42,drop:.65},
 {id:'catch-low-close',name:'Низко · рядом со щитком',height:.48,side:.38,forward:.38,drop:.78},
].map(Object.freeze));
export function goalieCatchVariant(id){return GOALIE_CATCH_VARIANTS.find(v=>v.id===id)||null;}
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function goalieCatchClipSampler(id){
 const v=goalieCatchVariant(id);if(!v)throw Error('Unknown catcher clip: '+id);
 return (time,base={})=>{
  const t=Math.max(0,Math.min(2,Number(time)||0)),active=t>=.35&&t<1.45,caught=t>=.82&&t<1.45;
  const sign=getGrip({...base,goalie:true}).catcherHand==='R'?-1:1;
  const drop=v.drop*smooth((t-.35)/.32)*(1-smooth((t-1.45)/.4));
  const puck={x:v.forward,z:-v.side*sign,y:v.height,held:caught};
  return {...base,goalie:true,x:0,z:0,vx:0,vz:0,heading:0,action:active?'save':'idle',actionTimer:active?1.45-t:0,
   saveType:'glove',saveSide:sign,saveHeight:v.height,saveTarget:{...puck},lookTarget:{...puck},goalieReady:.5,goalieSaveDrop:drop,
   goalieCatchVariant:id,saveCaught:caught,freezeRemaining:caught?1:0,heldPuckHeight:v.height,
   sequencePhase:t<.35?'Стойка':t<.82?'Вынос ловушки':t<1.45?'Ловля шайбы':'Возврат',puck};
 };
}
