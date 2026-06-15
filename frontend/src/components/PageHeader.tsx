import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  meta?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, icon: Icon, actions, meta }: PageHeaderProps) {
  return (
    <section className="surface-card overflow-hidden">
      <div className="border-b border-line/70 bg-gradient-to-r from-white via-white to-teal-50/55 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 gap-3">
            {Icon && (
              <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-teal-100 bg-teal-50 text-brand">
                <Icon size={21} aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0">
              {eyebrow && <p className="text-xs font-bold uppercase tracking-wide text-brand">{eyebrow}</p>}
              <h1 className="mt-1 text-2xl font-semibold tracking-normal text-ink">{title}</h1>
              {description && <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{description}</p>}
              {meta && <div className="mt-3 flex flex-wrap gap-2">{meta}</div>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      </div>
    </section>
  );
}
