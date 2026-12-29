import { CONFIG } from "../config.js?v=20261229-audit-5";

export function createAdaptiveQuality(renderer, canvas, isMobile) {
  const minDpr = CONFIG.renderer.minDpr;
  const maxDpr = isMobile ? CONFIG.renderer.mobileDpr : CONFIG.renderer.desktopDpr;
  const targetMs = isMobile ? CONFIG.renderer.mobileTargetFrameMs : CONFIG.renderer.targetFrameMs;
  let dpr = renderer.getPixelRatio();
  let elapsed = 0;
  let frames = 0;
  let cooldown = 0;
  let label = isMobile ? "MOBILE AUTO" : "AUTO QUALITY";
  let mode = "high";

  function apply(nextDpr) {
    dpr = Math.max(minDpr, Math.min(maxDpr, nextDpr));
    renderer.setPixelRatio(dpr);
    renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
    if (!isMobile) renderer.shadowMap.enabled = dpr > 0.9;
    mode = dpr <= minDpr + 0.04 ? "low" : dpr < maxDpr - 0.08 ? "medium" : "high";
    label = (isMobile ? "MOBILE " : "") + mode.toUpperCase();
  }

  function sample(frameSeconds) {
    if (!Number.isFinite(frameSeconds) || frameSeconds <= 0) return label;
    elapsed += frameSeconds;
    frames += 1;
    cooldown = Math.max(0, cooldown - frameSeconds);

    if (elapsed >= 2 && frames > 8 && cooldown <= 0) {
      const averageFrameMs = (elapsed / frames) * 1000;
      if (averageFrameMs > targetMs * 1.22 && dpr > minDpr + 0.01) {
        apply(dpr - 0.12);
        cooldown = 4;
      } else if (averageFrameMs < targetMs * 0.72 && dpr < maxDpr - 0.01) {
        apply(dpr + 0.06);
        cooldown = 6;
      }
      elapsed = 0;
      frames = 0;
    }
    return label;
  }

  return {
    sample,
    getLabel: () => label,
    getDpr: () => dpr,
    getMode: () => mode
  };
}
