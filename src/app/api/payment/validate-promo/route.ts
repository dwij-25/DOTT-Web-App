import { checkRateLimit } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "127.0.0.1";
  const endpointName = "validate-promo";
  const rateLimit = await checkRateLimit(ip, endpointName, 500, 15);
  if (!rateLimit.success) return new Response(JSON.stringify({ error: "Too many requests" }), { status: 429, headers: { "Content-Type": "application/json" } });

  try {
    const body = await req.json();
    const { code } = body;

    if (!code || !code.trim()) {
      return NextResponse.json({ valid: false, message: "Code required" }, { status: 400 });
    }

    const normalizedCode = code.trim().toUpperCase();

    const promo = await prisma.promoCode.findUnique({
      where: { code: normalizedCode },
      select: {
        code: true,
        discount_type: true,
        discount_value: true,
        is_active: true,
        max_uses: true,
        used_count: true,
        expires_at: true
      }
    });

    if (!promo || !promo.is_active) {
      return NextResponse.json({ valid: false, message: "Invalid promo code" });
    }

    if (promo.max_uses && promo.used_count >= promo.max_uses) {
      return NextResponse.json({ valid: false, message: "Promo code usage limit reached" });
    }

    if (promo.expires_at && promo.expires_at < new Date()) {
      return NextResponse.json({ valid: false, message: "Promo code expired" });
    }

    // Enforce single redemption per user on limited-user drops (e.g. COMMUNITYSTORIES first 10 users)
    if (promo.max_uses !== null) {
      const session = await getServerSession(authOptions);
      if (session?.user?.id) {
        const alreadyUsed = await prisma.order.findFirst({
          where: {
            user_id: session.user.id,
            promo_code_used: promo.code,
            payment_status: "COMPLETED",
          },
          select: { id: true },
        });
        if (alreadyUsed) {
          return NextResponse.json({
            valid: false,
            message: "You have already redeemed this limited drop code.",
          });
        }
      }
    }

    return NextResponse.json({
      valid: true,
      type: promo.discount_type,
      value: promo.discount_value
    });
  } catch (error) {
    // console.error("API Error:", error instanceof Error ? error.message : "Unknown error");
    return new NextResponse("Internal Error", { status: 500 });
  }
}
