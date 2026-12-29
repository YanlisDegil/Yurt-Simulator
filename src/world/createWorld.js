import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CONFIG } from "../config.js";
import { createMaterials, floorMaterial } from "./materials.js";
import { createDoor } from "../interaction/doors.js";

function createBoxFactory(world, colliders, materials) {
  const geometries = new Map();
  return function makeBox(parent, x, y, z, width, height, depth, material, collidable = true, castShadow = true) {
    const key = [width, height, depth].join(":");
    let geometry = geometries.get(key);
    if (!geometry) {
      geometry = new THREE.BoxGeometry(width, height, depth);
      geometries.set(key, geometry);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (collidable) {
      mesh.updateWorldMatrix(true, false);
      const bounds = new THREE.Box3().setFromObject(mesh);
      colliders.push({
        minX: bounds.min.x, maxX: bounds.max.x,
        minY: bounds.min.y, maxY: bounds.max.y,
        minZ: bounds.min.z, maxZ: bounds.max.z
      });
    }
    return mesh;
  };
}

function addFloor(parent, x, y, z, width, depth, material, repeatX, repeatY) {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    floorMaterial(material, repeatX, repeatY)
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(x, y, z);
  floor.receiveShadow = true;
  parent.add(floor);
  return floor;
}

function addCeiling(parent, x, y, z, width, depth, material) {
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(x, y, z);
  ceiling.receiveShadow = true;
  parent.add(ceiling);
  return ceiling;
}

function createSign(parent, x, y, z, width, height, title, subtitle, rotationY) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#26382d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#c8d3aa";
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = "#f0efdf";
  ctx.textAlign = "center";
  ctx.font = "bold 49px Arial";
  ctx.fillText(title, 384, 112);
  ctx.fillStyle = "#c4d0ad";
  ctx.font = "26px Arial";
  ctx.fillText(subtitle, 384, 166);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.78 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  sign.position.set(x, y, z);
  sign.rotation.y = rotationY;
  parent.add(sign);
  return sign;
}

function addPointLight(parent, x, y, z, intensity, distance, color = 0xffdfb6) {
  const light = new THREE.PointLight(color, intensity, distance, 2);
  light.position.set(x, y, z);
  light.castShadow = false;
  parent.add(light);
  return light;
}

function createRoomEnvironment(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.48;
  room.dispose();
  pmrem.dispose();
  return env;
}

function createTable(makeBox, parent, x, z, materials) {
  makeBox(parent, x, 0.78, z, 1.82, 0.12, 0.86, materials.wood, true, true);
  for (const dx of [-0.76, 0.76]) {
    for (const dz of [-0.31, 0.31]) makeBox(parent, x + dx, 0.38, z + dz, 0.075, 0.76, 0.075, materials.woodDark, true, true);
  }
  makeBox(parent, x, 0.855, z, 1.72, 0.018, 0.78, materials.wood, false, false);
}

function createChair(makeBox, parent, x, z, materials, rotation = 0) {
  const chair = new THREE.Group();
  chair.position.set(x, 0, z);
  chair.rotation.y = rotation;
  parent.add(chair);
  makeBox(chair, 0, 0.48, 0, 0.55, 0.12, 0.56, materials.wood, true, true);
  makeBox(chair, 0, 0.91, -0.22, 0.55, 0.78, 0.09, materials.woodDark, true, true);
  for (const dx of [-0.22, 0.22]) {
    for (const dz of [-0.22, 0.22]) makeBox(chair, dx, 0.24, dz, 0.055, 0.48, 0.055, materials.woodDark, true, true);
  }
}

