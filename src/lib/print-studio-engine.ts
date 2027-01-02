import {
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  rgb,
} from "pdf-lib";

export const PRINT_DPI = 300;
export const MM_TO_PX = PRINT_DPI / 25.4;
export const MM_TO_PT = 72 / 25.4;

export const PAGE_W_MM = 297; // A3 width
export const PAGE_H_MM = 420; // A3 height
export const PAGE_W_PX = 3508; // 297mm @ 300 DPI
export const PAGE_H_PX = 4961; // 420mm @ 300 DPI

// Max A3 utilization with comfortable inter-sticker cut clearance: 3.5mm outer margin + 7.5mm gap
export const SHEET_MARGIN_MM = 3.5;
export const GAP_MM = 7.5;
export const GAP_PX = Math.round(GAP_MM * MM_TO_PX); // 89 px
export const MIN_CUTOUT_CLEARANCE_MM = 0.5;

export type SheetCount = 25 | 35;
export type BackgroundMode = "transparent" | "white" | "black";
export type ContentMode = "stickers" | "cutout" | "both";

export interface SheetLayout {
  count: SheetCount;
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  cellWMm: number;
  cellHMm: number;
  gapPx: number;
  pitchX: number;
  pitchY: number;
  originX: number;
  originY: number;
  originXMm: number;
  originYMm: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface CropBounds {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  hasAlphaCutout: boolean;
  refBgRgb?: [number, number, number];
}

export interface StickerPlacement {
  slotIndex: number;
  name: string;
  imageUrl: string;
  cellX: number;
  cellY: number;
  cellW: number;
  cellH: number;
  cellXMm: number;
  cellYMm: number;
  cellWMm: number;
  cellHMm: number;
  rotate90: boolean;
}

/**
 * Returns max-A3-utilization placement grid for 25 (5x5) or 35 (5x7) stickers.
 * Keeps ~3mm outer safe margin on all 4 edges and 3.5mm gap between sticker cells (~98% A3 utilization).
 */
export function getSheetLayout(count: SheetCount): SheetLayout {
  const cols = 5;
  const rows = count === 25 ? 5 : 7;

  const usableWMm = PAGE_W_MM - SHEET_MARGIN_MM * 2 - (cols - 1) * GAP_MM; // 277 mm
  const usableHMm = PAGE_H_MM - SHEET_MARGIN_MM * 2 - (rows - 1) * GAP_MM; // 400 mm (25) | 393 mm (35)

  const cellW = Math.floor((usableWMm / cols) * MM_TO_PX); // 654 px (55.37 mm)
  const cellH = Math.floor((usableHMm / rows) * MM_TO_PX); // 944 px (79.93 mm) for 25 | 662 px (56.05 mm) for 35

  const pitchX = cellW + GAP_PX;
  const pitchY = cellH + GAP_PX;

  const totalSpanW = cols * cellW + (cols - 1) * GAP_PX;
  const totalSpanH = rows * cellH + (rows - 1) * GAP_PX;

  const originX = Math.floor((PAGE_W_PX - totalSpanW) / 2); // ~37 px (~3.1 mm)
  const originY = Math.floor((PAGE_H_PX - totalSpanH) / 2); // ~36-38 px (~3.1 mm)

  return {
    count,
    cols,
    rows,
    cellW,
    cellH,
    cellWMm: cellW / MM_TO_PX,
    cellHMm: cellH / MM_TO_PX,
    gapPx: GAP_PX,
    pitchX,
    pitchY,
    originX,
    originY,
    originXMm: originX / MM_TO_PX,
    originYMm: originY / MM_TO_PX,
  };
}

export function loadBrowserImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => {
      const fallback = new Image();
      fallback.onload = () => resolve(fallback);
      fallback.onerror = () => resolve(null);
      fallback.src = url;
    };
    img.src = url;
  });
}

/**
 * Inspects a sticker image to compute its tight content bounding box (removing empty padding)
 * so every sticker maximizes its allocated A3 cell dimensions.
 */
