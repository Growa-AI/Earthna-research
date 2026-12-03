/**
 * Browser/server port of Growa `fuse_guided_sfim_hpa` (backend_beta
 * `card/satellite/sentinel_enhance.py` / docs/SATELLITE_MAP_PROCESSING.md §7.1).
 *
 * Esri World Imagery luminance = pan guide (structure / ~sub-meter detail).
 * Sentinel-2 RGB = color; guided filter + SFIM + HPA inject Esri high frequencies
 * for a ~2.5 m super-resolved truecolor look.
 */

export const GUIDED = {
  radiusPx: 5,
  eps: 1e-4,
  sfimSigmaPx: 4, // ~10 m S2 / ~2.5 m product scale at city tiles
  sfimModMin: 0.35,
  sfimModMax: 2.5,
  hpaAlpha: 0.55,
  hpaNoiseThresh: 0.015,
  hpaSigmaFine: 1.2,
  hpaSigmaMid: 3.5,
} as const;

type Rgb = { r: Float32Array; g: Float32Array; b: Float32Array; w: number; h: number };

function decodeRgb(data: Uint8ClampedArray | Buffer, w: number, h: number): Rgb {
  const n = w * h;
  const r = new Float32Array(n);
  const g = new Float32Array(n);
  const b = new Float32Array(n);
  const src = data instanceof Buffer ? new Uint8Array(data) : data;
  const channels = src.length >= n * 4 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const o = i * channels;
    r[i] = src[o]! / 255;
    g[i] = src[o + 1]! / 255;
    b[i] = src[o + 2]! / 255;
  }
  return { r, g, b, w, h };
}

function encodeRgb(rgb: Rgb): Buffer {
  const { r, g, b, w, h } = rgb;
  const out = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    out[i * 3] = Math.max(0, Math.min(255, Math.round(r[i]! * 255)));
    out[i * 3 + 1] = Math.max(0, Math.min(255, Math.round(g[i]! * 255)));
    out[i * 3 + 2] = Math.max(0, Math.min(255, Math.round(b[i]! * 255)));
  }
  return out;
}

/** Separable box blur approximating scipy uniform_filter. */
function boxBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(0, Math.floor(radius));
  if (r === 0) return src.slice();
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const diam = 2 * r + 1;

  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x <= r; x++) {
      const xx = Math.min(w - 1, Math.max(0, x));
      sum += src[y * w + xx]!;
    }
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / diam;
      const leave = Math.min(w - 1, Math.max(0, x - r));
      const enter = Math.min(w - 1, Math.max(0, x + r + 1));
      sum += src[y * w + enter]! - src[y * w + leave]!;
    }
  }

  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) {
      const yy = Math.min(h - 1, Math.max(0, y));
      sum += tmp[yy * w + x]!;
    }
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / diam;
      const leave = Math.min(h - 1, Math.max(0, y - r));
      const enter = Math.min(h - 1, Math.max(0, y + r + 1));
      sum += tmp[enter * w + x]! - tmp[leave * w + x]!;
    }
  }
  return out;
}

/** Approximate gaussian via 3× box (fast). */
function gaussianApprox(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const radius = Math.max(1, Math.round(sigma * 1.5));
  let cur = src;
  for (let i = 0; i < 3; i++) cur = boxBlur(cur, w, h, radius);
  return cur;
}

function guidedFilterChannel(
  guide: Float32Array,
  src: Float32Array,
  w: number,
  h: number,
  radius: number,
  eps: number,
): Float32Array {
  const meanI = boxBlur(guide, w, h, radius);
  const meanP = boxBlur(src, w, h, radius);
  const n = w * h;
  const iP = new Float32Array(n);
  const iI = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    iP[i] = guide[i]! * src[i]!;
    iI[i] = guide[i]! * guide[i]!;
  }
  const corrIP = boxBlur(iP, w, h, radius);
  const corrII = boxBlur(iI, w, h, radius);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const cov = corrIP[i]! - meanI[i]! * meanP[i]!;
    const vari = corrII[i]! - meanI[i]! * meanI[i]!;
    a[i] = cov / (vari + eps);
    b[i] = meanP[i]! - a[i]! * meanI[i]!;
  }
  const meanA = boxBlur(a, w, h, radius);
  const meanB = boxBlur(b, w, h, radius);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = Math.min(1, Math.max(0, meanA[i]! * guide[i]! + meanB[i]!));
  }
  return out;
}

function luminance(r: Float32Array, g: Float32Array, b: Float32Array): Float32Array {
  const n = r.length;
  const pan = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pan[i] = 0.2989 * r[i]! + 0.587 * g[i]! + 0.114 * b[i]!;
  }
  return pan;
}

function s2ValidMask(s2: Rgb): Uint8Array {
  const n = s2.w * s2.h;
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const mx = Math.max(s2.r[i]!, s2.g[i]!, s2.b[i]!);
    m[i] = mx > 0.02 ? 1 : 0;
  }
  return m;
}

/**
 * Fuse Esri RGB (uint8 raw HxWx3/4) with Sentinel-2 RGB of the same size.
 * Returns raw RGB Buffer (HxWx3).
 */
