// The public build reuses the match renderer/physics with a shootout-only entry.
export const PUBLIC_SHOOTOUT=typeof document!=='undefined'&&document.body?.dataset.edition==='public-shootout';
export function shootoutPreparationTeams(teams,playerTeam,selection){
  const opponent=playerTeam==='RUS'?'CAN':'RUS';
  const pick=(team,id,goalie)=>teams[team].players.find(p=>p.id===id&&(p.position==='G')===goalie)||teams[team].players.find(p=>(p.position==='G')===goalie);
  const shooter=pick(playerTeam,selection.shooterId,false),keeper=pick(opponent,selection.goalieId,true);
  if(!shooter||!keeper)throw Error('Не удалось выбрать нападающего и вратаря');
  return {[playerTeam]:{...teams[playerTeam],players:[shooter]},[opponent]:{...teams[opponent],players:[keeper]}};
}
