/**
 * KİT GEOMETRİSİ — kit parçalarını tek bir vertex-renkli üçgen öbeğine çevirir.
 *
 * Neden var: primitif mobilya hattı her parçayı bir kutu/silindir instance'ı
 * olarak çiziyor; bu yüzden konik bacak, küre abajur, eğimli sırt gibi şekiller
 * ifade edilemiyordu. Kit hattı parçaları **malzeme grubuna** göre birleştirip
 * tek `InstancedMesh` ile çizer: şekil zenginliği artar, çizim çağrısı artmaz.
 *
 * Saf modül (Three.js yok): Node testlerinde ve GLB yazıcısında aynı kod çalışır.
 */

import { rgbOf, kitGroupOf, KIT_GROUPS } from '../render/palette.js';

const CYL_SEGMENTS = 14;
const SPHERE_LAT = 5;
const SPHERE_LON = 8;

function identityGroup() {
  return { positions: [], normals: [], colors: [], indices: [] };
}

function applyEuler(x, y, z, rot) {
  if (!rot) return [x, y, z];
  const [rx, ry, rz] = rot;
  // Z → Y → X sırası; mobilya parçalarında küçük açılar kullanılıyor.
  let out = [x, y, z];
  if (rz) {
    const c = Math.cos(rz);
    const s = Math.sin(rz);
    out = [out[0] * c - out[1] * s, out[0] * s + out[1] * c, out[2]];
  }
  if (ry) {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    out = [out[0] * c + out[2] * s, out[1], -out[0] * s + out[2] * c];
  }
  if (rx) {
    const c = Math.cos(rx);
    const s = Math.sin(rx);
    out = [out[0], out[1] * c - out[2] * s, out[1] * s + out[2] * c];
  }
  return out;
}

function pushVertex(group, position, normal, color, offset) {
  group.positions.push(position[0] + offset[0], position[1] + offset[1], position[2] + offset[2]);
  group.normals.push(normal[0], normal[1], normal[2]);
  group.colors.push(color[0], color[1], color[2]);
  return group.positions.length / 3 - 1;
}

function addBox(group, size, offset, color, rot) {
  const [sx, sy, sz] = size;
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const faces = [
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], d: [0, 0, hz] },
    { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], d: [0, 0, -hz] },
    { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], d: [hx, 0, 0] },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], d: [-hx, 0, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], d: [0, hy, 0] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], d: [0, -hy, 0] }
  ];
  for (const face of faces) {
    const normal = applyEuler(face.n[0], face.n[1], face.n[2], rot);
    const corners = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ];
    const base = group.positions.length / 3;
    // Yüz düzleminde yarı-genişlikler: d + u·(halfU·cu) + v·(halfV·cv)
    const halfU = face.n[0] !== 0 ? hz : hx;
    const halfV = face.n[1] !== 0 ? hz : hy;
    for (const [cu, cv] of corners) {
      const point = [
        face.d[0] + face.u[0] * halfU * cu + face.v[0] * halfV * cv,
        face.d[1] + face.u[1] * halfU * cu + face.v[1] * halfV * cv,
        face.d[2] + face.u[2] * halfU * cu + face.v[2] * halfV * cv
      ];
      pushVertex(group, applyEuler(point[0], point[1], point[2], rot), normal, color, offset);
    }
    group.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function addCylinder(group, radiusBottom, radiusTop, height, offset, color, rot, segments = CYL_SEGMENTS) {
  const hy = height / 2;
  const ringBottom = [];
  const ringTop = [];
  const slope = (radiusBottom - radiusTop) / Math.max(height, 1e-6);
  for (let i = 0; i <= segments; i += 1) {
    const a = (i / segments) * Math.PI * 2;
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    const nx = cx;
    const ny = slope;
    const nz = cz;
    const len = Math.hypot(nx, ny, nz) || 1;
    const normal = applyEuler(nx / len, ny / len, nz / len, rot);
    ringBottom.push(
      pushVertex(group, applyEuler(cx * radiusBottom, -hy, cz * radiusBottom, rot), normal, color, offset)
    );
    ringTop.push(
      pushVertex(group, applyEuler(cx * radiusTop, hy, cz * radiusTop, rot), normal, color, offset)
    );
  }
  for (let i = 0; i < segments; i += 1) {
    const b0 = ringBottom[i];
    const b1 = ringBottom[i + 1];
    const t0 = ringTop[i];
    const t1 = ringTop[i + 1];
    group.indices.push(b0, t0, t1, b0, t1, b1);
  }
  // Kapaklar (düz normal, ayrı vertex)
  for (const [y, radius, sign] of [
    [hy, radiusTop, 1],
    [-hy, radiusBottom, -1]
  ]) {
    if (radius <= 1e-5) continue;
    const normal = applyEuler(0, sign, 0, rot);
    const center = pushVertex(group, applyEuler(0, y, 0, rot), normal, color, offset);
    const ring = [];
    for (let i = 0; i <= segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      ring.push(
        pushVertex(
          group,
          applyEuler(Math.cos(a) * radius, y, Math.sin(a) * radius, rot),
          normal,
          color,
          offset
        )
      );
    }
    for (let i = 0; i < segments; i += 1) {
      if (sign > 0) group.indices.push(center, ring[i + 1], ring[i]);
      else group.indices.push(center, ring[i], ring[i + 1]);
    }
  }
}

