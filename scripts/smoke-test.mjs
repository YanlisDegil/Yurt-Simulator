import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const root = process.cwd();
const htmlPath = path.join(root, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");

assert.match(html, /new URL\('\.\/public\/models\//, "GLB path must point to public/models");
assert.doesNotMatch(html, /['"]\.\/models\//, "Old broken ./models path must not return");
assert.match(html, /function floorHeight\(/, "Stair floor-height function is missing");
assert.match(html, /const LANDING_TOP=STAIR_COUNT\*STAIR_STEP_HEIGHT;/, "Landing height must share the stair parameter source");
assert.match(html, /function isUpperRouteSupported\(x,z\)/, "Upper landing support bounds are missing");
assert.match(html, /if\(inUpperSpan&&!isUpperRouteSupported\(x,z\)\)return true;/, "Unsupported upper-level positions must be blocked");
assert.match(html, /minY:LANDING_TOP,maxY:LANDING_TOP\+LANDING_HEIGHT/, "Upper landing guardrails must participate in collision checks");
assert.match(html, /UPPER_LANDING_END_Z\+\.02,maxZ:UPPER_LANDING_END_Z\+\.10/, "Unfinished far edge of the landing must be safely closed");

assert.doesNotMatch(
  html,
  /for\s*\(let i\s*=\s*0\s*;\s*i\s*<\s*9\s*;\s*i\+\+\)\s*\{\s*const z\s*=\s*-10\.2/,
  "Legacy nine-step staircase must not coexist with the parametrized stair"
);
assert.match(html, /const STAIRS_START_Z=-5\.2,STAIR_STEP_DEPTH=\.34,STAIR_STEP_HEIGHT=\.18,STAIR_COUNT=18;/,
  "The parametrized staircase must remain the sole stair definition"
);
assert.equal((html.match(/new T\.InstancedMesh\(new T\.BoxGeometry\(2\.16/g) || []).length, 2,
  "The single stair assembly must contain exactly one tread mesh and one riser mesh");

assert.match(html, /function doorRect\(/, "Dynamic door collision is missing");
assert.match(html, /function blocked\(x,z\)/, "Player collision resolver is missing");
assert.match(html, /function doorSegment\(g,angle=g\.userData\.angle\)/, "Door leaf segment must follow its actual animated angle");
assert.match(html, /function doorSweepHitsPlayer\(g,x,z\)/, "Door swing clearance test is missing");
assert.match(html, /function updateDoorAnimations\(dt\)/, "Door animation controller is missing");
assert.match(html, /if\(doorSweepHitsPlayer\(g,cam\.position\.x,cam\.position\.z\)\)/, "Door transitions must reject occupied swing space");
assert.match(html, /updateDoorAnimations\(dt\)/, "Door animation must run from the frame loop");
assert.doesNotMatch(html, /function doorRect\(g\)/, "Stale static door AABB must be removed");
assert.match(html, /pointercancel/, "Mobile pointer cancellation must be handled");
assert.match(html, /lostpointercapture/, "Lost pointer capture must reset controls");
assert.match(html, /visibilitychange/, "Background-tab input reset is missing");
assert.doesNotMatch(html, /setTimeout\(\(\)=>\{if\(!window\.__yurtReady\)/, "False four-second boot timeout must not return");

for (const filename of ["Bathroom_Sink.glb", "Bathroom_Mirror1.glb"]) {
  assert.ok(fs.existsSync(path.join(root, "public", "models", filename)), `Missing model asset: ${filename}`);
}

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "yurt-inline-"));
try {
  const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked = 0;
  for (const match of tags) {
    const attributes = match[1] ?? "";
    const source = match[2] ?? "";
    if (/\btype\s*=\s*["']importmap["']/i.test(attributes) || !source.trim()) continue;
    const filename = path.join(scratch, `inline-${checked}.mjs`);
    fs.writeFileSync(filename, source, "utf8");
    const result = spawnSync(process.execPath, ["--check", filename], { encoding: "utf8" });
    assert.equal(result.status, 0, `Inline script ${checked} failed syntax check:\n${result.stderr || result.stdout}`);
    checked++;
  }
  assert.ok(checked >= 2, "Expected the boot script and Three.js module to be checked");
  console.log(`Yurt Simulator smoke checks passed. ${checked} inline scripts parsed; GLB paths and input/collision guards verified.`);
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
