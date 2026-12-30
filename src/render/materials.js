/**
 * MALZEME KAYDI — mimari ve mobilya parçalarının `mat` anahtarlarını Three.js
 * materyallerine çevirir. Dokular prosedürel üretilir (harici görsel yok),
 * böylece ilk yükleme ağ beklemesi olmadan tamamlanır.
 *
 * Kalite profilleri dokuların çözünürlüğünü ve anizotropisini gerçekten değiştirir
 * (QUALITY / PERF gereksinimi): düşük profilde 128², yüksek profilde 512².
 */

import * as THREE from 'three';
import { MATERIAL_KEYS, EXTRA_MATERIAL_KEYS } from './material-keys.js';

function seededNoise(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function createMaterials({ textureSize = 512, anisotropy = 4 } = {}) {
  const size = textureSize;
  const paintings = [];

  function canvasTexture(painter, repeat = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { alpha: false });
    painter(ctx, size, seededNoise(812731));
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    paintings.push(texture);
    return texture;
  }

  const plaster = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#ddd7c9';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 14000; i += 1) {
      const a = 0.02 + random() * 0.03;
      ctx.fillStyle = random() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(80,74,62,${a})`;
      const px = random() * s;
      const py = random() * s;
      ctx.fillRect(px, py, 1 + random() * 2, 1 + random() * 2);
    }
  }, 2.5);

  const tile = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#77736a';
    ctx.fillRect(0, 0, s, s);
    const count = 5;
    const cell = s / count;
    for (let y = 0; y < count; y += 1) {
      for (let x = 0; x < count; x += 1) {
        ctx.fillStyle = random() > 0.4 ? '#c9c5b9' : '#d5d2c7';
        ctx.fillRect(x * cell + 2, y * cell + 2, cell - 4, cell - 4);
      }
    }
  });

  const wood = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#8b6747';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i += 1) {
      const y = random() * s;
      ctx.strokeStyle = random() > 0.5 ? 'rgba(46,26,14,0.16)' : 'rgba(232,196,146,0.13)';
      ctx.lineWidth = 1 + random() * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.3, y - 6, s * 0.7, y + 6, s, y + random() * 4 - 2);
      ctx.stroke();
    }
  }, 1.6);

  const fabric = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#6a746a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i += 1) {
      ctx.fillStyle = random() > 0.5 ? 'rgba(238,236,220,0.07)' : 'rgba(12,18,14,0.08)';
      ctx.fillRect(random() * s, random() * s, 1, 1);
    }
  }, 2);

  const grass = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#5c6b45';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 12000; i += 1) {
      ctx.fillStyle = random() > 0.5 ? 'rgba(120,140,90,0.4)' : 'rgba(60,72,44,0.4)';
      ctx.fillRect(random() * s, random() * s, 2, 2);
    }
  }, 8);

  // Mikro kabartma: ahşap damarı, fayans harcı ve beton yüzeyi düz kutu gibi
  // görünmesin. Tek gri gürültü dokusu tüm yüzeylerde bump olarak paylaşılır.
  const grain = canvasTexture((ctx, s, random) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 22000; i += 1) {
      const v = random() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${v},${v},${v},${0.05 + random() * 0.1})`;
      ctx.fillRect(random() * s, random() * s, 1 + random() * 2, 1 + random() * 2);
    }
  }, 3);

  const toledo = (color, roughness = 0.9, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });

  const materials = {
    wall: toledo(0xe9e2d4, 0.92, { map: plaster, bumpMap: grain, bumpScale: 0.012 }),
    wallDark: toledo(0x8f8272, 0.9),
    wallAccent: toledo(0xa8bcb0, 0.9, { map: plaster }),
    wallAccentWarm: toledo(0xc9a880, 0.9, { map: plaster }),
    facade: toledo(0xc7bda6, 0.86),
    trim: toledo(0x6e5a48, 0.7),
    sill: toledo(0xcfc6b6, 0.6),
    ceiling: toledo(0xf7f4ec, 0.95),
    concrete: toledo(0x9a978d, 0.88, { bumpMap: grain, bumpScale: 0.02 }),
    stone: toledo(0xa7a297, 0.78),
    terrazzo: toledo(0xd8cdbb, 0.55, { map: tile, bumpMap: grain, bumpScale: 0.008 }),
    tile: toledo(0xe2e8e4, 0.35, { map: tile, bumpMap: grain, bumpScale: 0.006 }),
    vinyl: toledo(0x7f8f86, 0.5),
    wood: toledo(0x9a6b43, 0.55, { map: wood, bumpMap: grain, bumpScale: 0.01 }),
    woodDark: toledo(0x5a4030, 0.6, { bumpMap: grain, bumpScale: 0.01 }),
    cork: toledo(0xb08a5a, 0.8),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa0a3, metalness: 0.75, roughness: 0.32 }),
    black: toledo(0x22262a, 0.45),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xf3f1ea, roughness: 0.18, clearcoat: 0.5, clearcoatRoughness: 0.15 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xd7e4e6, metalness: 0.9, roughness: 0.08 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xcfe0dd,
      metalness: 0,
      roughness: 0.08,
      transparent: true,
      opacity: 0.26,
      transmission: 0.5,
      thickness: 0.04,
      ior: 1.48,
      depthWrite: false,
      side: THREE.DoubleSide
    }),
    fabric: toledo(0xdcd6c6, 0.96, { map: fabric }),
    fabricBlue: toledo(0x5b7285, 0.96, { map: fabric }),
    rug: toledo(0x8a5a42, 0.95),
    rugAccent: toledo(0x9c8064, 0.95),
    paper: toledo(0xf5f3ea, 0.85),
    accent: toledo(0xc1663f, 0.6),
    plant: toledo(0x3f6b3a, 0.85),
    soil: toledo(0x4a3b2f, 0.95),
    lightPanel: new THREE.MeshStandardMaterial({ color: 0xfaf7ef, emissive: 0xfff0d2, emissiveIntensity: 1.6, roughness: 0.4 }),
    roof: toledo(0x6f6b63, 0.9),
    asphalt: toledo(0x4a4b4d, 0.95),
    grass: toledo(0x7f8f5f, 0.95, { map: grass }),

    // Kit nesneleri (Tur C) tek geometride vertex rengi taşır; bu dört materyal
    // malzeme grubunu temsil eder. Rengi vertex'ten alır (color = beyaz).
    kitSolid: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.72, metalness: 0.02 }),
    kitMetal: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.3, metalness: 0.82 }),
    kitGlass: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.1,
      metalness: 0,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide
    }),
    kitEmissive: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: 0xfff0d2, emissiveIntensity: 1.1, roughness: 0.5 })
  };

  const missing = [...MATERIAL_KEYS, ...EXTRA_MATERIAL_KEYS].filter((key) => !materials[key]);
  if (missing.length) {
    throw new Error(`Malzeme kaydı eksik: ${missing.join(', ')}`);
  }

  return {
    materials,
    keys: MATERIAL_KEYS,
    get(key) {
      return materials[key] || materials.concrete;
    },
    owns(material) {
      return Object.values(materials).includes(material);
    },
    dispose() {
      for (const texture of paintings) texture.dispose();
      for (const material of new Set(Object.values(materials))) {
        if (material.map && !paintings.includes(material.map)) material.map.dispose();
        material.dispose();
      }
      paintings.length = 0;
    }
  };
}
