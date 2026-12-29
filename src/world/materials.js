import * as THREE from "three";

function seededNoise(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function canvasTexture(painter, repeatX = 1, repeatY = 1, isColor = true) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext("2d", { alpha: false });
  painter(context, canvas, seededNoise(812731));
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function wallTexture() {
  return canvasTexture((ctx, canvas, random) => {
    ctx.fillStyle = "#d8d2c4";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 26000; i += 1) {
      const alpha = 0.018 + random() * 0.035;
      ctx.fillStyle = random() > 0.48 ? "rgba(255,255,255," + alpha + ")" : "rgba(80,73,60," + alpha + ")";
      const size = 1 + random() * 3;
      ctx.fillRect(random() * 512, random() * 512, size, size);
    }
    for (let i = 0; i < 35; i += 1) {
      ctx.strokeStyle = "rgba(255,255,255,0.035)";
      ctx.lineWidth = 1 + random() * 2;
      ctx.beginPath();
      const y = random() * 512;
      ctx.moveTo(0, y);
      ctx.lineTo(512, y + random() * 10 - 5);
      ctx.stroke();
    }
  }, 2.4, 2.4, true);
}

function tileTexture(base, grout, count = 5) {
  return canvasTexture((ctx, canvas, random) => {
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, 512, 512);
    const size = 512 / count;
    for (let y = 0; y < count; y += 1) {
      for (let x = 0; x < count; x += 1) {
        const variation = Math.floor(random() * 9);
        ctx.fillStyle = variation % 2 ? base : "#d3d0c5";
        ctx.fillRect(x * size + 3, y * size + 3, size - 6, size - 6);
        for (let n = 0; n < 180; n += 1) {
          const alpha = 0.012 + random() * 0.028;
          ctx.fillStyle = "rgba(70,68,61," + alpha + ")";
          ctx.fillRect(x * size + random() * size, y * size + random() * size, 1 + random() * 2, 1 + random() * 2);
        }
      }
    }
  }, 1, 1, true);
}

function woodTexture() {
  return canvasTexture((ctx, canvas, random) => {
    ctx.fillStyle = "#815d40";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 160; i += 1) {
      const y = random() * 512;
      ctx.strokeStyle = random() > 0.5 ? "rgba(42,23,13,0.13)" : "rgba(230,186,125,0.12)";
      ctx.lineWidth = 1 + random() * 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(120, y - 8, 320, y + 8, 512, y + random() * 5 - 2);
      ctx.stroke();
    }
    for (let i = 0; i < 18; i += 1) {
      const x = random() * 512;
      ctx.strokeStyle = "rgba(38,22,13,0.15)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, random() * 512, 4 + random() * 10, 2 + random() * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, 1.7, 1.7, true);
}

function fabricTexture() {
  return canvasTexture((ctx, canvas, random) => {
    ctx.fillStyle = "#606b62";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 28000; i += 1) {
      ctx.fillStyle = random() > 0.5 ? "rgba(238,236,218,0.08)" : "rgba(10,17,13,0.09)";
      ctx.fillRect(random() * 512, random() * 512, 1, 1);
    }
    ctx.globalAlpha = 0.12;
    for (let y = 0; y < 512; y += 4) {
      ctx.fillStyle = "#d8d9cc";
      ctx.fillRect(0, y, 512, 1);
    }
    ctx.globalAlpha = 1;
  }, 2, 2, true);
}

function cloneWithLabel(value, label) {
  if (value == null) {
    throw new TypeError(label + " kaynağı bulunamadı; clone() çağrısı iptal edildi.");
  }
  if (typeof value.clone !== "function") {
    const kind = value?.constructor?.name || typeof value;
    throw new TypeError(label + " clone() desteklemiyor (" + kind + ").");
  }
  return value.clone();
}

function repeatMaterial(material, x, y) {
  const copy = cloneWithLabel(material, "Zemin materyali");
  if (material.map) {
    copy.map = cloneWithLabel(material.map, "Zemin renk dokusu");
    copy.map.repeat.set(x, y);
    copy.map.needsUpdate = true;
  }
  if (material.bumpMap) {
    copy.bumpMap = cloneWithLabel(material.bumpMap, "Zemin kabartı dokusu");
    copy.bumpMap.repeat.set(x, y);
    copy.bumpMap.colorSpace = THREE.NoColorSpace;
    copy.bumpMap.needsUpdate = true;
  }
  return copy;
}

export function createMaterials() {
  const plaster = wallTexture();
  const tile = tileTexture("#bcb9ae", "#6b6961", 6);
  const wood = woodTexture();
  const fabric = fabricTexture();

  const plasterBump = cloneWithLabel(plaster, "Duvar dokusu");
  plasterBump.colorSpace = THREE.NoColorSpace;
  const tileBump = cloneWithLabel(tile, "Zemin dokusu");
  tileBump.colorSpace = THREE.NoColorSpace;
  const woodBump = cloneWithLabel(wood, "Ahşap dokusu");
  woodBump.colorSpace = THREE.NoColorSpace;

  return {
    wall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: plaster, bumpMap: plasterBump, bumpScale: 0.035, roughness: 0.92 }),
    floor: new THREE.MeshStandardMaterial({ color: 0xffffff, map: tile, bumpMap: tileBump, bumpScale: 0.018, roughness: 0.42 }),
    wallPaint: new THREE.MeshStandardMaterial({ color: 0xe8e1d2, roughness: 0.91 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xffffff, map: wood, bumpMap: woodBump, bumpScale: 0.025, roughness: 0.58 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0x57402f, roughness: 0.62 }),
    door: new THREE.MeshStandardMaterial({ color: 0xffffff, map: wood, bumpMap: woodBump, bumpScale: 0.018, roughness: 0.54 }),
    doorAccent: new THREE.MeshStandardMaterial({ color: 0x3d3026, roughness: 0.45 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x92958b, metalness: 0.78, roughness: 0.29 }),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xf2f0e8, roughness: 0.2, clearcoat: 0.45, clearcoatRoughness: 0.18 }),
    fabric: new THREE.MeshStandardMaterial({ color: 0xffffff, map: fabric, roughness: 0.98 }),
    fabricAccent: new THREE.MeshStandardMaterial({ color: 0x737d6e, map: fabric, roughness: 0.98 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xd1e1df, transparent: true, opacity: 0.28, transmission: 0.42, roughness: 0.1, thickness: 0.04, ior: 1.48, depthWrite: false }),
    light: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe8bf, emissiveIntensity: 2.2, roughness: 0.35 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x252b27, roughness: 0.48, metalness: 0.16 })
  };
}

export function floorMaterial(material, repeatX, repeatY) {
  if (!material || typeof material.clone !== "function") {
    throw new TypeError("floorMaterial expects a THREE.Material instance.");
  }
  return repeatMaterial(material, repeatX, repeatY);
}