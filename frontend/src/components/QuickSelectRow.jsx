import { AlertOctagon, CheckCircle2, GitMerge, ShieldAlert, Wrench } from "lucide-react";

const CARD_STYLES = [
  { icon: AlertOctagon, badge: "4 steps", subtitle: "Rules 3.80, 3.82, 3.83 + Honesty Lock" },
  { icon: Wrench, badge: "4 steps", subtitle: "Rules 3.38, 3.68, 3.70 + Honesty Lock" },
  { icon: GitMerge, badge: "4 steps", subtitle: "Rules 3.45, 3.46, SR 3.14.1 + Honesty Lock" },
];

export const HONESTY_LOCK_TEXT =
  "The pantry car ran out of tea and passengers complained about the AC.";

export default function QuickSelectRow({
  incidents,
  selectedIncidentId,
  onSelectQuickIncident,
}) {
  return (
    <section
      id="sample-incidents"
      className="no-print w-full px-4 sm:px-8 lg:px-12 mt-10"
    >
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Quick Select Scenario
        </h2>
        <span className="hidden sm:inline text-xs font-medium text-slate-400">
          Click any card to load it into the cockpit
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {incidents.slice(0, 3).map((inc, idx) => {
          const meta = CARD_STYLES[idx] || CARD_STYLES[0];
          const Icon = meta.icon;
          const isActive = selectedIncidentId === inc.id;

          return (
            <button
              key={inc.id}
              type="button"
              onClick={() => onSelectQuickIncident(inc.id, inc.text)}
              className={`group text-left rounded-3xl p-5 transition-all border flex flex-col justify-between min-w-0 ${
                isActive
                  ? "bg-white dark:bg-[#111827] border-[#F97316] ring-2 ring-[#F97316]/25 shadow-lg shadow-orange-500/10"
                  : "bg-white/95 dark:bg-[#111827]/90 border-orange-100 dark:border-white/10 hover:border-[#F97316]/60 hover:-translate-y-0.5 shadow-sm"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-50 dark:bg-white/10 text-[#F97316] group-hover:orange-gradient group-hover:text-white transition-all shrink-0">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFFBF5] dark:bg-[#0B1120] px-3 py-1 text-xs font-bold text-slate-600 dark:text-slate-300 border border-orange-100 dark:border-white/10">
                  {isActive && <CheckCircle2 className="h-3.5 w-3.5 text-[#F97316]" />}
                  {meta.badge}
                </span>
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
                  {inc.title}
                </h3>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {meta.subtitle}
                </p>
              </div>
            </button>
          );
        })}

        {/* 4th Card: Honesty Lock Test */}
        <button
          type="button"
          onClick={() => onSelectQuickIncident("honesty_lock", HONESTY_LOCK_TEXT)}
          className={`group text-left rounded-3xl p-5 transition-all border flex flex-col justify-between min-w-0 ${
            selectedIncidentId === "honesty_lock"
              ? "bg-white dark:bg-[#111827] border-[#F97316] ring-2 ring-[#F97316]/25 shadow-lg shadow-orange-500/10"
              : "bg-white/95 dark:bg-[#111827]/90 border-orange-100 dark:border-white/10 hover:border-[#F97316]/60 hover:-translate-y-0.5 shadow-sm"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 group-hover:bg-slate-700 group-hover:text-white transition-all shrink-0">
              <ShieldAlert className="h-5 w-5" />
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-[#0B1120] px-3 py-1 text-xs font-bold text-slate-600 dark:text-slate-300">
              {selectedIncidentId === "honesty_lock" && (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#F97316]" />
              )}
              Abstention
            </span>
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-snug">
              Honesty Lock Test
            </h3>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Pantry tea &amp; coach AC failure — expects No Governing SOP
            </p>
          </div>
        </button>
      </div>
    </section>
  );
}
