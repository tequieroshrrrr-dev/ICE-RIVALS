// Shared physical/pose dimensions in metres. +forward faces the playing area;
// rig-local +lateral is the catcher side, independent of the defended goal.
export const GOALIE_POST_PLAY=Object.freeze({
  depth:.30,centerInset:.21,engageDepth:1.9,exitDepth:2.25,
  facingLimit:1.28,postFacing:.85,turnRate:4.8,blendRate:8,
  nearFootX:.30,farFootX:.54,nearFootZ:-.10,
  stickForward:.58,stickLateral:.12,stickRadius:.13,
});

/** Event-free copy of the game's free-puck integration, using its real walls. */
export function predictGoaliePuck(puck,{goalX,dir,rink,postCollision,netCollision,rinkCollision,horizon=1.1},reuse){
  const result=reuse||{points:[],pool:[],body:{}},body=Object.assign(result.body,puck,{owner:null}),points=result.points,pool=result.pool;
  points.length=0;let time=0,goal=null;
  const record=()=>{const point=pool[points.length]||={};Object.assign(point,{x:body.x,z:body.z,y:body.y,vx:body.vx,vz:body.vz,vy:body.vy,time});points.push(point);};record();
  while(time<horizon-1e-9&&!goal){
    const frame=Math.min(1/60,horizon-time),count=Math.max(1,Math.ceil(Math.hypot(body.vx,body.vz)*frame/.24)),step=frame/count;
    for(let i=0;i<count&&!goal;i++){
      const oldX=body.x,oldZ=body.z,oldY=body.y,oldTime=time;
      body.x+=body.vx*step;body.z+=body.vz*step;body.y+=body.vy*step;body.vy-=9.81*step;
      if(body.y<rink.puckHalfHeight)body.y=rink.puckHalfHeight;
      const drag=Math.exp(-(body.y>rink.puckHalfHeight+.005?.025:.14)*step);body.vx*=drag;body.vz*=drag;
      const hit=postCollision(body,oldX,oldZ,oldY);
      if(hit){body.x=hit.x;body.y=hit.y;body.z=hit.z;}
      const plane=goalX-dir*rink.puckRadius,forward=(oldX-plane)*dir,after=(body.x-plane)*dir;
      if(forward>0&&after<=0&&body.vx*dir<0){
        const u=(plane-oldX)/(body.x-oldX),z=oldZ+(body.z-oldZ)*u,y=oldY+(body.y-oldY)*u;
        if(Math.abs(z)<=rink.goalHalfWidth-rink.puckRadius&&y>=rink.puckHalfHeight-1e-8&&y<=rink.goalHeight-rink.puckHalfHeight)goal={x:plane,z,y,time:oldTime+step*u};
      }
      if(hit){const dot=body.vx*hit.nx+body.vy*hit.ny+body.vz*hit.nz;if(dot<0){const impulse=dot*(1+hit.restitution);body.vx-=hit.nx*impulse;body.vy-=hit.ny*impulse;body.vz-=hit.nz*impulse;}body.x+=hit.nx*.00001;body.y+=hit.ny*.00001;body.z+=hit.nz*.00001;}
      time+=step;
      if(!goal){netCollision(body,rink.puckRadius,oldX,oldZ,oldY);if(body.y<=rink.puckHalfHeight+1e-8&&body.vy<0)body.vy=Math.abs(body.vy)>1.4?-body.vy*.22:0;rinkCollision(body,rink.puckRadius,.77);}
      record();
    }
  }
  result.goal=goal;return result;
}
export function goaliePuckAtDepth(prediction,depth,goalX,dir,after=0){
  const {points}=prediction;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];if(b.time<after||b.vx*dir>=0)continue;
    const da=(a.x-goalX)*dir,db=(b.x-goalX)*dir;
    if(da<depth||db>depth)continue;
    const u=(depth-da)/(db-da),interpolate=key=>a[key]+(b[key]-a[key])*u;
    if(interpolate('time')<after)continue;
    return{x:interpolate('x'),z:interpolate('z'),y:interpolate('y'),vx:interpolate('vx'),vz:interpolate('vz'),time:interpolate('time')-after};
  }
  return null;
}
