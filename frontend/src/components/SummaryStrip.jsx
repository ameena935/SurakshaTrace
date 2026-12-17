import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Layers,
  OctagonAlert,
  Printer,
  Zap,
} from "lucide-react";

export default function SummaryStrip({
  summary,
  timings,
  onPrint,
  isCachedDemo,
}) {
  const cards = [
    {
      label: "Total Steps",
      value: summary.total,
      icon: Layers,
      accent: "text-[#0F172A] dark:text-[#F8FAFC]",
      iconBg: "bg-orange-50 dark:bg-white/10 text-[#F97316]",
      border: "border-orange-100 dark:border-white/10",
    },
    {
      label: "Critical Violations",
      value: summary.critical,
      icon: OctagonAlert,
      accent: "text-red-600 dark:text-red-400",
      iconBg: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400",
      border: "border-red-100 dark:border-red-500/20",
    },
    {
      label: "Warnings",
      value: summary.warnings,
      icon: AlertTriangle,
      accent: "text-amber-600 dark:text-amber-400",
      iconBg: "bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400",
      border: "border-amber-100 dark:border-amber-500/20",
    },
    {
      label: "Compliant",
      value: summary.compliant,
      icon: CheckCircle2,
      accent: "text-emerald-600 dark:text-emerald-400",
      iconBg: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
      border: "border-emerald-100 dark:border-emerald-500/20",
    },
  ];

  return (
    <section className="w-full px-4 sm:px-8 lg:px-12 mt-6 animate-fade-up">
      {/* Header Row with No Governing SOP chip + Latency pill + Export buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Forensic Audit Summary
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-700/60 px-3 py-1 text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10">
            <HelpCircle className="h-3.5 w-3.5" />
            No Governing SOP: {summary.no_sop}
          </span>
          {isCachedDemo && (
            <span className="rounded-full bg-orange-100 dark:bg-[#FF6A00]/20 px-3 py-1 text-xs font-bold text-[#FF6A00]">
              Cached Demo Loaded
            </span>
          )}
          {timings && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/25">
              <Zap className="h-3.5 w-3.5" />
              {timings.cached
                ? `Cached (${timings.total_ms.toFixed(0)}ms)`
                : `Audited in ${(timings.total_ms / 1000).toFixed(2)}s`}
            </span>
          )}
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 rounded-full orange-gradient px-4 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/25 hover:brightness-105 transition-all"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      {/* 4 Rounded Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`rounded-3xl bg-white dark:bg-[#111827] p-5 shadow-sm border ${card.border} flex items-center justify-between`}
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {card.label}
                </p>
                <p className={`mt-1 text-3xl font-extrabold ${card.accent}`}>{card.value}</p>
              </div>
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.iconBg}`}>
                <Icon className="h-6 w-6" />
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
