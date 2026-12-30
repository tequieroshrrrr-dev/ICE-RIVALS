// Pointer capture lets movement and a shot be held with different fingers.
export function installMobileControls({move,shoot,release,cancel,sprint,action,orientation,unlock}){
  const body=document.body,joystick=document.getElementById('joystick'),knob=joystick.querySelector('i');
  const pointers=new Map();let stickPointer=null;
  const isMobile=()=>matchMedia('(pointer: coarse)').matches||(navigator.maxTouchPoints>0&&innerWidth<=1366);
  function clear(){pointers.clear();stickPointer=null;move(0,0);shoot(false);sprint(false);cancel();knob.style.transform='';document.querySelectorAll('[data-action]').forEach(b=>b.classList.remove('pressed'));}
  function layout(){const mobile=isMobile(),blocked=mobile&&innerHeight>innerWidth;body.classList.toggle('mobile-input',mobile);body.classList.toggle('portrait-blocked',blocked);document.getElementById('orientationGuard').hidden=!blocked;if(blocked)clear();orientation(blocked);}
  function drag(e){const r=joystick.getBoundingClientRect(),radius=r.width*.31,dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2,scale=Math.min(1,radius/Math.max(1,Math.hypot(dx,dy)));move(dx*scale/radius,dy*scale/radius);knob.style.transform=`translate(${dx*scale}px,${dy*scale}px)`;}
  joystick.addEventListener('pointerdown',e=>{if(stickPointer!==null||body.classList.contains('portrait-blocked'))return;e.preventDefault();unlock();stickPointer=e.pointerId;joystick.setPointerCapture(e.pointerId);drag(e);});
  joystick.addEventListener('pointermove',e=>{if(e.pointerId===stickPointer)drag(e);});
  const endStick=e=>{if(e.pointerId!==stickPointer)return;stickPointer=null;move(0,0);knob.style.transform='';};
  for(const event of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(event,endStick);
  for(const button of document.querySelectorAll('[data-action]')){
    button.addEventListener('pointerdown',e=>{if(body.classList.contains('portrait-blocked')||[...pointers.values()].some(v=>v.button===button))return;e.preventDefault();unlock();const name=button.dataset.action;pointers.set(e.pointerId,{name,button});button.setPointerCapture(e.pointerId);button.classList.add('pressed');if(name==='shoot')shoot(true);else if(name==='sprint')sprint(true);else action(name);});
    const end=(e,committed)=>{const held=pointers.get(e.pointerId);if(!held)return;pointers.delete(e.pointerId);held.button.classList.remove('pressed');if(held.name==='shoot'){shoot(false);if(committed)release();else cancel();}else if(held.name==='sprint')sprint(false);};
    button.addEventListener('pointerup',e=>end(e,true));
    for(const event of ['pointercancel','lostpointercapture'])button.addEventListener(event,e=>end(e,false));
  }
  addEventListener('blur',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
  addEventListener('resize',layout);screen.orientation?.addEventListener?.('change',layout);
  layout();return {clear,layout};
}
