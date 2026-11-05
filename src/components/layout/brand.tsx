import { Scissors } from "lucide-react";
export function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-xl font-semibold ${className}`}>
      <span className="grid h-8 w-8 place-items-center rounded-md bg-accent text-accent-foreground">
        <Scissors className="h-4 w-4" />
      </span>
      BarberPro
    </span>
  );
}
