/**
 * MALZEME ANAHTARLARI — mimari ve mobilya üreticilerinin kullanabileceği tek liste.
 * Node testleri DOM/WebGL olmadan bu listeyi doğrular; render/materials.js da
 * kaydın bu listeyi eksiksiz karşıladığını kontrol eder.
 */

export const MATERIAL_KEYS = Object.freeze([
  'accent',
  'asphalt',
  'black',
  'ceiling',
  'ceramic',
  'concrete',
  'cork',
  'fabric',
  'fabricBlue',
  'facade',
  'glass',
  'grass',
  'lightPanel',
  'metal',
  'mirror',
  'paper',
  'plant',
  'roof',
  'rug',
  'rugAccent',
  'sill',
  'soil',
  'stairRiser',
  'stairTread',
  'stone',
  'terrazzo',
  'tile',
  'trim',
  'vinyl',
  'wall',
  'wallAccent',
  'wallAccentWarm',
  'wood',
  'woodDark'
]);

export const EXTRA_MATERIAL_KEYS = Object.freeze(['wallDark', 'kitSolid', 'kitMetal', 'kitGlass', 'kitEmissive']);
