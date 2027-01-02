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

// Exact A3 grid geometry matching our grid-line print sheets (without drawing grid lines)
export const CELL_MM = 50;
export const GAP_MM = 5;
export const CELL_PX = Math.round(CELL_MM * MM_TO_PX); // 591 px
export const GAP_PX = Math.round(GAP_MM * MM_TO_PX); // 59 px
export const PITCH_PX = CELL_PX + GAP_PX; // 650 px
export const HALF_GAP_PX = Math.floor(GAP_PX / 2); // 29 px

export type SheetCount = 25 | 35;
export type BackgroundMode = "transparent" | "white" | "black";
export type ContentMode = "stickers" | "cutout" | "both";

export interface SheetLayout {
  count: SheetCount;
  cols: number;
  rows: number;
  originX: number;
  originY: number;
  originXMm: number;
  originYMm: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface StickerPlacement {
  slotIndex: number;
  name: string;
  imageUrl: string;
  cellX: number;
  cellY: number;
  cellXMm: number;
  cellYMm: number;
}

export interface RenderedSheetAssets {
  contoursPerSlot: Point2D[][][]; // [slotIndex][loopIndex][pointIndex] in global sheet mm (0..297, 0..420)
}

/**
 * Returns the exact A3 placement grid for 25 (5x5) or 35 (5x7) stickers
 * matching the spacing and cell size of the original A3 grid-line sheets.
 */
export function getSheetLayout(count: SheetCount): SheetLayout {
  const cols = 5;
  const rows = count === 25 ? 5 : 7;
  const gridSpanW = cols * PITCH_PX;
  const gridSpanH = rows * PITCH_PX;
  const originX = Math.floor((PAGE_W_PX - gridSpanW) / 2); // 129 px
  const originY = Math.floor((PAGE_H_PX - gridSpanH) / 2); // 205 px (35) | 855 px (25)

  return {
    count,
    cols,
    rows,
    originX,
    originY,
    originXMm: originX / MM_TO_PX,
    originYMm: originY / MM_TO_PX,
  };
}

export function getStickerPlacements(
  items: { name: string; image_url: string }[],
  count: SheetCount
): StickerPlacement[] {
  const layout = getSheetLayout(count);
  return items.slice(0, count).map((item, i) => {
    const col = i % layout.cols;
    const row = Math.floor(i / layout.cols);
    const cellX = layout.originX + col * PITCH_PX + HALF_GAP_PX;
    const cellY = layout.originY + row * PITCH_PX + HALF_GAP_PX;

    return {
      slotIndex: i,
      name: item.name,
      imageUrl: item.image_url,
      cellX,
      cellY,
      cellXMm: cellX / MM_TO_PX,
      cellYMm: cellY / MM_TO_PX,
    };
  });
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
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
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
  // Split closed polygon at the two farthest opposite points from index 0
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

function chaikinClosed(pts: Point2D[], passes = 2): Point2D[] {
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

/**
 * Traces smooth closed die-cut contour loops around a single sticker image,
 * returned in cell-local millimeter coordinates [0..CELL_MM].
 */
export function extractStickerContours(
  img: HTMLImageElement,
  offsetMm = 0.5
): Point2D[][] {
  const GRID = 220;
  const PAD = 12;
  const W = GRID + PAD * 2;
  const H = GRID + PAD * 2;

  const offCanvas = document.createElement("canvas");
  offCanvas.width = W;
  offCanvas.height = H;
  const ctx = offCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  const nw = img.naturalWidth || 1;
  const nh = img.naturalHeight || 1;
  const scale = Math.min(GRID / nw, GRID / nh);
  const drawW = nw * scale;
  const drawH = nh * scale;
  const drawX = PAD + (GRID - drawW) / 2;
  const drawY = PAD + (GRID - drawH) / 2;

  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  const imgData = ctx.getImageData(0, 0, W, H).data;
  const fg = new Uint8Array(W * H);

  const minX = Math.max(1, Math.floor(drawX));
  const maxX = Math.min(W - 2, Math.ceil(drawX + drawW) - 1);
  const minY = Math.max(1, Math.floor(drawY));
  const maxY = Math.min(H - 2, Math.ceil(drawY + drawH) - 1);

  // Detect if the sticker has meaningful alpha transparency around its bounding edge
  let transparentBorderCount = 0;
  let borderSamples = 0;
  for (let x = minX; x <= maxX; x++) {
    for (const y of [minY, maxY]) {
      borderSamples++;
      if (imgData[(y * W + x) * 4 + 3] < 32) transparentBorderCount++;
    }
  }
  for (let y = minY; y <= maxY; y++) {
    for (const x of [minX, maxX]) {
      borderSamples++;
      if (imgData[(y * W + x) * 4 + 3] < 32) transparentBorderCount++;
    }
  }

  const hasAlphaCutout = borderSamples > 0 && transparentBorderCount / borderSamples > 0.08;

  if (hasAlphaCutout) {
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const alpha = imgData[(y * W + x) * 4 + 3];
        if (alpha >= 36) fg[y * W + x] = 1;
      }
    }
  } else {
    // Opaque image fallback: check if corners share a uniform solid backdrop to flood-remove
    const corners = [
      (minY * W + minX) * 4,
      (minY * W + maxX) * 4,
      (maxY * W + minX) * 4,
      (maxY * W + maxX) * 4,
    ];
    const refR = imgData[corners[0]];
    const refG = imgData[corners[0] + 1];
    const refB = imgData[corners[0] + 2];
    const cornersUniform = corners.every((c) => {
      const dr = imgData[c] - refR;
      const dg = imgData[c + 1] - refG;
      const db = imgData[c + 2] - refB;
      return Math.hypot(dr, dg, db) < 42;
    });

    if (cornersUniform) {
      // Fill whole drawn rectangle as foreground, then strip outer uniform color via BFS
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          fg[y * W + x] = 1;
        }
      }
      const visited = new Uint8Array(W * H);
      const queue = new Int32Array(W * H);
      let head = 0;
      let tail = 0;
      for (let x = minX; x <= maxX; x++) {
        queue[tail++] = minY * W + x;
        queue[tail++] = maxY * W + x;
      }
      for (let y = minY + 1; y < maxY; y++) {
        queue[tail++] = y * W + minX;
        queue[tail++] = y * W + maxX;
      }
      while (head < tail) {
        const idx = queue[head++];
        if (visited[idx]) continue;
        visited[idx] = 1;
        const p = idx * 4;
        if (imgData[p + 3] < 32) {
          fg[idx] = 0;
        } else {
          const dist = Math.hypot(
            imgData[p] - refR,
            imgData[p + 1] - refG,
            imgData[p + 2] - refB
          );
          if (dist > 34) continue;
          fg[idx] = 0;
        }
        const x = idx % W;
        const y = (idx - x) / W;
        if (x > minX && !visited[idx - 1]) queue[tail++] = idx - 1;
        if (x < maxX && !visited[idx + 1]) queue[tail++] = idx + 1;
        if (y > minY && !visited[idx - W]) queue[tail++] = idx - W;
        if (y < maxY && !visited[idx + W]) queue[tail++] = idx + W;
      }
    } else {
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          fg[y * W + x] = 1;
        }
      }
    }
  }

  // Morphological dilation (at least 1px close to bridge micro-pinholes, plus bleed offset)
  const pxPerMm = GRID / CELL_MM;
  const radiusPx = Math.max(0, Math.round(offsetMm * pxPerMm));
  const effRadius = Math.max(1, radiusPx);
  const dilated = new Uint8Array(W * H);

  const offsets: [number, number][] = [];
  for (let dy = -effRadius; dy <= effRadius; dy++) {
    for (let dx = -effRadius; dx <= effRadius; dx++) {
      if (dx * dx + dy * dy <= effRadius * effRadius + 0.5) {
        offsets.push([dx, dy]);
      }
    }
  }

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (fg[y * W + x] === 1) {
        for (let k = 0; k < offsets.length; k++) {
          const nx = x + offsets[k][0];
          const ny = y + offsets[k][1];
          if (nx >= 1 && nx < W - 1 && ny >= 1 && ny < H - 1) {
            dilated[ny * W + nx] = 1;
          }
        }
      }
    }
  }

  // If offsetMm === 0, erode 1px back so silhouette stays tight while keeping pinholes bridged
  const morphed = new Uint8Array(W * H);
  if (radiusPx === 0) {
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const idx = y * W + x;
        if (
          dilated[idx] &&
          dilated[idx - 1] &&
          dilated[idx + 1] &&
          dilated[idx - W] &&
          dilated[idx + W]
        ) {
          morphed[idx] = 1;
        }
      }
    }
  } else {
    morphed.set(dilated);
  }

  // Outer flood-fill on inverted mask to remove interior holes (single outer cut boundary)
  const outsideBg = new Uint8Array(W * H);
  const bfsQueue = new Int32Array(W * H);
  let qh = 0;
  let qt = 0;
  outsideBg[0] = 1;
  bfsQueue[qt++] = 0;

  while (qh < qt) {
    const idx = bfsQueue[qh++];
    const x = idx % W;
    const y = (idx - x) / W;
    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x < W - 1 ? idx + 1 : -1,
      y > 0 ? idx - W : -1,
      y < H - 1 ? idx + W : -1,
    ];
    for (let n = 0; n < 4; n++) {
      const nb = neighbors[n];
      if (nb >= 0 && !outsideBg[nb] && morphed[nb] === 0) {
        outsideBg[nb] = 1;
        bfsQueue[qt++] = nb;
      }
    }
  }

  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    solid[i] = outsideBg[i] ? 0 : 1;
  }

  // Extract directed boundary half-edges around solid pixels (CW in screen Y-down coords)
  const adj = new Map<number, number[]>();
  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k1 = y1 * (W + 1) + x1;
    const k2 = y2 * (W + 1) + x2;
    const arr = adj.get(k1);
    if (arr) arr.push(k2);
    else adj.set(k1, [k2]);
  };

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (solid[y * W + x] === 0) continue;
      if (solid[(y - 1) * W + x] === 0) addEdge(x, y, x + 1, y);
      if (solid[y * W + x + 1] === 0) addEdge(x + 1, y, x + 1, y + 1);
      if (solid[(y + 1) * W + x] === 0) addEdge(x + 1, y + 1, x, y + 1);
      if (solid[y * W + x - 1] === 0) addEdge(x, y + 1, x, y);
    }
  }

  const loops: Point2D[][] = [];
  const decode = (k: number): Point2D => {
    const x = k % (W + 1);
    const y = (k - x) / (W + 1);
    return { x, y };
  };

  for (const [startKey, targets] of adj.entries()) {
    while (targets.length > 0) {
      const firstNext = targets.pop()!;
      const rawRing: number[] = [startKey];
      let prev = startKey;
      let curr = firstNext;
      let guard = 0;

      while (curr !== startKey && guard < 100000) {
        guard++;
        rawRing.push(curr);
        const candidates = adj.get(curr);
        if (!candidates || candidates.length === 0) break;

        let chosenIdx = candidates.length - 1;
        if (candidates.length > 1) {
          // Pick right-most turn in screen coords to prevent cross-loop pinch artifacts
          const pPrev = decode(prev);
          const pCurr = decode(curr);
          const inAngle = Math.atan2(pCurr.y - pPrev.y, pCurr.x - pPrev.x);
          let bestTurn = Infinity;
          for (let ci = 0; ci < candidates.length; ci++) {
            const pCand = decode(candidates[ci]);
            const outAngle = Math.atan2(pCand.y - pCurr.y, pCand.x - pCurr.x);
            let turn = outAngle - inAngle;
            while (turn <= -Math.PI) turn += Math.PI * 2;
            while (turn > Math.PI) turn -= Math.PI * 2;
            if (turn < bestTurn) {
              bestTurn = turn;
              chosenIdx = ci;
            }
          }
        }
        const nextNode = candidates.splice(chosenIdx, 1)[0];
        prev = curr;
        curr = nextNode;
      }

      if (rawRing.length < 8) continue;
      const pts = rawRing.map(decode);
      const area = Math.abs(polygonSignedArea(pts));
      if (area < 25) continue; // Ignore tiny isolated alpha specks

      const simplified = simplifyClosedPolygon(pts, 0.85);
      const smoothed = chaikinClosed(simplified, 2);
      const cleaned = simplifyClosedPolygon(smoothed, 0.22);

      const mmLoop = cleaned.map((pt) => ({
        x: ((pt.x - PAD) / GRID) * CELL_MM,
        y: ((pt.y - PAD) / GRID) * CELL_MM,
      }));
      loops.push(mmLoop);
    }
  }

  // Fallback rectangle if completely empty/corrupt image
  if (loops.length === 0) {
    return [
      [
        { x: 0, y: 0 },
        { x: CELL_MM, y: 0 },
        { x: CELL_MM, y: CELL_MM },
        { x: 0, y: CELL_MM },
      ],
    ];
  }

  // Largest primary loop first
  loops.sort((a, b) => Math.abs(polygonSignedArea(b)) - Math.abs(polygonSignedArea(a)));
  return loops;
}

