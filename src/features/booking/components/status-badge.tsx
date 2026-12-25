import { cn } from "@/lib/utils";
import { STATUS_LABEL, type AppointmentStatus } from "../model";

export const STATUS_TONE: Record<AppointmentStatus, string> = {
  scheduled: "border-accent/50 bg-accent/15 text-foreground",
  confirmed: "border-success/40 bg-success/15 text-success",
  completed: "border-foreground/20 bg-foreground/10 text-foreground",
  cancel_requested: "border-destructive/40 bg-destructive/10 text-destructive",
  cancelled: "border-border bg-muted text-muted-foreground",
  no_show: "border-border bg-muted text-muted-foreground",
};

/** Left accent used on agenda cards. */
export const STATUS_BAR: Record<AppointmentStatus, string> = {
  scheduled: "border-l-accent",
  confirmed: "border-l-success",
  completed: "border-l-foreground/60",
  cancel_requested: "border-l-destructive",
  cancelled: "border-l-muted-foreground/40",
  no_show: "border-l-muted-foreground/40",
};

export function StatusBadge({ status, className }: { status: AppointmentStatus; className?: string }) {
  return (
    <span data-status={status} className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", STATUS_TONE[status], className)}>
      {STATUS_LABEL[status]}
    </span>
  );
}