export function detectStickerCropBounds(img: HTMLImageElement): CropBounds {
  const nw = img.naturalWidth || 1;
  const nh = img.naturalHeight || 1;
  const PROBE = 256;
  const scale = Math.min(PROBE / nw, PROBE / nh, 1);
  const pw = Math.max(1, Math.round(nw * scale));
  const ph = Math.max(1, Math.round(nh * scale));

  const c = document.createElement("canvas");
  c.width = pw;
  c.height = ph;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { sx: 0, sy: 0, sw: nw, sh: nh, hasAlphaCutout: true };
  }

  ctx.clearRect(0, 0, pw, ph);
  ctx.drawImage(img, 0, 0, pw, ph);
  const data = ctx.getImageData(0, 0, pw, ph).data;

  let transparentBorder = 0;
  let borderTotal = 0;
  for (let x = 0; x < pw; x++) {
    for (const y of [0, ph - 1]) {
      borderTotal++;
      if (data[(y * pw + x) * 4 + 3] < 32) transparentBorder++;
    }
  }
  for (let y = 1; y < ph - 1; y++) {
    for (const x of [0, pw - 1]) {
      borderTotal++;
      if (data[(y * pw + x) * 4 + 3] < 32) transparentBorder++;
    }
  }

  const hasAlphaCutout = borderTotal > 0 && transparentBorder / borderTotal > 0.08;

  let minX = pw;
  let maxX = -1;
  let minY = ph;
  let maxY = -1;
  let refBgRgb: [number, number, number] | undefined;

  if (hasAlphaCutout) {
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        if (data[(y * pw + x) * 4 + 3] >= 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  } else {
    const corners = [
      0,
      (pw - 1) * 4,
      ((ph - 1) * pw) * 4,
      ((ph - 1) * pw + (pw - 1)) * 4,
    ];
    const r0 = data[corners[0]];
    const g0 = data[corners[0] + 1];
    const b0 = data[corners[0] + 2];
    const uniform = corners.every(
      (idx) => Math.hypot(data[idx] - r0, data[idx + 1] - g0, data[idx + 2] - b0) < 42
    );

    if (uniform) {
      refBgRgb = [r0, g0, b0];
      const visited = new Uint8Array(pw * ph);
      const bg = new Uint8Array(pw * ph);
      const queue = new Int32Array(pw * ph);
      let head = 0;
      let tail = 0;

      for (let x = 0; x < pw; x++) {
        queue[tail++] = x;
        queue[tail++] = (ph - 1) * pw + x;
      }
      for (let y = 1; y < ph - 1; y++) {
        queue[tail++] = y * pw;
        queue[tail++] = y * pw + (pw - 1);
      }

      while (head < tail) {
        const idx = queue[head++];
        if (visited[idx]) continue;
        visited[idx] = 1;
        const p = idx * 4;
        const dist = Math.hypot(data[p] - r0, data[p + 1] - g0, data[p + 2] - b0);
        if (data[p + 3] >= 32 && dist > 34) continue;
        bg[idx] = 1;
        const x = idx % pw;
        const y = (idx - x) / pw;
        if (x > 0 && !visited[idx - 1]) queue[tail++] = idx - 1;
        if (x < pw - 1 && !visited[idx + 1]) queue[tail++] = idx + 1;
        if (y > 0 && !visited[idx - pw]) queue[tail++] = idx - pw;
        if (y < ph - 1 && !visited[idx + pw]) queue[tail++] = idx + pw;
      }

      for (let y = 0; y < ph; y++) {
        for (let x = 0; x < pw; x++) {
          if (!bg[y * pw + x]) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { sx: 0, sy: 0, sw: nw, sh: nh, hasAlphaCutout, refBgRgb };
  }

  // Clamp padPx minimal (1px) so stickers don't encroach on inter-sticker gap
  const inv = 1 / scale;
  const padPx = 1 * inv;
  const sx = Math.max(0, Math.floor(minX * inv - padPx));
  const sy = Math.max(0, Math.floor(minY * inv - padPx));
  const ex = Math.min(nw, Math.ceil((maxX + 1) * inv + padPx));
  const ey = Math.min(nh, Math.ceil((maxY + 1) * inv + padPx));

  return {
    sx,
    sy,
    sw: Math.max(1, ex - sx),
    sh: Math.max(1, ey - sy),
    hasAlphaCutout,
    refBgRgb,
  };
}

function polygonSignedArea(pts: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

function perpDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function rdpOpen(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let idx = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDistance(pts[i], pts[0], pts[end]);
    if (d > maxDist) {
      maxDist = d;
      idx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = rdpOpen(pts.slice(0, idx + 1), epsilon);
    const right = rdpOpen(pts.slice(idx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[end]];
}

function simplifyClosedPolygon(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length < 4) return pts;
  let maxD = -1;
  let splitIdx = Math.floor(pts.length / 2);
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[0].x, pts[i].y - pts[0].y);
    if (d > maxD) {
      maxD = d;
      splitIdx = i;
    }
  }
  const arc1 = rdpOpen(pts.slice(0, splitIdx + 1), epsilon);
  const arc2 = rdpOpen([...pts.slice(splitIdx), pts[0]], epsilon);
  const combined = [...arc1.slice(0, -1), ...arc2.slice(0, -1)];
  return combined.length >= 3 ? combined : pts;
}

function chaikinClosed(pts: Point2D[], passes = 1): Point2D[] {
  let curr = pts;
  for (let p = 0; p < passes; p++) {
    if (curr.length < 3) break;
    const next: Point2D[] = [];
    for (let i = 0; i < curr.length; i++) {
      const a = curr[i];
      const b = curr[(i + 1) % curr.length];
      next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
      next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
    }
    curr = next;
  }
  return curr;
}

// 1D Squared Euclidean Distance Transform (Felzenszwalb & Huttenlocher)
function edt1d(f: Float32Array, n: number, d: Float32Array) {
  const v = new Int32Array(n);
  const z = new Float32Array(n + 1);
  let k = 0;
  v[0] = 0;
  z[0] = -1e12;
  z[1] = 1e12;

  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e12;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    d[q] = dx * dx + f[v[k]];
  }
}

function compute2dEuclideanDistance(mask: Uint8Array, targetVal: number, w: number, h: number): Float32Array {
  const INF = 1e9;
  const grid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    grid[i] = mask[i] === targetVal ? 0 : INF;
  }

  const colF = new Float32Array(h);
  const colD = new Float32Array(h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) colF[y] = grid[y * w + x];
    edt1d(colF, h, colD);
    for (let y = 0; y < h; y++) grid[y * w + x] = colD[y];
  }

  const rowF = new Float32Array(w);
  const rowD = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    const off = y * w;
    for (let x = 0; x < w; x++) rowF[x] = grid[off + x];
    edt1d(rowF, w, rowD);
    for (let x = 0; x < w; x++) grid[off + x] = Math.sqrt(rowD[x]);
  }

  return grid;
}

