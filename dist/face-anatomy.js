import {applyIdentityFit} from './face-identity-fit.js';
import {faceNeckFade} from './face-neck-policy.js';
import {sculptOvechkinIdentity} from './ovechkin-head-study.js';
import {cleanSculptPoints,displaceFacePoint} from './face-sculpt-points.js';
const pointCache=new Map();
// One immutable rest-space sculpt for editor and match. Distances are millimetres.
export const FACE_SECTIONS=[
 ['Голова и лоб', [['headWidth','Ширина головы',.85,1.15,.01,1],['skullDepthMM','Глубина черепа',-10,10,.5,0],['foreheadWidth','Ширина лба',.8,1.2,.01,1],['foreheadSlopeMM','Наклон лба',-8,8,.5,0],['templeWidth','Ширина висков',.8,1.2,.01,1]]],
 ['Глаза и веки', [['eyeSpacingMM','Расстояние глаз',-8,8,.5,0],['eyeHeightMM','Высота глаз',-6,6,.5,0],['eyeDepthMM','Глубина глаз',-6,6,.5,0],['eyeOpening','Открытие век',.5,1.15,.025,.8],['eyeTiltMM','Наклон уголков глаз',-3,3,.25,0],['browHeightMM','Высота надбровья',-5,5,.5,0],['browDepthMM','Выступ надбровья',-4,4,.5,0]]],
 ['Нос', [['noseLengthMM','Выступ кончика носа',-8,10,.5,0],['noseWidth','Ширина носа',.75,1.3,.01,1],['noseHeightMM','Высота носа',-6,6,.5,0],['noseBridgeMM','Спинка носа',-5,5,.5,0],['noseTipHeightMM','Подъём кончика',-4,4,.5,0],['nostrilWidth','Ширина крыльев носа',.75,1.3,.01,1]]],
 ['Скулы и щёки', [['cheekWidth','Ширина скул',.8,1.2,.01,1],['cheekHeightMM','Высота скул',-6,6,.5,0],['cheekDepthMM','Выступ скул',-6,6,.5,0],['cheekHollowMM','Впалость щёк',-5,5,.5,0]]],
 ['Рот и губы', [['mouthWidth','Ширина рта',.75,1.3,.01,1],['mouthHeightMM','Высота рта',-6,6,.5,0],['mouthOpening','Открытие рта',0,1,.025,.15],['lipFullnessMM','Объём губ',-2,3,.25,0],['upperLipMM','Объём верхней губы',-2,3,.25,0],['lowerLipMM','Объём нижней губы',-2,3,.25,0],['mouthCornerMM','Уголки рта',-3,3,.25,0]]],
 ['Челюсть и подбородок', [['jawWidth','Ширина челюсти',.75,1.25,.01,1],['jawAngleMM','Угол челюсти',-8,8,.5,0],['chinWidth','Ширина подбородка',.75,1.25,.01,1],['chinLengthMM','Длина подбородка',-8,8,.5,0],['chinForwardMM','Выступ подбородка',-8,8,.5,0]]],
 ['Уши', [['earSize','Размер ушей',.75,1.25,.01,1],['earHeightMM','Высота ушей',-7,7,.5,0],['earFlareMM','Оттопыренность ушей',-5,8,.5,0]]]
];
export const ANATOMY_DEFAULTS=Object.fromEntries(FACE_SECTIONS.flatMap(([,rows])=>rows.map(([key,,,,,value])=>[key,value])));
export function cleanFaceShape(value={}){const p={...ANATOMY_DEFAULTS};for(const [,rows]of FACE_SECTIONS)for(const [key,,min,max]of rows){const n=Number(value[key]);if(Number.isFinite(n))p[key]=Math.max(min,Math.min(max,n));}return p;}
const g=(v,c,s)=>Math.exp(-(((v-c)/s)**2)),smooth=(v,a,b)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function sculptFaceVertex(x,y,z,value){
 if(y<1.425||Math.abs(x)>.16)return [x,y,z];
 const p=value,head=smooth(y,1.425,1.46),front=smooth(z,.055,.125),ax=Math.abs(x),side=Math.sign(x),
 mouth=g(y,1.490,.016)*g(x,0,.040)*front,nose=g(y,1.524,.028)*g(x,0,.025)*front,
 eye=g(y,1.551,.021)*g(ax,.031,.021)*front,jaw=g(y,1.465,.030),chin=g(y,1.449,.021)*g(x,0,.05)*front,
 cheek=g(y,1.523,.035)*g(ax,.052,.028)*front,forehead=g(y,1.607,.035)*head,
 temple=g(y,1.575,.030)*g(ax,.061,.025),brow=g(y,1.571,.012)*g(ax,.03,.025)*front,
 bridge=g(y,1.547,.020)*g(x,0,.013)*front,tip=g(y,1.517,.012)*g(x,0,.016)*front,
 nostril=g(y,1.511,.010)*g(ax,.016,.009)*front,hollow=g(y,1.488,.018)*g(ax,.052,.018)*front,
 ear=g(ax,.079,.019)*g(y,1.534,.034)*(1-smooth(z,.10,.13)),corner=g(ax,.029,.012)*g(y,1.49,.012)*front;
 const xx=x*(1+(p.headWidth-1)*head+(p.jawWidth-1)*jaw+(p.cheekWidth-1)*cheek+(p.noseWidth-1)*nose+(p.mouthWidth-1)*mouth+(p.foreheadWidth-1)*forehead+(p.templeWidth-1)*temple+(p.chinWidth-1)*chin+(p.nostrilWidth-1)*nostril)
  +side*(p.eyeSpacingMM*.5*eye+p.earFlareMM*ear)*.001+side*(ax-.075)*(p.earSize-1)*ear;
 const yy=y+(y-1.553)*(p.eyeOpening-1)*eye+(y-1.49)*(p.mouthOpening-1)*mouth+(p.eyeHeightMM*eye+p.noseHeightMM*nose+p.mouthHeightMM*mouth-p.chinLengthMM*chin+p.cheekHeightMM*cheek+p.browHeightMM*brow+p.noseTipHeightMM*tip+p.mouthCornerMM*corner+p.earHeightMM*ear+p.eyeTiltMM*(ax-.03)/.02*eye)*.001+(y-1.534)*(p.earSize-1)*ear;
 const zz=z+(p.eyeDepthMM*eye+p.noseLengthMM*nose+p.lipFullnessMM*mouth+p.chinForwardMM*chin+p.skullDepthMM*head*(1-front)+p.foreheadSlopeMM*forehead*front+p.browDepthMM*brow+p.noseBridgeMM*bridge+p.cheekDepthMM*cheek-p.cheekHollowMM*hollow+p.jawAngleMM*jaw*g(ax,.055,.025)+p.upperLipMM*mouth*g(y,1.496,.006)+p.lowerLipMM*mouth*g(y,1.484,.006))*.001;
 const result=sculptOvechkinIdentity([x+(xx-x)*head,y+(yy-y)*head,z+(zz-z)*head],[x,y,z],p);
 const finish=q=>p.photoFitRevision?[x+(q[0]-x)*faceNeckFade(x,y,z),y+(q[1]-y)*faceNeckFade(x,y,z),z+(q[2]-z)*faceNeckFade(x,y,z)]:q;
 if(!p.localSculptJSON)return finish(applyIdentityFit(result,[x,y,z],p.identityFit));let points=pointCache.get(p.localSculptJSON);if(!points){points=cleanSculptPoints(p.localSculptJSON);if(pointCache.size>64)pointCache.clear();pointCache.set(p.localSculptJSON,points);}return finish(applyIdentityFit(displaceFacePoint(...result,points),[x,y,z],p.identityFit));
}