/**
 * Renders the 300 DPI A3 canvas (3508 x 4961 px) with NO grid lines,
 * supporting transparent / white / black backgrounds and artwork / cutout-only / both modes.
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
  cachedImages?: Map<string, HTMLImageElement | null>;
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
    cachedImages,
    cachedContours,
  } = params;

  canvas.width = PAGE_W_PX;
  canvas.height = PAGE_H_PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return { placements: [], contoursPerSlot: [] };
  }

  // Clear or fill sheet background (NO grid lines drawn anywhere)
  ctx.clearRect(0, 0, PAGE_W_PX, PAGE_H_PX);
  if (backgroundMode === "white") {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, PAGE_W_PX, PAGE_H_PX);
  } else if (backgroundMode === "black") {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, PAGE_W_PX, PAGE_H_PX);
  }

  const placements = getStickerPlacements(stickers, count);
  const contoursPerSlot: Point2D[][][] = [];
  const needArtwork = contentMode === "stickers" || contentMode === "both";
  const needContours = contentMode === "cutout" || contentMode === "both";

  const images = await Promise.all(
    placements.map(async (p) => {
      if (cachedImages?.has(p.imageUrl)) {
        return cachedImages.get(p.imageUrl) || null;
      }
      const img = await loadBrowserImage(p.imageUrl);
      cachedImages?.set(p.imageUrl, img);
      return img;
    })
  );

  for (let i = 0; i < placements.length; i++) {
    const placement = placements[i];
    const img = images[i];

    // 1. Draw sticker artwork inside the 50x50mm slot (aspect-contain)
    if (needArtwork && img && img.naturalWidth > 0) {
      const scale = Math.min(CELL_PX / img.naturalWidth, CELL_PX / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const drawX = placement.cellX + (CELL_PX - drawW) / 2;
      const drawY = placement.cellY + (CELL_PX - drawH) / 2;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    }

    // 2. Always compute contours so plotter formats stay ready even in Stickers Only mode
    let localContours: Point2D[][] = [];
    if (img && img.naturalWidth > 0) {
      const cacheKey = `${placement.imageUrl}__${offsetMm}`;
      if (cachedContours?.has(cacheKey)) {
        localContours = cachedContours.get(cacheKey)!;
      } else {
        localContours = extractStickerContours(img, offsetMm);
        cachedContours?.set(cacheKey, localContours);
      }
    }

    const globalMmLoops = localContours.map((loop) =>
      loop.map((pt) => ({
        x: placement.cellXMm + pt.x,
        y: placement.cellYMm + pt.y,
      }))
    );
    contoursPerSlot.push(globalMmLoops);

    // 3. Draw Cutout Border stroke on canvas if Cutout Only or Stickers + Cutout is enabled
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

// CRC32 lookup table for injecting pHYs 300 DPI metadata into PNG blobs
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

/**
 * Exports a canvas to a PNG Blob with an embedded 300 DPI pHYs chunk (11811 px/meter)
 * so Photoshop, Illustrator, CorelDRAW & RIP printers recognize exact A3 physical dimensions.
 */