function createFallbackSofa(makeBox, parent, x, z, materials) {
  const sofa = new THREE.Group();
  sofa.position.set(x, 0, z);
  parent.add(sofa);
  makeBox(sofa, 0, 0.42, 0, 2.05, 0.52, 0.84, materials.fabric, true, true);
  makeBox(sofa, 0, 0.9, -0.32, 2.05, 0.78, 0.18, materials.fabricAccent, true, true);
  for (const dx of [-0.94, 0.94]) makeBox(sofa, dx, 0.72, 0, 0.2, 0.7, 0.86, materials.fabricAccent, true, true);
  for (const dx of [-0.48, 0.48]) makeBox(sofa, dx, 0.72, 0.08, 0.82, 0.54, 0.18, materials.fabric, false, false);
  for (const dx of [-0.82, 0.82]) {
    for (const dz of [-0.28, 0.28]) makeBox(sofa, dx, 0.17, dz, 0.09, 0.34, 0.09, materials.woodDark, false, false);
  }
}

function createFallbackSink(makeBox, parent, x, z, materials) {
  makeBox(parent, x, 0.79, z, 0.96, 0.12, 0.62, materials.ceramic, true, true);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), materials.ceramic);
  bowl.scale.set(0.39, 0.13, 0.27);
  bowl.position.set(x, 0.73, z);
  parent.add(bowl);
  makeBox(parent, x, 0.4, z, 0.2, 0.62, 0.2, materials.ceramic, true, true);
  const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.23, 12), materials.metal);
  faucet.position.set(x, 0.97, z - 0.2);
  parent.add(faucet);
}

async function addGLB(loader, file, parent, position, targetSize, colliders, shouldCollide = true) {
  const url = new URL("../../public/models/" + file, import.meta.url).href;
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  let bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const largest = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(largest) || largest <= 0) throw new Error("Invalid model bounds: " + file);
  model.scale.setScalar(targetSize / largest);
  model.updateMatrixWorld(true);
  bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.set(position.x - center.x, position.y - bounds.min.y, position.z - center.z);
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  parent.add(model);
  model.updateWorldMatrix(true, true);
  if (shouldCollide) {
    bounds.setFromObject(model);
    colliders.push({
      minX: bounds.min.x, maxX: bounds.max.x,
      minY: bounds.min.y, maxY: bounds.max.y,
      minZ: bounds.min.z, maxZ: bounds.max.z
    });
  }
  return model;
}

function createLighting(scene, world, renderer, materials) {
  scene.add(new THREE.HemisphereLight(0xf3ead6, 0x53564c, 1.55));

  const key = new THREE.DirectionalLight(0xffe7c4, 2.35);
  key.position.set(-7, 12, 8);
  key.target.position.set(0, 1, -1);
  key.castShadow = renderer.shadowMap.enabled;
  key.shadow.mapSize.set(CONFIG.renderer.shadowMapSize, CONFIG.renderer.shadowMapSize);
  key.shadow.camera.left = -13;
  key.shadow.camera.right = 13;
  key.shadow.camera.top = 15;
  key.shadow.camera.bottom = -15;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 34;
  key.shadow.bias = -0.00012;
  key.shadow.normalBias = 0.025;
  scene.add(key, key.target);

  const corridorLampGeometry = new THREE.BoxGeometry(0.78, 0.045, 0.3);
  const lampCount = 5;
  const lampInstances = new THREE.InstancedMesh(corridorLampGeometry, materials.light, lampCount);
  const dummy = new THREE.Object3D();
  const lampZ = [8, 4, 0, -4, -8];
  for (let i = 0; i < lampZ.length; i += 1) {
    dummy.position.set(0, 3.0, lampZ[i]);
    dummy.updateMatrix();
    lampInstances.setMatrixAt(i, dummy.matrix);
  }
  lampInstances.instanceMatrix.needsUpdate = true;
  lampInstances.castShadow = false;
  lampInstances.receiveShadow = false;
  world.add(lampInstances);

  addPointLight(world, 0, 2.78, 5.8, 20, 8);
  addPointLight(world, 0, 2.78, -2.1, 18, 8);
  addPointLight(world, 0, 2.78, -7.2, 15, 7);
  addPointLight(world, 6.0, 2.72, -1.0, 24, 10);
  addPointLight(world, -6.0, 2.72, -1.0, 18, 8);
}

