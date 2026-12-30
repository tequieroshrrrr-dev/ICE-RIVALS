const action=(id,label,description)=>Object.freeze({id,label,description});
export const GAMEPAD_ACTIONS=Object.freeze([
 action('none','Не назначено','Кнопка не выполняет игровое действие.'),
 action('shoot','Бросок','Удерживайте кнопку для подготовки броска; отпустите, чтобы бросить.'),
 action('pass','Пас','Передать шайбу партнёру. Направление выбирается левым стиком.'),
 action('oneHandDeke','Финт одной рукой','Провести шайбу одной рукой; доступно игроку с шайбой.'),
 action('check','Отбор клюшкой','Попытка выбить шайбу клюшкой.'),
 action('bodyCheck','Силовой приём','Выполнить силовой приём против соперника.'),
 action('switch','Сменить игрока','Переключить управление на другого игрока своей команды.'),
 action('sprint','Ускорение','Удерживайте кнопку для ускорения при катании.'),
 action('pause','Пауза','Открыть или закрыть паузу. MENU / OPTIONS всегда сохраняет эту функцию.'),
 action('camera','Сменить камеру','Переключить игровой ракурс.'),
 action('retry','Начать попытку заново','Повторить попытку в буллитах или бросках по мишеням.'),
 action('slow','Замедление','Переключить скорость в буллитах или бросках по мишеням.'),
 action('targetUp','Прицел вверх','Поднять прицел в режиме мишеней.'),
 action('targetDown','Прицел вниз','Опустить прицел в режиме мишеней.'),
 action('targetLeft','Прицел влево','Сдвинуть прицел влево в режиме мишеней.'),
 action('targetRight','Прицел вправо','Сдвинуть прицел вправо в режиме мишеней.'),
]);
const validActions=new Set(GAMEPAD_ACTIONS.map(a=>a.id));
export function normalizeGamepadBindings(raw){
 const result={attack:{},defense:{}};
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return result;
 for(const context of ['attack','defense']){
  const map=raw[context];if(!map||typeof map!=='object'||Array.isArray(map))continue;
  for(let i=0;i<16;i++)if(i!==9&&Object.hasOwn(map,String(i))&&validActions.has(map[i])&&!((i===10||i===11)&&map[i]==='camera'))result[context][i]=map[i];
 }
 return result;
}
export function getGamepadBindings(settings,context='attack',shotMode='stick',shootout=false){
 const mode=shotMode==='buttons'?'buttons':'stick',ctx=context==='defense'?'defense':'attack';
 const map={0:'pass',1:'check',2:mode==='buttons'?'shoot':'slow',3:'retry',4:'switch',5:'sprint',6:mode==='buttons'?'slow':'none',7:'shoot',8:'oneHandDeke',9:'pause',10:'sprint',11:'none',12:'targetUp',13:'targetDown',14:'targetLeft',15:'targetRight'};
 if(ctx==='defense')Object.assign(map,{0:'check',1:'bodyCheck',2:'switch',7:'bodyCheck',8:'none'});
 if(!shootout)Object.assign(map,{0:'switch',1:'shoot',2:'check',3:'bodyCheck',4:'pass'});
 const overrides=normalizeGamepadBindings(settings?.bindings)[ctx];
 return {...map,...overrides,9:'pause'};
}
/** Team possession chooses the layout; a pass or loose puck keeps its last layout. */
export function gamepadContext(state,previous='attack'){
 const fallback=previous==='defense'?'defense':'attack';
 if(!state)return fallback;if(state.shootout)return 'attack';
 const owner=state.players?.find(p=>p.id===state.puck?.owner);
 if(!owner)return fallback;
 const team=state.players?.find(p=>p.id===state.controlledId)?.team||state.playerTeam;
 return team&&owner.team!==team?'defense':'attack';
}
