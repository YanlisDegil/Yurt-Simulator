export const LEVELS = Object.freeze([
  Object.freeze({
    id: "basement",
    label: "BODRUM",
    shortLabel: "BODRUM",
    elevation: -3.2,
    kind: "service",
    leftRoom: "DEPO / TEKNİK",
    rightRoom: "ÇAMAŞIRHANE / ORTAK"
  }),
  Object.freeze({
    id: "ground",
    label: "ZEMİN KAT",
    shortLabel: "ZEMİN",
    elevation: 0,
    kind: "entry",
    leftRoom: "TUVALET / LAVABO",
    rightRoom: "YEMEKHANE"
  }),
  Object.freeze({
    id: "first",
    label: "1. KAT",
    shortLabel: "1. KAT",
    elevation: 3.2,
    kind: "dormitory",
    leftRoom: "YATAKHANE BATI",
    rightRoom: "YATAKHANE DOĞU"
  }),
  Object.freeze({
    id: "second",
    label: "2. KAT",
    shortLabel: "2. KAT",
    elevation: 6.4,
    kind: "dormitory",
    leftRoom: "YATAKHANE BATI",
    rightRoom: "YATAKHANE DOĞU"
  })
]);

export const CONFIG = Object.freeze({
  engine: Object.freeze({ threeVersion: "0.188.0" }),
  world: Object.freeze({
    corridorWidth: 2.6,
    corridorStartZ: -10.5,
    corridorEndZ: 10.5,
    ceilingHeight: 3.15,
    wallThickness: 0.18,
    doorWidth: 1.18,
    doorHeight: 2.2,
    doorCenterZ: -1.15,
    roomWidth: 8.4,
    roomDepth: 12.2,
    floorHeight: 3.2,
    stairRun: 4.5,
    stairWidth: 3.3,
    stairOpeningWidth: 2.2
  }),
  player: Object.freeze({
    radius: 0.27,
    height: 1.72,
    eyeHeight: 1.62,
    speed: 3.0,
    gravity: 12.5,
    maxStepUp: 0.24,
    maxStepDown: 0.34,
    terminalVelocity: 22
  }),
  renderer: Object.freeze({
    desktopDpr: 1.65,
    mobileDpr: 1.18,
    minDpr: 0.72,
    shadowMapSize: 1536,
    targetFrameMs: 16.67,
    mobileTargetFrameMs: 33.33
  })
});

// The floor elevations and room assignments are provisional blockout values.
// They must be calibrated against measured plans/photos before being called exact.
export const WORLD_STATUS = "Dört katlı prototip blockout; ölçüler ve üst kat oda planları henüz mimari referansla doğrulanmadı.";
