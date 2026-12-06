import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "127.0.0.1";
  const rateLimit = await checkRateLimit(ip, "payment-fail", 120, 15);
  if (!rateLimit.success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const razorpay_order_id =
      typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
    const order_number =
      typeof body?.order_number === "string" ? body.order_number.trim() : "";
    const razorpay_payment_id =
      typeof body?.razorpay_payment_id === "string" ? body.razorpay_payment_id.trim() : "";
    const reason =
      typeof body?.reason === "string" ? body.reason.trim() : "PAYMENT_FAILED";

    if (!razorpay_order_id && !order_number) {
      return NextResponse.json({ error: "Order identifier required" }, { status: 400 });
    }

    const order = await prisma.order.findUnique({
      where: razorpay_order_id ? { razorpay_order_id } : { order_number },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.user_id !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Never downgrade an already completed, shipped, or delivered order
    if (order.payment_status !== "PENDING") {
      return NextResponse.json({
        updated: false,
        payment_status: order.payment_status,
        order_number: order.order_number,
      });
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        payment_status: "FAILED",
        ...(razorpay_payment_id && !order.razorpay_payment_id
          ? { razorpay_payment_id }
          : {}),
      },
    });

    return NextResponse.json({
      updated: true,
      payment_status: updated.payment_status,
      order_number: updated.order_number,
      reason,
    });
  } catch (error) {
    console.error("Payment fail handler error:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