export async function canvasTo300DpiPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const rawBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Canvas toBlob failed"));
    }, "image/png");
  });

  const buf = new Uint8Array(await rawBlob.arrayBuffer());
  // IHDR chunk is always first after 8-byte PNG signature: 8 + 4(len) + 4(type) + 13(data) + 4(crc) = 33
  const insertPos = 33;
  const ppm = Math.round(PRINT_DPI / 0.0254); // 11811 px/m

  const chunk = new Uint8Array(4 + 4 + 9 + 4);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9, false); // chunk length
  chunk[4] = 112; // 'p'
  chunk[5] = 72;  // 'H'
  chunk[6] = 89;  // 'Y'
  chunk[7] = 115; // 's'
  dv.setUint32(8, ppm, false);  // X pixels per unit
  dv.setUint32(12, ppm, false); // Y pixels per unit
  chunk[16] = 1; // unit = meter
  const crc = crc32(chunk.subarray(4, 17));
  dv.setUint32(17, crc, false);

  const out = new Uint8Array(buf.length + chunk.length);
  out.set(buf.subarray(0, insertPos), 0);
  out.set(chunk, insertPos);
  out.set(buf.subarray(insertPos), insertPos + chunk.length);

  return new Blob([out], { type: "image/png" });
}

/**
 * Generates an industry-standard Print & Cut Vector PDF on A3 (297x420 mm)
 * featuring a genuine /Separation /CutContour /DeviceCMYK spot color layer
 * recognized by Roland VersaWorks, Mimaki RasterLink, Graphtec & commercial print RIPs.
 */
