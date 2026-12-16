import { Check, ChevronDown } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

export function Card({ title, aside, children, className }: {
  title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={cx("rounded-[var(--radius-card)] bg-white/85 p-5 shadow-[0_1px_0_rgba(0,0,0,0.03)]", className)}>
      {title && (
        <header className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="text-[17px] font-medium tracking-tight">{title}</h2>
          {aside && <div className="text-sm text-muted">{aside}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function CheckBadge({ className }: { className?: string }) {
  return (
    <span className={cx("grid size-4 place-items-center rounded-full bg-ok text-white ring-2 ring-white", className)}>
      <Check className="size-2.5" strokeWidth={4} />
    </span>
  );
}

export function Pill({ active, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      className={cx(
        "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-5 py-3 text-[15px] transition",
        active ? "border-ink bg-ink text-white shadow-lg shadow-black/10" : "border-line bg-transparent text-neutral-600 hover:border-neutral-400 hover:text-ink",
        "disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function IconButton({ className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cx("grid size-14 place-items-center rounded-full bg-white text-ink shadow-sm transition hover:shadow-md", className)}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Round colour swatch with label and selection badge, as in the "Division" card. */
export function Swatch({ color, label, active, onClick, sub, disabled }: {
  color: string; label: string; active?: boolean; onClick?: () => void; sub?: string; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} disabled={disabled}
      className="group flex flex-col items-center gap-2 text-center disabled:cursor-not-allowed disabled:opacity-40">
      <span className="relative">
        <span
          className={cx("block size-11 rounded-full border transition", active ? "border-ink ring-2 ring-ink ring-offset-2" : "border-black/10 group-hover:scale-105")}
          style={{ background: `radial-gradient(circle at 30% 25%, #fff8 0%, transparent 45%), ${color}` }}
        />
        {active && <CheckBadge className="absolute -right-1 -top-1" />}
      </span>
      <span className={cx("text-sm leading-tight", active ? "text-ink" : "text-neutral-600")}>{label}</span>
      {sub && <span className="-mt-1.5 text-xs text-muted">{sub}</span>}
    </button>
  );
}

export function Chip({ active, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button type="button" aria-pressed={active}
      className={cx("relative rounded-full border px-4 py-2 text-sm transition",
        active ? "border-ink bg-ink text-white" : "border-line text-neutral-600 hover:border-neutral-400")}
      {...rest}>
      {children}
      {active && <CheckBadge className="absolute -right-1 -top-1.5" />}
    </button>
  );
}

export function Select({ swatch, children, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { swatch?: string }) {
  return (
    <label className={cx("relative flex items-center gap-3 border-b border-line py-2.5", className)}>
      {swatch && <span className="size-7 shrink-0 rounded-full border border-black/10" style={{ background: swatch }} />}
      <select className="w-full cursor-pointer appearance-none bg-transparent pr-6 text-[15px] outline-none" {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0 size-4 text-neutral-500" />
    </label>
  );
}
