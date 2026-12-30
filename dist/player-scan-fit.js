// Browser port of tools/player_scan_fit.py: the same bounded shape and RBF fit.
// No face geometry, probability, or successful fit is fabricated.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const norm=a=>Math.sqrt(dot(a,a));
const zero=n=>new Float64Array(n);
const project=(points,r)=>points.map(p=>[dot(p,r[0]),-dot(p,r[1])]);

export function validateObservations(observations){
 if(!Array.isArray(observations)||observations.length<3||observations.length>5)throw Error('Нужны от трёх до пяти разных ракурсов');
 const views=observations.map(o=>o.view),allowed=['front','left','right','quarterLeft','quarterRight'];
 if(!views.includes('front')||new Set(views).size!==views.length||views.some(v=>!allowed.includes(v)))throw Error('Нужны анфас и разные подписанные ракурсы');
 const front=observations.find(o=>o.view==='front');
 if((front.kind||'photograph')!=='photograph')throw Error('Для анфаса нужна реальная фотография, чтобы сохранить исходные пропорции');
 if(observations.some(o=>!Number.isFinite(o.yaw)))throw Error('Не удалось определить поворот головы');
 if(Math.abs(front.yaw)>22)throw Error('В слот «Анфас» нужна фотография спереди, без сильного поворота');
 if(Math.max(...observations.map(o=>o.yaw))-Math.min(...observations.map(o=>o.yaw))<30)throw Error('Фотографии слишком похожи по ракурсу: добавьте поворот головы в профиль/¾');
 for(let i=0;i<observations.length;i++)for(let j=i+1;j<observations.length;j++){
  const trace=observations[i].rotation.reduce((s,row,k)=>s+dot(row,observations[j].rotation[k]),0);
  if(Math.acos(clamp((trace-1)/2,-1,1))*180/Math.PI<12)throw Error('Два снимка показывают почти одинаковый ракурс. Обрезка одного фото не заменяет другой вид.');
 }
}

function camera(points,observed,weights){
 const total=weights.reduce((s,w)=>s+w,0),mp=[0,0],mo=[0,0];
 points.forEach((p,i)=>{for(let q=0;q<2;q++){mp[q]+=p[q]*weights[i]/total;mo[q]+=observed[i][q]*weights[i]/total;}});
 let numerator=0,denominator=0;
 points.forEach((p,i)=>{for(let q=0;q<2;q++){numerator+=weights[i]*(p[q]-mp[q])*(observed[i][q]-mo[q]);denominator+=weights[i]*(p[q]-mp[q])**2;}});
 const scale=numerator/Math.max(1e-10,denominator);
 if(!(scale>0)||!Number.isFinite(scale))throw Error('Не удалось согласовать масштаб фотографии');
 return {scale,shift:mo.map((v,i)=>v-scale*mp[i])};
}

function gramSystem(rows,targets,n,regularization){
 const gram=Array.from({length:n},()=>zero(n)),rhs=zero(n);
 rows.forEach((row,i)=>{for(let j=0;j<n;j++){rhs[j]+=row[j]*targets[i];for(let k=0;k<=j;k++)gram[j][k]+=row[j]*row[k];}});
 for(let j=0;j<n;j++){gram[j][j]+=regularization**2;for(let k=0;k<j;k++)gram[k][j]=gram[j][k];}
 return {gram,rhs};
}
function boundedLeastSquares(rows,targets,lo,hi,initial){
 const {gram,rhs}=gramSystem(rows,targets,initial.length,.012),x=Float64Array.from(initial,(v,i)=>clamp(v,lo[i],hi[i]));
 for(let iteration=0;iteration<220;iteration++){
  let maximum=0;
  for(let k=0;k<x.length;k++)if(gram[k][k]>1e-12){const previous=x[k];x[k]=clamp(x[k]+(rhs[k]-dot(gram[k],x))/gram[k][k],lo[k],hi[k]);maximum=Math.max(maximum,Math.abs(x[k]-previous));}
  if(maximum<1e-7)break;
 }
 return x;
}
// Ridge makes the normal matrix positive definite. Cholesky solves the same
// least-squares objective as NumPy lstsq without an extra library or backend.
function ridgeLeastSquares(rows,targets,n){
 const {gram:a,rhs:b}=gramSystem(rows,targets,n,.22),l=Array.from({length:n},()=>zero(n));
 for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
  let value=a[i][j];for(let k=0;k<j;k++)value-=l[i][k]*l[j][k];
  if(i===j){if(!(value>0))throw Error('Вырожденная система подгонки');l[i][j]=Math.sqrt(value);}else l[i][j]=value/l[j][j];
 }
 const y=zero(n),x=zero(n);
 for(let i=0;i<n;i++){let s=b[i];for(let k=0;k<i;k++)s-=l[i][k]*y[k];y[i]=s/l[i][i];}
 for(let i=n-1;i>=0;i--){let s=y[i];for(let k=i+1;k<n;k++)s-=l[k][i]*x[k];x[i]=s/l[i][i];}
 return x;
}

