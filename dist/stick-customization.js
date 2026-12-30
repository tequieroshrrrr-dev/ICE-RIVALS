import {mergeSettings} from './player-settings.js';
import {getGrip} from './handedness.js';
import * as THREE from './vendor/three.module.js';
const sources=new WeakMap();
export function applyWorkshopStick(rig,value){
  const stick=mergeSettings({model:'composite-a',brand:'Без бренда',preset:'custom',shaftColor:value?.model==='composite-b'?'#b91c31':'#17202a',bladeTape:'white',tapeCoverage:100,shootsCatches:getGrip({...rig.player,goalie:rig.goalie}).shoots,shaftLengthMM:rig.goalie?1400:1550,bladeLengthMM:rig.goalie?355:300,bladeCurveMM:18,paddleLengthMM:625,lie:60},value);
  const hand=getGrip({...rig.player,goalie:rig.goalie,stick}).shoots;
  if(rig.player)rig.player.stick={...rig.player.stick,shootsCatches:hand};
  const parts=rig.goalieStick?[rig.goalieStick]:[rig.stick,rig.blade,rig.tape].filter(Boolean);
  for(const part of parts)part.traverse(o=>{
    if(!o.isMesh)return;
    if(!sources.has(o)){
      o.geometry=o.geometry.clone();o.material=o.material.clone();
      sources.set(o,{position:o.geometry.attributes.position.clone(),index:o.geometry.index?.array.slice(),hand:o.userData.stickHandedness||hand});
    }
    const source=sources.get(o),p=o.geometry.attributes.position,goalie=!!rig.goalieStick,blade=!goalie&&(o===rig.blade||o===rig.tape),mirror=blade&&source.hand!==hand;
    for(let i=0;i<p.count;i++){
      let x=source.position.getX(i)*(mirror?-1:1),y=source.position.getY(i),z=source.position.getZ(i);
      if(goalie){
        if(y>.65)y=.65+(y-.65)*(stick.shaftLengthMM/1400);
        if(y<.08)x*=stick.bladeLengthMM/355;else if(y<.65)y*=stick.paddleLengthMM/625;
        if(x<-.04){z+=stick.bladeCurveMM/1000*(stick.model==='composite-b'?1.3:1)*(x/.35)**2;y-=x*Math.tan((stick.lie-60)*Math.PI/180);}
      }else if(o===rig.stick)y=(y+.5)*stick.shaftLengthMM/1550-.5;
      else if(blade){x*=stick.bladeLengthMM/300*(o===rig.tape?THREE.MathUtils.clamp(stick.tapeCoverage,25,100)/100:1);z+=stick.bladeCurveMM/1000*(stick.model==='composite-b'?1.3:1)*(x/.4)**2;y+=Math.abs(x)*Math.tan((stick.lie-60)*Math.PI/180);}
      p.setXYZ(i,x,y,z);
    }
    if(source.index){o.geometry.index.array.set(source.index);if(mirror){const ix=o.geometry.index;for(let i=0;i<ix.count;i+=3){const b=ix.getX(i+1);ix.setX(i+1,ix.getX(i+2));ix.setX(i+2,b);}}o.geometry.index.needsUpdate=true;}
    p.needsUpdate=true;o.geometry.computeVertexNormals();o.geometry.computeBoundingSphere();
    if(o===rig.tape){o.visible=stick.bladeTape!=='none';o.material.color.set(stick.bladeTape==='black'?'#17191b':stick.bladeTape==='red'?'#bb2836':'#e9e8df');}
    else o.material.color.set(stick.model==='wood'?'#b0834f':stick.shaftColor);o.userData.stickHandedness=hand;
  });
  if(rig.goalieStick){
    rig.goalieStick.updateMatrixWorld(true);const inverse=rig.goalieStick.matrixWorld.clone().invert();rig.goalieStickPoints=[];
    rig.goalieStick.traverse(o=>{if(o.isMesh){const p=o.geometry.attributes.position,m=inverse.clone().multiply(o.matrixWorld);for(let i=0;i<p.count;i++)rig.goalieStickPoints.push(new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(m));}});
  }
}
