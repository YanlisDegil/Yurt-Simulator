/**
 * EŞLENİK KÜRE (equirectangular) ORTAM HARİTASI ÖRNEKLEYİCİ — CPU tarafı yardımcı.
 *
 * Three.js'in `scene.background` / `PMREM` yolunu **birebir** taklit eder:
 *   u = atan2(z, x) / 2π + 0.5 ,  v = asin(y) / π + 0.5
 * ve doku bayrağına saygı duyar: `flipY === true` ise (HDRLoader) dikey eksen
 * çevrilir, `false` ise (EXRLoader) satır 0 alt yarıküredir.
 *
 * Kullanım:
 *   const sampler = createEnvSampler(texture);      // {data,width,height,type,flipY}
 *   sampler.sample(dirX, dirY, dirZ)                // → [r, g, b] (doğrusal)
 *   sampler.luminance(dirX, dirY, dirZ)
 *
 * Sınır: PMREM ön filtresi (pürüzlülük → mip) YOK; yansıma için ham doku
 * örneklenir. Yazılımsal önizlemenin dürüstlük notu bu.
 */

function halfToFloat(h) {
  const s = (h & 0x8000) >> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * 2 ** -14 * (f / 1024);
  if (e === 0x1f) return f ? NaN : (s ? -Infinity : Infinity);
  return (s ? -1 : 1) * 2 ** (e - 15) * (1 + f / 1024);
}

/** Ham doku verisini doğrusal float okuyucuya çevirir (half/float). */
export function createEnvSampler(texture) {
  const { width, height, flipY } = texture;
  // three: FloatType = 1015, HalfFloatType = 1016
  const isFloat = texture.type === 1015;
  const half = isFloat ? null : new Uint16Array(texture.data.buffer, texture.data.byteOffset, texture.data.length);
  const channels = texture.channels ?? 4;
  const read = isFloat ? (i) => texture.data[i] : (i) => halfToFloat(half[i]);

  function texel(x, y) {
    const cx = Math.min(width - 1, Math.max(0, x));
    const cy = Math.min(height - 1, Math.max(0, y));
    const o = (cy * width + cx) * channels;
    return [read(o), read(o + 1), read(o + 2)];
  }

  function sample(dx, dy, dz) {
    const len = Math.hypot(dx, dy, dz) || 1;
    const x = dx / len, y = dy / len, z = dz / len;
    const u = Math.atan2(z, x) / (Math.PI * 2) + 0.5;
    const v = Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI + 0.5;
    // flipY: doku satır 0 üst yarıküre olacak şekilde yüklenir.
    const fx = (u - Math.floor(u)) * width - 0.5;
    const fy = (flipY ? 1 - v : v) * height - 0.5;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const a = texel(x0, y0), b = texel(x0 + 1, y0), c = texel(x0, y0 + 1), d = texel(x0 + 1, y0 + 1);
    return [
      (a[0] * (1 - tx) + b[0] * tx) * (1 - ty) + (c[0] * (1 - tx) + d[0] * tx) * ty,
      (a[1] * (1 - tx) + b[1] * tx) * (1 - ty) + (c[1] * (1 - tx) + d[1] * tx) * ty,
      (a[2] * (1 - tx) + b[2] * tx) * (1 - ty) + (c[2] * (1 - tx) + d[2] * tx) * ty
    ];
  }

  return {
    width,
    height,
    sample,
    luminance(dx, dy, dz) {
      const [r, g, b] = sample(dx, dy, dz);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
  };
}
