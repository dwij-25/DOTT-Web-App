import crypto from "crypto";
import { razorpay } from "@/lib/razorpay";
import { classifyOrderItem } from "@/lib/order-item-type";
import type { InvoiceOrderInput } from "@/lib/invoice";

const DEFAULT_SPREADSHEET_ID = "1XuZPsGvUPXudiOwKweO6VBY-a6NwtMMb8VInrc-1BPM";
const LEDGER_TAB_NAME = "Order History Ledger";
const PAID_STATUSES = ["COMPLETED", "SHIPPED", "DELIVERED"];

export interface LedgerOrderInput extends InvoiceOrderInput {
  payment_status?: string | null;
}

function formatDateIST(dateInput: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(dateInput));
}

function summarizeItemCategories(items: LedgerOrderInput["items"] = []) {
  let stickers = 0;
  let stamps = 0;
  let posters = 0;

  for (const item of items) {
    const qty = Math.max(1, item.quantity || 1);
    const { category } = classifyOrderItem(item);
    if (category === "POSTER") posters += qty;
    else if (category === "STAMP") stamps += qty;
    else stickers += qty;
  }

  const totalQty = stickers + stamps + posters;
  const parts: string[] = [];
  if (stickers > 0) parts.push(`${stickers} ${stickers === 1 ? "Sticker" : "Stickers"}`);
  if (stamps > 0) parts.push(`${stamps} ${stamps === 1 ? "Stamp" : "Stamps"}`);
  if (posters > 0) parts.push(`${posters} ${posters === 1 ? "Poster" : "Posters"}`);

  return {
    totalQty,
    detail: parts.join(", ") || `${totalQty} items`,
  };
}

/**
 * Fetches exact Razorpay fee (including GST) and payment method for a captured payment.
 */
async function fetchRazorpayPaymentFee(paymentId?: string | null): Promise<{
  feePaise: number;
  methodLabel: string;
}> {
  if (!paymentId) {
    return { feePaise: 0, methodLabel: "Free Order (DOTT Site)" };
  }
  try {
    const payment: any = await razorpay.payments.fetch(paymentId);
    const feePaise = typeof payment?.fee === "number" ? payment.fee : 0;
    const method = payment?.method ? String(payment.method).toUpperCase() : "ONLINE";
    return {
      feePaise,
      methodLabel: `Online - ${method} (Razorpay)`,
    };
  } catch {
    return {
      feePaise: 0,
      methodLabel: "Online (Razorpay)",
    };
  }
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getServiceAccountAccessToken(
  clientEmail: string,
  privateKeyRaw: string
): Promise<string> {
  const privateKey = privateKeyRaw.replace(/\\n/g, "\n");
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signature = crypto.sign("RSA-SHA256", Buffer.from(unsigned), privateKey);
  const assertion = `${unsigned}.${base64Url(signature)}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) {
    throw new Error(`Google OAuth token error: ${res.status}`);
  }
  const json = await res.json();
  return json.access_token;
}

/**
 * Appends a verified paid order to the "Order History Ledger" tab on the finance Google Sheet,
 * deducting Razorpay commission and crediting the net amount to Harshil's account.
 * Never appends FAILED, PENDING, or CANCELLED orders.
 */
export async function appendOrderToGoogleSheet(order: LedgerOrderInput): Promise<boolean> {
  if (order.payment_status && !PAID_STATUSES.includes(order.payment_status)) {
    return false;
  }

  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
  const saEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const saKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim();

  if (!webhookUrl && (!saEmail || !saKey)) {
    return false;
  }

  try {
    const addr =
      typeof order.delivery_address === "string"
        ? (() => {
            try {
              return JSON.parse(order.delivery_address);
            } catch {
              return null;
            }
          })()
        : order.delivery_address;

    const customerName =
      (addr && typeof addr === "object" && addr.billerName) ||
      order.user?.name ||
      "Customer";

    const { totalQty, detail } = summarizeItemCategories(order.items);
    const { feePaise, methodLabel } = await fetchRazorpayPaymentFee(
      order.razorpay_payment_id
    );

    const grossRs = Number((order.total / 100).toFixed(2));
    const rzpFeeRs = Number((feePaise / 100).toFixed(2));
    const netAfterFeeRs = Number(Math.max(0, (order.total - feePaise) / 100).toFixed(2));

    const row: Array<string | number> = [
      formatDateIST(order.created_at),
      order.order_number,
      String(customerName),
      order.user?.email || "",
      detail,
      totalQty,
      methodLabel,
      order.payment_status || "COMPLETED",
      grossRs,
      rzpFeeRs,
      netAfterFeeRs,
      "Harshil",
      netAfterFeeRs,
      order.razorpay_payment_id || order.razorpay_order_id || "",
    ];

    if (webhookUrl) {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheetName: LEDGER_TAB_NAME,
          orderNumber: order.order_number,
          row,
        }),
      });
      if (!res.ok) {
        console.error("Google Sheets webhook error:", res.status);
        return false;
      }
      return true;
    }

    if (saEmail && saKey) {
      const spreadsheetId =
        process.env.GOOGLE_SHEETS_ID?.trim() || DEFAULT_SPREADSHEET_ID;
      const token = await getServiceAccountAccessToken(saEmail, saKey);
      const range = encodeURIComponent(`'${LEDGER_TAB_NAME}'!A:N`);
      const res = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ values: [row] }),
        }
      );
      if (!res.ok) {
        console.error("Google Sheets API append error:", res.status);
        return false;
      }
      return true;
    }
  } catch (err) {
    console.error("Failed to append order to Google Sheet:", err);
  }
  return false;
}
