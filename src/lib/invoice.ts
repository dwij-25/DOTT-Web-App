import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import { PDFDocument, StandardFonts, rgb, type PDFImage } from "pdf-lib";
import { classifyOrderItem } from "@/lib/order-item-type";

export interface InvoiceOrderItem {
  id?: string;
  sticker_id?: string;
  quantity: number;
  price: number;
  size?: string | null;
  sticker: {
    id?: string;
    name: string;
    image_url?: string | null;
    tags?: string[] | null;
    size?: string | null;
  };
}

export interface InvoiceOrderInput {
  order_number: string;
  subtotal: number;
  discount_amount: number;
  delivery_charge: number;
  total: number;
  razorpay_payment_id?: string | null;
  razorpay_order_id?: string | null;
  promo_code_used?: string | null;
  delivery_address?: any;
  created_at: Date | string;
  user: {
    name?: string | null;
    email: string;
  };
  items: InvoiceOrderItem[];
}

function getSiteOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXTAUTH_URL ||
    "https://www.dottdrop.com"
  ).replace(/\/$/, "");
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseDeliveryAddress(deliveryAddress: any): any {
  if (!deliveryAddress) return null;
  if (typeof deliveryAddress === "string") {
    try {
      return JSON.parse(deliveryAddress);
    } catch {
      return deliveryAddress;
    }
  }
  return deliveryAddress;
}

export function formatInvoiceAddress(deliveryAddress: any): string {
  const addr = parseDeliveryAddress(deliveryAddress);
  if (!addr) return "Address not provided.";
  if (typeof addr === "string") return addr;

  const parts = [
    addr.houseFlat,
    addr.streetArea,
    addr.city || addr.cityName,
    addr.state || addr.stateIso,
    addr.country,
  ]
    .map((p) => (typeof p === "string" ? p.trim() : ""))
    .filter(Boolean);

  const joined = parts.join(", ");
  const pincode = typeof addr.pincode === "string" ? addr.pincode.trim() : "";
  if (joined && pincode) return `${joined} - ${pincode}`;
  return joined || pincode || "Address not provided.";
}

export function resolveAbsoluteStickerImageUrl(imageUrl?: string | null): string {
  if (!imageUrl) return "";
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
  const normalized = imageUrl.startsWith("/") ? imageUrl : `/${imageUrl}`;
  return `${getSiteOrigin()}${encodeURI(normalized)}`;
}

/**
 * Generates HTML invoice body for emails, including each sticker thumbnail alongside its name.
 */
