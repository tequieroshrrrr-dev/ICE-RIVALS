// Varsity numerals for the sewn home back panel. Normalized eight-by-twelve
// patterns keep a straight-sided 9 and cut corners at every texture LOD.
const upper='22 62 65 25',lower='27 67 6a 2a';
const outlines=[
 '10 70 81 8b 7c 1c 0b 01/22 62 6a 2a',
 '30 50 5a 7a 7c 1c 1a 3a 33 13 11 21',
 '01 10 70 81 86 77 27 2a 8a 8c 0c 06 15 65 62 22 24 04',
 '00 70 81 85 76 87 8b 7c 0c 0a 6a 67 27 25 65 62 02',
 '40 70 77 87 89 79 7c 5c 59 09 06/27 57 53',
 '00 80 82 22 25 75 86 8b 7c 0c 0a 6a 67 07',
 '10 70 81 83 63 62 22 25 75 86 8b 7c 1c 0b 01/'+lower,
 '00 80 83 4c 2c 62 02',
 '01 10 70 81 85 76 87 8b 7c 1c 0b 07 16 05/'+upper+'/'+lower,
 '01 10 70 81 8b 7c 1c 0b 09 29 2a 6a 67 17 06/'+upper,
];
export function varsity(ctx,n,number,ink){
 if(!/^\d{1,2}$/.test(number)||!ctx.fill)return false;
 const unit=n*.048;
 ctx.fillStyle=ink;
 let left=(n-unit*(9*number.length-1))/2;
 for(const digit of number){
  ctx.beginPath();
  for(const loop of outlines[digit].split('/')){
   let start=true;
   for(const pair of loop.split(' ')){
    const x=left+Number(pair[0])*unit,y=n*.27+parseInt(pair[1],16)*n*.052;
    if(start)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    start=false;
   }
   ctx.closePath();
  }
  ctx.fill('evenodd');left+=9*unit;
 }
 return true;
}
