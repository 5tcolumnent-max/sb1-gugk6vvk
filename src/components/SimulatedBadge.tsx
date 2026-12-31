// Honest label for panels that only simulate their results (Dec 31, 2026
// sweep fix). Shows a visible SIMULATED badge and one line saying what
// real input the panel would need before its results mean anything.
export default function SimulatedBadge({ needs, className = '' }: { needs: string; className?: string }) {
  return (
    <div
      role="note"
      className={`flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 ${className}`}
    >
      <span className="shrink-0 rounded-md border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-amber-200">
        Simulated
      </span>
      <p className="text-xs leading-relaxed text-amber-100/90">{needs}</p>
    </div>
  );
}
