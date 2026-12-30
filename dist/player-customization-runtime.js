import {applyRosterFace} from './roster-face-runtime.js';

// Match rosters are authoritative. Legacy editor saves must never reattach
// a second jersey, replace the team mask or move individual bones.
export async function loadSavedPlayerCustomization(rig,player){
 return applyRosterFace(rig,player);
}
