// Selection is a draft until the user starts the match; shared source rosters
// and cached player rigs must not be mutated.
export function initialLineup(teams){
 return Object.fromEntries(['RUS','CAN'].map(id=>{const t=teams[id];return [id,{lines:t.lines.map(x=>[...x]),defensePairs:t.defensePairs.map(x=>[...x]),goalies:[...t.goalies]}];}));
}
export function selectLineupPlayer(draft,teamData,kind,row,slot,id){
 const candidate=teamData.players.find(p=>p.id===id);if(!candidate)return false;
 const type=candidate.position==='G'?'goalies':candidate.position==='D'?'defensePairs':'lines';if(type!==kind)return false;
 if(kind==='goalies'){
  const i=draft.goalies.indexOf(id);if(i<0)return false;[draft.goalies[0],draft.goalies[i]]=[draft.goalies[i],draft.goalies[0]];return true;
 }
 const groups=draft[kind];if(!groups?.[row]||slot<0||slot>=groups[row].length)return false;
 const old=groups[row][slot];for(let i=0;i<groups.length;i++)for(let j=0;j<groups[i].length;j++)if(groups[i][j]===id){groups[i][j]=old;groups[row][slot]=id;return true;}
 groups[row][slot]=id;return true;
}
export function setStartingLine(draft,row){
 if(!Number.isInteger(row)||row<0||row>=draft.lines.length||!draft.defensePairs?.length)return false;
 [draft.lines[0],draft.lines[row]]=[draft.lines[row],draft.lines[0]];
 const pair=row%draft.defensePairs.length;
 [draft.defensePairs[0],draft.defensePairs[pair]]=[draft.defensePairs[pair],draft.defensePairs[0]];
 return true;
}
export function applyMatchLineups(teams,draft){
 const result={};
 for(const id of ['RUS','CAN']){
  const team=teams[id],d=draft[id],players=new Map(team.players.map(p=>[p.id,p]));
  if(!d||!Array.isArray(d.lines)||!d.lines.length||!Array.isArray(d.defensePairs)||!d.defensePairs.length||!d.goalies?.length)throw Error('Неполный состав '+id);
  for(const [groups,size,category]of [[d.lines,3,'forward'],[d.defensePairs,2,'defense']]){
   const seen=new Set();for(const group of groups){if(group.length!==size)throw Error('Неполное звено '+id);for(const pid of group){const p=players.get(pid);if(!p||seen.has(pid)||(category==='defense')!==(p.position==='D')||p.position==='G')throw Error('Некорректный игрок в звене '+id);seen.add(pid);}}
  }
  const g=d.goalies.map(pid=>players.get(pid));if(g.some(p=>!p||p.position!=='G')||new Set(d.goalies).size!==d.goalies.length)throw Error('Некорректный вратарь '+id);
  const first=[...d.lines[0],...d.defensePairs[0],d.goalies[0]],used=new Set(first);if(used.size!==6)throw Error('Игрок повторяется в стартовом составе');
  const ordered=[...first.map(pid=>players.get(pid)),...team.players.filter(p=>!used.has(p.id))].map(p=>({...p}));
  result[id]={...team,players:ordered,lines:d.lines.map(x=>[...x]),defensePairs:d.defensePairs.map(x=>[...x]),goalies:[...d.goalies]};
 }
 return result;
}
