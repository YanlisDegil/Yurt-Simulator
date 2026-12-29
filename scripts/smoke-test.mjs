import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const root = process.cwd();
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");

assert.match(html, /three@0\.188\.0/, "Three.js must stay pinned to the reviewed r188 release");
assert.match(html, /src\/app\/main\.js\?v=/, "HTML must version the modular entry to avoid stale cached code");
assert.match(html, /styles\.css\?v=20261229-audit-5/, "The responsive stylesheet must be cache-versioned");
assert.match(html, /type="importmap"/, "Three.js and addon import map is required");
assert.match(css, /@media \(max-width: 720px\)/, "Mobile layout rules are missing");
assert.match(css, /safe-area-inset-bottom/, "Mobile safe-area handling is missing");
assert.match(css, /@media \(pointer: coarse\)/, "Touchscreen controls must remain visible on wide landscape phones");
assert.match(css, /@media \(orientation: portrait\) and \(pointer: coarse\)/, "Portrait phones must receive landscape guidance");
assert.match(html, /orientation-overlay/, "Landscape orientation guidance is missing");
assert.match(html, /look-hint/, "On-screen camera gesture hint is missing");

const sourceRoot = path.join(root, "src");
const sourceFiles = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(fullPath);
    else if (entry.isFile() && entry.name.endsWith(".js")) sourceFiles.push(fullPath);
  }
}
walk(sourceRoot);
assert.ok(sourceFiles.length >= 7, "Expected a modular source tree, not a single HTML script");

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "yurt-modules-"));
try {
  for (let index = 0; index < sourceFiles.length; index += 1) {
    const filename = sourceFiles[index];
    const source = fs.readFileSync(filename, "utf8");
    const checkedPath = path.join(scratch, "module-" + index + ".mjs");
    fs.writeFileSync(checkedPath, source, "utf8");
    const result = spawnSync(process.execPath, ["--check", checkedPath], { encoding: "utf8" });
    assert.equal(result.status, 0, path.relative(root, filename) + " failed syntax validation:\n" + (result.stderr || result.stdout));

    const importPattern = /from\s*["']([^"']+)["']/g;
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      if (!specifier.startsWith(".")) continue;
      assert.ok(specifier.includes("?v=20261229-audit-5"), path.relative(root, filename) + " local import is not cache-versioned: " + specifier);
      const localPath = specifier.split("?")[0];
      const resolved = path.resolve(path.dirname(filename), localPath);
      assert.ok(fs.existsSync(resolved), path.relative(root, filename) + " imports missing file " + specifier);
    }
  }
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}

const input = fs.readFileSync(path.join(sourceRoot, "controls", "input.js"), "utf8");
const doors = fs.readFileSync(path.join(sourceRoot, "interaction", "doors.js"), "utf8");
const world = fs.readFileSync(path.join(sourceRoot, "world", "createWorld.js"), "utf8");
const materials = fs.readFileSync(path.join(sourceRoot, "world", "materials.js"), "utf8");
const renderer = fs.readFileSync(path.join(sourceRoot, "render", "createRenderer.js"), "utf8");
const main = fs.readFileSync(path.join(sourceRoot, "app", "main.js"), "utf8");
const stairs = fs.readFileSync(path.join(sourceRoot, "world", "stairs.js"), "utf8");
const config = fs.readFileSync(path.join(sourceRoot, "config.js"), "utf8");
const adaptive = fs.readFileSync(path.join(sourceRoot, "render", "adaptiveQuality.js"), "utf8");


