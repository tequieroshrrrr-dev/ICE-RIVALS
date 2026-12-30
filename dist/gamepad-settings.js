import {normalizeGamepadBindings} from './gamepad-bindings.js';
export const GAMEPAD_SETTINGS_KEY='hockey-gamepad-settings-v1';
export const DEFAULT_GAMEPAD_SETTINGS=Object.freeze({leftDeadZone:.18,rightDeadZone:.18,leftSensitivity:1,rightSensitivity:1,leftCurve:1,rightCurve:1,invertLeftX:false,invertLeftY:false,invertRightX:false,invertRightY:false,triggerThreshold:.5,bindingsRevision:3,bindings:Object.freeze({attack:Object.freeze({}),defense:Object.freeze({})})});
const bounded=(v,d,min,max)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):d;
export function normalizeGamepadSettings(raw={}){
 if(!raw||typeof raw!=='object')raw={};
 const d=DEFAULT_GAMEPAD_SETTINGS;
 return {leftDeadZone:bounded(raw.leftDeadZone,d.leftDeadZone,0,.4),rightDeadZone:bounded(raw.rightDeadZone,d.rightDeadZone,0,.4),leftSensitivity:bounded(raw.leftSensitivity,d.leftSensitivity,.5,2),rightSensitivity:bounded(raw.rightSensitivity,d.rightSensitivity,.5,2),leftCurve:bounded(raw.leftCurve,d.leftCurve,.5,2),rightCurve:bounded(raw.rightCurve,d.rightCurve,.5,2),invertLeftX:raw.invertLeftX===true,invertLeftY:raw.invertLeftY===true,invertRightX:raw.invertRightX===true,invertRightY:raw.invertRightY===true,triggerThreshold:bounded(raw.triggerThreshold,d.triggerThreshold,.1,.9),bindingsRevision:3,bindings:normalizeGamepadBindings(raw.bindings)};
}
export function readGamepadSettings(storage){try{
 const raw=JSON.parse(storage?.getItem(GAMEPAD_SETTINGS_KEY)||'{}');
 if(raw.bindingsRevision!==3){
   const bindings=normalizeGamepadBindings(raw.bindings);
   for(const map of Object.values(bindings))for(let i=0;i<=4;i++)delete map[i];
   return saveGamepadSettings(storage,{...raw,bindings});
 }
 return normalizeGamepadSettings(raw);}catch{return normalizeGamepadSettings();}}
export function saveGamepadSettings(storage,settings){const value=normalizeGamepadSettings(settings);try{storage?.setItem(GAMEPAD_SETTINGS_KEY,JSON.stringify(value));}catch{}return value;}
