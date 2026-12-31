/**
 * HARİTA — kat planı katmanı (UI-002).
 *
 * Plandan çizilir: odalar, koridor, merdiven boşlukları, kapılar ve oyuncu oku.
 * Kat değiştirme düğmeleri (bodrum / zemin / 1 / 2) haritayı yeniden çizer.
 * Düğme listesi `src/data/floors.js` sözleşmesinden üretilir; böylece beşinci bir
 * kat etiketi arayüze sızamaz (ALAN 04).
 */

import { floorOptions, isKnownFloor, SUB_AREAS } from '../data/floors.js';

const KIND_COLORS = {
  corridor: '#2b3137',
  hall: '#313840',
  room: '#3a4149',
  wet: '#33454f',
  stair: '#463a2b',
  shaft: '#242a2f',
  office: '#3d4148',
  dining: '#40372f',
  lounge: '#3b3540',
  storage: '#33363a'
};

export function createMapOverlay({ plan, locator, onFloorChange }) {
  const overlay = document.getElementById('map-overlay');
  const canvas = document.getElementById('map-canvas');
  const title = document.getElementById('map-title');
  const floorList = document.getElementById('map-floors');
  if (!overlay || !canvas) {
    return { toggle() {}, close() {}, update() {}, isOpen: false, dispose() {} };
  }
  const ctx = canvas.getContext('2d');
  let open = false;
  let floorId = plan.floors[1]?.id || plan.floors[0].id;
  let lastPlayer = null;

  const bounds = {
    minX: plan.site.xMin,
    maxX: plan.site.xMax,
    minZ: plan.site.zMin,
    maxZ: plan.site.zMax
  };

  function layout() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const scale = Math.min(
      canvas.width / (bounds.maxX - bounds.minX + 6),
      canvas.height / (bounds.maxZ - bounds.minZ + 6)
    );
    const offsetX = canvas.width / 2 - ((bounds.minX + bounds.maxX) / 2) * scale;
    const offsetY = canvas.height / 2 - ((bounds.minZ + bounds.maxZ) / 2) * scale;
    return { scale, dpr, offsetX, offsetY };
  }

  function draw() {
    const { scale, dpr, offsetX, offsetY } = layout();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0f1316';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const floor = locator.floorById(floorId);
    if (!floor) return;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    for (const room of floor.rooms) {
      ctx.fillStyle = KIND_COLORS[room.kind] || KIND_COLORS.room;
      for (const r of room.rects) {
        ctx.fillRect(r.minX, r.minZ, r.maxX - r.minX, r.maxZ - r.minZ);
      }
    }
    ctx.lineWidth = 0.12;
    ctx.strokeStyle = 'rgba(180,190,200,0.35)';
    for (const room of floor.rooms) {
      for (const r of room.rects) {
        ctx.strokeRect(r.minX, r.minZ, r.maxX - r.minX, r.maxZ - r.minZ);
      }
    }

    // Merdiven boşlukları
    ctx.fillStyle = 'rgba(190,150,90,0.5)';
    for (const hole of floor.holes || []) {
      ctx.fillRect(hole.minX, hole.minZ, hole.maxX - hole.minX, hole.maxZ - hole.minZ);
    }

    // Kapılar
    ctx.strokeStyle = '#e8c07a';
    ctx.lineWidth = 0.16;
    for (const door of floor.doors) {
      const half = door.width / 2;
      const horizontal = door.wallDir === 'x';
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(door.center.x - half, door.center.z);
        ctx.lineTo(door.center.x + half, door.center.z);
      } else {
        ctx.moveTo(door.center.x, door.center.z - half);
        ctx.lineTo(door.center.x, door.center.z + half);
      }
      ctx.stroke();
    }

    // Oda etiketleri
    ctx.fillStyle = 'rgba(226,232,238,0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontPx = Math.max(0.5, 14 / scale);
    ctx.font = `600 ${fontPx}px "Segoe UI", Roboto, sans-serif`;
    for (const room of floor.rooms) {
      if (room.kind === 'corridor' || room.kind === 'hall') continue;
      const r = room.rects[0];
      if (!r) continue;
      const width = r.maxX - r.minX;
      if (width < 2.4) continue;
      const label = room.name.length > 22 ? `${room.name.slice(0, 20)}…` : room.name;
      ctx.fillText(label, (r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2, width - 0.4);
    }

    if (lastPlayer) {
      const height = lastPlayer.y - floor.elevation;
      if (height > -0.8 && height < floor.height + 0.6) {
        ctx.save();
        ctx.translate(lastPlayer.x, lastPlayer.z);
        ctx.rotate(-lastPlayer.yaw);
        ctx.fillStyle = '#7fd7a6';
        ctx.beginPath();
        ctx.moveTo(0, -0.7);
        ctx.lineTo(0.45, 0.5);
        ctx.lineTo(0, 0.25);
        ctx.lineTo(-0.45, 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();

    // ALAN 16: 12. sınıf kanadı haritada ayrı alt bölge olarak işaretlenir.
    // Beşinci kat değildir; 2. katın içinde geçici konumlu bir kanattır.
    for (const area of Object.values(SUB_AREAS)) {
      if (area.floorId !== floorId) continue;
      const rooms = (area.roomIds || [])
        .map((id) => locator.floorById(floorId)?.rooms.find((r) => r.id === id))
        .filter(Boolean);
      if (!rooms.length) continue;
      const box = rooms.reduce(
        (acc, room) => ({
          minX: Math.min(acc.minX, room.bounds.minX),
          maxX: Math.max(acc.maxX, room.bounds.maxX),
          minZ: Math.min(acc.minZ, room.bounds.minZ),
          maxZ: Math.max(acc.maxZ, room.bounds.maxZ)
        }),
        { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity }
      );
      ctx.save();
      ctx.strokeStyle = 'rgba(255,196,90,0.75)';
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      ctx.lineWidth = 1.5 * dpr;
      ctx.strokeRect(
        offsetX + box.minX * scale,
        offsetY + box.minZ * scale,
        (box.maxX - box.minX) * scale,
        (box.maxZ - box.minZ) * scale
      );
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,214,140,0.9)';
      ctx.font = `600 ${11 * dpr}px "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        area.mapLabel,
        offsetX + ((box.minX + box.maxX) / 2) * scale,
        offsetY + ((box.minZ + box.maxZ) / 2) * scale
      );
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(160,175,190,0.75)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `500 ${12 * dpr}px "Segoe UI", Roboto, sans-serif`;
    ctx.fillText('Kuzey ↑', canvas.width / 2, canvas.height - 8 * dpr);
  }

  function setFloor(nextId) {
    // Bilinmeyen kat kimliği gelirse varsayılana düş; harita çökmez.
    floorId = isKnownFloor(nextId) ? nextId : plan.floors[1]?.id || plan.floors[0].id;
    if (title) title.textContent = locator.floorById(floorId)?.label || '';
    if (floorList) {
      for (const button of floorList.querySelectorAll('[data-floor]')) {
        button.classList.toggle('is-active', button.dataset.floor === floorId);
      }
    }
    if (open) draw();
    onFloorChange?.(floorId);
  }

  function openMap() {
    open = true;
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    draw();
  }

  function close() {
    open = false;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  function toggle() {
    if (open) close();
    else openMap();
  }

  function update(player, yaw) {
    lastPlayer = { x: player.x, y: player.y, z: player.z, yaw };
    if (open) draw();
  }

  /** Kat düğmelerini sözleşmeden yeniden üretir (statik HTML'e güvenmez). */
  function renderFloorButtons() {
    if (!floorList) return;
    floorList.textContent = '';
    for (const option of floorOptions()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.floor = option.id;
      button.textContent = option.label;
      floorList.append(button);
    }
  }

  if (floorList) {
    renderFloorButtons();
    for (const button of floorList.querySelectorAll('[data-floor]')) {
      button.addEventListener('pointerdown', (event) => event.stopPropagation());
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        setFloor(button.dataset.floor);
      });
    }
  }
  for (const button of overlay.querySelectorAll('[data-map-close]')) {
    button.addEventListener('pointerdown', (event) => event.stopPropagation());
    button.addEventListener('click', (event) => {
      event.stopPropagation();
      close();
    });
  }

  setFloor(floorId);

  return {
    toggle,
    open: openMap,
    close,
    update,
    setFloor,
    redraw: draw,
    get isOpen() {
      return open;
    },
    dispose() {}
  };
}
