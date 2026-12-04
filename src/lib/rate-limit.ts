import { prisma } from "@/lib/prisma";

export async function checkRateLimit(
  ip: string,
  endpoint: string,
  maxRequests: number,
  windowMinutes: number
): Promise<{ success: boolean; message?: string }> {
  try {
    const cleanIp = (ip || "127.0.0.1").split(",")[0].trim();
    const now = new Date();
    const nextExpiry = new Date(now.getTime() + windowMinutes * 60000);

    const record = await prisma.rateLimit.findUnique({
      where: { ip_endpoint: { ip: cleanIp, endpoint } },
    });

    if (!record) {
      await prisma.rateLimit.upsert({
        where: { ip_endpoint: { ip: cleanIp, endpoint } },
        update: { count: { increment: 1 } },
        create: {
          ip: cleanIp,
          endpoint,
          count: 1,
          expiresAt: nextExpiry,
        },
      });
      return { success: true };
    }

    if (record.expiresAt < now) {
      await prisma.rateLimit.update({
        where: { id: record.id },
        data: { count: 1, expiresAt: nextExpiry },
      });
      return { success: true };
    }

    if (record.count >= maxRequests) {
      return { success: false, message: "Too many requests. Please try again later." };
    }

    await prisma.rateLimit.update({
      where: { id: record.id },
      data: { count: { increment: 1 } },
    });

    return { success: true };
  } catch (error) {
    console.error("Rate limit system error:", error);
    // Fail open if the database is overloaded
    return { success: true };
  }
}
