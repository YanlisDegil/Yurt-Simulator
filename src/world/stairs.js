import * as THREE from "three";
import { CONFIG, LEVELS } from "../config.js?v=20261229-audit-5";

function addBeam(parent, colliders, start, end, thickness, material) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, length, thickness), material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  mesh.updateWorldMatrix(true, false);
  const bounds = new THREE.Box3().setFromObject(mesh);
  colliders.push({
    minX: bounds.min.x, maxX: bounds.max.x,
    minY: bounds.min.y, maxY: bounds.max.y,
    minZ: bounds.min.z, maxZ: bounds.max.z
  });
}

export function buildStairwell({ world, makeBox, materials, colliders, walkableSurfaces }) {
  const { corridorStartZ, stairRun, stairWidth, floorHeight } = CONFIG.world;
  const farZ = corridorStartZ - stairRun;
  const bottomY = LEVELS[0].elevation;
  const topY = LEVELS[LEVELS.length - 1].elevation + CONFIG.world.ceilingHeight;
  const wallHeight = topY - bottomY;
  const centerY = bottomY + wallHeight / 2;
  const wallOffset = stairWidth / 2;
  const shaftCenterZ = (corridorStartZ + farZ) / 2;

  makeBox(world, -wallOffset, centerY, shaftCenterZ, 0.16, wallHeight, stairRun + 0.5, materials.wall, true, true);
  makeBox(world, wallOffset, centerY, shaftCenterZ, 0.16, wallHeight, stairRun + 0.5, materials.wall, true, true);
  makeBox(world, 0, centerY, farZ - 0.25, stairWidth, wallHeight, 0.18, materials.wall, true, true);

  const flights = 9;
  const tread = stairRun / flights;
  const halfRise = floorHeight / 2 / flights;
  const flightWidth = 1.28;
  const leftX = -0.68;
  const rightX = 0.68;

  for (let link = 0; link < LEVELS.length - 1; link += 1) {
    const baseY = LEVELS[link].elevation;
    const group = new THREE.Group();
    group.position.y = baseY;
    world.add(group);

    for (let i = 0; i < flights; i += 1) {
      const rise = halfRise * (i + 1);
      const z = corridorStartZ - tread * (i + 0.5);
      makeBox(group, leftX, rise / 2, z, flightWidth, rise, tread + 0.012, materials.floor, false, true);

      const upperZ = farZ + tread * (i + 0.5);
      makeBox(group, rightX, floorHeight / 2 + rise / 2, upperZ,
        flightWidth, rise, tread + 0.012, materials.floor, false, true);

      for (const x of [leftX - flightWidth / 2 + 0.035, leftX + flightWidth / 2 - 0.035]) {
        makeBox(group, x, rise + 0.48, z, 0.065, 0.96, 0.065, materials.woodDark, true, true);
      }
      for (const x of [rightX - flightWidth / 2 + 0.035, rightX + flightWidth / 2 - 0.035]) {
        makeBox(group, x, floorHeight / 2 + rise + 0.48, upperZ, 0.065, 0.96, 0.065, materials.woodDark, true, true);
      }
    }

    makeBox(group, 0, floorHeight / 2 - 0.06, farZ, stairWidth - 0.24, 0.12, 0.72, materials.floor, false, true);

    const railYLow = 0.9;
    const railYMid = floorHeight / 2 + 0.9;
    const railYHigh = floorHeight + 0.9;
    for (const x of [leftX - flightWidth / 2, leftX + flightWidth / 2]) {
      addBeam(group, colliders,
        new THREE.Vector3(x, railYLow, corridorStartZ - 0.12),
        new THREE.Vector3(x, railYMid, farZ + 0.12),
        0.075, materials.woodDark);
    }
    for (const x of [rightX - flightWidth / 2, rightX + flightWidth / 2]) {
      addBeam(group, colliders,
        new THREE.Vector3(x, railYMid, farZ + 0.12),
        new THREE.Vector3(x, railYHigh, corridorStartZ - 0.12),
        0.075, materials.woodDark);
    }

    walkableSurfaces.push(
      {
        kind: "ramp",
        levelId: LEVELS[link].id,
        minX: leftX - flightWidth / 2,
        maxX: leftX + flightWidth / 2,
        minZ: farZ,
        maxZ: corridorStartZ,
        zHigh: corridorStartZ,
        zLow: farZ,
        yHigh: baseY,
        yLow: baseY + floorHeight / 2
      },
      {
        kind: "floor",
        levelId: LEVELS[link].id,
        minX: -stairWidth / 2 + 0.08,
        maxX: stairWidth / 2 - 0.08,
        minZ: farZ - 0.34,
        maxZ: farZ + 0.34,
        elevation: baseY + floorHeight / 2
      },
      {
        kind: "ramp",
        levelId: LEVELS[link + 1].id,
        minX: rightX - flightWidth / 2,
        maxX: rightX + flightWidth / 2,
        minZ: farZ,
        maxZ: corridorStartZ,
        zHigh: corridorStartZ,
        zLow: farZ,
        yHigh: baseY + floorHeight,
        yLow: baseY + floorHeight / 2
      }
    );
  }

  return {
    minX: -stairWidth / 2,
    maxX: stairWidth / 2,
    minZ: farZ - 0.34,
    maxZ: corridorStartZ + 0.08,
    farZ
  };
}
