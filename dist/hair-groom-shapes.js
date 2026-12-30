import * as T from './vendor/three.module.js';

// Region tests use the original rig. Visible roots and guides use fitted skin.
export const SCALP_ORIGIN = new T.Vector3(0, 1.565, .030);
const clamp = T.MathUtils.clamp;
const presets = {
  short:    {top:.030, side:.014, nape:.018, lift:.65, sweep:.20, wave:0},
  buzz:     {top:.003, side:.002, nape:.003, lift:.16, sweep:.10, wave:0},
  crop:     {top:.027, side:.009, nape:.012, lift:.38, sweep:0, wave:.3, forward:true},
  swept:    {top:.046, side:.022, nape:.025, lift:1, sweep:.35, wave:.2},
  sidepart: {top:.052, side:.022, nape:.026, lift:.9, sweep:.85, wave:.2, part:true},
  mcdavid:  {top:.057, side:.027, nape:.034, lift:1.05, sweep:.55, wave:.45, part:true},
  ovechkin: {top:.016, side:.009, nape:.012, lift:.38, sweep:.15, wave:.18},
  wavy:     {top:.049, side:.033, nape:.045, lift:.95, sweep:.25, wave:1},
  curls:    {top:.042, side:.029, nape:.036, lift:1.1, sweep:.10, wave:1.7, curl:true},
  flow:     {top:.060, side:.049, nape:.075, lift:.85, sweep:.30, wave:.65},
  long:     {top:.075, side:.075, nape:.105, lift:.9, sweep:.25, wave:.8},
  mullet:   {top:.040, side:.011, nape:.092, lift:.8, sweep:.15, wave:.7},
  receding: {top:.028, side:.015, nape:.021, lift:.6, sweep:.25, wave:.1}
};
export function getHairStyle(name = 'short') {
  const key = name === 'price' ? 'sidepart' : name;
  return {...(presets[key] || presets.short), key};
}
export function scalpHairline(p, params = {}) {
  const angle = Math.atan2(p.x, p.z - SCALP_ORIGIN.z);
  const front = Math.max(0, Math.cos(angle)), back = Math.max(0, -Math.cos(angle)), sides = Math.sin(angle) ** 2;
  const recession = params.hair === 'receding' ? .010 * front + .010 * sides * front :
    params.naturalShortGroom ? .010*sides*front-.0015*Math.exp(-((angle/.22)**2)) : 0;
  const edge = params.smoothHairline ? 0 : .0009 * Math.sin(angle * 11) + .0005 * Math.sin(angle * 29);
  return 1.54 + front * (.083 + (params.hairlineMM || 0) * .001)
    - back * (.006 + (params.napeHairMM || 0) * .001)
    + sides * (params.sideHairMM || 0) * .001 + recession + edge;
}
export function helmetScalpVisible(p) {
  return (p.y < 1.552 && Math.abs(p.x) > .054) || (p.y < 1.575 && p.z < -.026);
}
const onEar = (p,params={}) => params.naturalShortGroom?
  Math.abs(p.x)>.068&&((p.y-1.538)/.032)**2+((p.z-.024)/.026)**2<1:
  Math.abs(p.x) > .064 && p.y < 1.585 && p.y > 1.495 && p.z > -.002 && p.z < .060;
function naturalEarDistance(p) {
  // Continuous outside distance to the curved ear region, in metres. Keeping
  // this continuous lets root probability feather the boundary rather than
  // cutting a polygon-sized bite out of the scalp along source triangle edges.
  const radius=Math.hypot((p.y-1.538)/.032,(p.z-.024)/.026);
  return Math.max(.068-Math.abs(p.x),(radius-1)*.026-.0015);
}
export function scalpSignedDistance(p,params={}) {
  let d = Math.min(p.y-scalpHairline(p,params),p.y-1.515);
  if (params.naturalShortGroom) {
    const taper=T.MathUtils.smoothstep(p.y,1.535,1.579),center=.071+.16*(p.y-1.54),halfWidth=.003+.009*taper;
    const sideburn = Math.min(p.y-1.535,1.605-p.y,Math.abs(p.x)-.051,.086-Math.abs(p.x),halfWidth-Math.abs(p.z-center));
    d = Math.max(d,sideburn);
  }
  if (params.helmeted) d = Math.min(d,Math.max(
    Math.min(1.552-p.y,Math.abs(p.x)-.054),Math.min(1.575-p.y,-.026-p.z)));
  return params.naturalShortGroom?Math.min(d,naturalEarDistance(p)):onEar(p,params)?-.1:d;
}
export function inScalpRegion(p, params = {}) {
  if(params.naturalShortGroom)return scalpSignedDistance(p,params)>-.0025;
  return p.y > scalpHairline(p, params) && p.y > 1.515
    && !onEar(p)
    && (!params.helmeted || helmetScalpVisible(p));
}
const pointFrom = (attribute, index) => new T.Vector3().fromBufferAttribute(attribute, index);

