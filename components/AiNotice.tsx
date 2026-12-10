import Link from "next/link";

const TEXT = {
  full: "Texto gerado por inteligência artificial. Não foi revisto por uma pessoa.",
  audio: "Voz e guião gerados por inteligência artificial. Não foram revistos por uma pessoa.",
  short: "Gerado por IA",
} as const;

/**
 * The AI label (EU AI Act, art. 50(4)): small and quiet, but next to the text itself and in the server's HTML, so anyone
 * who looks finds it. `full` and `audio` link to how we use AI on /sobre; `short` is plain text, for cards that are links.
 */
export function AiNotice({ variant = "short", className = "" }: { variant?: keyof typeof TEXT; className?: string }) {
  const classes = `font-mono text-[11px] text-muted ${className}`;
  if (variant === "short") return <span className={classes}>{TEXT.short}</span>;
  return (
    <p className={classes}>
      {TEXT[variant]}{" "}
      <Link href="/sobre#inteligencia-artificial" className="underline underline-offset-2 hover:text-ink">
        Como usamos IA
      </Link>
    </p>
  );
}
