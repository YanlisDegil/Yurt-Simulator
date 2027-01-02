/**
 * GİRDİ YÖNETİCİSİ — masaüstü (klavye + fare kilidi) ve dokunmatik (joystick + bakış + E).
 *
 * Tasarım kararları (MOB-001..006, DESK-001..002):
 *  - Her dokunuş bir `pointerId` ile izlenir; sol yarı hareket, sağ yarı bakış.
 *    İki parmak aynı anda kullanılabilir, birbirine karışmaz.
 *  - Bakış alanı ekranın sağ %55'idir; küçük bir şerit değil.
 *  - E / harita / hata ayıklama düğmeleri `data-action` taşır, pointer olayını
 *    yakalar ve durdurur; bakış alanına sızmaz.
 *  - Parmak kalkınca bakış deltası sıfırlanır (kamera kendi kendine dönmez).
 *  - Genel `touchmove` engelleme / zoom kilidi YOKTUR; yalnızca oyun yüzeyinde
 *    `touch-action: none` kullanılır.
 */

import { MAX_MOUSE_DELTA, SKIP_AFTER_LOCK, clampMouseDelta, lookDelta } from './look.js';

const MOVE_ZONE_RATIO = 0.42;
const STICK_RADIUS = 56;

export function createInput({ dom, options = {} }) {
  const state = {
    forward: 0,
    right: 0,
    lookX: 0,
    lookY: 0,
    run: false,
    jump: false,
    interact: false,
    pointerLocked: false,
    isTouch: false,
    enabled: true,
    sensitivity: options.sensitivity ?? 0.0022,
    invertY: false
  };

  const keys = new Set();
  const pointers = new Map();
  let movePointer = null;
  let lookPointer = null;
  let stickOrigin = { x: 0, y: 0 };
  let skipLookEvents = 0;
  let stickVector = { x: 0, y: 0 };
  const listeners = new Map();

  const stick = document.getElementById('joystick');
  const stickKnob = document.getElementById('joystick-knob');

  function emit(name, detail) {
    const list = listeners.get(name);
    if (!list) return;
    for (const fn of list) fn(detail);
  }

  function on(name, fn) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    return () => listeners.get(name).delete(fn);
  }

  function isUiTarget(target) {
    return !!(target && target.closest && target.closest('[data-action], [data-ui]'));
  }

  function updateStick() {
    if (!stick) return;
    if (movePointer === null) {
      stick.classList.remove('is-active');
      if (stickKnob) stickKnob.style.transform = 'translate(-50%, -50%)';
      return;
    }
    stick.classList.add('is-active');
    stick.style.left = `${stickOrigin.x}px`;
    stick.style.top = `${stickOrigin.y}px`;
    if (stickKnob) {
      stickKnob.style.transform = `translate(calc(-50% + ${stickVector.x * STICK_RADIUS}px), calc(-50% + ${stickVector.y * STICK_RADIUS}px))`;
    }
  }

  function handlePointerDown(event) {
    state.isTouch = state.isTouch || event.pointerType !== 'mouse';
    if (isUiTarget(event.target)) return;

    if (event.pointerType === 'mouse') {
      if (!state.pointerLocked) {
        pointers.set(event.pointerId, {
          role: 'drag-look',
          lastX: event.clientX,
          lastY: event.clientY
        });
      }
      return;
    }

    const width = window.innerWidth;
    let role = event.clientX < width * MOVE_ZONE_RATIO ? 'move' : 'look';
    if (role === 'move' && movePointer !== null) role = 'look';
    if (role === 'look' && lookPointer !== null) return;

    pointers.set(event.pointerId, {
      role,
      lastX: event.clientX,
      lastY: event.clientY,
      startX: event.clientX,
      startY: event.clientY
    });

    if (role === 'move') {
      movePointer = event.pointerId;
      stickOrigin = { x: event.clientX, y: event.clientY };
      stickVector = { x: 0, y: 0 };
      updateStick();
    } else {
      lookPointer = event.pointerId;
    }

    if (dom.setPointerCapture) {
      try {
        dom.setPointerCapture(event.pointerId);
      } catch {
        /* bazı tarayıcılarda yakalama desteklenmez */
      }
    }
  }

  /**
   * Y ekseni ters çevirme + hassasiyet anında değişebilir (Ayarlar menüsü).
   * `scale` doğrudan hassasiyet çarpanıdır; ters çevirme burada tek kez uygulanır
   * (oyuncu tarafında ikinci kez çevrilirse fare ters çalışır).
   */
  function applyLook(dx, dy, scale) {
    const delta = lookDelta({ dx, dy, sensitivity: scale, invertY: options.invertY, limit: MAX_MOUSE_DELTA });
    state.lookX += delta.x;
    state.lookY += delta.y;
  }

  function setSensitivity(mouseSensitivity, touchSensitivity = options.touchSensitivity / 1.25) {
    state.sensitivity = Number.isFinite(mouseSensitivity) ? mouseSensitivity : state.sensitivity;
    options.touchSensitivity = Number.isFinite(touchSensitivity) ? touchSensitivity * 1.25 : options.touchSensitivity;
  }

  function setInvertY(invert) {
    options.invertY = Boolean(invert);
  }

  function handlePointerMove(event) {
    const info = pointers.get(event.pointerId);
    if (!info) return;

    if (info.role === 'drag-look') {
      if (!state.enabled) return;
      applyLook(event.clientX - info.lastX, event.clientY - info.lastY, state.sensitivity * 0.9);
      info.lastX = event.clientX;
      info.lastY = event.clientY;
      return;
    }

    if (info.role === 'look') {
      if (!state.enabled) return;
      const dx = event.clientX - info.lastX;
      const dy = event.clientY - info.lastY;
      applyLook(dx, dy, state.sensitivity * (options.touchSensitivity ?? 1.25));
      info.lastX = event.clientX;
      info.lastY = event.clientY;
      return;
    }

    if (info.role === 'move') {
      const dx = (event.clientX - info.startX) / STICK_RADIUS;
      const dy = (event.clientY - info.startY) / STICK_RADIUS;
      const length = Math.hypot(dx, dy);
      const scale = length > 1 ? 1 / length : 1;
      stickVector = { x: dx * scale, y: dy * scale };
      state.right = stickVector.x;
      state.forward = -stickVector.y;
      updateStick();
    }
  }

  function endPointer(event) {
    const info = pointers.get(event.pointerId);
    if (!info) return;
    pointers.delete(event.pointerId);
    if (info.role === 'move' && movePointer === event.pointerId) {
      movePointer = null;
      stickVector = { x: 0, y: 0 };
      state.forward = 0;
      state.right = 0;
      updateStick();
    }
    if (info.role === 'look' && lookPointer === event.pointerId) {
      lookPointer = null;
      // Dokunuş bırakıldığında bakış durur: kalan delta yok sayılır.
      state.lookX = 0;
      state.lookY = 0;
    }
  }

  function handleKeyDown(event) {
    const code = event.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (state.enabled) event.preventDefault();
    }
    if (!state.enabled) return;
    if (event.repeat) return;
    keys.add(code);
    if (code === 'KeyE') {
      state.interact = true;
      emit('interact');
    }
    if (code === 'Space') {
      state.jump = true;
      emit('jump');
    }
    if (code === 'KeyM') emit('map');
    if (code === 'F3' || code === 'Backquote') {
      event.preventDefault();
      emit('debug');
    }
    if (code === 'Escape') emit('escape');
    if (code === 'KeyQ') emit('quality');
    if (code === 'KeyR') emit('respawn');
  }

  function handleKeyUp(event) {
    keys.delete(event.code);
    if (event.code === 'Space') state.jump = false;
  }

  function readKeys() {
    if (!state.enabled) {
      state.forward = 0;
      state.right = 0;
      state.run = false;
      return;
    }
    let forward = 0;
    let right = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) right += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) right -= 1;
    const length = Math.hypot(forward, right);
    if (length > 1) {
      forward /= length;
      right /= length;
    }
    // Dokunmatik joystick aktifse klavye değerini ezmesin.
    if (movePointer === null) {
      state.forward = forward;
      state.right = right;
    }
    state.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  function onMouseMove(event) {
    if (!state.pointerLocked || !state.enabled) return;
    // Kilit yeni kurulduğunda tarayıcı tek olayda çok büyük bir delta gönderebilir
    // ("fareyi az oynattım, kamera fırladı"). İlk olay(lar) yutulur.
    if (skipLookEvents > 0) {
      skipLookEvents -= 1;
      return;
    }
    applyLook(event.movementX, event.movementY, state.sensitivity);
  }

  function consumeLook() {
    const look = { x: state.lookX, y: state.lookY };
    state.lookX = 0;
    state.lookY = 0;
    return look;
  }

  function consumeInteract() {
    const value = state.interact;
    state.interact = false;
    return value;
  }

  function requestPointerLock() {
    if (state.isTouch) return;
    if (!dom.requestPointerLock) {
      emit('lockrefused', 'Tarayıcı fare kilidini desteklemiyor; sürükleyerek bakabilirsiniz.');
      return;
    }
    const promise = dom.requestPointerLock();
    if (promise && typeof promise.catch === 'function') {
      promise.catch((error) => {
        emit('lockrefused', `Fare kilidi açılamadı (${error?.name || 'hata'}). Sürükleyerek bakmaya devam edebilirsiniz.`);
      });
    }
  }

  function onLockChange() {
    state.pointerLocked = document.pointerLockElement === dom;
    // Kilit değişiminde biriken bakış sıfırlanır: eski delta yeni kareye sıçramaz.
    state.lookX = 0;
    state.lookY = 0;
    skipLookEvents = state.pointerLocked ? SKIP_AFTER_LOCK : 0;
    emit('lockchange', state.pointerLocked);
    if (!state.pointerLocked) emit('lockexit');
  }

  function onActionClick(event) {
    const target = event.currentTarget;
    const action = target?.dataset?.action;
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (action === 'interact') {
      state.interact = true;
      emit('interact');
    } else if (action === 'jump') {
      state.jump = true;
      emit('jump');
    } else {
      emit(action);
    }
  }

  dom.addEventListener('pointerdown', handlePointerDown);
  dom.addEventListener('pointermove', handlePointerMove);
  dom.addEventListener('pointerup', endPointer);
  dom.addEventListener('pointercancel', endPointer);
  dom.addEventListener('mousemove', onMouseMove);
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  document.addEventListener('pointerlockchange', onLockChange);
  const actionButtons = Array.from(document.querySelectorAll('[data-action]'));
  for (const button of actionButtons) {
    button.addEventListener('pointerdown', (event) => event.stopPropagation());
    button.addEventListener('click', onActionClick);
  }

  const api = {
    state,
    on,
    readKeys,
    setSensitivity,
    setInvertY,
    consumeLook,
    resetLook() {
      state.lookX = 0;
      state.lookY = 0;
      skipLookEvents = state.pointerLocked ? SKIP_AFTER_LOCK : 0;
    },
    consumeInteract,
    requestPointerLock,
    isUiTarget,
    setEnabled(value) {
      state.enabled = value;
      if (!value) {
        state.lookX = 0;
        state.lookY = 0;
        keys.clear();
        state.forward = 0;
        state.right = 0;
        state.jump = false;
      }
    },
    releasePointer() {
      if (document.pointerLockElement === dom) document.exitPointerLock();
    },
    get joystickActive() {
      return movePointer !== null;
    },
    dispose() {
      dom.removeEventListener('pointerdown', handlePointerDown);
      dom.removeEventListener('pointermove', handlePointerMove);
      dom.removeEventListener('pointerup', endPointer);
      dom.removeEventListener('pointercancel', endPointer);
      dom.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      document.removeEventListener('pointerlockchange', onLockChange);
      for (const button of actionButtons) button.removeEventListener('click', onActionClick);
      listeners.clear();
    }
  };

  return api;
}
