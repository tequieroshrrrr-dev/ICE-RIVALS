import {RINK} from './rink.js';
import {WIDTH,HEIGHT,SWATH} from './ice-run.js';
const PX=typeof window!=='undefined'&&Math.max(window.innerWidth,window.innerHeight)<1000?16:24;
function layer(){
 const c=document.createElement('canvas');c.width=WIDTH*PX;c.height=HEIGHT*PX;return c;
}
function body(g,x,y,w,h,r,fill){
 g.fillStyle=fill;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
}
function machine(g,run,t){
 const brush=run.brush();
 g.save();g.translate(brush.x,brush.z);g.rotate(brush.heading);
 const grad=(y,h,...colors)=>{
  const a=g.createLinearGradient(0,y,0,y+h);
  colors.forEach((v,i)=>a.addColorStop(i/(colors.length-1),v));return a;
 };
 const rect=(x,y,w,h,fill,r=.045)=>body(g,x,y,w,h,r,fill);
 const steel=grad(-1.25,2.5,'#4c6578','#ecf6fb','#60788a');
 const blue=grad(-1.1,2.2,'#192d43','#244c69','#071426');
 const red=grad(-1.07,2.14,'#932e21','#ff714d','#ff4c29','#ca311d','#841e1c');
 const window=grad(-.95,1.9,'#061e31','#397496','#0b2337');
 for(const k of [-1,1]){
  const y=k*.84;
  const lamp=g.createLinearGradient(1.76,0,5.25,0);
  lamp.addColorStop(0,'rgba(255,253,202,.76)');lamp.addColorStop(1,'rgba(255,255,255,0)');
  g.beginPath();g.moveTo(1.7,y-.18);g.lineTo(5.3,y-.94);g.lineTo(5.3,y+.94);g.lineTo(1.7,y+.18);g.fillStyle=lamp;g.fill();
 }
 g.shadowColor='#08172888';g.shadowBlur=12;g.shadowOffsetY=6;
 rect(-.28,-1.63,.56,3.26,'#112436',.14);
 g.shadowColor='transparent';
 rect(-.26,-1.58,.22,3.16,steel);rect(-.28,-1.57,.076,3.14,'#39e0ec');
 for(const y of [-.57,.5])rect(0,y,.94,.13,'#58778a');
 g.restore();
 g.save();g.translate(run.x,run.z);g.rotate(run.heading);
 g.shadowColor='#08172888';g.shadowBlur=9;g.shadowOffsetY=5;
 rect(-1.8,-1.15,3.8,2.3,'#102133',.27);
 g.shadowColor='transparent';
 for(const y of [-1.28,.94])for(const x of [-1.48,.9]){
  rect(x,y,.88,.34,'#0b1720',.09);
  for(let i=0;i<6;i++)rect(x+.08+i*.13,y+.025,.045,.29,'#374653',.01);
 }
 rect(-1.72,-1.12,3.67,2.24,blue,.21);
 rect(-1.62,-.98,1.32,1.96,window,.18);
 rect(-1.56,-.92,.88,1.84,'#e1eff4',.16);
 rect(-1.46,-.81,.68,1.62,'#aac1cc',.09);
 for(let i=0;i<4;i++)rect(-1.39+i*.14,-.68,.053,1.36,'#718c9c');
 rect(-.42,-.97,.086,1.94,'#122535');
 rect(-.28,-1.07,2.19,2.14,red,.14);
 rect(-.12,-.94,1.9,.062,'#ffb896');rect(-.12,.88,1.9,.062,'#941620');
 rect(.07,-1.06,.15,2.12,'#fcf1d8');
 rect(1.79,-.79,.105,1.58,'#742b25');
 for(const y of [-.9,.65]){rect(1.87,y,.16,.25,'#fff6b8');rect(-1.76,y,.14,.25,'#ff351c');}
 g.fillStyle='#fffbec';g.font='italic 900 .98px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('IR',.94,.04);
 g.fillStyle='#5e4023';g.beginPath();g.arc(-.95,-.65,.21,0,Math.PI*2);g.fill();
 g.fillStyle=Math.sin(t*9)>0?'#fff39a':'#ff9800';g.beginPath();g.arc(-.95,-.65,.158,0,Math.PI*2);g.fill();
 g.restore();
}
export function rinkView(canvas,ice,marks){
 const g=canvas.getContext('2d');canvas.width=WIDTH*PX;canvas.height=HEIGHT*PX;
 const base=layer(),clean=base.getContext('2d'),frost=layer(),dust=frost.getContext('2d');
 const w=canvas.width,h=canvas.height;
 clean.drawImage(ice,0,0,w,h);
 clean.fillStyle='#35cee33a';clean.fillRect(0,0,w,h);
 const sheen=clean.createLinearGradient(0,h,w,0);
 for(const [x,c] of [[0,'#1eaac242'],[.22,'#ddffff88'],[.28,'#67ddee55'],[.66,'#63dcf633'],[.76,'#ffffffaa'],[1,'#67dde755']])sheen.addColorStop(x,c);
 clean.fillStyle=sheen;clean.fillRect(0,0,w,h);
 dust.drawImage(ice,0,0,w,h);dust.fillStyle='#16365785';dust.fillRect(0,0,w,h);
 if(marks)dust.drawImage(marks,0,0,w,h);
 let seed=903;
 const random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
 for(let i=0;i<6200;i++){
  const x=random()*w,y=random()*h,a=random()*Math.PI,len=5+random()*54;
  dust.strokeStyle=i%3?'#dceffa31':'#10254016';dust.lineWidth=.4+random();
  dust.beginPath();dust.moveTo(x,y);dust.lineTo(x+len*Math.cos(a),y+len*Math.sin(a));dust.stroke();
 }
 let painted=0,lastX,lastZ,lastHeading,flash;
 return function draw(run,time){
  const beacon=Math.sin(time*9)>0;
  if(run.x===lastX&&run.z===lastZ&&lastHeading===run.heading&&flash===beacon)return;
  lastX=run.x;lastZ=run.z;lastHeading=run.heading;flash=beacon;
  if(painted<run.path.length){
   dust.save();dust.strokeStyle='#000';dust.globalCompositeOperation='destination-out';dust.lineCap='round';dust.lineJoin='round';dust.lineWidth=SWATH*PX;
   dust.beginPath();for(let i=Math.max(0,painted-1);i<run.path.length;i++){
    const [x,z]=run.path[i];dust.lineTo((x+WIDTH/2)*PX,(z+HEIGHT/2)*PX);
   }
   if(run.path.length===1)dust.lineTo((run.path[0][0]+WIDTH/2)*PX+.01,(run.path[0][1]+HEIGHT/2)*PX);
   dust.stroke();dust.restore();painted=run.path.length;
  }
  g.clearRect(0,0,w,h);g.save();g.beginPath();g.roundRect(2,2,w-4,h-4,RINK.cornerRadius*PX);g.clip();
  g.drawImage(base,0,0);g.drawImage(frost,0,0);
  for(const [offset,color,line] of [[2,'#09223d',19],[5,'#f3bc47',6],[2,'#f3f8fa',5]]){
   g.beginPath();g.roundRect(offset,offset,w-2*offset,h-2*offset,RINK.cornerRadius*PX-offset);
   g.strokeStyle=color;g.lineWidth=line;g.stroke();
  }
  g.translate(w/2,h/2);g.scale(PX,PX);
  machine(g,run,time);g.restore();
 };
}
