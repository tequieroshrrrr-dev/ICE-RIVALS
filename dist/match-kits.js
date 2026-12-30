// Only one uniform per side, including legacy saves, replays and rematches.
export const RUS_HOME=Object.freeze({body:'#d30e22',pants:'#c70d21',gloves:'#bf1229',ink:'#f4f6fd'});
export const DEFAULT_MATCH_KITS=Object.freeze({RUS:'home',CAN:'away'});
export const MATCH_KIT_STORAGE='ice-rival-match-kits-v1';
export const KIT_PALETTES=Object.freeze({
  RUS:{home:{body:RUS_HOME.body,shoulder:RUS_HOME.body,stripe:RUS_HOME.body,trim:RUS_HOME.body}},
  CAN:{away:{body:'#f4f3ee',shoulder:'#151c25',stripe:'#c3162c',trim:'#151c25'}}
});
export const normalizeMatchKits=()=>({...DEFAULT_MATCH_KITS});
export const selectMatchKit=normalizeMatchKits;
export const readMatchKits=normalizeMatchKits;
export function saveMatchKits(storage){try{storage?.setItem(MATCH_KIT_STORAGE,JSON.stringify(DEFAULT_MATCH_KITS));}catch{}}

// Update existing materials, including baked bench / vault jersey copies.
// Meshes, skeletons, player identities and animation caches are retained.
export function applyMatchKits(renderer,teams,value){
  const kits=normalizeMatchKits(value),updated=new Set(),roots=new Set(),seen=new Set();
  for(const team of ['RUS','CAN'])for(const player of teams[team]?.players||[])player.kit=kits[team];
  for(const rig of renderer.skaterMeshes?.values()||[]){if(rig.player?.team)rig.player.kit=kits[rig.player.team];roots.add(rig.group);}
  if(renderer.atmosphere?.playerBenches?.group)roots.add(renderer.atmosphere.playerBenches.group);
  for(const root of roots)root.traverse(mesh=>{
    for(const material of mesh.material?(Array.isArray(mesh.material)?mesh.material:[mesh.material]):[]){
      if(seen.has(material))continue;seen.add(material);
      const source=material.userData?.matchKitPlayer,tag=material.userData?.russiaKit||material.userData?.canadaKit,team=source?.team;
      if(!tag||!kits[team]||tag.kit===kits[team])continue;
      const player=teams[team].players.find(p=>p.id===source.id)||source;
      renderer._decorateHumanJersey(material,{...player,team,kit:kits[team]});updated.add(root);
    }
  });
  return {kits,updated:[...updated]};
}