export function solveScanFit(model,observations){
 validateObservations(observations);
 const landmarks=model.landmarks,n=landmarks.length,k=model.controls.length;
 for(const o of observations)if(o.points.length!==n||o.weights.length!==n||o.points.some(p=>p.length!==2||!p.every(Number.isFinite))||o.weights.some(w=>!Number.isFinite(w)||w<=0))throw Error('Некорректные ориентиры лица');
 const base=landmarks.map(p=>p.base),basis=landmarks.map(p=>p.basis);
 const lo=model.controls.map(c=>(c.min-c.base)/c.scale),hi=model.controls.map(c=>(c.max-c.base)/c.scale);
 const shape=x=>base.map((p,i)=>p.map((v,q)=>v+basis[i].reduce((s,b,j)=>s+b[q]*x[j],0)));
 const residual=points=>{
  let sum=0,count=0;for(const o of observations){const p=project(points,o.rotation),{scale,shift}=camera(p,o.points,o.weights);p.forEach((v,i)=>{sum+=(v[0]*scale+shift[0]-o.points[i][0])**2+(v[1]*scale+shift[1]-o.points[i][1])**2;count++;});}
  return Math.sqrt(sum/count);
 };
 let x=zero(k),before=residual(shape(x)),bestX=x.slice(),bestError=before;
 for(let iteration=0;iteration<16;iteration++){
  const points=shape(x),rows=[],targets=[];
  for(const o of observations){
   const p=project(points,o.rotation),bp=project(base,o.rotation),{scale,shift}=camera(p,o.points,o.weights);
   p.forEach((v,i)=>{
    const error=Math.hypot(v[0]*scale+shift[0]-o.points[i][0],v[1]*scale+shift[1]-o.points[i][1]);
    const robust=Math.sqrt(o.weights[i]*Math.min(1,.025/Math.max(error,1e-9)));
    for(let q=0;q<2;q++){rows.push(basis[i].map(b=>dot(b,o.rotation[q])*(q===1?-1:1)*scale*robust));targets.push((o.points[i][q]-(bp[i][q]*scale+shift[q]))*robust);}
   });
  }
  const updated=boundedLeastSquares(rows,targets,lo,hi,x),error=residual(shape(updated));
  if(error<bestError){bestX=updated.slice();bestError=error;}
  const change=norm(updated.map((v,i)=>v-x[i]));x=updated;if(change<1e-5)break;
 }
 x=bestX;const fitted=shape(x),centers=landmarks.map(p=>p.rest),radius=.030;
 const kernel=centers.map(a=>centers.map(b=>Math.exp(-a.reduce((s,v,j)=>s+(v-b[j])**2,0)/(2*radius**2))));
 const displacements=field=>kernel.map(row=>[0,1,2].map(q=>row.reduce((s,v,j)=>s+v*field[j*3+q],0)));
 const withField=field=>{const d=displacements(field);return fitted.map((p,i)=>p.map((v,q)=>v+d[i][q]));};
 let field=zero(n*3),bestField=field.slice(),bestFieldError=residual(fitted);
 for(let iteration=0;iteration<5;iteration++){
  const current=withField(field),rows=[],targets=[];
  for(const o of observations){
   const p=project(current,o.rotation),fp=project(fitted,o.rotation),{scale,shift}=camera(p,o.points,o.weights);
   p.forEach((v,i)=>{
    const error=Math.hypot(v[0]*scale+shift[0]-o.points[i][0],v[1]*scale+shift[1]-o.points[i][1]);
    const robust=Math.sqrt(o.weights[i]*Math.min(1,.025/Math.max(error,1e-9)));
    for(let q=0;q<2;q++){const row=zero(n*3);for(let j=0;j<n;j++)for(let d=0;d<3;d++)row[j*3+d]=kernel[i][j]*scale*o.rotation[q][d]*(q===1?-1:1)*robust;rows.push(row);targets.push((o.points[i][q]-(fp[i][q]*scale+shift[q]))*robust);}
   });
  }
  field=ridgeLeastSquares(rows,targets,n*3);const maximum=Math.max(...displacements(field).map(norm));
  if(maximum>.012)field=field.map(v=>v*.012/maximum);
  const error=residual(withField(field));if(error<bestFieldError){bestField=field.slice();bestFieldError=error;}
 }
 const after=residual(fitted),fieldAfter=residual(withField(bestField));
 if(!Number.isFinite(after)||!Number.isFinite(fieldAfter)||Math.max(after,fieldAfter)>before+Math.max(1e-6,before*.02))throw Error('Подгонка не улучшила согласованность фотографий; прежняя голова сохранена');
 const parameters={...model.defaults};model.controls.forEach((c,i)=>parameters[c.key]=Math.round((c.base+x[i]*c.scale)*1e6)/1e6);
 const generated=observations.filter(o=>o.kind==='generated').length;
 return {parameters,field:{radius,centers,weights:centers.map((_,i)=>Array.from(bestField.slice(i*3,i*3+3))),maxDisplacement:.012},report:{method:generated?'synthetic-assisted-parametric-fit':model.method,measuredScan:false,generatedViews:generated,photographViews:observations.length-generated,views:observations.map(o=>({view:o.view,yawDegrees:Math.round(o.yaw*10)/10,sourceSHA256:o.hash,sourceKind:o.kind||'photograph',roi:o.roi||null})),landmarks:n,rmsBeforeNormalized:before,rmsAfterNormalized:fieldAfter,rmsAfterParametersNormalized:after,residualGeometry:'smooth-bounded-multiview-rbf',likenessApproved:false,execution:'browser-worker-wasm',limitations:['Подгонка ограничена анатомической моделью игры','Скрытые поверхности и текстура кожи не реконструируются','Сходство требует визуальной проверки и ручной доводки',...(generated?['Боковые сгенерированные ракурсы являются художественной оценкой, а не измерениями человека']:[])]}};
}

