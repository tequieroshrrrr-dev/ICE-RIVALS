import * as T from './vendor/three.module.js';
import {createHairFibreMaterial} from './hair-fibre-material.js';
import {createShortFibreGroom} from './short-hair-fibres.js';
import {createScalpSampler, getHairStyle, makeHairGuide, hairGuidePoint, scalpHairline} from './hair-groom-shapes.js';

const distances = [0, 1.6, 4.5], clamp = T.MathUtils.clamp;
const randomSource = initial => {
  let seed = initial >>> 0;
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
};
const greying = params => clamp(Number(params.hairGray ?? (params.hair === 'ovechkin' ? .30 : 0)),0,1);
function cardMaterial() {
  const material = createHairFibreMaterial({color:'#ffffff',kind:'scalp',alpha:true});
  const compile = material.onBeforeCompile;
  material.roughness = .60; material.specularIntensity = .31;
  material.onBeforeCompile = shader => {
    compile?.(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>',
      '#include <common>\nattribute float groomEdge;\nvarying float vGroomEdge;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvGroomEdge = groomEdge;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying float vGroomEdge;').replace('#include <alphatest_fragment>',`
      float bundleU = fract(vMapUv.x * 8.);
      float bundleEdge = smoothstep(.015,.12,bundleU) * (1.-smoothstep(.88,.985,bundleU));
      diffuseColor.a *= vGroomEdge * bundleEdge;
      #include <alphatest_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'scalp-root-tip-feather-v1';
  return material;
}
function underlayMaterial(params) {
  const material = createHairFibreMaterial({color:'#ffffff', kind:'scalp', alpha:true});
  const compile = material.onBeforeCompile;
  material.name = 'hair-fibre-scalp-underlay';
  material.roughness = .68; material.anisotropy = .30; material.specularIntensity = .28;
  material.opacity = clamp(Number(params.hairDensity ?? 1),.25,1);
  const repeat = params.hair === 'buzz' ? 96 : 64;
  material.onBeforeCompile = shader => {
    compile?.(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>',
      '#include <common>\nattribute float groomEdge;\nvarying float vGroomEdge;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroomEdge = groomEdge;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying float vGroomEdge;')
      .replace('texture2D(map,vMapUv)', `texture2D(map,vec2((.20+.60*fract(vMapUv.x*${repeat.toFixed(1)}))/8.,.20+.58*fract(vMapUv.y*32.)))`)
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= smoothstep(0.,1.,vGroomEdge);\n#include <alphatest_fragment>');
  };
  material.customProgramCacheKey = () => 'scalp-alpha-underlay-v1-' + repeat;
  return material;
}

function appendUnderlay(sampler, params, base, head, arrays) {
  const {P, N, UV, C, J, W, I, E} = arrays;
  const signed = p => {
    let distance = Math.min(p.y - scalpHairline(p, params), p.y - 1.515);
    if (params.helmeted) distance = Math.min(distance, Math.max(
      Math.min(1.552 - p.y, Math.abs(p.x) - .054), Math.min(1.575 - p.y, -.026 - p.z)));
    return distance;
  };
  for (const triangle of sampler.surfaceTriangles) {
    const input = triangle.rest.map((r, i) => ({r, p:triangle.points[i], n:triangle.normals[i]}));
    const polygon = [];
    for (let i = 0; i < 3; i++) {
      const a = input[i], b = input[(i + 1) % 3], da = signed(a.r), db = signed(b.r);
      if (da >= 0) polygon.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        polygon.push({r:a.r.clone().lerp(b.r,t), p:a.p.clone().lerp(b.p,t), n:a.n.clone().lerp(b.n,t)});
      }
    }
    if (polygon.length < 3) continue;
    const start = P.length / 3;
    for (const vertex of polygon) {
      const n = vertex.n.clone().normalize(), p = vertex.p.clone().addScaledVector(n,.00038);
      const radial = vertex.r.clone().sub(new T.Vector3(0,1.565,.030)).normalize();
      P.push(p.x,p.y,p.z); N.push(n.x,n.y,n.z);
      UV.push(.5 + Math.atan2(radial.x,radial.z)/(Math.PI*2),Math.acos(clamp(radial.y,-1,1))/Math.PI);
      const temple = clamp(Math.abs(vertex.r.x)/.075,0,1)*(1-T.MathUtils.smoothstep(vertex.r.y,1.60,1.65));
      const tone = base.clone().lerp(new T.Color('#b0b2aa'),greying(params)*(.30+.35*temple)).multiplyScalar(.92);
      C.push(tone.r,tone.g,tone.b); J.push(head,0,0,0); W.push(1,0,0,0);
      E.push(clamp(signed(vertex.r)/.003,0,1));
    }
    for (let i = 1; i + 1 < polygon.length; i++) I.push(start,start+i,start+i+1);
  }
}
function buildGeometry(body, params, style, sampler, level, count) {
  const random = randomSource((params.hairSeed ?? 31072) + level * 16381);
  const steps = style.key === 'buzz' ? (level === 2 ? 1 : 2) : level === 0 ? Math.round(clamp(params.hairSteps ?? 5, 3, 5)) : level === 1 ? 3 : 2;
  const head = body.skeleton.bones.findIndex(bone => /^(head|mixamorighead)$/i.test(bone.name));
  if (head < 0) throw new Error('Scalp groom requires the existing head joint');
  const P = [], N = [], UV = [], C = [], J = [], W = [], I = [], E = [];
  const base = new T.Color(params.hairColor || '#30251e'), grey = new T.Color('#b0b2aa');
  let cards = 0, fibres = 0;
  const fineCount = level === 0 ? Math.min(180, Math.round(count * .24)) : level === 1 ? Math.round(count * .12) : 0;
  const addRibbon = (fine, index) => {
    let hit = null;
    for (let attempt = 0; attempt < (fine ? 7 : 3); attempt++) {
      hit = sampler.sample(random);
      if (!hit) continue;
      if (!fine || hit.rest.y - scalpHairline(hit.rest, params) < .013 || hit.normal.y < .35 || random() < .2) break;
    }
    if (!hit) return;
    const guide = makeHairGuide(hit, params, style, random, fine);
    guide.lift *= .86 + random()*.28;
    const segments = fine ? Math.min(steps, 4) : steps, begin = P.length / 3;
    const spread = level === 0 ? 1 : level === 1 ? 1.4 : 2;
    const width = fine ? .000035 + random() * .000040 :
      (style.key === 'buzz' ? .00045 + random()*.00045 : .0010 + random() * .0010) * spread;
    const tone = base.clone().multiplyScalar(.94 + random() * .13);
    const temple = (1-guide.top)*clamp(Math.abs(hit.rest.x)/.075,0,1);
    const grayChoice = random(), grayBlend = .6+random()*.32;
    if (grayChoice < greying(params)*(.82+.35*temple)) tone.lerp(grey,grayBlend);
    const lane = style.key === 'buzz' ? 4 : style.curl ? 2 : style.wave > .5 ? 2 : index % 5 === 0 ? 1 : 0;
    const path = Array.from({length:segments + 1}, (_, i) => hairGuidePoint(guide, i / segments, sampler));
    for (let j = 0; j <= segments; j++) {
      const t = j / segments, sample = path[j];
      const tangent = path[Math.min(segments, j + 1)].point.clone().sub(path[Math.max(0, j - 1)].point).normalize();
      const across = new T.Vector3().crossVectors(tangent, sample.normal);
      if (across.lengthSq() < 1e-10) across.copy(guide.across);
      across.normalize();
      // Tapered ribbons and fine silhouette hairs, without a solid scalp cap.
      const taper = fine ? Math.max(.018, (1 - t) ** .72) : (.65 + .35 * Math.sin(Math.PI * t)) * Math.max(.035, (1 - t) ** .45);
      const rootShade = .88 + .12 * T.MathUtils.smoothstep(t, 0, .38);
      for (const side of [-1, 1]) {
        const point = sample.point.clone().addScaledVector(across, width * taper * side);
        P.push(point.x, point.y, point.z); N.push(sample.normal.x, sample.normal.y, sample.normal.z);
        // Eight atlas lanes; root is at the bottom and tip at the top.
        UV.push((lane + (side < 0 ? .015 : .985)) / 8, .04 + .92 * t);
        C.push(tone.r * rootShade, tone.g * rootShade, tone.b * rootShade);
        J.push(head, 0, 0, 0); W.push(1, 0, 0, 0);
        E.push(fine ? 1 : (.22+.78*T.MathUtils.smoothstep(t,0,.18))*(1-T.MathUtils.smoothstep(t,.78,1)));
      }
      if (j) { const k = begin + j * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    if (fine) fibres++; else cards++;
  };
  for (let k = 0; k < count; k++) addRibbon(false, k);
  const cardIndices = I.length;
  for (let k = 0; k < fineCount; k++) addRibbon(true, k);
  const strandIndices = I.length - cardIndices, underlayStart = I.length;
  appendUnderlay(sampler,params,base,head,{P,N,UV,C,J,W,I,E});
  const geometry = new T.BufferGeometry();
  for (const [name, array, size, Type] of [
    ['position', P, 3, Float32Array], ['normal', N, 3, Float32Array], ['uv', UV, 2, Float32Array],
    ['color', C, 3, Float32Array], ['skinIndex', J, 4, Uint16Array], ['skinWeight', W, 4, Float32Array],
    ['groomEdge', E, 1, Float32Array]
  ]) geometry.setAttribute(name, new T.BufferAttribute(new Type(array), size));
  geometry.setIndex(I);
  geometry.addGroup(0, cardIndices, 0);
  if (strandIndices) geometry.addGroup(cardIndices, strandIndices, 1);
  geometry.addGroup(underlayStart,I.length-underlayStart,2);
  geometry.computeBoundingSphere();
  geometry.userData = {cards, fibres, triangles:I.length / 3, segments:steps,
    underlayTriangles:(I.length-underlayStart)/3,
    attachment:'barycentric-deformed-scalp'};
  return geometry;
}

export function createGroomedHair(body, params = {}) {
  if(params.hair==='ovechkin'&&body?.skeleton)return createShortFibreGroom(body,params);
  const group = new T.Group(), style = getHairStyle(params.hair);
  group.name = 'groomed-hair-' + style.key;
  group.userData.groomRevision = 3;
  if (!body?.skeleton || ['none', 'bald'].includes(params.hair)) {
    group.userData.setGroomLOD = () => 0; group.userData.updateLOD = () => 0;
    return group;
  }
  const sampler = createScalpSampler(body, params);
  const density = clamp(Number(params.hairDensity ?? 1), .25, 1.5);
  const requested = params.hairStrands > 0 ? params.hairStrands : params.helmeted ? 220 : 740;
  const count = clamp(Math.round(requested * density), 60, 1000);
  const counts = [count, Math.max(48, Math.round(count * .35)), Math.max(24, Math.round(count * .12))];
  const materials = [
    cardMaterial(),
    createHairFibreMaterial({color:'#ffffff', kind:'scalp', alpha:false}),
    underlayMaterial(params)
  ];
  const lod = new T.LOD();
  lod.name = 'scalp-fibres-lod';
  for (let level = 0; level < counts.length; level++) {
    const geometry = buildGeometry(body, params, style, sampler, level, counts[level]);
    const mesh = new T.SkinnedMesh(geometry, materials);
    mesh.name = 'scalp-' + style.key + '-' + ['near', 'mid', 'far'][level];
    mesh.bind(body.skeleton, body.bindMatrix.clone());
    mesh.frustumCulled = false; mesh.castShadow = level < 2; mesh.receiveShadow = false;
    mesh.userData.groomLOD = level;
    lod.addLevel(mesh, distances[level]);
  }
  group.add(lod);
  const setLevel = level => {
    const selected = clamp(Math.round(Number(level) || 0), 0, 2);
    lod._currentLevel = selected;
    lod.levels.forEach((entry, index) => { entry.object.visible = index === selected; });
    group.userData.currentLOD = selected;
    return selected;
  };
  const head = body.skeleton.bones.find(bone => /^(head|mixamorighead)$/i.test(bone.name));
  const origin = new T.Vector3(), view = new T.Vector3();
  const update = cameraOrDistance => {
    let distance;
    if (typeof cameraOrDistance === 'number') distance = cameraOrDistance;
    else if (cameraOrDistance?.getWorldPosition) {
      (head || body).getWorldPosition(origin);
      distance = cameraOrDistance.getWorldPosition(view).distanceTo(origin) / (cameraOrDistance.zoom || 1);
    } else return group.userData.currentLOD;
    return setLevel(distance < distances[1] ? 0 : distance < distances[2] ? 1 : 2);
  };
  // Three updates this LOD per render, measuring from the animated head.
  lod.update = update;
  group.userData.setGroomLOD = level => { lod.autoUpdate = false; return setLevel(level); };
  group.userData.updateLOD = update;
  group.userData.groomStats = lod.levels.map(entry => ({...entry.object.geometry.userData}));
  setLevel(params.helmeted ? 1 : 0);
  return group;
}
export function updateGroomLOD(group, cameraOrDistance) {
  return group?.userData?.updateLOD?.(cameraOrDistance) ?? 0;
}