/**
 * Extracts smooth sub-pixel die-cut contours around a tight-cropped sticker placed
 * inside [cellWMm x cellHMm] using an exact Euclidean Signed Distance Field + Marching Squares.
 * Works cleanly even at offsetMm = 0 without eroding or missing image boundaries.
 */
export function extractStickerContours(params: {
  img: HTMLImageElement;
  crop: CropBounds;
  cellWMm: number;
  cellHMm: number;
  offsetMm: number;
  rotate90: boolean;
}): Point2D[][] {
  const { img, crop, cellWMm, cellHMm, offsetMm, rotate90 } = params;

  const PX_PER_MM = 4.5;
  const PAD_MM = 4.0;
  const gridW = Math.round(cellWMm * PX_PER_MM);
  const gridH = Math.round(cellHMm * PX_PER_MM);
  const padPx = Math.round(PAD_MM * PX_PER_MM);
  const W = gridW + padPx * 2;
  const H = gridH + padPx * 2;

  const offCanvas = document.createElement("canvas");
  offCanvas.width = W;
  offCanvas.height = H;
  const ctx = offCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  const effSw = rotate90 ? crop.sh : crop.sw;
  const effSh = rotate90 ? crop.sw : crop.sh;
  const scale = Math.min(gridW / effSw, gridH / effSh);
  const drawW = effSw * scale;
  const drawH = effSh * scale;
  const drawX = padPx + (gridW - drawW) / 2;
  const drawY = padPx + (gridH - drawH) / 2;

  ctx.clearRect(0, 0, W, H);
  if (rotate90) {
    ctx.save();
    ctx.translate(padPx + gridW / 2, padPx + gridH / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(
      img,
      crop.sx,
      crop.sy,
      crop.sw,
      crop.sh,
      -drawH / 2,
      -drawW / 2,
      drawH,
      drawW
    );
    ctx.restore();
  } else {
    ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, drawX, drawY, drawW, drawH);
  }

  const data = ctx.getImageData(0, 0, W, H).data;
  const fg = new Uint8Array(W * H);

  if (crop.hasAlphaCutout) {
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (data[(y * W + x) * 4 + 3] >= 12) {
          fg[y * W + x] = 1;
        }
      }
    }
  } else if (crop.refBgRgb) {
    const [r0, g0, b0] = crop.refBgRgb;
    const minX = Math.max(1, Math.floor(drawX));
    const maxX = Math.min(W - 2, Math.ceil(drawX + drawW) - 1);
    const minY = Math.max(1, Math.floor(drawY));
    const maxY = Math.min(H - 2, Math.ceil(drawY + drawH) - 1);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        fg[y * W + x] = 1;
      }
    }
    const visited = new Uint8Array(W * H);
    const q = new Int32Array(W * H);
    let qh = 0;
    let qt = 0;
    for (let x = minX; x <= maxX; x++) {
      q[qt++] = minY * W + x;
      q[qt++] = maxY * W + x;
    }
    for (let y = minY + 1; y < maxY; y++) {
      q[qt++] = y * W + minX;
      q[qt++] = y * W + maxX;
    }
    while (qh < qt) {
      const idx = q[qh++];
      if (visited[idx]) continue;
      visited[idx] = 1;
      const p = idx * 4;
      const dist = Math.hypot(data[p] - r0, data[p + 1] - g0, data[p + 2] - b0);
      if (data[p + 3] >= 24 && dist > 34) continue;
      fg[idx] = 0;
      const x = idx % W;
      const y = (idx - x) / W;
      if (x > minX && !visited[idx - 1]) q[qt++] = idx - 1;
      if (x < maxX && !visited[idx + 1]) q[qt++] = idx + 1;
      if (y > minY && !visited[idx - W]) q[qt++] = idx - W;
      if (y < maxY && !visited[idx + W]) q[qt++] = idx + W;
    }
  } else {
    const minX = Math.max(1, Math.floor(drawX));
    const maxX = Math.min(W - 2, Math.ceil(drawX + drawW) - 1);
    const minY = Math.max(1, Math.floor(drawY));
    const maxY = Math.min(H - 2, Math.ceil(drawY + drawH) - 1);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        fg[y * W + x] = 1;
      }
    }
  }

  // Filter out tiny isolated alpha specks (< 20 px)
  const compSeen = new Uint8Array(W * H);
  const compQueue = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    if (fg[i] === 1 && !compSeen[i]) {
      let ch = 0;
      let ct = 0;
      compSeen[i] = 1;
      compQueue[ct++] = i;
      while (ch < ct) {
        const cur = compQueue[ch++];
        const x = cur % W;
        const y = (cur - x) / W;
        const nbs = [
          x > 0 ? cur - 1 : -1,
          x < W - 1 ? cur + 1 : -1,
          y > 0 ? cur - W : -1,
          y < H - 1 ? cur + W : -1,
        ];
        for (let n = 0; n < 4; n++) {
          const nb = nbs[n];
          if (nb >= 0 && !compSeen[nb] && fg[nb] === 1) {
            compSeen[nb] = 1;
            compQueue[ct++] = nb;
          }
        }
      }
      if (ct < 20) {
        for (let k = 0; k < ct; k++) fg[compQueue[k]] = 0;
      }
    }
  }

  // Outer flood-fill on background to close interior pinholes into a continuous silhouette
  const outsideBg = new Uint8Array(W * H);
  const bfsQueue = new Int32Array(W * H);
  let bh = 0;
  let bt = 0;
  outsideBg[0] = 1;
  bfsQueue[bt++] = 0;
  while (bh < bt) {
    const cur = bfsQueue[bh++];
    const x = cur % W;
    const y = (cur - x) / W;
    const nbs = [
      x > 0 ? cur - 1 : -1,
      x < W - 1 ? cur + 1 : -1,
      y > 0 ? cur - W : -1,
      y < H - 1 ? cur + W : -1,
    ];
    for (let n = 0; n < 4; n++) {
      const nb = nbs[n];
      if (nb >= 0 && !outsideBg[nb] && fg[nb] === 0) {
        outsideBg[nb] = 1;
        bfsQueue[bt++] = nb;
      }
    }
  }

  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    solid[i] = outsideBg[i] ? 0 : 1;
  }

  const distOut = compute2dEuclideanDistance(solid, 1, W, H);
  const distIn = compute2dEuclideanDistance(solid, 0, W, H);
  const sdf = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    sdf[i] = solid[i] === 1 ? -distIn[i] : distOut[i];
  }

  const iso = offsetMm <= 0 ? 0.35 : Math.max(0.35, offsetMm * PX_PER_MM);

  type EdgeKey = string;
  const edgePt = (ax: number, ay: number, va: number, bx: number, by: number, vb: number): [EdgeKey, Point2D] => {
    const denom = vb - va;
    const t = Math.abs(denom) < 1e-6 ? 0.5 : Math.min(1, Math.max(0, (iso - va) / denom));
    const px = ax + t * (bx - ax);
    const py = ay + t * (by - ay);
    const key = `${Math.round(px * 1000)}_${Math.round(py * 1000)}`;
    return [key, { x: px, y: py }];
  };

  const adj = new Map<EdgeKey, EdgeKey[]>();
  const coords = new Map<EdgeKey, Point2D>();
  const linkSeg = (p1: [EdgeKey, Point2D], p2: [EdgeKey, Point2D]) => {
    if (p1[0] === p2[0]) return;
    coords.set(p1[0], p1[1]);
    coords.set(p2[0], p2[1]);
    const a1 = adj.get(p1[0]);
    if (a1) a1.push(p2[0]);
    else adj.set(p1[0], [p2[0]]);
    const a2 = adj.get(p2[0]);
    if (a2) a2.push(p1[0]);
    else adj.set(p2[0], [p1[0]]);
  };

  for (let y = 0; y < H - 1; y++) {
    for (let x = 0; x < W - 1; x++) {
      const v0 = sdf[y * W + x];
      const v1 = sdf[y * W + (x + 1)];
      const v2 = sdf[(y + 1) * W + (x + 1)];
      const v3 = sdf[(y + 1) * W + x];

      const b0 = v0 < iso ? 8 : 0;
      const b1 = v1 < iso ? 4 : 0;
      const b2 = v2 < iso ? 2 : 0;
      const b3 = v3 < iso ? 1 : 0;
      const code = b0 | b1 | b2 | b3;
      if (code === 0 || code === 15) continue;

      const top = () => edgePt(x, y, v0, x + 1, y, v1);
      const right = () => edgePt(x + 1, y, v1, x + 1, y + 1, v2);
      const bottom = () => edgePt(x + 1, y + 1, v2, x, y + 1, v3);
      const left = () => edgePt(x, y + 1, v3, x, y, v0);

      switch (code) {
        case 1:
        case 14:
          linkSeg(bottom(), left());
          break;
        case 2:
        case 13:
          linkSeg(right(), bottom());
          break;
        case 3:
        case 12:
          linkSeg(right(), left());
          break;
        case 4:
        case 11:
          linkSeg(top(), right());
          break;
        case 6:
        case 9:
          linkSeg(top(), bottom());
          break;
        case 7:
        case 8:
          linkSeg(top(), left());
          break;
        case 5: {
          const avg = 0.25 * (v0 + v1 + v2 + v3);
          if (avg < iso) {
            linkSeg(top(), left());
            linkSeg(right(), bottom());
          } else {
            linkSeg(top(), right());
            linkSeg(bottom(), left());
          }
          break;
        }
        case 10: {
          const avg = 0.25 * (v0 + v1 + v2 + v3);
          if (avg < iso) {
            linkSeg(top(), right());
            linkSeg(bottom(), left());
          } else {
            linkSeg(top(), left());
            linkSeg(right(), bottom());
          }
          break;
        }
      }
    }
  }

  const visitedEdges = new Set<string>();
  const edgePairId = (u: string, v: string) => (u < v ? `${u}|${v}` : `${v}|${u}`);
  const loops: Point2D[][] = [];

  for (const start of adj.keys()) {
    const nbrs = adj.get(start) || [];
    for (const next of nbrs) {
      if (visitedEdges.has(edgePairId(start, next))) continue;
      const ring: Point2D[] = [coords.get(start)!, coords.get(next)!];
      visitedEdges.add(edgePairId(start, next));
      let prev = start;
      let curr = next;
      let guard = 0;

      while (curr !== start && guard < 100000) {
        guard++;
        const cand = adj.get(curr) || [];
        let picked: string | null = null;
        for (const c of cand) {
          if (c !== prev && !visitedEdges.has(edgePairId(curr, c))) {
            picked = c;
            break;
          }
        }
        if (!picked) {
          if (cand.includes(start) && !visitedEdges.has(edgePairId(curr, start))) {
            visitedEdges.add(edgePairId(curr, start));
          }
          break;
        }
        visitedEdges.add(edgePairId(curr, picked));
        if (picked === start) break;
        ring.push(coords.get(picked)!);
        prev = curr;
        curr = picked;
      }

      if (ring.length < 6) continue;
      const area = Math.abs(polygonSignedArea(ring));
      if (area < 30) continue;

      const rdp1 = simplifyClosedPolygon(ring, 0.55);
      const smooth = chaikinClosed(rdp1, 1);
      const finalRing = simplifyClosedPolygon(smooth, 0.25);

      // Guarantee at least MIN_CUTOUT_CLEARANCE_MM separation between any two adjacent sticker cutouts
      const maxOverhang = Math.max(0, (GAP_MM - MIN_CUTOUT_CLEARANCE_MM) / 2);
      loops.push(
        finalRing.map((pt) => ({
          x: Math.min(cellWMm + maxOverhang, Math.max(-maxOverhang, (pt.x - padPx) / PX_PER_MM)),
          y: Math.min(cellHMm + maxOverhang, Math.max(-maxOverhang, (pt.y - padPx) / PX_PER_MM)),
        }))
      );
    }
  }

  if (loops.length === 0) {
    return [
      [
        { x: 0, y: 0 },
        { x: cellWMm, y: 0 },
        { x: cellWMm, y: cellHMm },
        { x: 0, y: cellHMm },
      ],
    ];
  }

  loops.sort((a, b) => Math.abs(polygonSignedArea(b)) - Math.abs(polygonSignedArea(a)));
  return loops;
}