function buildCorridor(world, makeBox, materials) {
  const dimensions = CONFIG.world;
  const half = dimensions.corridorWidth / 2;
  const zCenter = (dimensions.corridorStartZ + dimensions.corridorEndZ) / 2;
  const length = dimensions.corridorEndZ - dimensions.corridorStartZ;
  const doorMin = dimensions.doorCenterZ - dimensions.doorWidth / 2;
  const doorMax = dimensions.doorCenterZ + dimensions.doorWidth / 2;

  addFloor(world, 0, -0.12, zCenter, dimensions.corridorWidth, length, materials.floor, 4, 25);
  addCeiling(world, 0, dimensions.ceilingHeight, zCenter, dimensions.corridorWidth, length, materials.wallPaint);

  for (const side of [-1, 1]) {
    const x = side * half;
    const nearLength = doorMin - dimensions.corridorStartZ;
    const farLength = dimensions.corridorEndZ - doorMax;
    makeBox(world, x, dimensions.ceilingHeight / 2, (dimensions.corridorStartZ + doorMin) / 2,
      dimensions.wallThickness, dimensions.ceilingHeight, nearLength, materials.wall, true, true);
    makeBox(world, x, dimensions.ceilingHeight / 2, (doorMax + dimensions.corridorEndZ) / 2,
      dimensions.wallThickness, dimensions.ceilingHeight, farLength, materials.wall, true, true);
    makeBox(world, x, (dimensions.doorHeight + dimensions.ceilingHeight) / 2, dimensions.doorCenterZ,
      dimensions.wallThickness, dimensions.ceilingHeight - dimensions.doorHeight,
      dimensions.doorWidth, materials.wall, true, true);

    makeBox(world, x - side * 0.095, 0.16, (dimensions.corridorStartZ + doorMin) / 2,
      0.035, 0.32, nearLength, materials.woodDark, true, false);
    makeBox(world, x - side * 0.095, 0.16, (doorMax + dimensions.corridorEndZ) / 2,
      0.035, 0.32, farLength, materials.woodDark, true, false);

    for (const z of [doorMin, doorMax]) {
      makeBox(world, x - side * 0.105, dimensions.doorHeight / 2, z,
        0.07, dimensions.doorHeight, 0.09, materials.woodDark, true, true);
    }
  }

  const entrySideWidth = (dimensions.corridorWidth - 2.4) / 2;
  const entrySideCenter = (dimensions.corridorWidth / 2 + 1.2) / 2;
  makeBox(world, -entrySideCenter, dimensions.ceilingHeight / 2, dimensions.corridorEndZ,
    entrySideWidth, dimensions.ceilingHeight, 0.2, materials.wall, true, true);
  makeBox(world, entrySideCenter, dimensions.ceilingHeight / 2, dimensions.corridorEndZ,
    entrySideWidth, dimensions.ceilingHeight, 0.2, materials.wall, true, true);
  makeBox(world, 0, dimensions.ceilingHeight - 0.42, dimensions.corridorEndZ,
    2.4, 0.84, 0.2, materials.wall, true, true);

  makeBox(world, 0, dimensions.ceilingHeight / 2, dimensions.corridorStartZ,
    dimensions.corridorWidth, dimensions.ceilingHeight, 0.2, materials.wall, true, true);

  for (let z = dimensions.corridorStartZ + 0.5; z < dimensions.corridorEndZ - 0.5; z += 1) {
    makeBox(world, 0, -0.006, z, dimensions.corridorWidth - 0.2, 0.012, 0.018, materials.woodDark, false, false);
  }

  for (const x of [-1.12, 1.12]) {
    makeBox(world, x, 1.17, dimensions.corridorEndZ - 0.1, 0.1, 2.34, 0.16, materials.woodDark, true, true);
  }
  makeBox(world, 0, 2.35, dimensions.corridorEndZ - 0.1, 2.34, 0.14, 0.16, materials.woodDark, true, true);

  for (const x of [-0.54, 0.54]) {
    const glass = makeBox(world, x, 1.15, dimensions.corridorEndZ - 0.16,
      0.96, 2.18, 0.035, materials.glass, false, false);
    glass.castShadow = false;
  }

  createSign(world, 0, 2.55, dimensions.corridorStartZ + 0.16, 2.6, 0.62, "GİRİŞ KATI", "PANSİYON", 0);
  createSign(world, half - 0.105, 2.5, dimensions.doorCenterZ, 1.55, 0.52, "YEMEKHANE", "REFEKTÖR", -Math.PI / 2);
  createSign(world, -half + 0.105, 2.5, dimensions.doorCenterZ, 1.55, 0.52, "TUVALET", "LAVABO", Math.PI / 2);

  return { half, doorMin, doorMax };
}

