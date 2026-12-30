// Historical photographs are local assets. Each caption identifies what is
// actually shown; the pictures are not illustrations of every listed event.
export const MATCH_HISTORY=[
 {id:'canada',title:'КАНАДА',subtitle:'ИСТОРИЯ КАНАДСКОГО ХОККЕЯ',image:'./assets/history/canada-1920.jpg',caption:'Winnipeg Falcons на Олимпийских играх в Антверпене, 1920 · автор неизвестен',photoSource:'https://commons.wikimedia.org/wiki/File:Winnipeg_Falcons_team_photo_at_the_1920_Summer_Olympics.jpg',stats:[['28','золотых медалей ЧМ'],['9','золотых медалей Олимпиад']],statsNote:'Мужские сборные · по итогам 2026 года',events:[['1920','Первое олимпийское золото'],['1972','Победа в Суперсерии'],['2002','Олимпийское золото спустя 50 лет']]},
 {id:'ussr',title:'СССР / РОССИЯ',subtitle:'ИСТОРИЯ ОТЕЧЕСТВЕННОГО ХОККЕЯ',image:'./assets/history/ussr-1972.jpg',caption:'Игорь Ромишевский в матче с Финляндией, Хельсинки, 1972 · Hannu Lindroos / Helsingin Sanomat',photoSource:'https://commons.wikimedia.org/wiki/File:Igor-Romishevsky-1972.jpg',stats:[['27','золотых медалей ЧМ · СССР и Россия'],['7','золотых медалей Олимпиад · СССР']],statsNote:'ЧМ: СССР — 22, Россия — 5. Олимпийское золото 1992 и 2018 — отдельные команды.',events:[['1956','Первое олимпийское золото СССР'],['1972','Суперсерия СССР — Канада'],['1993','Первое золото России на чемпионате мира']]},
];

// Images from the actual Russia–Canada Olympic game, 24 February 2010.
// Wikimedia Commons file pages contain the original author and license.
const rivalryPhotos=[
 ['4387278524','Игроки сборных России и Канады на льду'],
 ['4389127130','Сборная России празднует гол Дмитрия Калинина'],
 ['4388645189','Сборная России празднует гол Максима Афиногенова'],
 ['4388709363','Рукопожатия сборных после матча'],
 ['4389473692','Борьба на льду в концовке встречи'],
 ['4388349137','Сборная Канады празднует гол'],
 ['4388353867','Момент матча России и Канады'],
 ['4388703569','Илья Брызгалов и сборная России перед третьим периодом'],
].map(([id,description])=>({
 id:'rivalry',title:'РОССИЯ × КАНАДА',subtitle:'ОЛИМПИЙСКИЕ ИГРЫ · ВАНКУВЕР 2010',
 image:`./assets/history/russia-canada-${id}.jpg`,
 caption:`${description} · 24 февраля 2010 · s.yume · CC BY 2.0 (кадрирование)`,
 photoSource:`https://commons.wikimedia.org/wiki/File:Russia_vs._Canada_(${id}).jpg`,
 stats:[['28','золотых медалей ЧМ · Канада'],['27','золотых медалей ЧМ · СССР и Россия']],
 statsNote:'Мужские сборные · по итогам 2026 года',
 events:[['2010','Олимпийские игры в Ванкувере'],['1/4','Россия — Канада'],['1972','Суперсерия СССР — Канада']],
}));

// Keep both archival screens and include eight real match photographs.
export const MATCH_HISTORY_PHOTOS=[rivalryPhotos[0],MATCH_HISTORY[0],rivalryPhotos[1],rivalryPhotos[2],MATCH_HISTORY[1],...rivalryPhotos.slice(3)];

export async function showMatchHistory({prepare,doc=document,minimumMs=650}){
 const root=doc.createElement('section');root.className='match-history';root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','История хоккея перед матчем');
 const picture=doc.createElement('div');picture.className='history-picture';
 const content=doc.createElement('div');content.className='history-content';
 const eyebrow=doc.createElement('p');eyebrow.className='history-eyebrow';
 const title=doc.createElement('h1');title.className='history-title';
 const stats=doc.createElement('div');stats.className='history-stats';
 const statsNote=doc.createElement('a');statsNote.className='history-stats-note';statsNote.href='https://www.iihf.com/en/medalists';statsNote.target='_blank';statsNote.rel='noopener noreferrer';
 const events=doc.createElement('div');events.className='history-events';
 const caption=doc.createElement('a');caption.className='history-caption';caption.target='_blank';caption.rel='noopener noreferrer';
 const footer=doc.createElement('div');footer.className='history-footer';
 const label=doc.createElement('span');label.textContent='ПОДГОТОВКА МАТЧА';
 const counter=doc.createElement('span');counter.className='history-counter';
 const bar=doc.createElement('span');bar.className='history-progress';bar.setAttribute('aria-hidden','true');
 const skip=doc.createElement('button');skip.type='button';skip.className='history-skip';skip.textContent='Пропустить';
 footer.append(label,counter,bar,skip);content.append(eyebrow,title,stats,statsNote,events,caption,footer);root.append(picture,content);doc.body.append(root);
 let skipped=false,release=()=>{};skip.onclick=()=>{skipped=true;release();};
 let nextImage;
 function show(item,index){root.dataset.team=item.id;picture.style.backgroundImage=`url("${item.image}")`;eyebrow.textContent=item.subtitle;title.textContent=item.title;caption.textContent=item.caption+' ↗';caption.href=item.photoSource;statsNote.textContent=item.statsNote+' ↗';counter.textContent=`${index+1} / ${MATCH_HISTORY_PHOTOS.length}`;stats.replaceChildren();for(const [number,text]of item.stats){const e=doc.createElement('div'),n=doc.createElement('strong'),d=doc.createElement('span');n.textContent=number;d.textContent=text;e.append(n,d);stats.append(e);}events.replaceChildren();for(const [year,text]of item.events){const e=doc.createElement('div'),y=doc.createElement('strong'),d=doc.createElement('span');y.textContent=year;d.textContent=text;e.append(y,d);events.append(e);}root.dataset.screen=String(index+1);const ImageCtor=doc.defaultView?.Image;if(ImageCtor&&MATCH_HISTORY_PHOTOS[index+1]){nextImage=new ImageCtor();nextImage.src=MATCH_HISTORY_PHOTOS[index+1].image;}}
 const pause=()=>skipped?Promise.resolve():new Promise(resolve=>{let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);resolve();};const timer=setTimeout(finish,minimumMs);release=finish;});
 try{
  show(MATCH_HISTORY_PHOTOS[0],0);
  // Give the browser an opportunity to paint the first screen before building
  // the engine. A rejected preparation is observed immediately.
  await new Promise(resolve=>setTimeout(resolve,0));
  const prepared=Promise.resolve().then(prepare).then(value=>({value}),error=>({error}));
  await pause();
  for(let i=1;i<MATCH_HISTORY_PHOTOS.length&&!skipped;i++){show(MATCH_HISTORY_PHOTOS[i],i);await pause();}
  const result=await prepared;if('error'in result)throw result.error;return result.value;
 }finally{root.remove();}
}
