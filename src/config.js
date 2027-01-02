/**
 * Merkezi yapılandırma — tek ölçü kaynağı.
 *
 * SÖZLEŞME
 * - Dünya birimi: 1 Three.js birimi = 1 metre. Bütün ölçüler metredir.
 * - Koordinat sistemi: Y yukarı, +X doğu, +Z güney. Bina kuzeyi -Z'dir.
 * - Kat kotları Y üzerinden yönetilir; kat yüksekliği bitmiş zemin kotları arasıdır.
 *
 * Ölçü güvenilirliği: Aşağıdaki kat yüksekliği, koridor genişliği ve kapı ölçüleri
 * kullanıcı fotoğrafı/planı ile doğrulanmamıştır; BLOKOUT VARSAYIMIDIR.
 * Bu değerler docs/architecture-assumptions.md içinde "geçici" olarak işaretlidir.
 */

export const VERSION = '2026.12.31-r26';
export const CACHE_TAG = 'yurt-2026-12-31-r26';
export const UNIT = 'meter';

export const BUILDING = Object.freeze({
  id: 'abdulhamid-han-fen-lisesi-pansiyonu',
  name: 'Abdülhamid Han Fen Lisesi Pansiyonu',
  shortName: 'Yurt Simülatör',
  floorHeight: 3.2, // geçici (blokout)
  slabThickness: 0.22,
  wallThickness: Object.freeze({ interior: 0.12, exterior: 0.32 }),
  parapetHeight: 0.85,
  roofThickness: 0.24,
  // Geçici ölçüler — mimari referansla doğrulanacak
  doorHeight: 2.1,
  doorWidth: 0.95,
  doubleDoorWidth: 1.7,
  entranceDoorWidth: 2.0,
  window: Object.freeze({ sill: 0.95, height: 1.5, width: 1.6 }),
  corridorWidth: 2.3,
  stair: Object.freeze({
    riseCount: 16, // kat başına basamak sayısı (8 + 8)
    flightWidth: 2.2,
    parapetThickness: 0.16,
    landingDepth: 1.2,
    stripDepth: 1.0,
    handrailHeight: 0.95
  })
});

export const CAMERA = Object.freeze({
  fov: 72,
  near: 0.1, // derinlik hassasiyeti: near/far oranı küçüldükçe z-fighting azalır
  far: 150,
  pitchLimit: 1.45, // ~83°, kamera baş aşağı dönmez
  eyeHeight: 1.62
});

export const PLAYER = Object.freeze({
  radius: 0.28,
  height: 1.76,
  eyeHeight: CAMERA.eyeHeight,
  walkSpeed: 2.75,
  runSpeed: 4.5,
  acceleration: 13,
  airAcceleration: 4.5,
  gravity: 20,
  jumpSpeed: 4.2,
  stepHeight: 0.34,
  maxStepDown: 0.38,
  pitchLimit: CAMERA.pitchLimit,
  bobAmplitude: 0.026,
  maxFrameTime: 0.05,
  doorReach: 2.4,
  doorAimDot: 0.35
});

export const INPUT = Object.freeze({
  mouseSensitivity: 0.0022,
  touchSensitivity: 0.0042,
  minSensitivityScale: 0.4,
  maxSensitivityScale: 2.2,
  joystickRadius: 46,
  keyLookSpeed: 1.9, // ok tuşları ile bakış (erişilebilirlik)
  pointerLockEnabled: true
});

/**
 * ORTAM (IBL) — r17.
 *
 * `models/hdri/sky.hdr`: Poly Haven "Sky" (CC0 1.0), `@pmndrs/assets` 1.7.0
 * paketindeki EXR'den 256×128 RGBE'ye çevrildi (künye: docs/asset-licenses.md).
 *
 * `rotationDeg`: sahne güneşi `(17, 24, 12)` → azimut 35.2°, yükseklik 49.0°;
 * HDRI'nin ölçülen güneşi azimut 34.5°, yükseklik 48.5° → fark 0.7°. Bu değer
 * gökyüzündeki güneşi sahne güneşiyle aynı yere oturtur (yansımalar ve gölgeler
 * aynı yönü gösterir). Ölçüm: tools/preview/render-env.mjs + tests/unit/environment.test.mjs.
 *
 * `intensity`: HDRI'nin yukarı bakan yarıküre ışınımı (Lambert ortalaması) 1.41;
 * 0.65 × 1.41/π ≈ 0.29 birim yansıma verir — prosedürel ortamın (0.55) yerini
 * aynı aydınlık seviyesinde alır. Profil bazında artırmak için burayı değiştirin.
 */