export function buildInvoiceEmailHtml(order: InvoiceOrderInput): string {
  const addr = parseDeliveryAddress(order.delivery_address);
  const billerName =
    (addr && typeof addr === "object" && addr.billerName) ||
    order.user?.name ||
    "Customer";
  const billerMobile =
    (addr && typeof addr === "object" && addr.billerMobile) || "N/A";
  const shippedTo = formatInvoiceAddress(order.delivery_address);
  const txnId = order.razorpay_payment_id || order.razorpay_order_id || "N/A";

  const itemsHtml = order.items
    .map((item) => {
      const imgUrl = resolveAbsoluteStickerImageUrl(item.sticker?.image_url);
      const { label } = classifyOrderItem(item);
      const itemTotal = ((item.price * item.quantity) / 100).toFixed(2);
      const badgeColor =
        label === "POSTER"
          ? "background:#b4ff39;color:#000;"
          : label === "STAMP"
            ? "background:#A855F7;color:#fff;"
            : "background:#efefef;color:#333;";

      return `
        <tr>
          <td style="padding: 10px 8px; border-bottom: 1px solid #eee; vertical-align: middle;">
            <table cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
              <tr>
                <td style="width: 48px; height: 48px; padding-right: 12px; vertical-align: middle;">
                  ${
                    imgUrl
                      ? `<div style="width: 44px; height: 44px; border: 1px solid #ddd; background: #111; border-radius: 4px; text-align: center; overflow: hidden;">
                           <img src="${imgUrl}" alt="${escapeHtml(item.sticker?.name || "Sticker")}" width="44" height="44" style="display: block; width: 44px; height: 44px; object-fit: contain;" />
                         </div>`
                      : `<div style="width: 44px; height: 44px; border: 1px solid #ddd; background: #f5f5f5; border-radius: 4px;"></div>`
                  }
                </td>
                <td style="vertical-align: middle;">
                  <div style="font-weight: 700; color: #111; font-size: 13px; line-height: 1.35;">
                    ${escapeHtml(item.sticker?.name || "Sticker")}
                  </div>
                  <div style="margin-top: 3px; font-size: 10px; color: #666;">
                    <span style="display: inline-block; padding: 1px 5px; border-radius: 3px; font-weight: 700; ${badgeColor} margin-right: 5px;">${label}</span>
                    ${item.size ? `<span>${escapeHtml(item.size)}</span>` : ""}
                  </div>
                </td>
              </tr>
            </table>
          </td>
          <td style="padding: 10px 8px; border-bottom: 1px solid #eee; text-align: center; vertical-align: middle; font-size: 13px;">${item.quantity}</td>
          <td style="padding: 10px 8px; border-bottom: 1px solid #eee; text-align: right; vertical-align: middle; font-size: 13px; font-weight: 700;">₹${itemTotal}</td>
        </tr>
      `;
    })
    .join("");

  return `
    <div style="font-family: 'Courier New', Courier, monospace; max-width: 640px; margin: 0 auto; padding: 24px; border: 2px solid #000; background: #fff; color: #111;">
      <div style="border-bottom: 2px solid #000; padding-bottom: 16px; margin-bottom: 20px;">
        <h1 style="margin: 0; font-size: 26px; font-weight: 900; letter-spacing: 0.08em;">DOTT.</h1>
        <p style="margin: 4px 0 0 0; font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 0.14em;">Make Your Mark.</p>
      </div>

      <div style="margin-bottom: 20px; font-size: 13px; line-height: 1.65;">
        <strong style="font-size: 15px;">TAX INVOICE #${escapeHtml(order.order_number)}</strong><br/>
        Date: ${new Date(order.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}<br/>
        Billed To: ${escapeHtml(String(billerName))} (${escapeHtml(order.user?.email || "")})<br/>
        Mobile: ${escapeHtml(String(billerMobile))}<br/>
        Shipped To: ${escapeHtml(shippedTo)}<br/>
        Transaction ID: ${escapeHtml(String(txnId))}
      </div>

      <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
        <thead>
          <tr>
            <th style="padding: 10px 8px; border-bottom: 2px solid #000; text-align: left; font-size: 11px; letter-spacing: 0.1em;">ITEM</th>
            <th style="padding: 10px 8px; border-bottom: 2px solid #000; text-align: center; font-size: 11px; letter-spacing: 0.1em;">QTY</th>
            <th style="padding: 10px 8px; border-bottom: 2px solid #000; text-align: right; font-size: 11px; letter-spacing: 0.1em;">TOTAL</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>

      <div style="text-align: right; margin-bottom: 20px; font-size: 13px; line-height: 1.7;">
        <div>Subtotal: ₹${(order.subtotal / 100).toFixed(2)}</div>
        ${
          order.discount_amount > 0
            ? `<div style="color: #15803d;">Discount${order.promo_code_used ? ` (${escapeHtml(order.promo_code_used)})` : ""}: -₹${(order.discount_amount / 100).toFixed(2)}</div>`
            : ""
        }
        <div>Delivery: ${order.delivery_charge === 0 ? "FREE" : `₹${(order.delivery_charge / 100).toFixed(2)}`}</div>
        <h3 style="margin: 10px 0 0 0; border-top: 2px solid #000; padding-top: 10px; font-size: 16px;">TOTAL: ₹${(order.total / 100).toFixed(2)}</h3>
      </div>

      <div style="font-size: 11px; color: #666; text-align: center; border-top: 1px solid #ddd; padding-top: 16px; line-height: 1.6;">
        A PDF copy of this bill is attached to this email.<br/>
        Thank you for securing a drop with DOTT. · dottdrop@gmail.com
      </div>
    </div>
  `;
}

