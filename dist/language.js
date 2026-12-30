import {sentences,terms} from './english.js';

const russian=/[а-яё]/i;
const phrase=/[а-яё]+(?:[ -][а-яё]+)*/gi;
const lookup=s=>terms[s.toLowerCase()];
function label(s){
 const translation=sentences[s]??lookup(s);
 if(!translation)return s;
 if(s===s.toUpperCase()&&s.length>1)return translation.toUpperCase();
 if(s[0]===s[0].toLowerCase()&&translation.length>1&&translation[1]===translation[1].toLowerCase()&&!/^(Russia|Canada|Soviet|English|World Cup|Xbox|PlayStation|Space|NHL|CPU|RUS|CAN)/.test(translation))
  return translation[0].toLowerCase()+translation.slice(1);
 return translation;
}
// Dynamic phrases may join labels around a team, penalty or player name.
// Match the longest known label without changing cached player data or IDs.
function translateRun(s){
 if(lookup(s)||sentences[s])return label(s);
 const words=s.split(' '),result=[];
 for(let i=0;i<words.length;){
  let j=Math.min(words.length,i+18);
  while(j>i+1&&!lookup(words.slice(i,j).join(' ')))--j;
  result.push(label(words.slice(i,j).join(' ')));i=j;
 }
 return result.join(' ');
}
export function english(value){
 const raw=String(value);
 if(!russian.test(raw))return raw;
 const key=raw.trim();
 // Only a standalone lineup position means goalie. Inside a phrase В is a preposition.
 if(key==='В')return raw.replace(key,'G');
 if(Object.hasOwn(sentences,key))return raw.replace(key,()=>sentences[key]);
 return raw.replace(/(\d+)-й период/gi,'PERIOD $1').replace(/(\d+)-й овертайм/gi,'OT $1')
  .replace(/(\d+)-е звено на льду/gi,'Line $1 on the ice')
  .replace(/(\d+) на (\d+)/gi,'$1 ON $2').replace(/\b(\d+) С(?=$|\s)/g,'$1 s')
  .replace(/Райан О[’'’]Райлли/g,'Ryan O’Reilly').replace(/О[’']Райлли/gi, 'O’Reilly').replace(phrase,translateRun);
}
export function ui(value){return globalThis.document?.documentElement?.lang==='en'?english(value):String(value);}
const attributes=['title','alt','placeholder','aria-label','aria-description','aria-valuetext','data-tooltip'];
function localizeAttribute(node,key){
 const value=node.getAttribute(key);
 if(value&&russian.test(value)){
  const translated=english(value);
  if(translated!==value)node.setAttribute(key,translated);
 }
}
function translateTree(node){
 if(node.nodeType===3){
  if(!russian.test(node.data)||node.parentElement?.closest('style,script,textarea,[contenteditable],[translate="no"]'))return;
  const text=english(node.data);
  if(node.data!==text)node.data=text;
  return;
 }
 if(node.nodeType!==1||node.matches('style,script,textarea,[contenteditable],[translate="no"]'))return;
 for(const key of attributes)if(node.hasAttribute(key))localizeAttribute(node,key);
 for(let c=node.firstChild;c;c=c.nextSibling)translateTree(c);
}
export function initializeLanguage(doc){
 const url=new URL(location.href);
 let lang=url.searchParams.get('lang');
 if(!['en','ru'].includes(lang)){
  try{lang=localStorage.getItem('ir-language');}catch{}
 }
 if(!lang&&navigator.language?.startsWith('ru'))lang='ru';
 lang=lang==='ru'?'ru':'en';doc.documentElement.lang=lang;
 try{localStorage.setItem('ir-language',lang);}catch{}
 for(const selector of doc.querySelectorAll('[data-language]')){
  selector.value=lang;
  selector.onchange=()=>{
   url.searchParams.set('lang',selector.value);
   try{localStorage.setItem('ir-language',selector.value);}catch{}
   location.assign(url.href);
  };
 }
 if(lang!=='en')return;
 doc.title=english(doc.title);
 const description=doc.querySelector('meta[name=description]');
 if(description)description.content=english(description.content);
 translateTree(doc.body);
 // Dialogs, bench reports, replay labels and control hints are built lazily.
 // Only visit changed nodes, never rescan the document on an animation frame.
 const observer=new MutationObserver(changes=>{
  for(const item of changes){
   if(item.type==='attributes')localizeAttribute(item.target,item.attributeName);
   else if(item.type==='characterData')translateTree(item.target);
   else for(const child of item.addedNodes)translateTree(child);
  }
 });
 observer.observe(doc.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
}
if(typeof document!=='undefined'&&document.documentElement&&document.body?.querySelectorAll)initializeLanguage(document);
