import Image from "next/image";
import { BRAND_ASSETS } from "@/lib/brand/assets";
import { cn } from "@/lib/utils/cn";

export function WaqtLogo({
  size = 32,
  className,
  priority = false,
}: {
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={BRAND_ASSETS.waqtLogoUrl}
      alt="WAQT"
      width={size}
      height={size}
      priority={priority}
      className={cn(
        "shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover",
        className
      )}
    />
  );
}

export function PoweredByZavni({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 text-[var(--text-muted)]",
        compact ? "text-[10px]" : "text-xs",
        className
      )}
    >
      <span className="tracking-wide uppercase text-[10px] font-medium">
        Powered by
      </span>
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-white px-1.5 py-0.5 shadow-2xs">
        <Image
          src={BRAND_ASSETS.zavniLogoUrl}
          alt="ZAVNI"
          width={compact ? 14 : 18}
          height={compact ? 14 : 18}
          className="object-contain"
        />
        <span className="font-semibold tracking-wider text-zinc-900 text-[10px]">
          ZAVNI
        </span>
      </span>
    </div>
  );
}

export function BrandLoadingScreen({
  label = "Preparing your workspace...",
}: {
  label?: string;
}) {
  return (
    <div className="min-h-dvh w-full flex flex-col items-center justify-between bg-[var(--bg-canvas)] text-[var(--text-primary)] px-6 py-10">
      <div className="h-6" aria-hidden="true" />

      <div className="flex flex-col items-center text-center space-y-5">
        <div className="relative">
          <WaqtLogo
            size={72}
            priority
            className="rounded-2xl shadow-sm border-[var(--border-strong)]"
          />
          <span className="absolute -bottom-1 -right-1 h-3 w-3 rounded-full bg-[var(--accent)] ring-2 ring-[var(--bg-canvas)] animate-pulse" />
        </div>

        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            WAQT
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Make Every Moment Count
          </p>
        </div>

        <div className="w-44 space-y-2">
          <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div className="h-full w-1/2 rounded-full bg-[var(--accent)] animate-[waqt-loading_1.2s_ease-in-out_infinite]" />
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">{label}</p>
        </div>
      </div>

      <PoweredByZavni />
    </div>
  );
}
