const semantic=/^(ScannedBoot(Left|Right)|SteelRunner(Left|Right)|HelmetFastener_\d+|HelmetShell_.*|HelmetSide_.*|Chinstrap_Original)$/;
export function equipmentLODKey(mesh){let anchor=mesh;while(anchor&&!semantic.test(anchor.name||''))anchor=anchor.parent;if(!anchor)return null;const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];return anchor.name+'|'+materials.map(m=>m?.name||'').join(',');}
export function tagEquipmentLOD(root){root.traverse(o=>{if(o.isMesh){const key=equipmentLODKey(o);if(key)o.userData.equipmentLODKey=key;}});}