// Sanitize arbitrary UTF-8 strings so standard WinAnsi PDF fonts never throw encoding errors
function toPdfSafeText(input: string): string {
  return String(input || "")
    .replace(/₹/g, "Rs.")
    .replace(/[•·]/g, "-")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapText(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  size: number,
  maxWidth: number
): string[] {
  const safe = toPdfSafeText(text);
  if (!safe) return [""];
  const words = safe.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function loadStickerImageBytes(imageUrl?: string | null): Promise<Uint8Array | null> {
  if (!imageUrl) return null;

  // 1. Try local filesystem under public/
  if (!/^https?:\/\//i.test(imageUrl)) {
    try {
      const rel = decodeURIComponent(imageUrl).replace(/^\/+/, "");
      const absPath = path.join(process.cwd(), "public", rel);
      const buf = await fs.readFile(absPath);
      return new Uint8Array(buf);
    } catch {
      // Fall back to remote fetch
    }
  }

  // 2. Fetch over HTTPS (handles serverless bundles or external URLs)
  try {
    const targetUrl = resolveAbsoluteStickerImageUrl(imageUrl);
    if (!targetUrl) return null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(targetUrl, { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

async function embedStickerImage(
  pdfDoc: PDFDocument,
  imageUrl?: string | null
): Promise<PDFImage | null> {
  const rawBytes = await loadStickerImageBytes(imageUrl);
  if (!rawBytes || rawBytes.length < 8) return null;

  // Downscale to crisp 128x128 thumbnail flattened onto #111111 so PDFs stay ~100-300KB instead of >25MB
  try {
    const thumbBuf = await sharp(Buffer.from(rawBytes), { failOn: "none" })
      .resize(128, 128, {
        fit: "contain",
        background: { r: 17, g: 17, b: 17, alpha: 1 },
      })
      .flatten({ background: { r: 17, g: 17, b: 17 } })
      .jpeg({ quality: 88 })
      .toBuffer();
    return await pdfDoc.embedJpg(thumbBuf);
  } catch {
    // Only fall back to raw bytes if reasonably small so email attachments never exceed size limits
    if (rawBytes.length > 500_000) return null;
    const isPng =
      rawBytes[0] === 0x89 && rawBytes[1] === 0x50 && rawBytes[2] === 0x4e && rawBytes[3] === 0x47;
    const isJpg = rawBytes[0] === 0xff && rawBytes[1] === 0xd8;
    try {
      if (isPng) return await pdfDoc.embedPng(rawBytes);
      if (isJpg) return await pdfDoc.embedJpg(rawBytes);
      return null;
    } catch {
      return null;
    }
  }
}

/**
 * Generates an A4 multi-page PDF Tax Invoice with embedded sticker thumbnails alongside item names.
 */
export async function generateInvoicePdfBuffer(order: InvoiceOrderInput): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Courier);
  const fontBold = await pdfDoc.embedFont(StandardFonts.CourierBold);
  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const sansRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const PAGE_W = 595.28; // A4 width
  const PAGE_H = 841.89; // A4 height
  const MARGIN = 42;
  const CONTENT_W = PAGE_W - MARGIN * 2;

  const addr = parseDeliveryAddress(order.delivery_address);
  const billerName =
    (addr && typeof addr === "object" && addr.billerName) ||
    order.user?.name ||
    "Customer";
  const billerMobile =
    (addr && typeof addr === "object" && addr.billerMobile) || "N/A";
  const shippedTo = formatInvoiceAddress(order.delivery_address);
  const txnId = order.razorpay_payment_id || order.razorpay_order_id || "N/A";
  const formattedDate = new Date(order.created_at).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
  });

  // Preload unique sticker images in small batches to avoid memory spikes on large orders
  const uniqueUrls = Array.from(
    new Set(order.items.map((item) => item.sticker?.image_url).filter((u): u is string => Boolean(u)))
  );
  const imageCache = new Map<string, PDFImage | null>();
  for (let i = 0; i < uniqueUrls.length; i += 4) {
    const batch = uniqueUrls.slice(i, i + 4);
    await Promise.all(
      batch.map(async (url) => {
        const img = await embedStickerImage(pdfDoc, url);
        imageCache.set(url, img);
      })
    );
  }

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  // Header on page 1
  page.drawText("DOTT.", {
    x: MARGIN,
    y: y - 24,
    size: 28,
    font: sansBold,
    color: rgb(0.04, 0.04, 0.04),
  });
  page.drawText("MAKE YOUR MARK.", {
    x: MARGIN,
    y: y - 40,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.4, 0.4, 0.4),
  });

  const rightHeaderLines = [
    { text: "TAX INVOICE", size: 15, font: sansBold, color: rgb(0.04, 0.04, 0.04) },
    { text: `#${toPdfSafeText(order.order_number)}`, size: 9.5, font: fontBold, color: rgb(0.25, 0.25, 0.25) },
    { text: `Date: ${toPdfSafeText(formattedDate)}`, size: 8.5, font: fontRegular, color: rgb(0.4, 0.4, 0.4) },
    { text: `TXN: ${toPdfSafeText(txnId)}`, size: 8.5, font: fontRegular, color: rgb(0.4, 0.4, 0.4) },
  ];
  let rhY = y - 10;
  for (const line of rightHeaderLines) {
    const w = line.font.widthOfTextAtSize(line.text, line.size);
    page.drawText(line.text, {
      x: PAGE_W - MARGIN - w,
      y: rhY,
      size: line.size,
      font: line.font,
      color: line.color,
    });
    rhY -= line.size + 4;
  }

  y -= 58;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_W - MARGIN, y },
    thickness: 1.5,
    color: rgb(0.05, 0.05, 0.05),
  });

  // Billed To & Shipped To two-column section
  y -= 20;
  const colW = CONTENT_W / 2 - 14;
  const rightColX = MARGIN + CONTENT_W / 2 + 14;

  page.drawText("BILLED TO", { x: MARGIN, y, size: 8.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
  page.drawText("SHIPPED TO", { x: rightColX, y, size: 8.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
  y -= 6;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + colW, y }, thickness: 0.75, color: rgb(0.8, 0.8, 0.8) });
  page.drawLine({ start: { x: rightColX, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.75, color: rgb(0.8, 0.8, 0.8) });

  const billedLines = [
    ...wrapText(String(billerName), sansBold, 10, colW).map((t) => ({ t, f: sansBold, s: 10 })),
    ...wrapText(order.user?.email || "", sansRegular, 8.5, colW).map((t) => ({ t, f: sansRegular, s: 8.5 })),
    ...wrapText(`Mobile: ${billerMobile}`, sansRegular, 8.5, colW).map((t) => ({ t, f: sansRegular, s: 8.5 })),
  ];
  const shippedLines = wrapText(shippedTo, sansRegular, 8.5, colW).map((t) => ({
    t,
    f: sansRegular,
    s: 8.5,
  }));

  let leftY = y - 14;
  for (const l of billedLines) {
    page.drawText(l.t, { x: MARGIN, y: leftY, size: l.s, font: l.f, color: rgb(0.2, 0.2, 0.2) });
    leftY -= l.s + 4;
  }

  let rightY = y - 14;
  for (const l of shippedLines) {
    page.drawText(l.t, { x: rightColX, y: rightY, size: l.s, font: l.f, color: rgb(0.2, 0.2, 0.2) });
    rightY -= l.s + 4;
  }

  y = Math.min(leftY, rightY) - 18;

  const drawTableHeader = () => {
    page.drawText("#", { x: MARGIN, y, size: 8.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText("ITEM", { x: MARGIN + 26, y, size: 8.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText("QTY", { x: MARGIN + 382, y, size: 8.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    const totHeader = "TOTAL";
    const totW = fontBold.widthOfTextAtSize(totHeader, 8.5);
    page.drawText(totHeader, { x: PAGE_W - MARGIN - totW, y, size: 8.5, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    y -= 8;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 1.5,
      color: rgb(0.05, 0.05, 0.05),
    });
    y -= 6;
  };

  drawTableHeader();

  const ROW_H = 44;
  const THUMB_SIZE = 32;

  for (let i = 0; i < order.items.length; i++) {
    if (y - ROW_H < MARGIN + 40) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - MARGIN;
      drawTableHeader();
    }

    const item = order.items[i];
    const rowTop = y;
    const rowMidY = rowTop - ROW_H / 2;

    // Index #
    page.drawText(String(i + 1), {
      x: MARGIN,
      y: rowMidY - 3,
      size: 9,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.45),
    });

    // Thumbnail box alongside item name
    const thumbX = MARGIN + 26;
    const thumbY = rowTop - (ROW_H + THUMB_SIZE) / 2;
    page.drawRectangle({
      x: thumbX,
      y: thumbY,
      width: THUMB_SIZE,
      height: THUMB_SIZE,
      color: rgb(0.07, 0.07, 0.07),
      borderColor: rgb(0.82, 0.82, 0.82),
      borderWidth: 0.75,
    });

    const embeddedImg = item.sticker?.image_url
      ? imageCache.get(item.sticker.image_url) || null
      : null;

    if (embeddedImg) {
      const dims = embeddedImg.scale(1);
      const pad = 2;
      const box = THUMB_SIZE - pad * 2;
      const ratio = Math.min(box / dims.width, box / dims.height);
      const drawW = dims.width * ratio;
      const drawH = dims.height * ratio;
      page.drawImage(embeddedImg, {
        x: thumbX + (THUMB_SIZE - drawW) / 2,
        y: thumbY + (THUMB_SIZE - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }

    // Item name + category + size beside thumbnail
    const textX = thumbX + THUMB_SIZE + 10;
    const maxNameW = 290;
    const nameLines = wrapText(item.sticker?.name || "Sticker", sansBold, 9.5, maxNameW).slice(0, 2);
    const { label } = classifyOrderItem(item);
    const metaText = toPdfSafeText(
      `[${label}]${item.size ? ` ${item.size}` : ""}`
    );

    if (nameLines.length === 1) {
      page.drawText(nameLines[0], {
        x: textX,
        y: rowTop - 18,
        size: 9.5,
        font: sansBold,
        color: rgb(0.06, 0.06, 0.06),
      });
      page.drawText(metaText, {
        x: textX,
        y: rowTop - 31,
        size: 7.5,
        font: fontBold,
        color:
          label === "POSTER"
            ? rgb(0.28, 0.52, 0.05)
            : label === "STAMP"
              ? rgb(0.55, 0.22, 0.78)
              : rgb(0.45, 0.45, 0.45),
      });
    } else {
      page.drawText(nameLines[0], {
        x: textX,
        y: rowTop - 13,
        size: 9,
        font: sansBold,
        color: rgb(0.06, 0.06, 0.06),
      });
      page.drawText(nameLines[1], {
        x: textX,
        y: rowTop - 24,
        size: 9,
        font: sansBold,
        color: rgb(0.06, 0.06, 0.06),
      });
      page.drawText(metaText, {
        x: textX,
        y: rowTop - 35,
        size: 7.5,
        font: fontBold,
        color:
          label === "POSTER"
            ? rgb(0.28, 0.52, 0.05)
            : label === "STAMP"
              ? rgb(0.55, 0.22, 0.78)
              : rgb(0.45, 0.45, 0.45),
      });
    }

    // Qty
    const qtyStr = String(item.quantity);
    page.drawText(qtyStr, {
      x: MARGIN + 388,
      y: rowMidY - 3,
      size: 9.5,
      font: fontRegular,
      color: rgb(0.15, 0.15, 0.15),
    });

    // Line Total
    const totalStr = `Rs.${((item.price * item.quantity) / 100).toFixed(2)}`;
    const totalW = fontBold.widthOfTextAtSize(totalStr, 9.5);
    page.drawText(totalStr, {
      x: PAGE_W - MARGIN - totalW,
      y: rowMidY - 3,
      size: 9.5,
      font: fontBold,
      color: rgb(0.06, 0.06, 0.06),
    });

    y -= ROW_H;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: 0.5,
      color: rgb(0.88, 0.88, 0.88),
    });
  }

  // Totals block (ensure enough vertical space, otherwise new page)
  if (y < MARGIN + 145) {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - MARGIN;
  }

  y -= 20;
  const sumW = 220;
  const sumX = PAGE_W - MARGIN - sumW;

  const drawSummaryRow = (labelText: string, valueText: string, color = rgb(0.2, 0.2, 0.2), bold = false) => {
    const f = bold ? fontBold : fontRegular;
    const s = bold ? 11 : 9;
    page.drawText(toPdfSafeText(labelText), { x: sumX, y, size: s, font: f, color });
    const vw = f.widthOfTextAtSize(toPdfSafeText(valueText), s);
    page.drawText(toPdfSafeText(valueText), { x: PAGE_W - MARGIN - vw, y, size: s, font: f, color });
    y -= 8;
    page.drawLine({
      start: { x: sumX, y },
      end: { x: PAGE_W - MARGIN, y },
      thickness: bold ? 1.5 : 0.5,
      color: bold ? rgb(0.05, 0.05, 0.05) : rgb(0.85, 0.85, 0.85),
    });
    y -= 14;
  };

  drawSummaryRow("SUBTOTAL", `Rs.${(order.subtotal / 100).toFixed(2)}`);
  if (order.discount_amount > 0) {
    drawSummaryRow(
      `DISCOUNT${order.promo_code_used ? ` (${order.promo_code_used})` : ""}`,
      `-Rs.${(order.discount_amount / 100).toFixed(2)}`,
      rgb(0.08, 0.5, 0.24)
    );
  }
  drawSummaryRow(
    "SHIPPING",
    order.delivery_charge === 0 ? "FREE" : `Rs.${(order.delivery_charge / 100).toFixed(2)}`
  );
  y -= 4;
  drawSummaryRow("TOTAL AMOUNT", `Rs.${(order.total / 100).toFixed(2)}`, rgb(0.04, 0.04, 0.04), true);

  // Footer
  const footerY = Math.max(MARGIN + 10, y - 24);
  const f1 = "Thank you for securing a drop with DOTT.";
  const f2 = "Questions? Contact dottdrop@gmail.com | https://www.dottdrop.com";
  page.drawText(f1, {
    x: (PAGE_W - fontRegular.widthOfTextAtSize(f1, 8.5)) / 2,
    y: footerY + 12,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.45, 0.45, 0.45),
  });
  page.drawText(f2, {
    x: (PAGE_W - fontRegular.widthOfTextAtSize(f2, 8.5)) / 2,
    y: footerY,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.45, 0.45, 0.45),
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
