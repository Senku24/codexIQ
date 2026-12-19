import { cn } from "@/lib/cn";

export type Tone = "neutral" | "accent" | "good" | "warn" | "bad";

const TONE: Record<Tone, string> = {
  neutral: "",
  accent: "tone-accent",
  good: "tone-good",
  warn: "tone-warn",
  bad: "tone-bad",
};

export function Badge({
  tone = "neutral",
  children,
  className,
  title,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <span className={cn("badge", TONE[tone], className)} title={title}>
      {children}
    </span>
  );
}

export function statusTone(status: string): Tone {
  if (status === "ready") return "good";
  if (status === "failed") return "bad";
  return "warn";
}