export const ENVIRONMENT = Object.freeze({
  hdri: Object.freeze({
    url: './models/hdri/sky.hdr',
    rotationDeg: 0.7,
    intensity: 0.65,
    backgroundIntensity: 0.75,
    backgroundBlurriness: 0.35
  }),
  proceduralIntensity: 0.55,
  proceduralSigma: 0.04
});

export const QUALITY_PROFILES = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'Düşük',
    maxDpr: 1.0,
    resolutionScale: 0.85,
    shadows: false,
    shadowMapSize: 0,
    antialias: false,
    pointLights: 2,
    anisotropy: 2,
    environment: false,
    particles: 0,
    shadowDistance: 0,
    instancingBudget: 90,
    sectorSize: 28,
    description: 'Eski / ısınan cihazlar için dengeli görünüm'
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'Orta',
    maxDpr: 1.5,
    resolutionScale: 1.0,
    shadows: true,
    shadowMapSize: 1024,
    antialias: true,
    pointLights: 4,
    anisotropy: 4,
    environment: true,
    particles: 220,
    shadowDistance: 26,
    instancingBudget: 300,
    sectorSize: 18,
    description: 'Varsayılan mobil profil'
  }),
  high: Object.freeze({
    id: 'high',
    label: 'Yüksek',
    maxDpr: 2.0,
    resolutionScale: 1.0,
    shadows: true,
    shadowMapSize: 2048,
    antialias: true,
    pointLights: 7,
    anisotropy: 8,
    environment: true,
    particles: 420,
    shadowDistance: 34,
    instancingBudget: 520,
    sectorSize: 9.4,
    description: 'Masaüstü ve güçlü cihazlar'
  })
});

export const AUTO_QUALITY = Object.freeze({
  startProfile: 'medium',
  sampleWindow: 2.0, // saniye — SABİT süre; FPS'ten bağımsız (denetim YS-05-03)
  minSamples: 20, // pencere kapanmadan önce gereken en az örnek
  downshiftFrameMs: 26,
  upshiftFrameMs: 14,
  minChangeInterval: 7.0, // saniye — iki profil değişimi arası en az süre
  maxUpgrades: 2, // otomatik yükseltme sayısı; kullanıcı ayarı değişince sıfırlanır
  maxResolutionScale: 1.0,
  minResolutionScale: 0.6,
  step: 0.1
});

export const ORIENTATION = Object.freeze({
  // Telefonlarda oyun yatay oynanır (master prompt kart 209/219).
  requireLandscapeOnPhones: true,
  lockOnStart: true, // Başla/Yatay başlat jestinde tam ekran + orientation.lock
  gateTitle: 'Telefonu yatay çevir',
  gateMessage: 'Yurt Simülatör yatay ekranda oynanır. Cihazı yan çevirin veya aşağıdaki düğmeyle tam ekrana geçin.',
  gateAction: 'Yatay başlat'
});

// ALAN 12: oyuncu 2. kattaki kendi odasında (102) başlar. Kamera duvara, yatağa
// veya dolaba bakmaz: oda ortasına yakın, kuzeye (kapıya) bakar.
export const SPAWN = Object.freeze({
  floorId: 'level-1',
  roomId: 'l1-room-102',
  // Oda 102 (batı blok, Z 5.675…8.45): kapının hemen içi. Yataklar dış duvar
  // tarafında olduğu için doğuş noktası boş alanda kalır (oda içi yürüyüş açık).
  position: Object.freeze([-1.9, 3.2, 5.66]),
  yaw: Math.PI / 2,
  pitch: 0
});

export const STORAGE_KEYS = Object.freeze({
  settings: 'yurt.simulator.settings.v2'
});

export const WORLD_STATUS =
  'Blokout: kat yükseklikleri, koridor genişliği, kapı ve merdiven ölçüleri mimari referansla doğrulanacak.';

export function qualityProfile(id) {
  return QUALITY_PROFILES[id] || QUALITY_PROFILES.medium;
}
