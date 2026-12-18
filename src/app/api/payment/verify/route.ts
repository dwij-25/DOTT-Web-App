import { checkRateLimit } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { buildInvoiceEmailHtml, generateInvoicePdfBuffer } from "@/lib/invoice";
import { appendOrderToGoogleSheet } from "@/lib/google-sheets";
import crypto from "crypto";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "127.0.0.1";
  const endpointName = "verify";
  const rateLimit = await checkRateLimit(ip, endpointName, 100, 15);
  if (!rateLimit.success) return new Response(JSON.stringify({ error: "Too many requests" }), { status: 429, headers: { "Content-Type": "application/json" } });

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const body = await req.json();
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;

    const sign = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSign = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET as string)
      .update(sign.toString())
      .digest("hex");

    if (razorpay_signature === expectedSign) {
      // Payment is verified
      const order = await prisma.order.update({
        where: { razorpay_order_id },
        data: {
          payment_status: "COMPLETED",
          razorpay_payment_id,
        },
        include: {
          items: {
            include: { sticker: true }
          },
          user: true
        }
      });

      // Update user stats and tier
      const stickerCount = order.items.reduce((acc: number, item: any) => acc + item.quantity, 0);
      
      const user = await prisma.user.update({
        where: { id: order.user_id },
        data: {
          total_orders: { increment: 1 },
          total_stickers_bought: { increment: stickerCount },
          points: { increment: Math.floor(order.total / 100) },
        }
      });

      // Simple tier logic
      let newTier = user.tier;
      if (user.total_orders >= 10 && user.tier !== "MARK") newTier = "MARK";
      else if (user.total_orders >= 4 && user.tier === "PIXEL") newTier = "GRID";

      if (newTier !== user.tier) {
        await prisma.user.update({
          where: { id: user.id },
          data: { tier: newTier }
        });
        
        // Send Tier Upgrade Email
        await sendEmail(
          user.email,
          `Welcome to ${newTier} Tier ●`,
          `<h1>You've reached ${newTier} tier!</h1><p>Enjoy your new benefits.</p>`
        );
      }

      // Decrement stock and increment sold for stickers
      for (const item of order.items) {
        await prisma.sticker.update({
          where: { id: item.sticker_id },
          data: {
            stock: { decrement: item.quantity },
            sold: { increment: item.quantity },
          }
        });
      }

      if (order.promo_code_used) {
        await prisma.promoCode.update({
          where: { code: order.promo_code_used },
          data: { used_count: { increment: 1 } }
        });
      }

      // Build HTML Invoice + PDF Attachment
      const invoiceHtml = buildInvoiceEmailHtml(order);
      let pdfAttachments:
        | Array<{ filename: string; content: Buffer; contentType: string }>
        | undefined;
      try {
        const pdfBuffer = await generateInvoicePdfBuffer(order);
        pdfAttachments = [
          {
            filename: `DOTT_Invoice_${order.order_number}.pdf`,
            content: pdfBuffer,
            contentType: "application/pdf",
          },
        ];
      } catch (pdfErr) {
        console.error("Failed to generate invoice PDF:", pdfErr);
      }

      // Send to User
      await sendEmail(
        user.email,
        `DOTT. — Invoice for Order #${order.order_number}`,
        invoiceHtml,
        pdfAttachments
      );

      // Send to Admin
      await sendEmail(
        "dottdrop@gmail.com",
        `[ADMIN] New Order: #${order.order_number}`,
        invoiceHtml,
        pdfAttachments
      );

      // Sync verified order (net of Razorpay fee, credited to Harshil) to Google Sheet ledger
      await appendOrderToGoogleSheet(order).catch((err) =>
        console.error("Sheet sync warning:", err)
      );

      return NextResponse.json({ success: true, order_number: order.order_number });
    } else {
      if (typeof razorpay_order_id === "string" && razorpay_order_id.trim()) {
        const pendingOrder = await prisma.order.findUnique({
          where: { razorpay_order_id: razorpay_order_id.trim() },
        });
        if (
          pendingOrder &&
          pendingOrder.user_id === session.user.id &&
          pendingOrder.payment_status === "PENDING"
        ) {
          await prisma.order.update({
            where: { id: pendingOrder.id },
            data: { payment_status: "FAILED" },
          });
        }
      }
      return new NextResponse("Invalid Signature", { status: 400 });
    }
  } catch (error) {
    // console.error("API Error:", error instanceof Error ? error.message : "Unknown error");
    return new NextResponse("Internal Error", { status: 500 });
  }
}