// Area-weighted roots and an angular grid avoid full-mesh raycasts per guide.
// Projection transfers rest-space barycentrics onto the actual deformed head.
export function createScalpSampler(body, params = {}) {
  const geometry = body.geometry, position = geometry.attributes.position;
  const rest = geometry.attributes.faceReferencePosition || geometry.attributes.scanBasePosition || position;
  const normal = geometry.attributes.normal;
  const indices = geometry.index?.array || Array.from({length:position.count}, (_, i) => i);
  const triangles = [], roots = [], columns = 32, rows = 20;
  const grid = Array.from({length:columns * rows}, () => []);
  let area = 0;
  const angles = point => {
    const d = point.clone().sub(SCALP_ORIGIN).normalize();
    return [Math.atan2(d.x, d.z), Math.acos(clamp(d.y, -1, 1))];
  };
  const interpolate = (tri, barycentric) => {
    const point = new T.Vector3(), original = new T.Vector3(), outward = new T.Vector3();
    for (let k = 0; k < 3; k++) {
      point.addScaledVector(tri.points[k], barycentric[k]);
      original.addScaledVector(tri.rest[k], barycentric[k]);
      outward.addScaledVector(tri.normals[k], barycentric[k]);
    }
    if (outward.lengthSq() < 1e-12) outward.copy(tri.faceNormal);
    outward.normalize();
    if (outward.dot(original.clone().sub(SCALP_ORIGIN)) < 0) outward.negate();
    return {point, rest:original, normal:outward, indices:tri.ids, barycentric};
  };
  for (let i = 0; i < indices.length; i += 3) {
    const ids = [indices[i], indices[i + 1], indices[i + 2]];
    if (ids.some(id => rest.getY(id) < 1.48 || Math.abs(rest.getX(id)) > .12)) continue;
    const original = ids.map(id => pointFrom(rest, id)), points = ids.map(id => pointFrom(position, id));
    const centroid = original[0].clone().add(original[1]).add(original[2]).multiplyScalar(1 / 3);
    if (!params.naturalShortGroom&&onEar(centroid,params)) continue;
    const faceNormal = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0]));
    const size = faceNormal.length() * .5;
    if (size < 1e-12) continue;
    const tri = {ids, rest:original, points, faceNormal:faceNormal.normalize(),
      normals:normal ? ids.map(id => pointFrom(normal, id)) : [faceNormal, faceNormal, faceNormal]};
    // A partially valid triangle must never disappear because its centroid
    // happens to be over an ear. Natural grooms sample the complete head and
    // accept or reject each exact barycentric root against the smooth mask.
    if (params.naturalShortGroom || original.some(p => inScalpRegion(p, params)) || inScalpRegion(centroid, params)) {
      area += size; roots.push({tri, area});
    }
    triangles.push(tri);
    const spherical = original.map(angles), centerAngle = angles(centroid)[0];
    const azimuth = spherical.map(([a]) => centerAngle + Math.atan2(Math.sin(a - centerAngle), Math.cos(a - centerAngle)));
    let minX = Math.floor((Math.min(...azimuth) + Math.PI) / (2 * Math.PI) * columns) - 1;
    let maxX = Math.floor((Math.max(...azimuth) + Math.PI) / (2 * Math.PI) * columns) + 1;
    const minY = Math.max(0, Math.floor(Math.min(...spherical.map(a => a[1])) / Math.PI * rows) - 1);
    const maxY = Math.min(rows - 1, Math.floor(Math.max(...spherical.map(a => a[1])) / Math.PI * rows) + 1);
    if (minY === 0) { minX = 0; maxX = columns - 1; }
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      grid[y * columns + ((x % columns + columns) % columns)].push(tri);
    }
  }
  const sample = random => {
    if (!roots.length) return null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const wanted = random() * area;
      let low = 0, high = roots.length - 1;
      while (low < high) { const mid = (low + high) >> 1; if (roots[mid].area < wanted) low = mid + 1; else high = mid; }
      const s = Math.sqrt(random()), q = random();
      const hit = interpolate(roots[low].tri, [1 - s, s * (1 - q), s * q]);
      if (inScalpRegion(hit.rest, params)) return hit;
    }
    return null;
  };
  const ray = new T.Ray(), intersection = new T.Vector3(), barycentric = new T.Vector3();
  const project = (referencePoint, fallback) => {
    const direction = referencePoint.clone().sub(SCALP_ORIGIN).normalize();
    const a = Math.atan2(direction.x, direction.z), b = Math.acos(clamp(direction.y, -1, 1));
    const x = ((Math.floor((a + Math.PI) / (2 * Math.PI) * columns) % columns) + columns) % columns;
    const y = Math.min(rows - 1, Math.floor(b / Math.PI * rows));
    ray.set(SCALP_ORIGIN, direction);
    let best = null, distance = -Infinity;
    for (const tri of grid[y * columns + x]) {
      if (!ray.intersectTriangle(...tri.rest, false, intersection)) continue;
      const d = intersection.distanceToSquared(SCALP_ORIGIN);
      if (d <= distance) continue;
      T.Triangle.getBarycoord(intersection, ...tri.rest, barycentric);
      best = interpolate(tri, barycentric.toArray()); distance = d;
    }
    return best || fallback;
  };
  return {sample, project, area, triangleCount:triangles.length, surfaceTriangles:triangles};
}

