const key='hockey-input-mode-v1';
export const normalizeInputMode=value=>value==='gamepad'||value==='gamepad-buttons'?value:'keyboard';
export function readInputMode(storage){try{return normalizeInputMode(storage?.getItem(key));}catch{return 'keyboard';}}
export function saveInputMode(storage,value){const mode=normalizeInputMode(value);try{storage?.setItem(key,mode);}catch{}return mode;}
// Device selection chooses the controller's shot scheme, not whether a
// connected controller can move the player. Keyboard stays available too.
export function canReadGamepad({engine,panel,orientationBlocked,hidden}){return !!engine&&!panel&&!orientationBlocked&&!engine.state.paused&&!hidden;}
