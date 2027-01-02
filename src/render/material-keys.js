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
  'windowGlass',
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

/**
 * Çift taraflı shader politikası (ALAN 19): pencere camı içeriden ve dışarıdan
 * görüldüğü için iki yüzlüdür; mobilya camı (dolap kapağı, duş kabini) tek yüzlüdür.
 * Böylece gereksiz çift taraflı çizim yapılmaz.
 */
export const MATERIAL_SIDE_POLICY = Object.freeze({
  windowGlass: 'double',
  glass: 'front'
});