export function makeHairGuide(hit, params, style, random, fine = false) {
  const r = hit.rest, n = r.clone().sub(SCALP_ORIGIN).normalize();
  const top = T.MathUtils.smoothstep(n.y, .25, .7), back = T.MathUtils.smoothstep(-n.z, .1, .7);
  let length = T.MathUtils.lerp(style.side, style.top, top);
  length = T.MathUtils.lerp(length, style.nape, back * (1 - top)) * (.72 + random() * .48);
  const volume = clamp(Number(params.hairHeightMM ?? 8), 0, 28) * .001;
  length *= .7 + Math.min(1.25, volume / .008) * .3;
  if (params.helmeted && !back) length = Math.min(length, .014);
  const side = params.partSide || .6, partX = -Math.sign(side) * (.012 + .020 * Math.abs(side));
  const partDirection = style.part ? (r.x > partX ? 1 : -1) : 1;
  const flow = new T.Vector3(style.sweep * partDirection * top + Math.sign(r.x) * .08,
    -(1 - top) * .95 + (style.forward ? 0 : .04), style.forward ? 1 : -.8 - top * .3);
  const crown = Math.exp(-((r.x / .030) ** 2 + ((r.z + .008) / .035) ** 2)) * top;
  flow.x += -.28 * crown * (r.z + .008) / .035;
  flow.z += .28 * crown * r.x / .030;
  flow.addScaledVector(n, -flow.dot(n));
  if (flow.lengthSq() < 1e-8) flow.set(1, 0, 0).addScaledVector(n, -n.x);
  flow.normalize();
  const across = new T.Vector3().crossVectors(flow, n).normalize();
  const phase = random() * Math.PI * 2, wave = style.wave * (.0011 + random() * .0007);
  const lift = style.key === 'buzz' ? Math.min(volume, .0015) : volume * style.lift * (.45 + .55 * top);
  return {length, top, back, flow, across, phase, wave, lift:params.helmeted ? Math.min(lift, .0018) : lift,
    fine, root:hit, curl:style.curl, forward:style.forward,
    tipLift:fine ? .0006 + random() * .0018 : .00035 + random() * .00065};
}
export function hairGuidePoint(guide, t, sampler) {
  const {root, flow, across} = guide, waves = guide.curl ? 3.2 : 1.15;
  const lateral = (Math.sin(t * Math.PI * 2 * waves + guide.phase) - Math.sin(guide.phase))
    * guide.wave * Math.sin(t * Math.PI * .7);
  const reference = root.rest.clone().addScaledVector(flow, guide.length * t).addScaledVector(across, lateral);
  const surface = t === 0 ? root : sampler.project(reference, root);
  const lift = .00022 + guide.lift * Math.sin(t * Math.PI * .84) + guide.tipLift * t * t;
  const point = surface.point.clone().addScaledVector(surface.normal, lift);
  if (guide.length > .045 && guide.back > .4 && guide.top < .6) {
    const drop = guide.length * .48 * T.MathUtils.smoothstep(t, .45, 1);
    point.y -= drop; point.z -= drop * .12;
  }
  return {point, normal:surface.normal, rest:surface.rest};
}
