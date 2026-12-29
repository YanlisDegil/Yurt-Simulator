import * as THREE from "three";
import { CONFIG, LEVELS } from "../config.js?v=20261229-audit-5";
import { createRenderer, resizeRenderer } from "../render/createRenderer.js?v=20261229-audit-5";
import { createWorld } from "../world/createWorld.js?v=20261229-audit-5";
import { createPlayer } from "../game/player.js?v=20261229-audit-5";
import { createInput } from "../controls/input.js?v=20261229-audit-5";
import { createAdaptiveQuality } from "../render/adaptiveQuality.js?v=20261229-audit-5";
import { requestDoorToggle, updateDoors, getDoorMeshes } from "../interaction/doors.js?v=20261229-audit-5";

const $ = (selector) => document.querySelector(selector);
const canvas = $("#game-canvas");
const loadingOverlay = $("#loading-overlay");
const menuOverlay = $("#menu-overlay");
const loaderProgress = $("#loader-progress");
const loaderLabel = $("#loader-label");
const errorToast = $("#error-toast");
const isMobile = matchMedia("(pointer: coarse)").matches || matchMedia("(max-width: 720px)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

let renderer;
let adaptiveQuality;
let worldData;
let player;
let inputSystem;
let started = false;
let previousTime = 0;
let fpsFrames = 0;
let fpsElapsed = 0;
let gameMinutes = 16 * 60;
let lastInteraction = null;
let bootStage = "başlangıç";

function report(message, title = "KEŞİF REHBERİ") {
  $("#task-title").textContent = title;
  $("#task-text").textContent = message;
}

function showError(message) {
  errorToast.textContent = message;
  errorToast.hidden = false;
}

function hideError() {
  errorToast.hidden = true;
}

function setLoading(progress, message) {
  loaderProgress.style.width = Math.max(0, Math.min(100, progress)) + "%";
  loaderLabel.textContent = message;
}

function currentArea() {
  const { x, y, z } = player.state;
  const stair = worldData.stairwell;
  const inStairwell = x >= stair.minX - 0.1 && x <= stair.maxX + 0.1
    && z >= stair.minZ && z <= stair.maxZ;
  if (inStairwell) {
    $("#area-name").textContent = "MERDİVEN KOVASI";
    const nearest = [...LEVELS].sort((a, b) => Math.abs(a.elevation - y) - Math.abs(b.elevation - y))[0];
    const upper = LEVELS.find((level) => level.elevation > nearest.elevation);
    $("#area-detail").textContent = upper
      ? nearest.label + " ↔ " + upper.label
      : nearest.label + " · Kat bağlantısı";
    return;
  }

  const activeLevel = [...LEVELS].sort((a, b) => Math.abs(a.elevation - y) - Math.abs(b.elevation - y))[0];
  const zone = worldData.roomZones.find((entry) =>
    entry.levelId === activeLevel.id
    && x >= entry.minX && x <= entry.maxX
    && z >= entry.minZ && z <= entry.maxZ
  );
  $("#area-name").textContent = zone?.name || activeLevel.label;
  const provisional = activeLevel.kind !== "entry" && zone && zone.name !== activeLevel.label + " · KORİDOR";
  $("#area-detail").textContent = activeLevel.label + " · " + (zone?.detail || "Keşif alanı")
    + (provisional ? " · GEÇİCİ PLAN" : "");
}

function findDoorUnderCrosshair(camera, doors, world) {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  const intersections = raycaster.intersectObject(world, true);
  const doorHit = intersections.find((hit) => hit.distance <= 2.8 && hit.object.userData.doorRoot);
  return doorHit?.object.userData.doorRoot || null;
}

function createDebugToggle() {
  const panel = $("#debug-panel");
  document.addEventListener("keydown", (event) => {
    if (event.code === "F3" && !event.repeat) {
      event.preventDefault();
      panel.hidden = !panel.hidden;
    }
  });
}

function startLoop(camera) {
  const direction = new THREE.Vector3();
  const doors = worldData.doors;
  const doorMeshes = getDoorMeshes(doors);
  const raycaster = new THREE.Raycaster();
  const center = new THREE.Vector2(0, 0);
  let fpsTimer = 0;

  function updateInteractionHint() {
    raycaster.setFromCamera(center, camera);
    const hits = raycaster.intersectObjects(worldData.world.children, true);
    const doorHit = hits.find((hit) => hit.distance <= 2.8 && hit.object.userData.doorRoot);
    const door = doorHit?.object.userData.doorRoot || null;
    const hint = $("#interaction-hint");
    if (door) {
      hint.hidden = false;
      hint.querySelector("span").textContent = door.userData.progress > 0.5 ? "Kapıyı kapat" : "Kapıyı aç";
      lastInteraction = door;
    } else {
      hint.hidden = true;
      lastInteraction = null;
    }
  }

  function interact() {
    const door = lastInteraction || findDoorUnderCrosshair(camera, doors, worldData.world);
    if (!door) {
      report("Kapıyı kullanmak için kapıya yaklaş ve görüşünü kapının üzerine getir.", "ETKİLEŞİM");
      return;
    }
    const ok = requestDoorToggle(door, player.state, player.state.radius, report, worldData.colliders);
    if (ok) report(door.userData.targetProgress > 0.5 ? "Kapı kontrollü şekilde açılıyor." : "Kapı kontrollü şekilde kapanıyor.", "ETKİLEŞİM");
  }

  inputSystem = createInput({
    canvas,
    isMobile,
    joystick: $("#joystick"),
    joystickThumb: $("#joystick-thumb"),
    lookZone: $("#look-zone"),
    useButton: $("#use-button"),
    onInteract: interact
  });

  function frame(now) {
    requestAnimationFrame(frame);
    if (!started || document.hidden) {
      previousTime = now;
      return;
    }

    if (!previousTime) previousTime = now;
    const dt = Math.min((now - previousTime) / 1000, 0.05);
    previousTime = now;

    player.update(inputSystem.input, dt);
    updateDoors(doors, dt, player.state, player.state.radius, report, worldData.colliders);
    currentArea();
    const qualityLabel = adaptiveQuality?.sample(dt);
    if (qualityLabel) $("#quality-chip").textContent = qualityLabel;
    updateInteractionHint();

    gameMinutes += dt * 0.28;
    const totalMinutes = Math.floor(gameMinutes) % (24 * 60);
    $("#clock").textContent = String(Math.floor(totalMinutes / 60)).padStart(2, "0") + ":" +
      String(totalMinutes % 60).padStart(2, "0");

    renderer.render(worldData.scene, camera);

    fpsFrames += 1;
    fpsElapsed += dt;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      const fps = fpsElapsed > 0 ? Math.round(fpsFrames / fpsElapsed) : 0;
      $("#debug-fps").textContent = "FPS " + fps;
      $("#debug-calls").textContent = "DRAW CALLS " + renderer.info.render.calls;
      $("#debug-triangles").textContent = "TRIANGLES " + renderer.info.render.triangles.toLocaleString("tr-TR");
      fpsFrames = 0;
      fpsElapsed = 0;
      fpsTimer = 0;
    }
  }

  requestAnimationFrame(frame);
}