/**
 * Renders the 300 DPI A3 canvas (3508 x 4961 px) maximizing A3 utilization,
 * auto-trimming transparent padding, optionally auto-rotating wide stickers,
 * with NO grid lines, supporting Transparent / White / Black & Artwork / Cutout modes.
 */
export async function renderA3SheetCanvas(params: {
  canvas: HTMLCanvasElement;
  stickers: { name: string; image_url: string }[];
  count: SheetCount;
  backgroundMode: BackgroundMode;
  contentMode: ContentMode;
  offsetMm: number;
  strokeColor: string;
  strokeWidthMm: number;
  autoRotateFit?: boolean;
  cachedImages?: Map<string, HTMLImageElement | null>;
  cachedCrops?: Map<string, CropBounds>;
  cachedContours?: Map<string, Point2D[][]>;
}): Promise<{
  placements: StickerPlacement[];
  contoursPerSlot: Point2D[][][];
}> {
  const {
    canvas,
    stickers,
    count,
    backgroundMode,
    contentMode,
    offsetMm,
    strokeColor,
    strokeWidthMm,
    autoRotateFit = false,
    cachedImages,
    cachedCrops,
    cachedContours,
  } = params;

  canvas.width = PAGE_W_PX;
  canvas.height = PAGE_H_PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { placements: [], contoursPerSlot: [] };
  }

  ctx.clearRect(0, 0, PAGE_W_PX, PAGE_H_PX);
  if (backgroundMode === "white") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, PAGE_W_PX, PAGE_H_PX);
  } else if (backgroundMode === "black") {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, PAGE_W_PX, PAGE_H_PX);
  }

  const layout = getSheetLayout(count);
  const items = stickers.slice(0, count);
  const needArtwork = contentMode === "stickers" || contentMode === "both";
  const needContours = contentMode === "cutout" || contentMode === "both";

  const images = await Promise.all(
    items.map(async (item) => {
      if (cachedImages?.has(item.image_url)) {
        return cachedImages.get(item.image_url) || null;
      }
      const img = await loadBrowserImage(item.image_url);
      cachedImages?.set(item.image_url, img);
      return img;
    })
  );

  const placements: StickerPlacement[] = [];
  const contoursPerSlot: Point2D[][][] = [];

  for (let i = 0; i < items.length; i++) {
    const col = i % layout.cols;
    const row = Math.floor(i / layout.cols);
    const cellX = layout.originX + col * layout.pitchX;
    const cellY = layout.originY + row * layout.pitchY;
    const cellXMm = cellX / MM_TO_PX;
    const cellYMm = cellY / MM_TO_PX;

    const img = images[i];
    let crop: CropBounds = { sx: 0, sy: 0, sw: 1, sh: 1, hasAlphaCutout: true };
    if (img && img.naturalWidth > 0) {
      if (cachedCrops?.has(items[i].image_url)) {
        crop = cachedCrops.get(items[i].image_url)!;
      } else {
        crop = detectStickerCropBounds(img);
        cachedCrops?.set(items[i].image_url, crop);
      }
    }

    let rotate90 = false;
    if (autoRotateFit && img && img.naturalWidth > 0) {
      const normalScale = Math.min(layout.cellW / crop.sw, layout.cellH / crop.sh);
      const rotatedScale = Math.min(layout.cellW / crop.sh, layout.cellH / crop.sw);
      if (rotatedScale > normalScale * 1.1) {
        rotate90 = true;
      }
    }

    placements.push({
      slotIndex: i,
      name: items[i].name,
      imageUrl: items[i].image_url,
      cellX,
      cellY,
      cellW: layout.cellW,
      cellH: layout.cellH,
      cellXMm,
      cellYMm,
      cellWMm: layout.cellWMm,
      cellHMm: layout.cellHMm,
      rotate90,
    });

    if (needArtwork && img && img.naturalWidth > 0) {
      const effW = rotate90 ? crop.sh : crop.sw;
      const effH = rotate90 ? crop.sw : crop.sh;
      const scale = Math.min(layout.cellW / effW, layout.cellH / effH);
      const drawW = effW * scale;
      const drawH = effH * scale;
      const drawX = cellX + (layout.cellW - drawW) / 2;
      const drawY = cellY + (layout.cellH - drawH) / 2;

      if (rotate90) {
        ctx.save();
        ctx.translate(cellX + layout.cellW / 2, cellY + layout.cellH / 2);
        ctx.rotate(Math.PI / 2);
        ctx.drawImage(
          img,
          crop.sx,
          crop.sy,
          crop.sw,
          crop.sh,
          -drawH / 2,
          -drawW / 2,
          drawH,
          drawW
        );
        ctx.restore();
      } else {
        ctx.drawImage(img, crop.sx, crop.sy, crop.sw, crop.sh, drawX, drawY, drawW, drawH);
      }
    }

    let localContours: Point2D[][] = [];
    if (img && img.naturalWidth > 0) {
      const cacheKey = `${items[i].image_url}__${count}__${offsetMm}__${rotate90 ? 1 : 0}`;
      if (cachedContours?.has(cacheKey)) {
        localContours = cachedContours.get(cacheKey)!;
      } else {
        localContours = extractStickerContours({
          img,
          crop,
          cellWMm: layout.cellWMm,
          cellHMm: layout.cellHMm,
          offsetMm,
          rotate90,
        });
        cachedContours?.set(cacheKey, localContours);
      }
    }

    const globalMmLoops = localContours.map((loop) =>
      loop.map((pt) => ({
        x: cellXMm + pt.x,
        y: cellYMm + pt.y,
      }))
    );
    contoursPerSlot.push(globalMmLoops);

    if (needContours && globalMmLoops.length > 0) {
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(1.5, strokeWidthMm * MM_TO_PX);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      for (const loop of globalMmLoops) {
        if (loop.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(loop[0].x * MM_TO_PX, loop[0].y * MM_TO_PX);
        for (let k = 1; k < loop.length; k++) {
          ctx.lineTo(loop[k].x * MM_TO_PX, loop[k].y * MM_TO_PX);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  return { placements, contoursPerSlot };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export async function canvasTo300DpiPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const rawBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Canvas toBlob failed"));
    }, "image/png");
  });

  const buf = new Uint8Array(await rawBlob.arrayBuffer());
  const insertPos = 33;
  const ppm = Math.round(PRINT_DPI / 0.0254);

  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9, false);
  chunk[4] = 112;
  chunk[5] = 72;
  chunk[6] = 89;
  chunk[7] = 115;
  dv.setUint32(8, ppm, false);
  dv.setUint32(12, ppm, false);
  chunk[16] = 1;
  dv.setUint32(17, crc32(chunk.subarray(4, 17)), false);

  const out = new Uint8Array(buf.length + chunk.length);
  out.set(buf.subarray(0, insertPos), 0);
  out.set(chunk, insertPos);
  out.set(buf.subarray(insertPos), insertPos + chunk.length);

  return new Blob([out], { type: "image/png" });
}

