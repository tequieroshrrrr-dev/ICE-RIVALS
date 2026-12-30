import {getGrip} from './handedness.js';
import {cleanSituationalSkills} from './situational-skills.js';
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
export function readSettings(storage,key){try{const value=JSON.parse(storage.getItem(key)||'null');return record(value)?value:null;}catch{return null;}}
export function mergeSettings(defaults,value){const out={...defaults};if(!record(value))return out;for(const [key,v]of Object.entries(value)){if(['__proto__','constructor','prototype'].includes(key))continue;const initial=out[key];if(typeof initial==='number'){if(typeof v==='number'&&Number.isFinite(v))out[key]=v;}else if(typeof initial==='boolean'){if(typeof v==='boolean')out[key]=v;}else if(typeof initial==='string'){if(typeof v==='string'&&v.length<10000&&(!/color$/i.test(key)||/^#[0-9a-f]{6}$/i.test(v)))out[key]=v;}else if(key==='photoURL'&&typeof v==='string'&&v.length<12000000&&/^(data:image\/|\.\/assets\/)/.test(v))out[key]=v;}return out;}
export const FINGER_DIGITS=Object.freeze(['thumb','index','middle','ring','pinky']);
export function cleanHuman(value,player){
  const grip=getGrip(player),goalie=player.goalie||player.position==='G',defaults={heightCM:player.heightCM||188,weightKG:player.weightKG||84,muscle:.5,skinColor:'#bc9075',skinRoughness:.65,gripL:goalie&&grip.catcherHand==='L'?.25:.65,gripR:goalie&&grip.catcherHand==='R'?.25:.65};
  for(const side of['L','R'])for(const digit of FINGER_DIGITS)defaults[digit+side]=-1;
  const p=mergeSettings(defaults,value);
  for(const [key,min,max]of [['heightCM',160,215],['weightKG',60,125],['muscle',0,1],['skinRoughness',.1,1],['gripL',0,1],['gripR',0,1]])p[key]=Math.max(min,Math.min(max,p[key]));
  for(const side of['L','R'])for(const digit of FINGER_DIGITS){const key=digit+side;p[key]=p[key]<0?-1:Math.min(1,p[key]);}
  return p;
}
export function fingerCurl(parameters,side,digit){const value=parameters[digit+side],grip=parameters['grip'+side];return Math.max(0,Math.min(1,Number.isFinite(value)&&value>=0?value:Number.isFinite(grip)?grip:.65));}
// Customization is an offset from the anatomical base, preserving the action's
// additional curl (for example, closing a goalkeeper's catcher around a puck).
export function applyFingerGrip(bones,parameters,baseline={L:.65,R:.65}){
  if(typeof baseline?.apply==='function'){baseline.apply(parameters);return;}
  for(const[name,bone]of bones){const match=/^(thumb|index|middle|ring|pinky)_0([123])_([lr])$/.exec(name);if(!match)continue;const side=match[3].toUpperCase(),base=Number.isFinite(baseline?.[side])?baseline[side]:.65,angle=baseline?.angles?.[side]?.[match[1]]?.[Number(match[2])-1]??1;bone.rotateX((fingerCurl(parameters,side,match[1])-base)*angle);}
}
export function importPlayerSettings(storage,value,playerId,suffix=''){if(!record(value)||![1,2].includes(value.version)||value.player?.id!==playerId)throw Error('Выбери того же игрока, который указан в JSON');for(const key of ['human','face','jersey','stick','parts','skills','situationalSkills'])if(value[key]!=null&&!record(value[key]))throw Error('Неверный раздел '+key);const keys=['hockey-character-v1:','hockey-face-v1:','hockey-jersey-v1:'].map(k=>k+playerId+suffix),backup=Object.fromEntries(keys.map(k=>[k,storage.getItem(k)]));storage.setItem('hockey-import-backup:'+Date.now()+':'+playerId+suffix,JSON.stringify(backup));const clean=JSON.parse(JSON.stringify(value),(key,v)=>['__proto__','prototype','constructor'].includes(key)?undefined:v);const previous=readSettings(storage,keys[0]);const skills=Object.hasOwn(clean,'situationalSkills')?clean.situationalSkills:previous?.situationalSkills;const ratings=Object.hasOwn(clean,'skills')?clean.skills:previous?.skills;storage.setItem(keys[0],JSON.stringify({version:1,human:clean.human||{},stick:clean.stick||{},equipment:clean.equipment||{},parts:clean.parts||{},...(record(ratings)?{skills:ratings}:{}),...(skills?{situationalSkills:cleanSituationalSkills(skills)}:{})}));if(clean.face)storage.setItem(keys[1],JSON.stringify(clean.face));if(clean.jersey)storage.setItem(keys[2],JSON.stringify(clean.jersey));return {playerId,suffix,backup:true};}

export function cleanPartOffset(value){const d={x:0,y:0,z:0,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1},out=mergeSettings(d,value);for(const k of Object.keys(out)){const [lo,hi]=k.startsWith('s')?[.7,1.3]:k.startsWith('r')?[-90,90]:[-100,100];out[k]=Math.max(lo,Math.min(hi,out[k]));}return out;}