function buildSideRoom(world, makeBox, materials, side) {
  const dimensions = CONFIG.world;
  const innerX = dimensions.corridorWidth / 2;
  const centerX = side * (innerX + dimensions.roomWidth / 2);
  const centerZ = dimensions.doorCenterZ;
  const outerX = side * (innerX + dimensions.roomWidth);
  const frontZ = centerZ + dimensions.roomDepth / 2;
  const backZ = centerZ - dimensions.roomDepth / 2;
  const room = new THREE.Group();
  world.add(room);

  addFloor(room, centerX, -0.12, centerZ, dimensions.roomWidth, dimensions.roomDepth,
    materials.floor, 12, 16);
  addCeiling(room, centerX, dimensions.ceilingHeight, centerZ,
    dimensions.roomWidth, dimensions.roomDepth, materials.wallPaint);

  makeBox(room, outerX, dimensions.ceilingHeight / 2, centerZ,
    dimensions.wallThickness, dimensions.ceilingHeight, dimensions.roomDepth, materials.wall, true, true);
  makeBox(room, centerX, dimensions.ceilingHeight / 2, frontZ,
    dimensions.roomWidth, dimensions.ceilingHeight, dimensions.wallThickness, materials.wall, true, true);
  makeBox(room, centerX, dimensions.ceilingHeight / 2, backZ,
    dimensions.roomWidth, dimensions.ceilingHeight, dimensions.wallThickness, materials.wall, true, true);

  makeBox(room, outerX - side * 0.11, 0.15, centerZ,
    0.035, 0.3, dimensions.roomDepth - 0.25, materials.woodDark, true, false);
  return { group: room, centerX, centerZ, outerX, frontZ, backZ };
}

function buildDiningRoom(room, makeBox, materials) {
  const group = room.group;
  const baseX = room.centerX;
  const z = room.centerZ;

  for (const offset of [-3.5, -0.2, 3.1]) {
    createTable(makeBox, group, baseX - 0.6, z + offset, materials);
    createChair(makeBox, group, baseX - 1.9, z + offset - 0.05, materials, Math.PI / 2);
    createChair(makeBox, group, baseX + 0.72, z + offset - 0.05, materials, -Math.PI / 2);
  }

  makeBox(group, baseX + 2.85, 0.86, z - 4.9, 2.1, 0.18, 0.85, materials.wood, true, true);
  makeBox(group, baseX + 2.85, 1.55, z - 4.9, 2.1, 1.25, 0.12, materials.woodDark, true, true);
  makeBox(group, baseX + 2.85, 1.58, z - 4.8, 1.75, 0.035, 0.02, materials.metal, false, false);

  makeBox(group, baseX + 3.1, 2.65, z + 4.0, 2.4, 0.045, 0.3, materials.woodDark, false, false);
  createSign(group, baseX + 3.05, 2.2, z + 5.98, 2.6, 0.65, "YEMEKHANE", "PANSİYON", Math.PI);

  for (const xOffset of [-3.25, 0, 3.25]) {
    const pendant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 10), materials.metal);
    pendant.position.set(baseX + xOffset, 2.84, z + 0.25);
    group.add(pendant);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.16, 20, 1, true), materials.woodDark);
    shade.position.set(baseX + xOffset, 2.55, z + 0.25);
    group.add(shade);
  }
}

