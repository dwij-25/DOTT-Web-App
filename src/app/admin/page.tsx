import { prisma } from "@/lib/prisma";
import AdminTabs from "@/components/admin/AdminTabs";

const PAID_ORDER_STATUSES = ["COMPLETED", "SHIPPED", "DELIVERED"];

export default async function AdminDashboard() {
  const [totalOrders, totalRevenue, totalStickers, orders, stickers, users, settings, printSheetLogs] =
    await Promise.all([
      prisma.order.count({
        where: { payment_status: { in: PAID_ORDER_STATUSES } },
      }),
      prisma.order.aggregate({
        where: { payment_status: { in: PAID_ORDER_STATUSES } },
        _sum: { total: true },
      }),
      prisma.sticker.count(),
      prisma.order.findMany({
        orderBy: { created_at: "desc" },
        include: { user: true, items: { include: { sticker: true } } },
      }),
      prisma.sticker.findMany({ orderBy: { slot_number: "asc" } }),
      prisma.user.findMany({ orderBy: { created_at: "desc" } }),
      prisma.siteSetting.findMany(),
      prisma.printSheetLog.findMany({
        orderBy: { created_at: "desc" },
        take: 100,
      }),
    ]);

  const settingsMap = settings.reduce((acc: any, setting) => {
    if (setting.key === "GEMINI_API_KEY") return acc;
    acc[setting.key] = setting.value;
    return acc;
  }, {});

  return (
    <AdminTabs
      stats={{ totalOrders, totalRevenue: totalRevenue._sum.total || 0, totalStickers }}
      orders={orders}
      stickers={stickers}
      users={users}
      settings={settingsMap}
      printSheetLogs={printSheetLogs}
    />
  );
}