export async function generateCutContourPdfBlob(params: {
  contoursPerSlot: Point2D[][][];
  artworkPngBytes?: Uint8Array | null;
  backgroundMode: BackgroundMode;
  includeArtwork: boolean;
  strokeWidthMm: number;
  strokeColor?: string;
}): Promise<Blob> {
  const {
    contoursPerSlot,
    artworkPngBytes,
    backgroundMode,
    includeArtwork,
    strokeWidthMm,
    strokeColor = "#FF00FF",
  } = params;

  const pdfDoc = await PDFDocument.create();
  const pageW = PAGE_W_MM * MM_TO_PT;
  const pageH = PAGE_H_MM * MM_TO_PT;
  const page = pdfDoc.addPage([pageW, pageH]);

  if (backgroundMode === "white") {
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
  } else if (backgroundMode === "black") {
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(0, 0, 0) });
  }

  if (includeArtwork && artworkPngBytes) {
    const embeddedPng = await pdfDoc.embedPng(artworkPngBytes);
    page.drawImage(embeddedPng, { x: 0, y: 0, width: pageW, height: pageH });
  }

  const cmykAlt = strokeColor.toUpperCase() === "#000000" ? [0, 0, 0, 1] : [0, 1, 0, 0];
  const tintFunc = pdfDoc.context.obj({
    FunctionType: 2,
    Domain: [0, 1],
    C0: [0, 0, 0, 0],
    C1: cmykAlt,
    N: 1,
  });
  const tintFuncRef = pdfDoc.context.register(tintFunc);
  const cutContourCs = pdfDoc.context.obj([
    PDFName.of("Separation"),
    PDFName.of("CutContour"),
    PDFName.of("DeviceCMYK"),
    tintFuncRef,
  ]);
  const cutContourCsRef = pdfDoc.context.register(cutContourCs);

  let resources = page.node.Resources();
  if (!resources) {
    resources = pdfDoc.context.obj({});
    page.node.set(PDFName.of("Resources"), resources);
  }
  let colorSpaces = resources.get(PDFName.of("ColorSpace"));
  if (!colorSpaces) {
    colorSpaces = pdfDoc.context.obj({});
    resources.set(PDFName.of("ColorSpace"), colorSpaces);
  }
  const csDict = pdfDoc.context.lookup(colorSpaces) as any;
  csDict.set(PDFName.of("CutContourCS"), cutContourCsRef);

  const strokePt = Math.max(0.25, strokeWidthMm * MM_TO_PT);
  const ops: PDFOperator[] = [
    PDFOperator.of(PDFOperatorNames.PushGraphicsState),
    PDFOperator.of(PDFOperatorNames.StrokingColorspace, [PDFName.of("CutContourCS")]),
    PDFOperator.of(PDFOperatorNames.StrokingColorN, [PDFNumber.of(1)]),
    PDFOperator.of(PDFOperatorNames.SetLineWidth, [PDFNumber.of(Number(strokePt.toFixed(3)))]),
    PDFOperator.of(PDFOperatorNames.SetLineJoinStyle, [PDFNumber.of(1)]),
  ];

  for (const slotLoops of contoursPerSlot) {
    for (const loop of slotLoops) {
      if (loop.length < 3) continue;
      const p0x = Number((loop[0].x * MM_TO_PT).toFixed(3));
      const p0y = Number(((PAGE_H_MM - loop[0].y) * MM_TO_PT).toFixed(3));
      ops.push(PDFOperator.of(PDFOperatorNames.MoveTo, [PDFNumber.of(p0x), PDFNumber.of(p0y)]));
      for (let i = 1; i < loop.length; i++) {
        const px = Number((loop[i].x * MM_TO_PT).toFixed(3));
        const py = Number(((PAGE_H_MM - loop[i].y) * MM_TO_PT).toFixed(3));
        ops.push(PDFOperator.of(PDFOperatorNames.LineTo, [PDFNumber.of(px), PDFNumber.of(py)]));
      }
      ops.push(PDFOperator.of(PDFOperatorNames.ClosePath));
      ops.push(PDFOperator.of(PDFOperatorNames.StrokePath));
    }
  }

  ops.push(PDFOperator.of(PDFOperatorNames.PopGraphicsState));
  page.pushOperators(...ops);

  const bytes = await pdfDoc.save({ useObjectStreams: false });
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}

