import {ROSTERS_2026} from './rosters-2026.js';
import {profiles} from './assets/ir40/profiles.js';

// Shirt numbers repeat across national teams. Bind each picture by roster
// identity, including when the director only retains an event credit.
const registry=new Map();
for(const [team,t] of Object.entries(ROSTERS_2026)){
 for(const p of t.players)registry.set(p.id,{team,nhlId:p.nhlId,path:p.portrait,name:p.name});
}
// In-match R47 replaces six roster entries. Five photographs are stored by
// surname, not as a numeric filename. Only accept the verified profile pairs.
for(const n of [8478009,8483525,8481617,8482177,8481721,8482100]){
 const {key,name}=profiles[n];
 const path=n===8478009?'./assets/player-database/8478009.png':'./assets/ir40/'+key+'.png';
 registry.set('rus-'+n,{team:'RUS',nhlId:n,path,name});
}
export function playerPhoto74(p){
 if(!p)return '';
 const source=registry.get(p.id);
 if(source&&source.team===p.team&&(!p.nhlId||p.nhlId===source.nhlId)&&(!p.name||p.name===source.name)){
   return source.path;
 }
 // Legacy rosters may contain the same player in a different season.
 const match=/^\.\/assets\/(?:player-database\/)?(\d+)\.(?:png|jpg)$/.exec(p.portrait||'');
 if(!match||!p.nhlId||String(p.nhlId)!==match[1])return '';
 if(source&&(source.team!==p.team||source.nhlId!==p.nhlId||p.name&&p.name!==source.name))return '';
 return p.portrait;
}

export function attachPhoto74(img,player){
 const src=playerPhoto74(player);
 const missing=()=>{
   img.onerror=null;
   img.removeAttribute('src');
   img.alt=document.documentElement.lang==='en'?'No photo':'Нет фото';
   img.classList.add('missing-photo74');
 };
 if(!src){missing();return;}
 img.classList?.remove('missing-photo74');
 img.alt=player.name||player.lastName||'';
 img.onerror=missing;
 img.src=src;
}

export function broadcastArt74(){
 const cache=new Map();
 function get(path){
  if(!path)return null;
  if(!cache.has(path)){
   const img=new Image();
   img.decoding='async';
   img.src=path;
   cache.set(path,img);
  }
  const img=cache.get(path);
  return img.complete&&img.naturalWidth?img:null;
 }
 const crest={RUS:'./assets/russia-kit/eagle-gold.png',CAN:'./assets/canada-kit/hockey-canada.svg'};
 return {
  preload(players){
    for(const path of Object.values(crest))get(path);
    for(const p of players)get(playerPhoto74(p));
  },
  crest:team=>get(crest[team]),
  photo:p=>get(playerPhoto74(p))
 };
}
