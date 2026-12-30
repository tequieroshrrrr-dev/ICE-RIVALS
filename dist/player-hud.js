// The card must follow the actual active player, never a placeholder roster.
export function activeHudPlayer(state){
 if(!state?.players)return null;
 const controlled=state.players.find(p=>p.id===state.controlledId);
 if(controlled)return controlled;
 return state.shootout?state.players.find(p=>p.id===state.shootout.shooterId)||null:null;
}
export function playerHudName(player){
 const parts=String(player?.name||'').trim().split(/\s+/).filter(Boolean);
 return (parts.length>1?parts.slice(1).join(' '):parts[0]||player?.lastName||'').toUpperCase();
}