function buildWashroom(room, makeBox, materials) {
  const group = room.group;
  const baseX = room.centerX;
  const z = room.centerZ;

  for (let i = 0; i < 3; i += 1) {
    const sinkZ = z - 3.8 + i * 2.5;
    createFallbackSink(makeBox, group, baseX - 3.0, sinkZ, materials);
    const mirror = makeBox(group, baseX - 3.0, 1.78, sinkZ - 0.39, 0.94, 1.08, 0.035, materials.metal, false, false);
    mirror.material = new THREE.MeshPhysicalMaterial({ color: 0xc5d2d0, metalness: 0.82, roughness: 0.12, clearcoat: 0.8 });
    makeBox(group, baseX - 3.0, 2.34, sinkZ - 0.4, 1.02, 0.045, 0.055, materials.woodDark, false, false);
  }

  for (let i = 0; i < 2; i += 1) {
    const stallX = baseX + 2.6;
    const stallZ = z - 2.5 + i * 4.7;
    makeBox(group, stallX, 1.18, stallZ, 1.5, 2.36, 0.09, materials.wallPaint, true, true);
    makeBox(group, stallX + 0.74, 1.18, stallZ + 1.2, 0.09, 2.36, 2.4, materials.wallPaint, true, true);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.23, 24), materials.ceramic);
    bowl.position.set(stallX - 0.56, 0.25, stallZ + 0.55);
    group.add(bowl);
    makeBox(group, stallX - 0.56, 0.13, stallZ + 0.55, 0.35, 0.26, 0.35, materials.ceramic, true, true);
  }

  createSign(group, baseX - 3.8, 2.5, z + 5.98, 2.2, 0.56, "LAVABO", "TUVALET", Math.PI);
}

export async function createWorld(renderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6c766d);
  scene.fog = new THREE.Fog(0x798276, 28, 58);
  const world = new THREE.Group();
  scene.add(world);
  const colliders = [];
  const materials = createMaterials();
  const makeBox = createBoxFactory(world, colliders, materials);
  const environment = createRoomEnvironment(renderer, scene);
  createLighting(scene, world, renderer, materials);

  const corridor = buildCorridor(world, makeBox, materials);
  const diningRoom = buildSideRoom(world, makeBox, materials, 1);
  const washroom = buildSideRoom(world, makeBox, materials, -1);
  buildDiningRoom(diningRoom, makeBox, materials);
  buildWashroom(washroom, makeBox, materials);

  const doorZ = CONFIG.world.doorCenterZ - CONFIG.world.doorWidth / 2;
  const doors = [
    createDoor({
      parent: world, side: 1, label: "Yemekhane", hingeX: corridor.half,
      hingeZ: doorZ, width: CONFIG.world.doorWidth, height: CONFIG.world.doorHeight,
      materials, makeBox
    }),
    createDoor({
      parent: world, side: -1, label: "Tuvalet / lavabo", hingeX: -corridor.half,
      hingeZ: doorZ, width: CONFIG.world.doorWidth, height: CONFIG.world.doorHeight,
      materials, makeBox
    })
  ];

  const loader = new GLTFLoader();
  const sofaPosition = { x: diningRoom.centerX + 3.0, y: 0, z: diningRoom.centerZ + 1.6 };
  const assetResults = await Promise.allSettled([
    addGLB(loader, "Couch_Medium1.glb", diningRoom.group, sofaPosition, 2.15, colliders, true)
  ]);

  const assetWarnings = assetResults.filter((result) => result.status === "rejected");
  if (assetWarnings.length) {
    createFallbackSofa(makeBox, diningRoom.group, sofaPosition.x, sofaPosition.z, materials);
    console.warn("The optional sofa GLB failed; a procedural fallback was created.", assetWarnings);
  }

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 100),
    new THREE.MeshStandardMaterial({ color: 0x697568, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.22, 0);
  ground.receiveShadow = true;
  scene.add(ground);

  return { scene, world, colliders, doors, materials, environment, assetWarnings };
}