function addEllipsoid(group, radii, offset, color, rot = null, seg = null) {
  // Eksenlere göre ölçeklenmiş küre: göğüs, kalça, baldır gibi organik
  // hacimler kutu/tek yarıçaplı küreyle ifade edilemiyordu.
  const [rx, ry, rz] = radii;
  const ring = [];
  // Bölüntü sayısı parça başına ezilebilir (NPC gibi organik hacimler daha
  // yumuşak; mobilya varsayılan 6×12'de kalır → üçgen bütçesi korunur).
  const ELLIPSOID_LAT = seg ? seg[0] : 6;
  const ELLIPSOID_LON = seg ? seg[1] : 12;
  for (let lat = 0; lat <= ELLIPSOID_LAT; lat += 1) {
    const phi = (lat / ELLIPSOID_LAT) * Math.PI;
    const row = [];
    for (let lon = 0; lon < ELLIPSOID_LON; lon += 1) {
      const theta = (lon / ELLIPSOID_LON) * Math.PI * 2;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);
      row.push(
        pushVertex(
          group,
          applyEuler(nx * rx, ny * ry, nz * rz, rot),
          // Normal, elipsoidin yüzey normaliyle ölçeklenir (1/r²).
          applyEuler(nx / Math.max(rx, 1e-6), ny / Math.max(ry, 1e-6), nz / Math.max(rz, 1e-6), rot),
          color,
          offset
        )
      );
    }
    ring.push(row);
  }
  const ringCount = ELLIPSOID_LAT;
  const lonCount = ELLIPSOID_LON;
  for (let lat = 0; lat < ringCount; lat += 1) {
    for (let lon = 0; lon < lonCount; lon += 1) {
      const a = ring[lat][lon];
      const b = ring[lat + 1][lon];
      const c = ring[lat + 1][(lon + 1) % lonCount];
      const d = ring[lat][(lon + 1) % lonCount];
      group.indices.push(a, b, c, a, c, d);
    }
  }
  return group;
}

function addSphere(group, radius, offset, color, rot = null, squashY = 1, seg = null) {
  const ring = [];
  const latCount = seg ? seg[0] : SPHERE_LAT;
  const lonCount = seg ? seg[1] : SPHERE_LON;
  for (let lat = 0; lat <= latCount; lat += 1) {
    const phi = (lat / latCount) * Math.PI;
    const row = [];
    for (let lon = 0; lon <= lonCount; lon += 1) {
      const theta = (lon / lonCount) * Math.PI * 2;
      const nx = Math.sin(phi) * Math.cos(theta);
      const ny = Math.cos(phi);
      const nz = Math.sin(phi) * Math.sin(theta);
      row.push(
        pushVertex(
          group,
          applyEuler(nx * radius, ny * radius * squashY, nz * radius, rot),
          applyEuler(nx, ny, nz, rot),
          color,
          offset
        )
      );
    }
    ring.push(row);
  }
  for (let lat = 0; lat < latCount; lat += 1) {
    for (let lon = 0; lon < lonCount; lon += 1) {
      const a = ring[lat][lon];
      const b = ring[lat + 1][lon];
      const c = ring[lat + 1][lon + 1];
      const d = ring[lat][lon + 1];
      group.indices.push(a, b, c, a, c, d);
    }
  }
}

/**
 * Kit parçalarını malzeme gruplarına göre tek geometriye çevirir.
 * @param {Array} parts [{shape:'box'|'cyl'|'sphere'|'ellipsoid', mat, c, s|r, rot?, seg?, squash?}]
 * @returns {{groups: Array<{name, positions, normals, colors, indices, triCount}>, triCount, bbox}}
 */
export function buildKitGeometry(parts) {
  const groups = new Map();
  for (const name of KIT_GROUPS) groups.set(name, identityGroup());

  for (const part of parts) {
    const group = groups.get(kitGroupOf(part.mat));
    const color = part.color ? part.color : rgbOf(part.mat);
    const offset = part.c || [0, 0, 0];
    const rot = part.rot || null;
    if (part.shape === 'cyl') {
      // `cylSeg`: ince parçalarda (parmak, köprücük) çevre bölüntüsünü düşürür.
      addCylinder(
        group,
        part.r ?? 0.1,
        part.rTop ?? part.r ?? 0.1,
        part.h ?? 0.1,
        offset,
        color,
        rot,
        part.cylSeg ?? CYL_SEGMENTS
      );
    } else if (part.shape === 'sphere') {
      addSphere(group, part.r ?? 0.1, offset, color, rot, part.squash ?? 1, part.seg || null);
    } else if (part.shape === 'ellipsoid') {
      const r = part.r ?? [0.1, 0.1, 0.1];
      addEllipsoid(group, Array.isArray(r) ? r : [r, r, r], offset, color, rot, part.seg || null);
    } else {
      addBox(group, part.s || [0.1, 0.1, 0.1], offset, color, rot);
    }
  }

  const out = [];
  let triCount = 0;
  const bbox = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const [name, group] of groups) {
    const tris = group.indices.length / 3;
    if (!tris) continue;
    for (let i = 0; i < group.positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        const value = group.positions[i + axis];
        bbox.min[axis] = Math.min(bbox.min[axis], value);
        bbox.max[axis] = Math.max(bbox.max[axis], value);
      }
    }
    out.push({
      name,
      positions: group.positions,
      normals: group.normals,
      colors: group.colors,
      indices: group.indices,
      triCount: tris
    });
    triCount += tris;
  }
  if (!out.length) return { groups: [], triCount: 0, bbox: { min: [0, 0, 0], max: [0, 0, 0] } };
  return { groups: out, triCount, bbox };
}

/** Debug/test: geometrinin eksen hizalı sınırları. */
export function geometryBounds(geometry) {
  return geometry.bbox;
}