export function generatePlotterSvgBlob(params: {
  contoursPerSlot: Point2D[][][];
  artworkDataUrl?: string | null;
  backgroundMode: BackgroundMode;
  includeArtwork: boolean;
  strokeColor: string;
  strokeWidthMm: number;
}): Blob {
  const { contoursPerSlot, artworkDataUrl, backgroundMode, includeArtwork, strokeColor, strokeWidthMm } = params;

  const bgElement =
    backgroundMode === "white"
      ? `  <rect id="Background" x="0" y="0" width="${PAGE_W_MM}" height="${PAGE_H_MM}" fill="#FFFFFF" />\n`
      : backgroundMode === "black"
        ? `  <rect id="Background" x="0" y="0" width="${PAGE_W_MM}" height="${PAGE_H_MM}" fill="#000000" />\n`
        : "";

  const artworkElement =
    includeArtwork && artworkDataUrl
      ? `  <g id="Artwork">\n    <image href="${artworkDataUrl}" x="0" y="0" width="${PAGE_W_MM}" height="${PAGE_H_MM}" preserveAspectRatio="none" />\n  </g>\n`
      : "";

  const paths: string[] = [];
  contoursPerSlot.forEach((slotLoops, slotIdx) => {
    slotLoops.forEach((loop, loopIdx) => {
      if (loop.length < 3) return;
      const d =
        loop
          .map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(2)},${pt.y.toFixed(2)}`)
          .join(" ") + " Z";
      paths.push(`    <path id="cut-slot-${slotIdx + 1}-${loopIdx + 1}" d="${d}" />`);
    });
  });

  const strokeMm = Math.max(0.1, strokeWidthMm).toFixed(2);
  const svg =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `width="${PAGE_W_MM}mm" height="${PAGE_H_MM}mm" viewBox="0 0 ${PAGE_W_MM} ${PAGE_H_MM}">\n` +
    `  <!-- DOTT Print Studio · Max A3 (${PAGE_W_MM}x${PAGE_H_MM}mm) · ${GAP_MM}mm Gap -->\n` +
    bgElement +
    artworkElement +
    `  <g id="CutContour" fill="none" stroke="${strokeColor}" stroke-width="${strokeMm}" stroke-linejoin="round" stroke-linecap="round">\n` +
    paths.join("\n") +
    `\n  </g>\n` +
    `</svg>\n`;

  return new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
}

export function generatePlotterDxfBlob(contoursPerSlot: Point2D[][][]): Blob {
  const lines: string[] = [
    "0", "SECTION",
    "2", "HEADER",
    "9", "$INSUNITS",
    "70", "4",
    "9", "$EXTMIN",
    "10", "0.0", "20", "0.0", "30", "0.0",
    "9", "$EXTMAX",
    "10", `${PAGE_W_MM}.0`, "20", `${PAGE_H_MM}.0`, "30", "0.0",
    "0", "ENDSEC",
    "0", "SECTION",
    "2", "TABLES",
    "0", "TABLE",
    "2", "LAYER",
    "70", "1",
    "0", "LAYER",
    "2", "CUTCONTOUR",
    "70", "0",
    "62", "6",
    "6", "CONTINUOUS",
    "0", "ENDTAB",
    "0", "ENDSEC",
    "0", "SECTION",
    "2", "ENTITIES",
  ];

  for (const slotLoops of contoursPerSlot) {
    for (const loop of slotLoops) {
      if (loop.length < 3) continue;
      lines.push("0", "POLYLINE", "8", "CUTCONTOUR", "62", "6", "66", "1", "70", "1");
      for (const pt of loop) {
        lines.push(
          "0", "VERTEX",
          "8", "CUTCONTOUR",
          "10", pt.x.toFixed(3),
          "20", (PAGE_H_MM - pt.y).toFixed(3),
          "30", "0.0"
        );
      }
      lines.push("0", "SEQEND");
    }
  }

  lines.push("0", "ENDSEC", "0", "EOF", "");
  return new Blob([lines.join("\n")], { type: "application/dxf;charset=utf-8" });
}
