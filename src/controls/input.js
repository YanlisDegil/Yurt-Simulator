export function createInput({ canvas, isMobile, joystick, joystickThumb, lookZone, useButton, onInteract }) {
  const keys = Object.create(null);
  const input = { forward: false, backward: false, left: false, right: false, moveX: 0, moveY: 0, yaw: 0, pitch: 0 };
  const TOUCH_LOOK_SENSITIVITY = 0.0044;
  let stickPointer = null;
  let lookPointer = null;
  let lastLook = null;
  let locked = false;

  function clear() {
    for (const key of Object.keys(keys)) keys[key] = false;
    input.forward = input.backward = input.left = input.right = false;
    input.moveX = input.moveY = 0;
    stickPointer = null;
    lookPointer = null;
    lastLook = null;
    joystickThumb.style.transform = "translate(0,0)";
  }

  function turn(dx, dy, sensitivity = 0.0022) {
    input.yaw -= dx * sensitivity;
    input.pitch = Math.max(-1.1, Math.min(1.1, input.pitch - dy * sensitivity));
  }

  function syncKeys() {
    input.forward = Boolean(keys.KeyW || keys.ArrowUp);
    input.backward = Boolean(keys.KeyS || keys.ArrowDown);
    input.left = Boolean(keys.KeyA || keys.ArrowLeft);
    input.right = Boolean(keys.KeyD || keys.ArrowRight);
  }

  document.addEventListener("keydown", (event) => {
    if (event.code === "KeyE" && !event.repeat) {
      event.preventDefault();
      onInteract();
      return;
    }
    if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
    keys[event.code] = true;
    syncKeys();
  });

  document.addEventListener("keyup", (event) => {
    keys[event.code] = false;
    syncKeys();
  });

  canvas.addEventListener("click", () => {
    if (!isMobile && !locked && document.getElementById("menu-overlay").hidden) {
      canvas.requestPointerLock?.();
    }
  });

  document.addEventListener("pointerlockchange", () => {
    locked = document.pointerLockElement === canvas;
  });

  document.addEventListener("mousemove", (event) => {
    if (locked) turn(event.movementX, event.movementY);
  });

  if (isMobile) {
    joystick.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      stickPointer = event.pointerId;
      joystick.setPointerCapture(event.pointerId);
      moveStick(event);
    });
    joystick.addEventListener("pointermove", (event) => {
      if (event.pointerId === stickPointer) {
        event.preventDefault();
        moveStick(event);
      }
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      joystick.addEventListener(type, (event) => {
        if (event.pointerId !== stickPointer) return;
        stickPointer = null;
        input.moveX = input.moveY = 0;
        joystickThumb.style.transform = "translate(0,0)";
      });
    }

    // The look pad fills most of the right half of the landscape screen.
    // Pointer capture keeps camera movement continuous if the finger drifts.
    lookZone.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      lookPointer = event.pointerId;
      lastLook = { x: event.clientX, y: event.clientY };
      lookZone.setPointerCapture(event.pointerId);
    });
    lookZone.addEventListener("pointermove", (event) => {
      if (event.pointerId !== lookPointer || !lastLook) return;
      event.preventDefault();
      const dx = event.clientX - lastLook.x;
      const dy = event.clientY - lastLook.y;
      turn(dx, dy, TOUCH_LOOK_SENSITIVITY);
      lastLook = { x: event.clientX, y: event.clientY };
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      lookZone.addEventListener(type, (event) => {
        if (event.pointerId === lookPointer) {
          lookPointer = null;
          lastLook = null;
        }
      });
    }
    useButton.addEventListener("click", onInteract);
  }

  function moveStick(event) {
    const rect = joystick.getBoundingClientRect();
    let x = event.clientX - rect.left - rect.width / 2;
    let y = event.clientY - rect.top - rect.height / 2;
    const maximum = 42;
    const length = Math.hypot(x, y);
    if (length > maximum) {
      x = (x / length) * maximum;
      y = (y / length) * maximum;
    }
    input.moveX = x / maximum;
    input.moveY = y / maximum;
    joystickThumb.style.transform = "translate(" + x + "px," + y + "px)";
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clear();
  });
  window.addEventListener("blur", clear);
  window.addEventListener("pagehide", clear);

  return { input, clear, isLocked: () => locked };
}