async function boot() {
  try {
    bootStage = "renderer oluşturma";
    setLoading(8, "RENDERER BAŞLATILIYOR");
    const camera = new THREE.PerspectiveCamera(69, window.innerWidth / window.innerHeight, 0.1, 80);
    renderer = createRenderer(canvas, isMobile);
    adaptiveQuality = createAdaptiveQuality(renderer, canvas, isMobile);

    bootStage = "createWorld / materyal ve geometri";
    setLoading(28, "PBR MATERYALLER VE IŞIK HAZIRLANIYOR");
    worldData = await createWorld(renderer);

    bootStage = "oyuncu ve çarpışma sistemi";
    setLoading(74, "OYUNCU VE ÇARPIŞMA SİSTEMİ KURULUYOR");
    player = createPlayer(camera, worldData.colliders, worldData.doors, worldData.walkableSurfaces);
    camera.position.set(player.state.x, player.state.y + player.state.eyeHeight, player.state.z);
    camera.rotation.order = "YXZ";

    bootStage = "kontroller ve sahne bağlantısı";
    setLoading(90, "KONTROLLER VE SAHNE BAĞLANIYOR");
    createDebugToggle();
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      resizeRenderer(renderer, camera, entry.contentRect.width, entry.contentRect.height, isMobile);
    });
    resizeObserver.observe($("#game-frame"));

    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      showError("Grafik bağlamı sıfırlandı. Sayfayı yenileyerek yeniden başlat.");
    });
    canvas.addEventListener("webglcontextrestored", () => {
      hideError();
      report("Grafik sistemi geri yüklendi. Keşfe devam edebilirsin.");
    });

    $("#quality-chip").textContent = adaptiveQuality.getLabel();
    $("#start-button").addEventListener("click", () => {
      if (isMobile) {
        const frame = $("#game-frame");
        const lockLandscape = () => {
          try {
            const lockResult = screen.orientation?.lock?.("landscape");
            if (lockResult && typeof lockResult.catch === "function") lockResult.catch(() => {});
          } catch {
            // The CSS rotate prompt remains the fallback when locking is unsupported.
          }
        };
        if (!document.fullscreenElement && typeof frame.requestFullscreen === "function") {
          frame.requestFullscreen({ navigationUI: "hide" }).then(lockLandscape).catch(lockLandscape);
        } else {
          lockLandscape();
        }
      }
      started = true;
      menuOverlay.hidden = true;
      if (!isMobile) canvas.requestPointerLock?.();
      report("Sol joystick ile yürü; sağ tarafı sürükleyerek bak. Yukarı çıkarken sol merdiven kolunu, aşağı inerken sağ kolu kullan; sahanlıkta karşı kola geç.");
    });

    document.addEventListener("pointerlockchange", () => {
      if (!isMobile && started && document.pointerLockElement !== canvas && !document.hidden) {
        menuOverlay.hidden = false;
      }
    });

    if (new URLSearchParams(window.location.search).has("e2e")) {
      window.__yurtTest = {
        getState: () => ({ ...player.state, area: $("#area-name").textContent, detail: $("#area-detail").textContent }),
        getWorldInfo: () => ({
          levels: worldData.levels.map((level) => ({ id: level.id, elevation: level.elevation })),
          zones: worldData.roomZones.length,
          walkableSurfaces: worldData.walkableSurfaces.length,
          doors: worldData.doors.length,
          assetsWithWarnings: worldData.assetWarnings.length,
          dpr: adaptiveQuality?.getDpr()
        }),
        moveFor: (input, seconds) => {
          const sample = {
            forward: false, backward: false, left: false, right: false,
            moveX: 0, moveY: 0, yaw: player.state.yaw, pitch: player.state.pitch,
            ...input
          };
          const frames = Math.ceil(Math.max(0, seconds) * 60);
          for (let i = 0; i < frames; i += 1) player.update(sample, 1 / 60);
          currentArea();
          return { ...player.state, area: $("#area-name").textContent };
        },
        toggleDoor: (index) => {
          const door = worldData.doors[index];
          if (!door) return { ok: false, reason: "missing-door" };
          const ok = requestDoorToggle(door, player.state, player.state.radius, report, worldData.colliders);
          for (let i = 0; i < 120; i += 1) {
            updateDoors(worldData.doors, 1 / 60, player.state, player.state.radius, report, worldData.colliders);
          }
          return { ok, progress: door.userData.progress, animating: door.userData.animating };
        }
      };
    }

    bootStage = "sahneyi başlatma";
    setLoading(100, "SAHNE HAZIR");
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    loadingOverlay.classList.add("is-hidden");
    window.__yurtReady = true;
    startLoop(camera);
  } catch (error) {
    console.error("Yurt Simulator boot failure at:", bootStage, error);
    const message = error?.message || String(error);
    const stack = typeof error?.stack === "string"
      ? error.stack.split("\n").slice(1, 6).join("\n")
      : "";
    window.__yurtBootError = { stage: bootStage, message, stack };
    setLoading(100, "SAHNE BAŞLATILAMADI");
    showError("3D sahne başlatılamadı [" + bootStage + "]: " + message + (stack ? "\n" + stack : ""));
  }
}

boot();