export function fuseGuidedSfimHpa(
  esriRaw: Buffer | Uint8ClampedArray,
  s2Raw: Buffer | Uint8ClampedArray,
  width: number,
  height: number,
): Buffer {
  const esri = decodeRgb(esriRaw, width, height);
  const s2 = decodeRgb(s2Raw, width, height);
  const pan = luminance(esri.r, esri.g, esri.b);
  const radius = GUIDED.radiusPx;
  const eps = GUIDED.eps;

  const snappedR = guidedFilterChannel(pan, s2.r, width, height, radius, eps);
  const snappedG = guidedFilterChannel(pan, s2.g, width, height, radius, eps);
  const snappedB = guidedFilterChannel(pan, s2.b, width, height, radius, eps);

  const panLow = gaussianApprox(pan, width, height, GUIDED.sfimSigmaPx);
  const n = width * height;
  const baseR = new Float32Array(n);
  const baseG = new Float32Array(n);
  const baseB = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const mod = Math.min(
      GUIDED.sfimModMax,
      Math.max(GUIDED.sfimModMin, pan[i]! / (panLow[i]! + 1e-4)),
    );
    baseR[i] = Math.min(1, Math.max(0, snappedR[i]! * mod));
    baseG[i] = Math.min(1, Math.max(0, snappedG[i]! * mod));
    baseB[i] = Math.min(1, Math.max(0, snappedB[i]! * mod));
  }

  const panFine = gaussianApprox(pan, width, height, GUIDED.hpaSigmaFine);
  const panMid = gaussianApprox(pan, width, height, GUIDED.hpaSigmaMid);
  const valid = s2ValidMask(s2);
  for (let i = 0; i < n; i++) {
    const dFine = pan[i]! - panFine[i]!;
    const dMid = pan[i]! - panMid[i]!;
    const dFineClean =
      Math.sign(dFine) * Math.max(0, Math.abs(dFine) - GUIDED.hpaNoiseThresh);
    const hpa = GUIDED.hpaAlpha * (0.6 * dFineClean + 0.4 * dMid);
    if (valid[i]) {
      baseR[i] = Math.min(1, Math.max(0, baseR[i]! + hpa));
      baseG[i] = Math.min(1, Math.max(0, baseG[i]! + hpa));
      baseB[i] = Math.min(1, Math.max(0, baseB[i]! + hpa));
    } else {
      baseR[i] = esri.r[i]!;
      baseG[i] = esri.g[i]!;
      baseB[i] = esri.b[i]!;
    }
  }

  return encodeRgb({ r: baseR, g: baseG, b: baseB, w: width, h: height });
}

/**
 * Dissolve 10 m Sentinel index “pixel blocks” into a continuous wash:
 * 1) heavy blur kills the square grid
 * 2) guided filter re-aligns color to Esri edges (roads / parks)
 * Soft SFIM keeps a hint of structure without reintroducing blocks.
 */
export function harmonizeThematicOverlay(
  esriRaw: Buffer | Uint8ClampedArray,
  indexRaw: Buffer | Uint8ClampedArray,
  width: number,
  height: number,
  opts?: { preBlurSigma?: number; guidedRadius?: number },
): Buffer {
  const preBlurSigma = opts?.preBlurSigma ?? 7;
  const guidedRadius = opts?.guidedRadius ?? 8;
  const esri = decodeRgb(esriRaw, width, height);
  const idx = decodeRgb(indexRaw, width, height);
  const pan = luminance(esri.r, esri.g, esri.b);

  const softR = gaussianApprox(idx.r, width, height, preBlurSigma);
  const softG = gaussianApprox(idx.g, width, height, preBlurSigma);
  const softB = gaussianApprox(idx.b, width, height, preBlurSigma);

  const snappedR = guidedFilterChannel(pan, softR, width, height, guidedRadius, GUIDED.eps);
  const snappedG = guidedFilterChannel(pan, softG, width, height, guidedRadius, GUIDED.eps);
  const snappedB = guidedFilterChannel(pan, softB, width, height, guidedRadius, GUIDED.eps);

  const panLow = gaussianApprox(pan, width, height, GUIDED.sfimSigmaPx * 1.25);
  const n = width * height;
  const outR = new Float32Array(n);
  const outG = new Float32Array(n);
  const outB = new Float32Array(n);
  // Gentler modulation than truecolor — avoid crunchy pixel edges coming back.
  const modMin = 0.55;
  const modMax = 1.65;
  for (let i = 0; i < n; i++) {
    const mod = Math.min(modMax, Math.max(modMin, pan[i]! / (panLow[i]! + 1e-4)));
    const m = 0.55 + 0.45 * (mod - modMin) / (modMax - modMin);
    outR[i] = Math.min(1, Math.max(0, snappedR[i]! * (0.7 + 0.3 * m)));
    outG[i] = Math.min(1, Math.max(0, snappedG[i]! * (0.7 + 0.3 * m)));
    outB[i] = Math.min(1, Math.max(0, snappedB[i]! * (0.7 + 0.3 * m)));
  }

  // Final light blur so residual stair-steps disappear at city zoom.
  return encodeRgb({
    r: gaussianApprox(outR, width, height, 1.2),
    g: gaussianApprox(outG, width, height, 1.2),
    b: gaussianApprox(outB, width, height, 1.2),
    w: width,
    h: height,
  });
}
