import * as T from './vendor/three.module.js'
import {animate40} from './ir-player.js'
import {hz} from './stride47.js'
export function pose(a,frames,t,modern,angle,aspect,close=false){
 const p=frames[Math.round(t*hz)],e={...p.edge34};if(!modern)delete e.weight47;
 animate40(a,{...p,edge34:e});a.mesh.updateMatrixWorld(true);a.mesh.skeleton.update();
 const c=new T.PerspectiveCamera(32,aspect,.05,110),h=p.heading+angle,d=close?Math.max(2.84,2.4/aspect):Math.max(4.25,4.1/aspect)
 c.position.set(p.x+d*Math.cos(h),close?.76:1.44,p.z+d*Math.sin(h));c.lookAt(p.x,close?.56:.92,p.z);c.updateMatrixWorld()
 return c
}
