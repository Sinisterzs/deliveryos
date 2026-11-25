interface PhasePlaceholderProps {
  title: string;
  description: string;
  targetPhase: string;
  contextLabel?: string;
}

export function PhasePlaceholder({
  title,
  description,
  targetPhase,
  contextLabel,
}: PhasePlaceholderProps) {
  return (
    <section className="rounded-xl border border-[var(--tenant-border,#2a2a32)] bg-[var(--tenant-surface,#16161a)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center rounded-md border border-[var(--tenant-border,#2a2a32)] bg-[var(--tenant-surface-elevated,#202026)] px-2.5 py-1 text-xs font-medium text-[var(--tenant-text-muted,#a1a1aa)]">
          Estrutura Inicial • {targetPhase}
        </span>
        {contextLabel ? (
          <span className="text-xs font-mono text-[var(--tenant-text-muted,#a1a1aa)]">
            {contextLabel}
          </span>
        ) : null}
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--tenant-text-muted,#a1a1aa)]">
        {description}
      </p>
    </section>
  );
}
