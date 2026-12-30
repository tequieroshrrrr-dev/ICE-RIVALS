import {RINK} from './rink.js';

const KEY='ice-rival-goalie-shots-v1',MAX_RECORDS=5000;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function goalZone(z,y,columns=3,rows=3){
 if(!Number.isFinite(z)||!Number.isFinite(y)||Math.abs(z)>RINK.goalHalfWidth||y<0||y>RINK.goalHeight)return null;
 return {col:Math.min(columns-1,Math.floor(clamp((z+RINK.goalHalfWidth)/(2*RINK.goalHalfWidth),0,1)*columns)),row:Math.min(rows-1,Math.floor(clamp(y/RINK.goalHeight,0,1)*rows))};
}

export class GoalieShotStats{
 constructor(storage=null){
  this.storage=storage;this.storageError=storage?null:'История доступна только в текущем матче';this.matchId=`${Date.now()}-${Math.random().toString(36).slice(2)}`;this.active=null;this.records=[];
  try{const value=JSON.parse(storage?.getItem(KEY)||'null');if(Array.isArray(value))this.records=value.filter(r=>r&&['goal','save'].includes(r.result)&&r.team&&r.zone&&Number.isFinite(r.zone.col)&&Number.isFinite(r.zone.row)).slice(-MAX_RECORDS);}catch{this.storageError='Не удалось прочитать сохранённую историю';}
 }
 begin(record){this.active={...record,matchId:this.matchId,result:null,goalieId:null,impact:null,goalPoint:null,zone:null};}
 clearActive(){this.active=null;}
 persist(){if(!this.storage)return;try{this.storage.setItem(KEY,JSON.stringify(this.records.slice(-MAX_RECORDS)));this.storageError=null;}catch{this.storageError='Не удалось сохранить историю; результаты доступны в текущем матче';}}
 save({goalie,contact,contactKind=null,projected,time}){
  const r=this.active;if(!r||r.result||!goalie||goalie.team===r.team||!projected)return false;
  const zone=goalZone(projected.z,projected.y);if(!zone)return false;
  Object.assign(r,{result:'save',goalieId:goalie.id,goalieTeam:goalie.team,goalie:{x:goalie.x,z:goalie.z,vx:goalie.vx,vz:goalie.vz,action:goalie.action,saveType:goalie.saveType,drop:goalie.goalieSaveDrop||0,screened:!!goalie.goalieScreened},contactKind,impact:{x:contact.x,y:contact.y,z:contact.z},goalPoint:{x:projected.x,y:projected.y,z:projected.z},zone,resultTime:time});
  this.records.push(r);if(this.records.length>MAX_RECORDS)this.records.shift();this.persist();return true;
 }
 goal({team,goalie,point,time}){
  const r=this.active;if(!r||r.team!==team||time-r.releasedAt>6)return false;
  const zone=goalZone(point.z,point.y);if(!zone)return false;
  if(r.result==='goal')return false;
  const wasSave=r.result==='save';
  Object.assign(r,{result:'goal',goalieId:goalie?.id||null,goalieTeam:goalie?.team||null,goalie:goalie?{x:goalie.x,z:goalie.z,vx:goalie.vx,vz:goalie.vz,action:goalie.action,saveType:goalie.saveType,drop:goalie.goalieSaveDrop||0,screened:!!goalie.goalieScreened}:null,impact:{...point},goalPoint:{...point},zone,resultTime:time});
  if(!wasSave){this.records.push(r);if(this.records.length>MAX_RECORDS)this.records.shift();}this.persist();return true;
 }
 summary(goalieId,{currentMatch=true}={}){
  const rows=this.records.filter(r=>r.goalieId===goalieId&&(!currentMatch||r.matchId===this.matchId));
  const saves=rows.filter(r=>r.result==='save').length,goals=rows.filter(r=>r.result==='goal').length,shots=saves+goals;
  const zones=Array.from({length:9},(_,i)=>{const list=rows.filter(r=>r.zone.row===Math.floor(i/3)&&r.zone.col===i%3),g=list.filter(r=>r.result==='goal').length;return {shots:list.length,goals:g,goalRate:list.length?g/list.length:null};});
  return {shots,saves,goals,saveRate:shots?saves/shots:null,goalRate:shots?goals/shots:null,zones};
 }
}
