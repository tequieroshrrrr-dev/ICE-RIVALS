import {normalizeGamepadSettings} from './gamepad-settings.js';
import {getGamepadBindings} from './gamepad-bindings.js';
const clamp=v=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0;
const button=(pad,index,threshold=.5)=>index===6||index===7?(Number.isFinite(pad.buttons?.[index]?.value)?pad.buttons[index].value>threshold:!!pad.buttons?.[index]?.pressed):!!pad.buttons?.[index]?.pressed||(pad.buttons?.[index]?.value||0)>.5;
export function stickWithDeadZone(x,z,zone=.18,sensitivity=1,curve=1){
  x=clamp(x);z=clamp(z);const length=Math.hypot(x,z);
  zone=Number.isFinite(zone)?Math.max(0,Math.min(.95,zone)):.18;
  sensitivity=Number.isFinite(sensitivity)?Math.max(.5,Math.min(2,sensitivity)):1;
  curve=Number.isFinite(curve)?Math.max(.5,Math.min(2,curve)):1;
  if(length<=zone)return [0,0];
  const scale=Math.pow(Math.min(1,(length-zone)/(1-zone)),curve/sensitivity)/length;return [x*scale,z*scale];
}

/** Standard Web Gamepad mapping: Xbox, DualShock/DualSense and compatible pads. */
export class GamepadControls{
  constructor(settings){this.settings=normalizeGamepadSettings(settings);this.reset();}
  setSettings(settings){const cancel=this.held||this.pendingCancel;this.settings=normalizeGamepadSettings(settings);this.reset();this.pendingCancel=cancel;return this.settings;}
  reset(){this.identity=null;this.previous=[];this.previousActions={};this.previousPause=false;this.blocked=new Set();this.armed=false;this.back=false;this.forward=false;this.held=false;this.shotMode=null;this.context=null;this.enabled=null;this.pendingCancel=false;this.legacyBAction=null;}
  read(pads,{enabled=true,shootout=false,shotMode='stick',context='attack'}={}){
    const connected=Array.from(pads||[]).filter(p=>p?.connected),pad=connected.find(p=>p.mapping==='standard');
    const ctx=context==='defense'?'defense':'attack',mode=shotMode==='buttons'?'buttons':'stick';
    const result={connected:!!connected.length,supported:!!pad,name:(pad||connected[0])?.id||'',context:ctx,moveX:0,moveZ:0,aimZ:0,sprint:false,shootHeld:false,shootReleased:false,cancelShot:!!this.pendingCancel,pausePressed:false,passPressed:false,dekePressed:false,checkPressed:false,bodyCheckPressed:false,switchPressed:false,retryPressed:false,slowPressed:false,cameraPressed:false,targetUpPressed:false,targetDownPressed:false,targetLeftPressed:false,targetRightPressed:false};
    this.pendingCancel=false;
    if(!pad){result.cancelShot||=this.held;this.reset();return result;}
    const settings=this.settings,identity=`${pad.index}:${pad.id}`,buttons=Array.from(pad.buttons||[],(_,i)=>button(pad,i,settings.triggerThreshold)),mapping=getGamepadBindings(settings,ctx,mode,shootout);
    const pauseDown=buttons.some((down,i)=>down&&mapping[i]==='pause');
    const boundary=identity!==this.identity||this.shotMode!==mode||this.context!==ctx||this.enabled===false&&enabled;
    if(boundary){
      result.cancelShot||=this.held;this.armed=false;this.back=false;this.forward=false;this.held=false;
      this.previous=buttons;this.previousActions={};this.previousPause=pauseDown;this.legacyBAction=null;
      this.blocked=new Set(buttons.flatMap((down,i)=>down?[i]:[]));
    }
    this.identity=identity;this.shotMode=mode;this.context=ctx;this.enabled=enabled;
    const previous=this.previous,pressed=i=>buttons[i]&&!previous[i];this.previous=buttons;
    // The pause key remains available inside menus. Other held inputs must be
    // released individually before they can acquire a new binding or context.
    result.pausePressed=pauseDown&&!this.previousPause;this.previousPause=pauseDown;
    for(const i of this.blocked)if(!buttons[i])this.blocked.delete(i);
    if(!enabled||result.pausePressed){
      result.cancelShot||=this.held;this.armed=false;this.back=false;this.forward=false;this.held=false;this.previousActions={};this.legacyBAction=null;
      for(let i=0;i<buttons.length;i++)if(buttons[i])this.blocked.add(i);
      return result;
    }
    const rawY=clamp(pad.axes?.[3])*(settings.invertRightY?-1:1),ry=Math.sign(rawY)*Math.pow(Math.abs(rawY),settings.rightCurve/settings.rightSensitivity),rx=clamp(pad.axes?.[2])*(settings.invertRightX?-1:1);
    [result.moveX,result.moveZ]=stickWithDeadZone(clamp(pad.axes?.[0])*(settings.invertLeftX?-1:1),clamp(pad.axes?.[1])*(settings.invertLeftY?-1:1),settings.leftDeadZone,settings.leftSensitivity,settings.leftCurve);
    result.aimZ=stickWithDeadZone(rx,0,settings.rightDeadZone,settings.rightSensitivity,settings.rightCurve)[0];
    const legacyB=shootout&&ctx==='attack'&&!Object.hasOwn(settings.bindings.attack,'1')&&!Object.hasOwn(settings.bindings.attack,'5');
    if(!buttons[1])this.legacyBAction=null;
    if(legacyB&&pressed(1)&&!this.blocked.has(1))this.legacyBAction=buttons[5]&&!this.blocked.has(5)?'bodyCheck':'check';
    const active={};
    for(let i=0;i<buttons.length;i++)if(buttons[i]&&!this.blocked.has(i)){
      const action=legacyB&&i===1?(this.legacyBAction||'check'):mapping[i];
      if(action&&action!=='none')active[action]=true;
    }
    const previousActions=this.previousActions,edge=action=>!!active[action]&&!previousActions[action];this.previousActions=active;
    result.sprint=!!active.sprint;
    result.checkHeld=ctx==='defense'&&!!active.check;
    for(const [action,key]of [['pass','passPressed'],['oneHandDeke','dekePressed'],['check','checkPressed'],['bodyCheck','bodyCheckPressed'],['switch','switchPressed'],['camera','cameraPressed'],['targetUp','targetUpPressed'],['targetDown','targetDownPressed'],['targetLeft','targetLeftPressed'],['targetRight','targetRightPressed']])result[key]=edge(action);
    result.retryPressed=shootout&&edge('retry');result.slowPressed=shootout&&edge('slow');
    const trigger=!!active.shoot,stickShooting=mode==='stick'&&ctx==='attack';
    // After connection, a menu or a pause, require a neutral shot control. A
    // controller held during loading must not fire on the first playable frame.
    const neutral=Math.max(.22,settings.rightDeadZone+.04);
    if(!this.armed){if((!stickShooting||Math.abs(ry)<neutral)&&!trigger)this.armed=true;return result;}
    let commit=false,cancel=false;
    if(stickShooting){
      if(ry>.6&&!this.forward)this.back=true;
      if(ry<-.6&&!this.forward){commit=true;this.back=false;this.forward=true;}
      else if(Math.abs(ry)<neutral){if(this.back){this.back=false;cancel=true;}this.forward=false;}
    }
    const held=trigger||this.back;
    // RT release and a forward stick flick share the engine's existing contact
    // timing. Returning a windup to neutral cancels it instead of firing.
    if(this.held&&!held&&!cancel)commit=true;
    result.shootHeld=held;result.shootReleased=commit&&!held;
    result.cancelShot||=cancel&&!held;this.held=held;
    return result;
  }
}
