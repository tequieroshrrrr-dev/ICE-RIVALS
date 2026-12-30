const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);for(const item of Object.values(value))freeze(item);}return value;};
export const ACADEMY_SOURCES=freeze([
 {title:'Hockey Canada · U11 skills',url:'https://www.hockeycanada.ca/en-ca/hockey-programs/coaching/under-11/coaches/skills'},
 {title:'Hockey Canada · U9 Drill Hub',url:'https://www.hockeycanada.ca/en-ca/hockey-programs/drill-hub/under-9'},
 {title:'USA Hockey · Practice plans',url:'https://www.usahockey.com/practiceplans'}
]);
export const ACADEMY_CATEGORIES=freeze([{id:'skating',title:'Катание'},{id:'control',title:'Шайба и клюшка'},{id:'passing',title:'Передачи и приём'},{id:'shooting',title:'Броски'},{id:'defence',title:'Подбор и отбор'},{id:'match58',title:'Игровые связки'}]);
const gate=(x,z,mode='forward',extra={})=>({kind:'route',x,z,radius:.85,speed:3.8,mode,...extra});
const lesson=(id,title,category,start,steps,extra={})=>({id,title,category,start,steps,heading:0,puck:false,playable:true,visualStatus:'authored-targets-needs-four-view-review',source:'Original engine-based exercise adapted from common foundation skills; no federation endorsement or MoCap claim',instructions:['Следуйте подсвеченным воротам.','Корпус, скорость и шайба подчиняются обычной физике игры.'],...extra});
const pass=(id,title,extra={})=>lesson(id,title,'passing',[0,-2],[{kind:'pass-return',mode:'idle'}],{puck:true,partner:[7,2],activity:'pass',...extra});
const shot=(id,title,extra={})=>lesson(id,title,'shooting',[16,0],[{kind:'score',mode:'idle'}],{puck:true,activity:'shot',...extra});
const turns=sign=>[gate(-1,0,'turn'),gate(1,sign*2,'turn'),gate(-1,sign*4,'turn'),gate(-5,sign*4,'turn'),gate(-7,sign*2,'turn'),gate(-5,0,'turn')];
const combo=(id,title,start,steps,extra={})=>lesson(id,title,'match58',start,steps,{instructions:steps.map(s=>s.cue),...extra});
export const ACADEMY_DRILLS=freeze([
 lesson('forward-acceleration','Разгон вперёд','skating',[-12,0],[gate(-3,0,'forward',{speed:6,minSpeed:4})]),
 lesson('forward-glide','Толчок и свободное скольжение','skating',[-12,0],[gate(-5,0,'forward',{speed:5}),{kind:'glide',seconds:2,minSpeed:1,mode:'glide'}]),
 lesson('backward-c-cut','Назад · базовый С-образный толчок','skating',[5,0],[gate(-4,0,'backward',{speed:2.8,facing:0})]),
 lesson('backward-stride','Задний ход · повышение темпа','skating',[8,0],[gate(-9,0,'backward',{speed:4.6,facing:0})],{animationNote:'The same authored backward C-cut cycle at a higher physical tempo; not a second clip or a crossover'}),
 lesson('lateral-left','Приставное движение влево','skating',[0,4],[gate(0,-4,'lateral',{speed:2.8,facing:0,direction:1})]),
 lesson('lateral-right','Приставное движение вправо','skating',[0,-4],[gate(0,4,'lateral',{speed:2.8,facing:0,direction:-1})]),
 lesson('edge-weave','Смена рёбер · змейка','skating',[-10,0],[gate(-6,-1.7,'turn'),gate(-2,1.7,'turn'),gate(2,-1.7,'turn'),gate(6,1.7,'turn'),gate(10,0,'turn')]),
 lesson('slalom','Слалом между стойками','skating',[-10,0],[-6,-2,2,6,10].map((x,i)=>gate(x,i===4?0:i%2?2.2:-2.2,'turn',{speed:3.2}))),
 lesson('tight-turn-left','Крутой поворот влево','skating',[-5,0],turns(-1),{direction:1}),
 lesson('tight-turn-right','Крутой поворот вправо','skating',[-5,0],turns(1),{direction:-1}),
 lesson('pivot-to-backward','Разворот из переднего хода в задний','skating',[-9,0],[gate(-4,0),{kind:'pivot',mode:'pivot',facing:Math.PI,seconds:1.2},gate(4,0,'backward',{facing:Math.PI})]),
 lesson('pivot-to-forward','Разворот из заднего хода в передний','skating',[-9,0],[gate(-4,0,'backward',{facing:Math.PI}),{kind:'pivot',mode:'pivot',facing:0,seconds:1.2},gate(4,0)],{heading:Math.PI}),
 lesson('stop-left','Резкое торможение влево','skating',[-9,0],[gate(-3,0,'forward',{speed:5.5}),{kind:'stop',mode:'braking',direction:1,seconds:.3}]),
 lesson('stop-right','Резкое торможение вправо','skating',[-9,0],[gate(-3,0,'forward',{speed:5.5}),{kind:'stop',mode:'braking',direction:-1,seconds:.3}]),
 lesson('backward-stop','Торможение после заднего хода','skating',[6,0],[gate(0,0,'backward',{facing:0,speed:4}),{kind:'stop',mode:'braking',facing:0,direction:1,seconds:.3}]),
 lesson('stationary-narrow','На месте · узкое ведение','control',[0,0],[{kind:'handling',mode:'idle',range:[-.1,.2],transfers:6}],{puck:true}),
 lesson('stationary-wide','На месте · широкое ведение','control',[0,0],[{kind:'handling',mode:'idle',range:[-.25,.84],transfers:6}],{puck:true}),
 lesson('carry-forehand','Ведение с удобной стороны','control',[-11,-3],[gate(-3,-3),gate(6,-3)],{puck:true,stickShift:-.15}),
 lesson('carry-backhand','Ведение с неудобной стороны','control',[-11,3],[gate(-3,3),gate(6,3)],{puck:true,stickShift:.84}),
 pass('pass-forehand','Передача с удобной стороны'),
 pass('pass-backhand','Передача с неудобной стороны',{stickShift:.84,passVariant:'backhand',visualStatus:'backhand-pass-arm-gesture-needs-review'}),
 lesson('board-pass-receive','Пас в борт и приём отскока','passing',[0,8],[{kind:'board-return',mode:'idle',cue:'Нажми X для паса в борт. Сохраняй стойку, пока шайба не вернётся на крюк.'}],{puck:true,heading:Math.PI/2,activity:'board',boardTarget:[0,13]}),
 pass('pass-and-follow','Передал · открылся · принял',{activity:'pass-follow',steps:[
  {kind:'pass-return',mode:'idle',cue:'Отдай пас на X. Коротко нажми D и скользи вперёд минимум 1,5 м. Прими ответный пас до синей линии.'}
 ]}),
 shot('shot-wrist','Кистевой бросок'),
 shot('shot-backhand','Бросок с неудобной стороны',{stickShift:.84}),
 shot('shot-moving','Кистевой бросок с хода',{start:[8,-1],steps:[gate(15,-1,'forward',{speed:4}),{kind:'score',mode:'forward',moving:true}]}),
 shot('pass-then-shot','Принял передачу · бросил',{start:[16,-2],partner:[20,2],puck:false,partnerPuck:true,steps:[{kind:'receive',mode:'idle'},{kind:'score',mode:'idle'}]}),
 lesson('deke-one-hand','Финт одной рукой','control',[-7,0],[gate(4,0,'forward',{speed:4,requireDeke:true})],{puck:true,activity:'deke'}),
 lesson('poke-retrieve','Выбить клюшкой и подобрать','defence',[0,0],[{kind:'poke-retrieve',mode:'forward'}],{opponent:[2.7,0],opponentPuck:true,activity:'poke'}),
 lesson('loose-puck-pickup','Подбор свободной шайбы','defence',[-5,0],[{kind:'pickup',mode:'forward'}],{loosePuck:[1,0]}),
 lesson('receive-moving','Приём передачи в движении','passing',[10,-2],[{kind:'receive',mode:'forward',moving:true,
  cue:'Сразу разгоняйся на D. При пасе отпусти клавишу и прими шайбу на скольжении со скоростью выше 1 м/с.'}],{partner:[16,3],partnerPuck:true,activity:'receive-moving'}),
 lesson('figure-eight','Восьмёрка с шайбой','control',[-6,0],[gate(-3,-3,'turn'),gate(0,0,'turn'),gate(3,3,'turn'),gate(6,0,'turn'),gate(3,-3,'turn'),gate(0,0,'turn'),gate(-3,3,'turn'),gate(-6,0,'turn')],{puck:true}),
 combo('sprint-stop','Разгон с поднятой клюшкой и остановка',[-15,0],[
  gate(-3,0,'forward',{sprint:true,minSpeed:7.5,cue:'Зажми Shift и D до кольца. Разгонись без шайбы до 7,5 м/с. Клюшка поднимется сама.'}),
  {kind:'stop',mode:'braking',direction:1,seconds:.3,brake:true,cue:'Отпусти Shift. Нажми A против хода и отпусти при остановке. Удержи стойку 0,3 с.'}
 ]),
 combo('edge-switch','Две смены ребра на скорости',[-10,0],[
  gate(-5,-2,'turn',{minSpeed:2,edge:-1,cue:'Войди в первое кольцо по диагонали вверх со скоростью от 2 м/с.'}),
  gate(0,2,'turn',{minSpeed:2,edge:1,cue:'Смени ребро. Пройди второе кольцо по диагонали вниз, сохраняя скорость.'}),
  gate(5,-2,'turn',{minSpeed:2,edge:-1,cue:'Снова поверни вверх и пройди кольцо на скорости от 2 м/с.'})
 ]),
 combo('handle-deke','Перекладка, финт и выход на свободный лёд',[-10,0],[
  {kind:'handling',mode:'idle',range:[-.25,.84],transfers:4,cue:'Стой на месте. Переложи шайбу четыре раза, чередуя E и Q. Начни с E.'},
  gate(-5,-2,'turn',{cue:'Уведи шайбу по диагонали в первое кольцо.'}),
  gate(3,1,'turn',{requireDeke:true,cue:'На ходу нажми G для финта. Закончи его до второго кольца и сохрани шайбу.'})
 ],{puck:true}),
 combo('give-go-finish','Стенка с партнёром и завершение', [13,-2],[
  {kind:'pass-return',mode:'idle',cue:'Нажми X. Дождись, пока партнёр вернёт шайбу на твой крюк.'},
  gate(17,0,'turn',{cue:'С полученной шайбой выйди через кольцо к центру ворот.'}),
  {kind:'score',mode:'idle',cue:'Остановись и коротко нажми пробел. Забей после ответного паса.'}
 ],{puck:true,partner:[19,3]}),
 combo('moving-slapshot','Щелчок после разгона с шайбой',[7,0],[
  gate(13,0,'forward',{minSpeed:2.5,cue:'Разгонись с шайбой прямо к воротам. Пройди кольцо со скоростью от 2,5 м/с.'}),
  {kind:'score',mode:'forward',moving:true,slap:true,cue:'Сохраняй скорость выше 1,5 м/с. Зажми пробел на полсекунды и забей щелчком. R — повтор.'}
 ],{puck:true}),
 combo('defend-gap','Сдерживание атаки спиной вперёд',[0,0],[
  {kind:'contain',mode:'backward',facing:0,seconds:1.2,cue:'Отступай на A короткими нажатиями. Оставайся перед соперником в 2–5 м от него 1,2 с.'},
  gate(-6,0,'backward',{facing:0,retreat:true,speed:2.8,cue:'Продолжай отходить спиной в кольцо. Держи соперника перед собой.'})
 ],{opponent:[3.4,0],opponentPuck:true,activity:'contain'}),
 combo('poke-breakout','Отбор и выход из-под давления',[0,0],[
  {kind:'poke-retrieve',mode:'forward',dispossess:true,cue:'Сблизься. Когда шайба окажется в пределах клюшки, нажми F. Ускорься и подбери её.'},
  gate(6,-3,'turn',{carry:true,cue:'С шайбой обойди соперника и выйди через кольцо по диагонали.'})
 ],{opponent:[3.6,0],opponentPuck:true}),
 combo('board-breakout','Подбор у борта и пас себе на ход',[-4,8],[
  {kind:'pickup',mode:'forward',cue:'Подъедь к свободной шайбе у борта и подбери её крюком.'},
  {kind:'board-return',mode:'idle',facing:Math.PI/2,cue:'Остановись перед бортом и нажми X. Дождись отскока на крюк, затем выходи из зоны.'},
  gate(6,4,'turn',{carry:true,cue:'С шайбой отойди от борта через кольцо.'})
 ],{loosePuck:[0,8],boardTarget:[0,13]})
]);
export const ACADEMY_PLAN=freeze({id:'ice-rivals-foundation-40',title:'Хоккейная школа · базовые навыки и игровые связки',sources:ACADEMY_SOURCES,categories:ACADEMY_CATEGORIES,lessons:ACADEMY_DRILLS,lessonCount:ACADEMY_DRILLS.length,physics:'Existing HockeyEngine; fixed 90 Hz; no second root controller',visualStatus:'Authored procedural targets awaiting four-view review; no MoCap or crossover claim'});
export const getAcademyDrill=id=>ACADEMY_DRILLS.find(d=>d.id===id)||null;
export const listAcademyDrills=category=>ACADEMY_DRILLS.filter(d=>!category||d.category===category);
