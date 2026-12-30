/**
 * MALZEME RENK PALETİ — DOM'suz saf veri.
 *
 * Hem `src/render/materials.js` (Three.js materyalleri) hem de
 * `src/world/kit-geometry.js` (vertex rengi üreten GLB/instancing hattı) aynı
 * renkleri buradan alır. Böylece kit nesneleri ile primitif mobilya arasında
 * renk kayması olmaz ve debug HUD/testler paleti Node'da okuyabilir.
 */

export const PALETTE = Object.freeze({
  accent: 0xc1663f,
  asphalt: 0x4a4b4d,
  black: 0x22262a,
  ceiling: 0xf7f4ec,
  ceramic: 0xf3f1ea,
  concrete: 0x9a978d,
  cork: 0xb08a5a,
  fabric: 0xdcd6c6,
  fabricBlue: 0x5b7285,
  facade: 0xc7bda6,
  glass: 0xcfe0dd,
  grass: 0x7f8f5f,
  lightPanel: 0xfaf7ef,
  metal: 0x9aa0a3,
  mirror: 0xd7e4e6,
  paper: 0xf5f3ea,
  plant: 0x3f6b3a,
  roof: 0x6f6b63,
  rug: 0x8a5a42,
  rugAccent: 0x9c8064,
  sill: 0xcfc6b6,
  soil: 0x4a3b2f,
  stone: 0xa7a297,
  stairTread: 0xa4713f,
  stairRiser: 0xc9c1b0,
  terrazzo: 0xd8cdbb,
  tile: 0xe2e8e4,
  trim: 0x6e5a48,
  vinyl: 0x7f8f86,
  wall: 0xe9e2d4,
  wallAccent: 0xa8bcb0,
  wallAccentWarm: 0xc9a880,
  wood: 0x9a6b43,
  woodDark: 0x5a4030,
  wallDark: 0x8f8272,

  // NPC / karakter renkleri (Tur D). Kit hattı bunları da kullanabilir.
  skin: 0xd7a074,
  skinAlt: 0xb87d55,
  skinPale: 0xe7c0a2,
  hair: 0x241a14,
  hairWarm: 0x402a1c,
  eyeWhite: 0xf2f0ea,
  iris: 0x3b2e24,
  lips: 0xb0685c,
  uniform: 0x2f4150,
  uniformAlt: 0x415f70,
  shirt: 0xd8dde2,
  shoes: 0x1d2124
});

/** 0xRRGGBB → [0..1, 0..1, 0..1] (sRGB uzayında, GLB COLOR_0 için lineer değil). */
export function rgbOf(key) {
  const hex = PALETTE[key] ?? PALETTE.concrete;
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

/**
 * Kit nesnelerinde metal görünümü için malzeme grupları.
 * Tek bir vertex-renkli materyal yerine 3 grup kullanılır: parlak metal,
 * yarı saydam cam ve mat gövde — böylece çekmece kulpu ile dolap gövdesi
 * aynı parlaklıkta görünmez.
 */
export const KIT_GROUPS = Object.freeze(['solid', 'metal', 'glass', 'emissive']);

export function kitGroupOf(key) {
  if (key === 'metal' || key === 'mirror') return 'metal';
  if (key === 'glass') return 'glass';
  if (key === 'lightPanel') return 'emissive';
  return 'solid';
}
