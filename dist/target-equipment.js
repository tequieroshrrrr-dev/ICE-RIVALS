import * as THREE from './vendor/three.module.js';
import {RINK} from './rink.js';
import {TARGETS} from './target-practice.js';

// Discs and braces use the same coordinates and radii as targetAt().
export function createTargetEquipment(){
 const group=new THREE.Group();group.visible=false;
 const targets=TARGETS.map(t=>{
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(t.radius,t.radius,.035,32),new THREE.MeshStandardMaterial({color:0xe8eef4,roughness:.55,metalness:.2,transparent:true,opacity:1}));mesh.rotation.z=Math.PI/2;mesh.position.set(0,t.y,t.z);group.add(mesh);
  const rings=[-.019,.019].map(x=>{const ring=new THREE.Mesh(new THREE.RingGeometry(t.radius*.58,t.radius*.8,32),new THREE.MeshBasicMaterial({color:0xb72b2b,side:THREE.DoubleSide}));ring.rotation.y=Math.PI/2;ring.position.set(x,t.y,t.z);group.add(ring);return ring;});
  const postZ=Math.sign(t.z)*RINK.goalHalfWidth,length=Math.abs(postZ-t.z),brace=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,length,8),new THREE.MeshStandardMaterial({color:0x83919a,metalness:.65,roughness:.4}));brace.rotation.x=Math.PI/2;brace.position.set(0,t.y,(postZ+t.z)/2);group.add(brace);return {mesh,rings,brace};
 });
 return {group,targets};
}