export async function generateCutContourPdfBlob(params: {
  contoursPerSlot: Point2D[][][];
  artworkPngBytes?: Uint8Array | null;
  backgroundMode: BackgroundMode;
  includeArtwork: boolean;
  strokeWidthMm: number;
}): Promise<Blob> {
  const { contoursPerSlot, artworkPngBytes, backgroundMode, includeArtwork, strokeWidthMm } = params;

  const pdfDoc = await PDFDocument.create();
  const pageW = PAGE_W_MM * MM_TO_PT;
  const pageH = PAGE_H_MM * MM_TO_PT;
  const page = pdfDoc.addPage([pageW, pageH]);

  // Background fill (White/Black only; leave clear when Transparent)
  if (backgroundMode === "white") {
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
  } else if (backgroundMode === "black") {
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(0, 0, 0) });
  }

  // Embed high-res artwork PNG layer underneath CutContour paths when requested
  if (includeArtwork && artworkPngBytes) {
    const embeddedPng = await pdfDoc.embedPng(artworkPngBytes);
    page.drawImage(embeddedPng, { x: 0, y: 0, width: pageW, height: pageH });
  }

  // Register true /Separation /CutContour /DeviceCMYK Spot Color Space (100% Magenta tint)
  const tintFunc = pdfDoc.context.obj({
    FunctionType: 2,
    Domain: [0, 1],
    C0: [0, 0, 0, 0],
    C1: [0, 1, 0, 0],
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

  // Stroke every sticker cutout border loop with /CutContourCS spot color in PDF bottom-left coordinates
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

/**
 * Generates an SVG file sized strictly in millimeters (297mm x 420mm) for
 * Cricut Design Space, Silhouette Studio Designer, Brother ScanNCut & Illustrator.
 */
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
    `  <!-- DOTT Print Studio · A3 (${PAGE_W_MM}x${PAGE_H_MM}mm) · 50x50mm Stickers · 5mm Gap -->\n` +
    bgElement +
    artworkElement +
    `  <g id="CutContour" fill="none" stroke="${strokeColor}" stroke-width="${strokeMm}" stroke-linejoin="round" stroke-linecap="round">\n` +
    paths.join("\n") +
    `\n  </g>\n` +
    `</svg>\n`;

  return new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
}

/**
 * Generates an AutoCAD R12 DXF in millimeters ($INSUNITS = 4) with closed POLYLINE loops
 * on layer CUTCONTOUR for Silhouette Studio Basic, laser cutters & CNC plotters.
 */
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
    "62", "6", // Magenta
    "6", "CONTINUOUS",
    "0", "ENDTAB",
    "0", "ENDSEC",
    "0", "SECTION",
    "2", "ENTITIES",
  ];

  // Include faint non-cutting page frame reference on CUTCONTOUR? No — strictly only cutout borders!
  for (const slotLoops of contoursPerSlot) {
    for (const loop of slotLoops) {
      if (loop.length < 3) continue;
      lines.push(
        "0", "POLYLINE",
        "8", "CUTCONTOUR",
        "62", "6",
        "66", "1",
        "70", "1" // Closed polyline flag
      );
      for (const pt of loop) {
        lines.push(
          "0", "VERTEX",
          "8", "CUTCONTOUR",
          "10", pt.x.toFixed(3),
          "20", (PAGE_H_MM - pt.y).toFixed(3), // Flip Y for standard CAD bottom-left origin
          "30", "0.0"
        );
      }
      lines.push("0", "SEQEND");
    }
  }

  lines.push("0", "ENDSEC", "0", "EOF", "");
  return new Blob([lines.join("\n")], { type: "application/dxf;charset=utf-8" });
}
