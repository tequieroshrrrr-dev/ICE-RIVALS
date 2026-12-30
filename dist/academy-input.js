// Adapt the existing gamepad result and held keyboard keys to the same engine
// input consumed by the academy session. No root or puck movement lives here.
export function mergeAcademyInput({gamepad={},keys=new Set(),edges={},gate}={}){
 const down=(...codes)=>codes.some(code=>keys.has(code));
 const value={...gamepad,
  moveX:down('KeyD','ArrowRight')?1:down('KeyA','ArrowLeft')?-1:gamepad.moveX||0,
  moveZ:down('KeyS','ArrowDown')?1:down('KeyW','ArrowUp')?-1:gamepad.moveZ||0,
  sprint:down('ShiftLeft','ShiftRight')||gamepad.sprint,
  shootHeld:down('Space')||gamepad.shootHeld,
  stickLeft:down('KeyQ'),stickRight:down('KeyE')};
 // In a handling lesson, horizontal right-stick movement is a real stick
 // transfer. Other lessons keep their prepared forehand/backhand side while
 // that stick remains the existing shot aim control.
 if(gate?.kind==='handling'&&gamepad.supported)value.stickX=gamepad.aimZ||0;
 for(const [key,edge]of Object.entries(edges)){value[key]=edge||value[key];delete edges[key];}
 return value;
}
