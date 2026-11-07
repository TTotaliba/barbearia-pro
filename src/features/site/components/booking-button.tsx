import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { getBookingAction } from "../model";

/**
 * Single entry point for "Agendar horário": opens the online booking flow when available,
 * otherwise a real channel of the shop (WhatsApp/phone/contact).
 */
export function BookingButton({
  shop,
  variant = "solid",
  className,
  label = "Agendar horário",
}: {
  shop: { name: string; whatsapp: string | null; phone: string | null; slug?: string; onlineBooking?: boolean };
  variant?: "solid" | "outline" | "compact";
  className?: string;
  label?: string;
}) {
  const action = getBookingAction(shop);
  const external = action.kind === "whatsapp";
  return (
    <a
      href={action.href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      data-booking={action.kind}
      className={cn(
        "group inline-flex items-center justify-center gap-2 font-semibold uppercase tracking-[0.16em] transition-all duration-300",
        variant === "solid" &&
          "bg-[var(--shop-primary)] px-7 py-4 text-xs text-[var(--shop-primary-fg)] shadow-site hover:-translate-y-0.5 hover:brightness-110",
        variant === "outline" &&
          "border border-current px-7 py-4 text-xs hover:bg-[var(--shop-primary)] hover:text-[var(--shop-primary-fg)] hover:border-[var(--shop-primary)]",
        variant === "compact" &&
          "bg-[var(--shop-primary)] px-4 py-2.5 text-[11px] text-[var(--shop-primary-fg)] hover:brightness-110",
        className,
      )}
    >
      <CalendarClock className="h-4 w-4 transition-transform duration-300 group-hover:rotate-[-8deg]" />
      {label}
    </a>
  );
}
