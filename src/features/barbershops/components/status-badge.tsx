import { cn } from "@/lib/utils";
import { STATUS_LABEL } from "../schemas";

export function StatusBadge({ status, className }: { status: "active" | "suspended"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        status === "active" ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive",
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", status === "active" ? "bg-success" : "bg-destructive")} />
      {STATUS_LABEL[status]}
    </span>
  );
}
