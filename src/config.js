export const CONFIG = Object.freeze({
  engine: Object.freeze({ threeVersion: "0.188.0" }),
  world: Object.freeze({
    corridorWidth: 3.6,
    corridorStartZ: -10.5,
    corridorEndZ: 10.5,
    ceilingHeight: 3.15,
    wallThickness: 0.18,
    doorWidth: 1.28,
    doorHeight: 2.2,
    doorCenterZ: -1.15,
    roomWidth: 8.4,
    roomDepth: 12.2
  }),
  player: Object.freeze({ radius: 0.27, height: 1.72, eyeHeight: 1.62, speed: 3.0 }),
  renderer: Object.freeze({ desktopDpr: 1.65, mobileDpr: 1.18, shadowMapSize: 1536, targetFrameMs: 16.67 })
});

export const WORLD_STATUS = "Prototip ölçüleri; mimari referansla doğrulanacak.";