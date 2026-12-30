// Captions use the skater actually in the selected lineup. Unknown rosters
// retain their own spelling, including veterans and custom active lines.
const names=[
 ['Александр Овечкин','Alexander Ovechkin'],['Никита Кучеров','Nikita Kucherov'],
 ['Евгений Малкин','Evgeni Malkin'],['Кирилл Капризов','Kirill Kaprizov'],
 ['Михаил Сергачёв','Mikhail Sergachev'],['Дмитрий Орлов','Dmitry Orlov'],
 ['Сергей Бобровский','Sergei Bobrovsky'],['Артемий Панарин','Artemi Panarin'],
 ['Андрей Свечников','Andrei Svechnikov'],['Матвей Мичков','Matvei Michkov'],
 ['Иван Демидов','Ivan Demidov'],['Валерий Ничушкин','Valeri Nichushkin'],
 ['Павел Бучневич','Pavel Buchnevich'],['Иван Барбашёв','Ivan Barbashev'],
 ['Кирилл Марченко','Kirill Marchenko'],['Дмитрий Воронков','Dmitri Voronkov'],
 ['Павел Дорофеев','Pavel Dorofeyev'],['Иван Проворов','Ivan Provorov'],
 ['Никита Задоров','Nikita Zadorov'],['Владислав Гавриков','Vladislav Gavrikov'],
 ['Александр Романов','Alexander Romanov'],['Артём Зуб','Artem Zub'],
 ['Павел Минтюков','Pavel Mintyukov'],['Андрей Василевский','Andrei Vasilevskiy'],
 ['Игорь Шестёркин','Igor Shesterkin'],['Коннор Макдэвид','Connor McDavid'],
 ['Натан Маккиннон','Nathan MacKinnon'],['Сидни Кросби','Sidney Crosby'],
 ['Кейл Макар','Cale Makar'],['Девон Тэйвз','Devon Toews'],['Джордан Биннингтон','Jordan Binnington'],
 ['Трэвис Санхайм','Travis Sanheim'],['Сэм Беннетт','Sam Bennett'],['Ник Сузуки','Nick Suzuki'],
 ['Сэм Райнхарт','Sam Reinhart'],['Бо Хорват','Bo Horvat'],['Макклин Селебрини','Macklin Celebrini'],
 ['Томас Харли','Thomas Harley'],['Сет Джарвис','Seth Jarvis'],['Ши Теодор','Shea Theodore'],
 ['Брэндон Хэйгел','Brandon Hagel'],['Том Уилсон','Tom Wilson'],['Джош Моррисси','Josh Morrissey'],
 ['Колтон Парайко','Colton Parayko'],['Марк Стоун','Mark Stone'],['Брэд Маршан','Brad Marchand'],
 ['Дрю Даути','Drew Doughty'],['Митч Марнер','Mitch Marner'],['Дарси Кемпер','Darcy Kuemper'],
 ['Логан Томпсон','Logan Thompson'],['Илья Сорокин','Ilya Sorokin'],
 ['Данила Юров','Danila Yurov'],['Василий Подколзин','Vasily Podkolzin'],
 ['Марат Хуснутдинов','Marat Khusnutdinov'],['Арсений Грицюк','Arseny Gritsyuk'],
 ['Александр Никишин','Alexander Nikishin']
];
const lookup=new Map();
for(const pair of names)for(const name of pair)lookup.set(name.toUpperCase(),pair);
export function airName59(name,en){
 return (lookup.get((name||'').toUpperCase())?.[+!!en]||name||'').toUpperCase();
}
