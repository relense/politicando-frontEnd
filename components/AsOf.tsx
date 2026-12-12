import { formatSlashDate } from "@/lib/format";

/** "Dados atualizados a 09/12/2026": when the figures were last synced from Parliament; nothing when the API doesn't say. */
export function AsOf({ value, className = "" }: { value: string | null; className?: string }) {
  const day = formatSlashDate(value);
  if (!value || !day) return null;
  return (
    <p className={`font-mono text-[11px] text-muted ${className}`}>
      Dados atualizados a <time dateTime={value}>{day}</time>
    </p>
  );
}
