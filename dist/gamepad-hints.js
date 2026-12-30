import {getGamepadBindings} from './gamepad-bindings.js';
const names=['A / ✕','B / ○','X / □','Y / △','LB / L1','RB / R1','LT / L2','RT / R2','View / Create','Menu / Options','L3','R3','↑','↓','←','→'];
export function gamepadHint(settings,context,shotMode){
 const bindings=getGamepadBindings(settings,context,shotMode),items=[context==='defense'?'ЗАЩИТА':'АТАКА','ЛЕВЫЙ СТИК · движение'];
 if(context==='attack'&&shotMode==='stick')items.push('ПРАВЫЙ ↑ · бросок');
 const actions=context==='defense'?[['check','отбор'],['bodyCheck','силовой'],['switch','смена']]:[['shoot','бросок'],['pass','пас'],['oneHandDeke','финт одной рукой']];
 for(const [action,label]of actions){const button=Object.keys(bindings).find(key=>bindings[key]===action);if(button!==undefined)items.push(`${names[button]} · ${label}`);}
 return items.join('   ');
}
