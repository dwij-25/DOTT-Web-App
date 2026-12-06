import Link from "next/link";
import { Download, CheckCircle, Package, AlertTriangle } from "lucide-react";
import { prisma } from "@/lib/prisma";

const PAID_STATUSES = ["COMPLETED", "SHIPPED", "DELIVERED"];

export default async function SuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ order_id?: string }>;
}) {
  const resolvedParams = await searchParams;
  const orderId = resolvedParams?.order_id;

  const order = orderId
    ? await prisma.order.findUnique({ where: { order_number: orderId } })
    : null;

  const isPaid = Boolean(order && PAID_STATUSES.includes(order.payment_status));
  const transactionId = order?.razorpay_payment_id || order?.razorpay_order_id;

  return (
    <main className="min-h-screen bg-[#0A0A0A] pt-32 pb-16 px-8 flex flex-col items-center justify-center font-body text-white relative overflow-hidden">
      {/* Background Decor */}
      <div
        className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 blur-[100px] rounded-full pointer-events-none ${
          isPaid ? "bg-[#b4ff39]/5" : "bg-red-500/10"
        }`}
      />

      <div className="border border-white/10 bg-white/5 backdrop-blur-md p-10 md:p-12 flex flex-col items-center max-w-lg w-full text-center relative z-10">
        {isPaid ? (
          <>
            <div className="w-20 h-20 bg-[#b4ff39]/10 rounded-full flex items-center justify-center mb-8 border border-[#b4ff39]/30">
              <CheckCircle className="w-10 h-10 text-[#b4ff39]" />
            </div>

            <div className="text-[10px] font-mono tracking-[0.25em] text-[#b4ff39] uppercase mb-2">
              PAYMENT SUCCESSFUL
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-widest mb-4">
              YOUR ORDER HAS BEEN PLACED.
            </h1>
            <p className="text-white/60 text-sm tracking-wide mb-8 leading-relaxed">
              Payment successful and your order has been placed. You now have access to your official invoice below.
            </p>

            {orderId && (
              <div className="flex flex-col gap-2 w-full mb-8">
                <div className="border border-white/10 bg-black/50 p-4 w-full flex justify-between items-center">
                  <span className="text-[10px] text-white/50 tracking-widest uppercase">ORDER ID</span>
                  <span className="font-display font-bold tracking-[0.2em]">{orderId}</span>
                </div>
                {transactionId && (
                  <div className="border border-white/10 bg-black/50 p-4 w-full flex justify-between items-center gap-3">
                    <span className="text-[10px] text-white/50 tracking-widest uppercase shrink-0">TRANSACTION ID</span>
                    <span className="font-display font-bold tracking-[0.12em] text-[#b4ff39] truncate">{transactionId}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col w-full gap-4">
              {orderId && (
                <Link
                  href={`/invoice/${orderId}`}
                  target="_blank"
                  className="w-full bg-[#b4ff39] text-black font-bold py-4 px-8 tracking-widest text-xs hover:bg-[#b4ff39]/80 transition-colors flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  DOWNLOAD INVOICE
                </Link>
              )}
              <Link
                href="/profile"
                className="w-full border border-white/20 bg-transparent text-white font-bold py-4 px-8 tracking-widest text-xs hover:bg-white/10 transition-colors flex items-center justify-center gap-2"
              >
                <Package className="w-4 h-4" />
                TRACK IN MY PACK
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mb-8 border border-red-500/30">
              <AlertTriangle className="w-10 h-10 text-red-400" />
            </div>

            <div className="text-[10px] font-mono tracking-[0.25em] text-red-400 uppercase mb-2">
              {order ? `PAYMENT ${order.payment_status}` : "PAYMENT INCOMPLETE"}
            </div>
            <h1 className="font-display text-3xl md:text-4xl font-extrabold tracking-widest mb-4">
              PAYMENT NOT COMPLETED.
            </h1>
            <p className="text-white/60 text-sm tracking-wide mb-8 leading-relaxed">
              The payment has failed or you turned back from the payment gateway. Please complete the payment to place your order. No invoice has been generated.
            </p>

            {orderId && (
              <div className="flex flex-col gap-2 w-full mb-8">
                <div className="border border-red-500/20 bg-black/50 p-4 w-full flex justify-between items-center">
                  <span className="text-[10px] text-white/50 tracking-widest uppercase">REFERENCE ID</span>
                  <span className="font-display font-bold tracking-[0.2em]">{orderId}</span>
                </div>
                <div className="border border-red-500/20 bg-black/50 p-4 w-full flex justify-between items-center">
                  <span className="text-[10px] text-white/50 tracking-widest uppercase">STATUS</span>
                  <span className="font-mono text-xs font-bold tracking-widest text-red-400">
                    {order?.payment_status || "UNPAID"} — NO INVOICE
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-col w-full gap-4">
              <Link
                href="/checkout"
                className="w-full bg-red-500 text-white font-bold py-4 px-8 tracking-widest text-xs hover:bg-red-400 transition-colors flex items-center justify-center gap-2"
              >
                COMPLETE PAYMENT AT CHECKOUT →
              </Link>
              <Link
                href="/profile"
                className="w-full border border-white/20 bg-transparent text-white font-bold py-4 px-8 tracking-widest text-xs hover:bg-white/10 transition-colors flex items-center justify-center gap-2"
              >
                <Package className="w-4 h-4" />
                VIEW MY ORDERS
              </Link>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