assert.match(input, /event\.code === "KeyE" && !event\.repeat/, "E key must trigger once per press");
assert.match(input, /pointercancel/, "Touch cancellation must reset mobile controls");
assert.match(input, /TOUCH_LOOK_SENSITIVITY/, "Mobile camera look sensitivity must be explicit");
assert.match(input, /lookZone\.setPointerCapture/, "Mobile camera pad must capture pointer movement");
assert.match(main, /screen\.orientation\?\.lock\?\.\("landscape"\)/, "Mobile start must attempt landscape orientation lock");
assert.match(input, /visibilitychange/, "Background-tab input reset is required");
assert.match(doors, /sweepBlocked/, "Door sweep collision must be active");
assert.match(doors, /targetProgress/, "Door animation state is missing");
assert.match(world, /InstancedMesh/, "Repeated fixtures must use instancing");
assert.match(world, /GLTFLoader/, "GLB asset pipeline is missing");
assert.match(world, /createFallbackSofa/, "Optional model failure must have a procedural fallback");
assert.match(materials, /bumpMap/, "PBR surface relief maps are missing");
assert.ok(materials.includes("function cloneWithLabel(value, label)"), "Texture clone calls must report their source");
assert.ok(main.includes("window.__yurtBootError = { stage: bootStage, message, stack };"), "Boot failures must expose stage and stack diagnostics");
assert.match(materials, /export function floorMaterial\(material, repeatX, repeatY\)\s*\{\s*if \(!material \|\| typeof material\.clone !== "function"\)/, "floorMaterial must accept the THREE.Material passed by createWorld");
assert.match(renderer, /ACESFilmicToneMapping/, "Color-managed filmic tonemapping is missing");
assert.match(renderer, /SRGBColorSpace/, "Display output color space must be explicit");
assert.match(main, /ResizeObserver/, "Canvas resize lifecycle is missing");
assert.match(main, /webglcontextlost/, "GPU context-loss handling is missing");
assert.match(config, /id: "basement"/, "Basement level configuration is missing");
assert.match(config, /id: "ground"/, "Ground level configuration is missing");
assert.match(config, /id: "first"/, "First floor configuration is missing");
assert.match(config, /id: "second"/, "Second floor configuration is missing");
assert.match(world, /walkableSurfaces/, "Walkable floor and stair surfaces must be registered");
assert.match(world, /roomZones/, "Three-dimensional room zone registry is missing");
assert.match(world, /Bed_Bunk\.glb/, "Upper-floor bunk bed GLB must be used");
assert.match(world, /Bathroom_Sink\.glb/, "Bathroom sink GLB must be used");
assert.match(world, /Bathroom_Mirror1\.glb/, "Bathroom mirror GLB must be used");
assert.match(stairs, /kind: "ramp"/, "Stair flight walkable ramps are missing");
assert.match(stairs, /farZ/, "Stairwell landing geometry is missing");
assert.match(input, /lookZone\.setPointerCapture/, "Mobile camera pad must capture pointer movement");
assert.match(doors, /doorHitsStaticCollider/, "Door leaves must test static scene colliders");
assert.match(doors, /segmentIntersectsExpandedBounds/, "Door sweep must use segment-versus-AABB tests");
assert.match(player, /verticalVelocity/, "Player vertical velocity is missing");
assert.match(player, /CONFIG\.player\.gravity/, "Player gravity is missing");
assert.match(player, /surfaceAt/, "Player ground and ramp support sampling is missing");
assert.match(main, /worldData\.roomZones/, "HUD must resolve room zones from world coordinates");
assert.match(main, /createAdaptiveQuality/, "Adaptive quality controller is not wired into the app");
assert.match(adaptive, /averageFrameMs/, "Adaptive quality must use measured frame time");
assert.match(main, /window\.__yurtTest/, "Browser E2E diagnostic surface is missing");
assert.ok(fs.existsSync(path.join(root, "scripts", "browser-e2e.mjs")), "Browser E2E test script is missing");

for (const filename of ["Couch_Medium1.glb", "Bathroom_Sink.glb", "Bathroom_Mirror1.glb", "Bed_Bunk.glb"]) {
  assert.ok(fs.existsSync(path.join(root, "public", "models", filename)), "Missing GLB asset: " + filename);
}

console.log("Yurt Simulator checks passed: " + sourceFiles.length + " JavaScript modules parsed, local imports resolved, mobile input and graphics guards verified.");
