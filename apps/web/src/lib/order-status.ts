import type { OrderStatus, PaymentStatus } from "@/lib/types";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  placed: "New",
  accepted: "Accepted",
  packed: "Packed",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const ORDER_STATUS_STYLE: Record<OrderStatus, string> = {
  pending_payment: "bg-amber-50 text-amber-800 ring-amber-200",
  placed: "bg-red-50 text-red-700 ring-red-200",
  accepted: "bg-blue-50 text-blue-700 ring-blue-200",
  packed: "bg-violet-50 text-violet-700 ring-violet-200",
  out_for_delivery: "bg-cyan-50 text-cyan-800 ring-cyan-200",
  delivered: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  cancelled: "bg-zinc-100 text-zinc-600 ring-zinc-200",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: "Payment pending",
  paid: "Paid online",
  failed: "Payment failed",
  refunded: "Refunded",
  cod_pending: "Cash on delivery",
  cod_collected: "Cash collected",
};

/** The next forward step an admin can take from a status. */
export const NEXT_STATUS: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  placed: { status: "accepted", label: "Accept order" },
  accepted: { status: "packed", label: "Mark packed" },
  packed: { status: "out_for_delivery", label: "Out for delivery" },
  out_for_delivery: { status: "delivered", label: "Mark delivered" },
};

export const CANCELLABLE: OrderStatus[] = ["pending_payment", "placed", "accepted", "packed"];

export const STATUS_FLOW: OrderStatus[] = ["placed", "accepted", "packed", "out_for_delivery", "delivered"];
