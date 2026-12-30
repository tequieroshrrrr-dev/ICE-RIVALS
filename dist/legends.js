// Portraits from the game's 2016 roster. Award records: https://records.nhl.com/awards/trophies
export const legends={
 RUS:[
 [8471214,'Александр','Овечкин','Нападающий','2018','С капитанской нашивкой Овечкин привёл «Вашингтон» к первому Кубку Стэнли в истории клуба. Его признали самым ценным игроком плей-офф.'],
 [8471215,'Евгений','Малкин','Центрфорвард','2009','В чемпионском плей-офф «Питтсбурга» Малкин набрал 36 очков и первым из российских хоккеистов получил «Конн Смайт Трофи».'],
 [8467514,'Павел','Дацюк','Центрфорвард','2008–2010','Три сезона подряд Дацюка признавали лучшим нападающим оборонительного плана в НХЛ. Его фирменный приём — незаметно снять шайбу с крюка соперника.'],
 [8476883,'Андрей','Василевский','Вратарь','2021','В решающем матче финала «Тампа» забила один гол. Василевский не пропустил ни одного и получил приз самому ценному игроку плей-офф.'],
 [8475683,'Сергей','Бобровский','Вратарь','2013 · 2017','В «Коламбусе» Бобровский стал первым российским вратарём, выигравшим «Везина Трофи». Через четыре года он получил этот приз снова.'],
 [8476453,'Никита','Кучеров','Нападающий','2019','В 82 матчах за «Тампу» Кучеров забросил 41 шайбу и отдал 87 передач. По итогам сезона он получил «Харт Трофи».']
 ],
 CAN:[
 [8471675,'Сидни','Кросби','Центрфорвард','2010','В овертайме олимпийского финала в Ванкувере Кросби принял пас Джерома Игинлы и забил золотой гол в ворота США.'],
 [8470638,'Патрис','Бержерон','Центрфорвард','2023','Бержерон в шестой раз получил «Селки Трофи» за игру в обороне. До него ни один нападающий НХЛ не выигрывал этот приз столько раз.'],
 [8471679,'Кэри','Прайс','Вратарь','2015','За один сезон в «Монреале» Прайс завоевал два главных личных приза — лучшему вратарю и самому ценному игроку НХЛ.'],
 [8473604,'Джонатан','Тэйвз','Центрфорвард','2010','Зимой Тэйвз выиграл олимпийское золото в Ванкувере. Летом капитан «Чикаго» поднял Кубок Стэнли и получил приз лучшему игроку плей-офф.'],
 [8474563,'Дрю','Даути','Защитник','2016','К двум Кубкам Стэнли и двум олимпийским золотым медалям Даути добавил «Норрис Трофи» — награду лучшему защитнику НХЛ.'],
 [8466138,'Джо','Торнтон','Центрфорвард','2006','Сезон Торнтон начал в «Бостоне», а закончил в «Сан-Хосе». За два клуба он набрал 125 очков и стал самым ценным игроком лиги.']
 ]
};
const fallback=new Map();
export function pick(team,storage,random=Math.random){
 const key='ice-rival.legends.1.'+team,list=legends[team],ids=list.map(p=>p[0]);
 let state=fallback.get(key);
 try{state=JSON.parse(storage?.getItem(key)||'null')||state;}catch{}
 let bag=Array.isArray(state?.bag)?[...new Set(state.bag.filter(id=>ids.includes(id)))]:[];
 if(!bag.length){
  bag=ids.slice();
  for(let i=bag.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];}
  if(bag[0]===state?.last)bag.push(bag.shift());
 }
 const last=bag.shift(),next={bag,last};
 fallback.set(key,next);try{storage?.setItem(key,JSON.stringify(next));}catch{}
 return list.find(p=>p[0]===last);
}
export async function showLegends({prepare,doc=document,ms=8000}){
 let store;try{store=doc.defaultView.localStorage;}catch{}
 const root=doc.createElement('dialog');
 root.className='ir-intro';root.setAttribute('aria-label','Легенды хоккея');
 root.innerHTML='<header><b>ICE RIVAL</b><span>ЛЕГЕНДЫ ХОККЕЯ</span></header><main aria-live="polite"></main><footer><span></span><i></i><button type="button">Пропустить</button></footer>';
 const main=root.querySelector('main'),skip=root.querySelector('button');
 let stop=false,finish=()=>{};
 function close(){stop=true;finish();}
 skip.onclick=close;
 function key(e){if(['Escape','Space','Enter'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)close();}}
 root.oncancel=e=>{e.preventDefault();close();};
 doc.body.append(root);
 try{
  if(root.showModal)root.showModal();else root.setAttribute('open','');
  doc.addEventListener('keydown',key,true);skip.focus({preventScroll:true});
  const ready=Promise.resolve().then(prepare).then(value=>({value}),error=>({error}));
  for(const team of ['RUS','CAN']){
   if(stop)break;
   const [id,first,last,pos,year,copy]=pick(team,store),rus=team==='RUS';
   root.dataset.team=team;root.style.setProperty('--time',ms+'ms');
   main.innerHTML='<div class="ir-portrait"><img alt=""></div><article><div><i></i> '+(rus?'РОССИЯ':'КАНАДА')+' <small> / '+pos+'</small></div><h2>'+first+'<strong>'+last+'</strong></h2><b>'+year+'</b><p>'+copy+'</p></article>';
   const img=main.querySelector('img');img.alt=first+' '+last;img.src='./assets/'+id+'.png';
   root.querySelector('footer span').textContent=rus?'01 / 02':'02 / 02';
   root.querySelector('footer i').replaceChildren(doc.createElement('b'));
   await new Promise(resolve=>{const timer=setTimeout(resolve,ms);finish=()=>{clearTimeout(timer);resolve();};});
  }
  const result=await ready;if('error'in result)throw result.error;return result.value;
 }finally{doc.removeEventListener('keydown',key,true);root.remove();}
}
