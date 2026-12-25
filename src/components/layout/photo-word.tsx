import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Splits a name into lines, keeping short words together ("Barbearia do Zé" → "Barbearia", "do Zé"). */
export function posterLines(name: string): string[] {
  const words = name.trim().split(/\s+/);
  const max = Math.max(...words.map((w) => w.length), 7);
  return words.reduce<string[]>((lines, word) => {
    const last = lines[lines.length - 1];
    if (last && last.length + 1 + word.length <= max) lines[lines.length - 1] = last + " " + word;
    else lines.push(word);
    return lines;
  }, []);
}

/** Poster lettering with a photo showing through. `even` keeps every line the same size. */
export function PhotoWord({ lines, image, even = false, className }: { lines: string[]; image: string; even?: boolean; className?: string }) {
  const longest = Math.max(...lines.map((l) => l.length), 4);
  return (
    <span className={cn("photo-word", className)}>
      <span className="photo-word-ink" style={{ "--photo": `url(${JSON.stringify(image)})` } as CSSProperties}>
        {lines.map((line, i) => (
          <span key={i} className="block" style={{ fontSize: `min(${(200 / Math.max(even ? longest : line.length, 4)).toFixed(2)}cqw, 17rem)` }}>
            {line}{" "}
          </span>
        ))}
      </span>
    </span>
  );
}