// Polar decomposition gives the same nearest orthogonal rotation as U @ Vt.
export function faceRotation(matrix){
 if(matrix.rows!==4||matrix.columns!==4||matrix.data.length!==16||!matrix.data.every(Number.isFinite))throw Error('Нет корректной матрицы поворота лица');
 // MediaPipe MatrixData uses column-major packed_data (also used by Three.js).
 let r=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>matrix.data[j*4+i]));
 for(let iteration=0;iteration<20;iteration++){
  const [a,b,c]=r[0],[d,e,f]=r[1],[g,h,i]=r[2],det=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
  if(Math.abs(det)<1e-12)throw Error('Вырожденная матрица поворота лица');
  const invT=[[e*i-f*h,f*g-d*i,d*h-e*g],[c*h-b*i,a*i-c*g,b*g-a*h],[b*f-c*e,c*d-a*f,a*e-b*d]].map(row=>row.map(v=>v/det));
  const next=r.map((row,p)=>row.map((v,q)=>(v+invT[p][q])/2));
  const difference=Math.max(...r.flatMap((row,p)=>row.map((v,q)=>Math.abs(v-next[p][q]))));r=next;if(difference<1e-12)break;
 }
 return r;
}

export function observationFromDetection(model,result,{view,width,height,hash,kind='photograph',roi=null}){
 if(result.faceLandmarks?.length!==1)throw Error(view+': нужно одно различимое лицо, без второго человека');
 const rotation=faceRotation(result.facialTransformationMatrixes?.[0]||{}),landmarks=result.faceLandmarks[0];
 const points=model.landmarks.map(p=>{const v=landmarks[p.id];if(!v)throw Error('Не хватает ориентиров лица');return [v.x*width/Math.max(width,height),v.y*height/Math.max(width,height)];});
 return {view,rotation,yaw:Math.atan2(rotation[0][2],rotation[2][2])*180/Math.PI,points,weights:model.landmarks.map(p=>p.weight*clamp(dot(p.normal,rotation[2]),.05,1)*(kind==='generated'?.55:1)),hash,kind,roi};
}
