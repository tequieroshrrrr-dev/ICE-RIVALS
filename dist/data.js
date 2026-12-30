import {roster40} from './ir-motion.js';
import {ROSTERS_2026} from './rosters-2026.js';
import {NHL_GRIP_BY_ID,NHL_LEGACY_GRIP_SOURCES} from './nhl-grip-cache.js';
// Historical selections and sweater numbers: 2016 World Cup of Hockey.
// Full 23-player tournament rosters. Lines/pairs are this game's chosen combinations.
// The first five skaters and first goalie are kept in slots 0..5 for engine compatibility.
// Positions describe roles in these units; portraits are actual NHL/FHR photographs.
const player = (id, name, lastName, number, position, nhlId, line = 1) => ({
  id, name, lastName, number, position, nhlId, line,
  portrait: `./assets/${nhlId}.${nhlId === 8475828 ? 'jpg' : 'png'}`,
  profile: `https://www.nhl.com/player/${nhlId}`,
});

export const TEAMS = {
  RUS: {
    name: 'Россия', short: 'RUS', color: '#d21c36',
    country: 'Россия', era: 'Кубок мира · 2016',
    players: [
      player('rus-ovechkin', 'Александр Овечкин', 'OVECHKIN', 8, 'LW', 8471214),
      player('rus-malkin', 'Евгений Малкин', 'MALKIN', 71, 'C', 8471215),
      player('rus-kucherov', 'Никита Кучеров', 'KUCHEROV', 86, 'RW', 8476453),
      player('rus-orlov', 'Дмитрий Орлов', 'ORLOV', 9, 'D', 8475200),
      player('rus-zaitsev', 'Никита Зайцев', 'ZAITSEV', 22, 'D', 8479458),
      player('rus-bobrovsky', 'Сергей Бобровский', 'BOBROVSKY', 72, 'G', 8475683),
      player('rus-panarin', 'Артемий Панарин', 'PANARIN', 27, 'LW', 8478550, 2),
      player('rus-kuznetsov', 'Евгений Кузнецов', 'KUZNETSOV', 92, 'C', 8475744, 2),
      player('rus-tarasenko', 'Владимир Тарасенко', 'TARASENKO', 91, 'RW', 8475765, 2),
      player('rus-kulemin', 'Николай Кулёмин', 'KULEMIN', 41, 'LW', 8473579, 3),
      player('rus-datsyuk', 'Павел Дацюк', 'DATSYUK', 13, 'C', 8467514, 3),
      player('rus-dadonov', 'Евгений Дадонов', 'DADONOV', 63, 'RW', 8474149, 3),
      player('rus-telegin', 'Иван Телегин', 'TELEGIN', 77, 'LW', 8475828, 4),
      player('rus-anisimov', 'Артём Анисимов', 'ANISIMOV', 42, 'C', 8473573, 4),
      player('rus-namestnikov', 'Владислав Наместников', 'NAMESTNIKOV', 90, 'RW', 8476480, 4),
      player('rus-shipachyov', 'Вадим Шипачёв', 'SHIPACHYOV', 87, 'C', 8479650, 5),
      player('rus-markov', 'Андрей Марков', 'MARKOV', 79, 'D', 8467496, 2),
      player('rus-emelin', 'Алексей Емелин', 'EMELIN', 74, 'D', 8471296, 2),
      player('rus-kulikov', 'Дмитрий Куликов', 'KULIKOV', 7, 'D', 8475179, 3),
      player('rus-marchenko', 'Алексей Марченко', 'MARCHENKO', 47, 'D', 8476289, 3),
      player('rus-nesterov', 'Никита Нестеров', 'NESTEROV', 89, 'D', 8476300, 4),
      player('rus-varlamov', 'Семён Варламов', 'VARLAMOV', 1, 'G', 8473575, 2),
      player('rus-vasilevskiy', 'Андрей Василевский', 'VASILEVSKIY', 88, 'G', 8476883, 3),
    ],
    lines: [
      ['rus-ovechkin', 'rus-malkin', 'rus-kucherov'],
      ['rus-panarin', 'rus-kuznetsov', 'rus-tarasenko'],
      ['rus-kulemin', 'rus-datsyuk', 'rus-dadonov'],
      ['rus-telegin', 'rus-anisimov', 'rus-namestnikov'],
    ],
    defensePairs: [
      ['rus-orlov', 'rus-zaitsev'],
      ['rus-markov', 'rus-emelin'],
      ['rus-kulikov', 'rus-marchenko'],
    ],
    goalies: ['rus-bobrovsky', 'rus-varlamov', 'rus-vasilevskiy'],
  },
  CAN: {
    name: 'Канада', short: 'CAN', color: '#f1f4f8',
    country: 'Канада', era: 'Кубок мира · 2016',
    players: [
      player('can-crosby', 'Сидни Кросби', 'CROSBY', 87, 'C', 8471675),
      player('can-marchand', 'Брэд Маршан', 'MARCHAND', 63, 'LW', 8473419),
      player('can-bergeron', 'Патрис Бержерон', 'BERGERON', 37, 'RW', 8470638),
      player('can-doughty', 'Дрю Даути', 'DOUGHTY', 8, 'D', 8474563),
      player('can-weber', 'Ши Уэбер', 'WEBER', 6, 'D', 8470642),
      player('can-price', 'Кэри Прайс', 'PRICE', 31, 'G', 8471679),
      player('can-tavares', 'Джон Таварес', 'TAVARES', 20, 'LW', 8475166, 2),
      player('can-getzlaf', 'Райан Гецлаф', 'GETZLAF', 15, 'C', 8470612, 2),
      player('can-perry', 'Кори Перри', 'PERRY', 24, 'RW', 8470621, 2),
      player('can-couture', 'Логан Кутюр', 'COUTURE', 39, 'LW', 8474053, 3),
      player('can-toews', 'Джонатан Тэйвз', 'TOEWS', 16, 'C', 8473604, 3),
      player('can-stamkos', 'Стивен Стэмкос', 'STAMKOS', 91, 'RW', 8474564, 3),
      player('can-duchene', 'Мэтт Дюшен', 'DUCHENE', 9, 'LW', 8475168, 4),
      player('can-thornton', 'Джо Торнтон', 'THORNTON', 97, 'C', 8466138, 4),
      player('can-oreilly', 'Райан О’Райлли', 'O’REILLY', 90, 'RW', 8475158, 4),
      player('can-giroux', 'Клод Жиру', 'GIROUX', 28, 'RW', 8473512, 5),
      player('can-bouwmeester', 'Джей Боумистер', 'BOUWMEESTER', 4, 'D', 8470151, 2),
      player('can-pietrangelo', 'Алекс Пьетранджело', 'PIETRANGELO', 27, 'D', 8474565, 2),
      player('can-vlasic', 'Марк-Эдуар Власик', 'VLASIC', 44, 'D', 8471709, 3),
      player('can-burns', 'Брент Бёрнс', 'BURNS', 88, 'D', 8470613, 3),
      player('can-muzzin', 'Джейк Маззин', 'MUZZIN', 7, 'D', 8474162, 4),
      player('can-crawford', 'Кори Кроуфорд', 'CRAWFORD', 50, 'G', 8470645, 2),
      player('can-holtby', 'Брэйден Холтби', 'HOLTBY', 70, 'G', 8474651, 3),
    ],
    lines: [
      ['can-marchand', 'can-crosby', 'can-bergeron'],
      ['can-tavares', 'can-getzlaf', 'can-perry'],
      ['can-couture', 'can-toews', 'can-stamkos'],
      ['can-duchene', 'can-thornton', 'can-oreilly'],
    ],
    defensePairs: [
      ['can-doughty', 'can-weber'],
      ['can-bouwmeester', 'can-pietrangelo'],
      ['can-vlasic', 'can-burns'],
    ],
    goalies: ['can-price', 'can-crawford', 'can-holtby'],
  },
};

