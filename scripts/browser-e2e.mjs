import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const root = process.cwd();
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".txt": "text/plain; charset=utf-8"
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://127.0.0.1:4173");
    const pathname = decodeURIComponent(url.pathname);
    const target = path.resolve(root, "." + pathname);
    if (!target.startsWith(root + path.sep) && target !== root) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const stat = await fs.stat(target);
    const file = stat.isDirectory() ? path.join(target, "index.html") : target;
    const data = await fs.readFile(file);
    res.writeHead(200, {
      "content-type": mime[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-store"
    });
    res.end(data);
  } catch {
    res.writeHead(404).end("Not found");
  }
});

await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(4173, "127.0.0.1", resolve);
});

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader"
    ]
  });

  const page = await browser.newPage({ viewport: { width: 1365, height: 850 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("http://127.0.0.1:4173/?e2e=1", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => window.__yurtReady === true || Boolean(window.__yurtBootError),
    { timeout: 60000 }
  );
  const boot = await page.evaluate(() => ({
    ready: window.__yurtReady === true,
    error: window.__yurtBootError || null,
    webgl2: Boolean(document.querySelector("#game-canvas")?.getContext("webgl2")),
    world: window.__yurtTest?.getWorldInfo?.()
  }));
  assert.equal(boot.ready, true, "3D scene failed to boot: " + JSON.stringify(boot.error));
  assert.equal(boot.webgl2, true, "WebGL 2 context was not created");
  assert.equal(boot.world?.levels?.length, 4, "Four floor levels are required");
  assert.ok(boot.world.zones >= 12, "All corridor and room zones must be registered");
  assert.ok(boot.world.walkableSurfaces >= 15, "Walkable floors and stair ramps must be registered");
  assert.ok(boot.world.doors >= 8, "Each level must expose both room doors");

  await page.click("#start-button");
  const doorResult = await page.evaluate(() => window.__yurtTest.toggleDoor(2));
  assert.equal(doorResult.ok, true, "Ground-floor dining door should open without colliding with fixed geometry: " + JSON.stringify(doorResult));
  assert.ok(doorResult.progress > 0.95, "Ground-floor dining door animation did not complete: " + JSON.stringify(doorResult));
  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: -1 }, 0.22));
  const firstLanding = await page.evaluate(() => window.__yurtTest.moveFor({ forward: true }, 7.76));
  assert.ok(firstLanding.y > 1.35 && firstLanding.y < 1.85, "First stair flight did not reach its half-landing: " + firstLanding.y);
  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: 1 }, 0.44));
  const firstFloor = await page.evaluate(() => window.__yurtTest.moveFor({ backward: true }, 2.4));
  assert.ok(firstFloor.y >= 3.05, "Player did not reach first floor: " + firstFloor.y);

  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: -1 }, 0.44));
  const secondLanding = await page.evaluate(() => window.__yurtTest.moveFor({ forward: true }, 2.4));
  assert.ok(secondLanding.y > 4.55 && secondLanding.y < 4.95, "Second stair link did not reach its half-landing: " + secondLanding.y);
  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: 1 }, 0.44));
  const secondFloor = await page.evaluate(() => window.__yurtTest.moveFor({ backward: true }, 2.4));
  assert.ok(secondFloor.y >= 6.25, "Player did not reach second floor: " + secondFloor.y);

  // Descend the same continuous stair core all the way to the basement.
  await page.evaluate(() => window.__yurtTest.moveFor({ forward: true }, 2.4));
  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: -1 }, 0.44));
  await page.evaluate(() => window.__yurtTest.moveFor({ backward: true }, 2.4));
  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: 1 }, 0.44));
  await page.evaluate(() => window.__yurtTest.moveFor({ forward: true }, 2.4));
  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: -1 }, 0.44));
  await page.evaluate(() => window.__yurtTest.moveFor({ backward: true }, 2.4));
  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: 1 }, 0.44));
  await page.evaluate(() => window.__yurtTest.moveFor({ forward: true }, 2.4));
  await page.evaluate(() => window.__yurtTest.moveFor({ moveX: -1 }, 0.44));
  const basement = await page.evaluate(() => window.__yurtTest.moveFor({ backward: true }, 2.4));
  assert.ok(basement.y <= -3.05, "Player did not descend to basement: " + basement.y);

  const mobile = await browser.newPage({
    viewport: { width: 900, height: 412 },
    isMobile: true,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36"
  });
  mobile.on("pageerror", (error) => pageErrors.push(error.message));
  await mobile.goto("http://127.0.0.1:4173/?e2e=1", { waitUntil: "domcontentloaded" });
  await mobile.waitForFunction(() => window.__yurtReady === true || Boolean(window.__yurtBootError), { timeout: 60000 });
  const landscapeUI = await mobile.evaluate(() => ({
    ready: window.__yurtReady === true,
    controls: getComputedStyle(document.querySelector("#mobile-controls")).display,
    lookWidth: document.querySelector("#look-zone").getBoundingClientRect().width,
    viewportWidth: innerWidth,
    rotatePrompt: getComputedStyle(document.querySelector("#orientation-overlay")).display
  }));
  assert.equal(landscapeUI.ready, true, "Mobile landscape scene failed to boot");
  assert.notEqual(landscapeUI.controls, "none", "Mobile touch controls are hidden");
  assert.ok(landscapeUI.lookWidth > landscapeUI.viewportWidth * 0.45, "Camera look area is too narrow");
  assert.equal(landscapeUI.rotatePrompt, "none", "Landscape mode should not show the rotate prompt");

  await mobile.setViewportSize({ width: 412, height: 900 });
  const portraitPrompt = await mobile.evaluate(() => getComputedStyle(document.querySelector("#orientation-overlay")).display);
  assert.equal(portraitPrompt, "grid", "Portrait touch devices must be asked to rotate");

  assert.deepEqual(pageErrors, [], "Browser JavaScript errors: " + pageErrors.join(" | "));
  console.log("Browser E2E passed: WebGL2 boot, 4-level stair ascent/descent, landscape touch layout and portrait rotation guidance.");
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
