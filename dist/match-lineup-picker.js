import {initialLineup,selectLineupPlayer,setStartingLine,applyMatchLineups} from './match-lineup.js';
import {STICK_EVIDENCE} from './stick-evidence.js';

import {attachPhoto74,playerPhoto74} from './portraits74.js';
export const lineupPortrait=playerPhoto74;
export function createMatchLineupPicker(root,{teams,onStart,onBack}){
 let draft=initialLineup(teams),team='RUS',line=0,selected={kind:'lines',row:0,slot:0};
 const element=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
 const button=(label,cls,cb)=>{const b=element('button',cls,label);b.type='button';b.onclick=cb;return b;};
 function render(){
  root.replaceChildren();const head=element('header','lineup-header');head.append(element('div','lineup-eyebrow','ICE RIVAL / ПЕРЕД МАТЧЕМ'),element('h2','','Выбор состава'));
  const teamBar=element('div','lineup-team-tabs');for(const id of ['RUS','CAN'])teamBar.append(button(teams[id].name,id===team?'active':'',()=>{team=id;selected={kind:'lines',row:line,slot:0};render();}));head.append(teamBar);root.append(head);
  const layout=element('div','lineup-layout'),list=element('section','lineup-list'),field=element('section','lineup-field'),lines=element('section','lineup-lines'),teamData=teams[team],d=draft[team],byId=new Map(teamData.players.map(p=>[p.id,p]));
  const title=selected.kind==='goalies'?'Выберите вратаря':selected.kind==='defensePairs'?'Выберите защитника':'Выберите нападающего';list.append(element('h3','',title));
  const filter=p=>selected.kind==='goalies'?p.position==='G':selected.kind==='defensePairs'?p.position==='D':p.position!=='D'&&p.position!=='G';
  const listScroll=element('div','lineup-list-scroll');for(const p of teamData.players.filter(filter)){
   const card=button('', 'lineup-player',()=>{selectLineupPlayer(d,teamData,selected.kind,selected.row,selected.slot,p.id);render();});
   const img=element('img','');attachPhoto74(img,p);img.loading='lazy';const text=element('span','lineup-player-text');text.append(element('strong','',p.name),element('small','',`№ ${p.number} · ${p.position}`));card.append(img,text);listScroll.append(card);
  }list.append(listScroll);
  const selector=element('div','lineup-line-selector');selector.append(button('‹','',()=>{line=(line+d.lines.length-1)%d.lines.length;selected={kind:'lines',row:line,slot:0};render();}),element('strong','',`ПЯТЁРКА ${line+1}`),button('›','',()=>{line=(line+1)%d.lines.length;selected={kind:'lines',row:line,slot:0};render();}));field.append(selector);if(line!==0)field.append(button('Сделать стартовой','lineup-set-start',()=>{setStartingLine(d,line);line=0;selected={kind:'lines',row:0,slot:0};render();}));
  const rink=element('div','lineup-rink'),pair=line%d.defensePairs.length;
  const slots=[...d.lines[line].map((id,i)=>({id,kind:'lines',row:line,slot:i,label:['ЛН','Ц','ПН'][i]})),...d.defensePairs[pair].map((id,i)=>({id,kind:'defensePairs',row:pair,slot:i,label:'З'})),{id:d.goalies[0],kind:'goalies',row:0,slot:0,label:'В'}];
  slots.forEach((s,i)=>{const p=byId.get(s.id),b=button('','lineup-slot slot-'+i+(selected.kind===s.kind&&selected.row===s.row&&selected.slot===s.slot?' selected':''),()=>{selected=s;render();});const img=element('img','');attachPhoto74(img,p);img.loading='lazy';b.append(img,element('strong','',p?.lastName||'—'),element('small','',s.label));rink.append(b);});field.append(rink);
  lines.append(element('h3','','Текущие звенья'));d.lines.forEach((unit,i)=>{const pairId=i%d.defensePairs.length,names=unit.concat(d.defensePairs[pairId]).map(id=>byId.get(id)?.lastName||'—');const b=button('','lineup-line'+(i===line?' active':''),()=>{line=i;selected={kind:'lines',row:i,slot:0};render();});b.append(element('strong','',`Пятёрка ${i+1}`),element('span','',names.slice(0,3).join(' · ')),element('span','',names.slice(3).join(' · ')));lines.append(b);});
  const chosen=byId.get(selected.kind==='goalies'?d.goalies[0]:d[selected.kind]?.[selected.row]?.[selected.slot]);if(chosen){const profile=element('div','lineup-profile');profile.append(element('strong','',chosen.name),element('small','',`${chosen.position} · № ${chosen.number}${chosen.heightCM?` · ${chosen.heightCM} см`:''}${chosen.weightKG?` · ${chosen.weightKG} кг`:''}`),element('small','',chosen.club?`Клуб в сохранённой базе: ${chosen.club}`:'Игрок состава турнира'));if(chosen.shootsCatches)profile.append(element('small','',`Хват: ${chosen.shootsCatches==='L'?'левый':'правый'}`));const fact=STICK_EVIDENCE[chosen.id];profile.append(element('small','',fact?`Крюк: ${fact.bladePattern||'см. источник'} · исторические данные`:'Крюк: данных нет'));if(fact?.source){const a=element('a','','Источник данных о клюшке ↗');a.href=fact.source;a.target='_blank';a.rel='noopener noreferrer';profile.append(a);}if(chosen.profile){const a=element('a','','Профиль игрока ↗');a.href=chosen.profile;a.target='_blank';a.rel='noopener noreferrer';profile.append(a);}lines.append(profile);}
  layout.append(list,field,lines);root.append(layout);const footer=element('footer','lineup-footer');footer.append(button('Назад','secondary',onBack),button('Начать матч','primary',()=>{try{onStart(applyMatchLineups(teams,draft));}catch(e){status.textContent=e.message;}}));const status=element('p','lineup-status','Выберите позицию на площадке, затем игрока слева.');footer.prepend(status);root.append(footer);
 }
 return {open(currentTeam){draft=initialLineup(teams);team=currentTeam||'RUS';line=0;selected={kind:'lines',row:0,slot:0};render();},render};
}
