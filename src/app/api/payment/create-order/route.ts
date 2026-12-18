import { checkRateLimit } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { razorpay } from "@/lib/razorpay";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { buildInvoiceEmailHtml, generateInvoicePdfBuffer } from "@/lib/invoice";
import { appendOrderToGoogleSheet } from "@/lib/google-sheets";
import { getDefaultSizeForSticker, getUnitPriceForSize, isPosterItem, normalizeStickerSize, DEFAULT_STICKER_SIZE } from "@/lib/sticker-sizes";
import crypto from "crypto";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "127.0.0.1";
  const endpointName = "create-order";
  const rateLimit = await checkRateLimit(ip, endpointName, 500, 15);
  if (!rateLimit.success) return new Response(JSON.stringify({ error: "Too many requests" }), { status: 429, headers: { "Content-Type": "application/json" } });

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const body = await req.json();
    const { items, deliveryAddress, promoCode } = body;

    if (!items || items.length === 0) {
      return new NextResponse("Empty cart", { status: 400 });
    }

    // Calculate subtotal from DB prices & selected size
    let subtotal = 0;
    let standard5cmQty = 0;
    let standard5cmSubtotal = 0;
    const orderItemsData = [];
    
    for (const item of items) {
      const sticker = await prisma.sticker.findUnique({ where: { id: item.id } });
      if (!sticker || !sticker.is_active || sticker.stock < item.quantity) {
        return new NextResponse(`Invalid item: ${item.id}`, { status: 400 });
      }
      const itemSize = normalizeStickerSize(item.customSize || getDefaultSizeForSticker(sticker));
      const unitPrice = getUnitPriceForSize(sticker.price, itemSize, isPosterItem(sticker));
      subtotal += unitPrice * item.quantity;
      if (itemSize === DEFAULT_STICKER_SIZE) {
        standard5cmQty += item.quantity;
        standard5cmSubtotal += unitPrice * item.quantity;
      }
      orderItemsData.push({
        sticker_id: sticker.id,
        quantity: item.quantity,
        price: unitPrice,
        size: itemSize,
      });
    }

    // Get user tier for base discount (Pixel tier gets 0% discount)
    const tier = session.user.tier || "PIXEL";
    const tierDiscountPercent = tier === "MARK" ? 0.15 : tier === "GRID" ? 0.10 : 0;
    
    let discountAmount = Math.round(subtotal * tierDiscountPercent);
    let promoCodeUsed = null;
    let isFreeDelivery = false;
    let isFixedPrice1Rs = false;
    let isTotalBill1Rs = false;
    let isFreeOrder = false;
    
    if (promoCode) {
      const normalizedCode = String(promoCode).trim().toUpperCase();
      const promo = await prisma.promoCode.findUnique({ where: { code: normalizedCode } });
      if (promo && promo.is_active && (!promo.max_uses || promo.used_count < promo.max_uses)) {
        const isExpired = Boolean(promo.expires_at && promo.expires_at < new Date());
        let alreadyRedeemedByUser = false;
        if (promo.max_uses !== null) {
          const prev = await prisma.order.findFirst({
            where: {
              user_id: session.user.id,
              promo_code_used: promo.code,
              payment_status: "COMPLETED",
            },
            select: { id: true },
          });
          alreadyRedeemedByUser = Boolean(prev);
        }

        if (!isExpired && !alreadyRedeemedByUser) {
          promoCodeUsed = promo.code;
          if (promo.discount_type === "FLAT") {
            discountAmount += promo.discount_value * 100; // in paise
          } else if (promo.discount_type === "PERCENT") {
            discountAmount += Math.floor(subtotal * (promo.discount_value / 100));
          } else if (promo.discount_type === "FREE_DELIVERY") {
            isFreeDelivery = true;
          } else if (promo.discount_type === "FIXED_PRICE_1RS") {
            isFixedPrice1Rs = true;
          } else if (promo.discount_type === "TOTAL_BILL_1RS") {
            isTotalBill1Rs = true;
          } else if (promo.discount_type === "FREE_ORDER") {
            isFreeOrder = true;
          }
        }
      }
    }

    // Delivery pricing: Ahmedabad = Rs 50 (5000 paise), Outside Ahmedabad = Rs 80 (8000 paise)
    const destCity = (deliveryAddress?.city || deliveryAddress?.cityName || "") as string;
    const isAhmedabad = destCity?.trim().toLowerCase() === "ahmedabad";
    const standardDelivery = isAhmedabad ? 5000 : 8000;

    let total = 0;
    let deliveryCharge = 0;

    if (isFreeOrder) {
      discountAmount = subtotal;
      deliveryCharge = 0;
      total = 0;
    } else if (isTotalBill1Rs) {
      discountAmount = subtotal; // 100% discount on subtotal
      deliveryCharge = 0; // 0 delivery charge
      total = 100; // 1 Rs total
    } else if (isFixedPrice1Rs) {
      // 1 Rs per standard 5cm x 5cm sticker; larger sizes remain regular price
      discountAmount = Math.max(0, standard5cmSubtotal - (standard5cmQty * 100));
      const discountedSubtotal = subtotal - discountAmount;
      deliveryCharge = isFreeDelivery ? 0 : standardDelivery;
      total = discountedSubtotal + deliveryCharge;
    } else {
      // Evaluate free delivery based on original subtotal (before discounts)
      deliveryCharge = isFreeDelivery ? 0 : (subtotal < 35000 && subtotal > 0 ? standardDelivery : 0);
      total = Math.max(0, subtotal - discountAmount) + deliveryCharge;
    }

    if (total === 0) {
      const orderNumber = `DOTT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
      const newOrder = await prisma.order.create({
        data: {
          user_id: session.user.id,
          order_number: orderNumber,
          subtotal,
          discount_amount: discountAmount,
          delivery_charge: deliveryCharge,
          total,
          razorpay_order_id: "FREE_ORDER_" + crypto.randomBytes(4).toString("hex").toUpperCase(),
          payment_status: "COMPLETED",
          delivery_address: deliveryAddress,
          promo_code_used: promoCodeUsed,
          items: {
            create: orderItemsData
          }
        },
        include: {
          items: { include: { sticker: true } },
          user: true
        }
      });

      const stickerCount = items.reduce((acc: number, item: any) => acc + item.quantity, 0);
      const user = await prisma.user.update({
        where: { id: session.user.id },
        data: {
          total_orders: { increment: 1 },
          total_stickers_bought: { increment: stickerCount },
        }
      });

      // Tier upgrade logic
      let newTier = user.tier;
      if (user.total_orders >= 10 && user.tier !== "MARK") newTier = "MARK";
      else if (user.total_orders >= 4 && user.tier === "PIXEL") newTier = "GRID";

      if (newTier !== user.tier) {
        await prisma.user.update({
          where: { id: user.id },
          data: { tier: newTier }
        });
        
        await sendEmail(
          user.email,
          `Welcome to ${newTier} Tier ●`,
          `<h1>You've reached ${newTier} tier!</h1><p>Enjoy your new benefits.</p>`
        );
      }

      for (const item of items) {
        await prisma.sticker.update({
          where: { id: item.id },
          data: { stock: { decrement: item.quantity }, sold: { increment: item.quantity } }
        });
      }

      if (promoCodeUsed) {
        await prisma.promoCode.update({
          where: { code: promoCodeUsed },
          data: { used_count: { increment: 1 } }
        });
      }

      const invoiceHtml = buildInvoiceEmailHtml(newOrder);
      let pdfAttachments:
        | Array<{ filename: string; content: Buffer; contentType: string }>
        | undefined;
      try {
        const pdfBuffer = await generateInvoicePdfBuffer(newOrder);
        pdfAttachments = [
          {
            filename: `DOTT_Invoice_${newOrder.order_number}.pdf`,
            content: pdfBuffer,
            contentType: "application/pdf",
          },
        ];
      } catch (pdfErr) {
        console.error("Failed to generate free order invoice PDF:", pdfErr);
      }

      await sendEmail(
        user.email,
        `DOTT. — Invoice for Order #${newOrder.order_number}`,
        invoiceHtml,
        pdfAttachments
      );
      await sendEmail(
        "dottdrop@gmail.com",
        `[ADMIN] New FREE Order: #${newOrder.order_number}`,
        invoiceHtml,
        pdfAttachments
      );

      // Sync completed free order to Google Sheet ledger
      await appendOrderToGoogleSheet(newOrder).catch((err) =>
        console.error("Sheet sync warning:", err)
      );

      return NextResponse.json({
        is_free: true,
        order_id: newOrder.order_number
      });
    }

    if (total < 100) {
      return new NextResponse("Minimum amount must be 100 paise", { status: 400 });
    }

    // Create Razorpay order
    const options = {
      amount: total,
      currency: "INR",
      receipt: `rcpt_${crypto.randomBytes(8).toString("hex")}`,
    };
    
    const rzOrder = await razorpay.orders.create(options);

    // Save pending order to DB
    const orderNumber = `DOTT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const newOrder = await prisma.order.create({
      data: {
        user_id: session.user.id,
        order_number: orderNumber,
        subtotal,
        discount_amount: discountAmount,
        delivery_charge: deliveryCharge,
        total,
        razorpay_order_id: rzOrder.id,
        payment_status: "PENDING",
        delivery_address: deliveryAddress,
        promo_code_used: promoCodeUsed,
        items: {
          create: orderItemsData
        }
      }
    });

    return NextResponse.json({
      order_id: rzOrder.id,
      amount: total,
      currency: "INR",
      db_order_id: newOrder.id,
    });
  } catch (error) {
    // console.error("API Error:", error instanceof Error ? error.message : "Unknown error");
    return new NextResponse("Internal Error", { status: 500 });
  }
}