// Only enrich historical players when an actual cached NHL fact is available.
// Retired players missing from the cache retain an unspecified source grip.
for(const team of Object.values(TEAMS))for(const p of team.players)if(!['L','R'].includes(p.shootsCatches)&&NHL_GRIP_BY_ID[p.nhlId]){p.shootsCatches=NHL_GRIP_BY_ID[p.nhlId];const landing=NHL_LEGACY_GRIP_SOURCES[p.nhlId];p.gripSource=landing?.source||'Cached NHL roster 2026-10-25; matched by NHL player ID';if(landing)p.gripCheckedAt=landing.checkedAt;}
import {matchVersion} from './version34.js';
export const LEGACY_TEAMS=structuredClone(TEAMS);
export const ACTIVE_ERA=typeof location!=='undefined'&&new URLSearchParams(location.search).get('era')==='2026'?'2026':'2016';
if(ACTIVE_ERA==='2026')for(const team of ['CAN','RUS'])Object.assign(TEAMS[team],structuredClone(ROSTERS_2026[team]));
if(ACTIVE_ERA==='2026'&&typeof document!=='undefined'&&document.getElementById('irModels')){
 const version=matchVersion(new URLSearchParams(location.search));
 if(version!=='classic')roster40(TEAMS,version==='r33',version==='r34',version==='r47');
}


export const SOURCES = [
  {
    title: 'NHLPA · официальные номера сборных на Кубке мира 2016',
    url: 'https://www.nhlpa.com/news/world-cup-of-hockey-2016-numerical-rosters/',
  },
  {
    title: 'NHL · составы сборных Кубка мира 2016',
    url: 'https://www.nhl.com/news/world-cup-of-hockey-2016-rosters-281504182',
  },
  {
    title: 'Hockey Canada · состав России, Кубок мира 2016',
    url: 'https://video.hockeycanada.ca/en-ca/team-canada/men/world-cup/2016/stats/team-rosters?teamid=9',
  },
  {
    title: 'Hockey Canada · финальный состав Канады, Кубок мира 2016',
    url: 'https://hockeycanada-staging.azurewebsites.net/en-ca/team-canada/men/world-cup/2016/stats/team-rosters?teamid=3',
  },
  {
    title: 'Hockey Canada · замены Картера и Сегина: Перри и О’Райлли',
    url: 'https://hockeycanada.ca/en-ca/news/2016-wcoh-oreilly-added-to-roster',
  },
  {
    title: 'NHLPA · представление формы Кубка мира 2016',
    url: 'https://www.nhlpa.com/news/nhl-nhlpa-and-adidas-reveal-wch-2016-uniforms/',
  },
  {
    title: 'NHL · официальные профили и фотопортреты игроков',
    url: 'https://www.nhl.com/players',
  },
  {
    title: 'Федерация хоккея России · профиль и фотография Ивана Телегина',
    url: 'https://fhr.ru/players/1007/',
  },
];

export const ROSTER_NOTE = ACTIVE_ERA==='2026'?'Канада: олимпийский состав 2026. Россия: гипотетическая игровая подборка 2026, не официальная заявка. Рост, вес и хват: NHL API; индивидуальная экипировка требует подтверждения.':'Исторические составы Кубка мира 2016: по 23 игрока, включая 3 вратарей. Имена и номера настоящие; сочетания звеньев выбраны для этой игры. Фотопортреты — NHL и ФХР, разных лет. 3D-модели и форма стилизованы; фотографии не являются сканами лиц в игре.';
