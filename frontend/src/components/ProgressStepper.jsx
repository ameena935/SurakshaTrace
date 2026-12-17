import {
  Check,
  Clock,
  FileSearch,
  ListOrdered,
  Loader2,
  Scale,
  User,
} from "lucide-react";

const PIPELINE_STEPS = [
  {
    key: "extracting_timeline",
    title: "Extracting Timeline",
    agent: "Story Organizer (Agent 1)",
    icon: ListOrdered,
  },
  {
    key: "retrieving_clauses",
    title: "Retrieving G&SR Clauses",
    agent: "Rulebook Speed-Reader (Agent 2)",
    icon: FileSearch,
  },
  {
    key: "auditing_deviations",
    title: "Auditing Deviations",
    agent: "Third Umpire (Agent 3)",
    icon: Scale,
  },
];

const STAGE_ORDER = {
  extracting_timeline: 0,
  retrieving_clauses: 1,
  auditing_deviations: 2,
  done: 3,
};

export default function ProgressStepper({ stage, streamingSteps = null }) {
  const activeIndex = STAGE_ORDER[stage] ?? 0;

  return (
    <section className="no-print w-full px-4 sm:px-8 lg:px-12 mt-6 pb-12 animate-fade-up">
      <div className="rounded-3xl bg-white/95 dark:bg-[#111827]/95 p-5 sm:p-7 shadow-xl border border-orange-100 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#F97316]">
              Live Forensic Pipeline
            </p>
            <h3 className="text-lg sm:text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Inspecting Incident Against G&amp;SR Chapter III
            </h3>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full bg-orange-50 dark:bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#F97316]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Live Stream
          </span>
        </div>

        {/* 3-Step Animated Stepper */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PIPELINE_STEPS.map((item, idx) => {
            const Icon = item.icon;
            const isCompleted = activeIndex > idx;
            const isActive = activeIndex === idx;

            return (
              <div
                key={item.key}
                className={`relative rounded-2xl p-4 border transition-all ${
                  isActive
                    ? "bg-[#FFF8F3] dark:bg-navy-deep border-[#FF6A00] shadow-md shadow-orange-500/10"
                    : isCompleted
                    ? "bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30"
                    : "bg-slate-50/70 dark:bg-navy-deep/40 border-slate-200/80 dark:border-white/10 opacity-65"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-2xl shrink-0 ${
                      isCompleted
                        ? "bg-emerald-500 text-white"
                        : isActive
                        ? "orange-gradient text-white animate-pulse"
                        : "bg-slate-200 dark:bg-white/10 text-slate-500"
                    }`}
                  >
                    {isCompleted ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#0B1B3A] dark:text-white">
                      {item.title}
                    </p>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {item.agent}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Progressive Timeline Preview as soon as Agent 1 returns */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-3">
            {streamingSteps && streamingSteps.length > 0 ? (
              streamingSteps.map((step) => (
                <div
                  key={step.step_number}
                  className="animate-fade-up rounded-3xl bg-[#FFF8F3] dark:bg-navy-deep/80 p-4 border border-orange-100 dark:border-white/10"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0B1B3A] dark:bg-white/15 text-[11px] font-extrabold text-white">
                        {step.step_number}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#FF6A00]" />
                        {step.timestamp}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 dark:bg-[#FF6A00]/20 px-3 py-1 text-[11px] font-extrabold text-[#FF6A00] animate-pulse">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      auditing...
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#FF6A00] mb-1">
                    <User className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{step.actor}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#0B1B3A] dark:text-slate-100 leading-relaxed">
                    {step.action}
                  </p>
                </div>
              ))
            ) : (
              [1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-24 rounded-3xl bg-slate-100 dark:bg-white/5 animate-pulse"
                />
              ))
            )}
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-slate-50 dark:bg-navy-deep/60 border border-slate-200/80 dark:border-white/10 p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#FF6A00]">
              <Loader2 className="h-4 w-4 animate-spin" />
              {streamingSteps && streamingSteps.length > 0
                ? `Evaluating ${streamingSteps.length} extracted steps in one batched Third Umpire pass...`
                : "Extracting chronological railway actions..."}
            </div>
            <div className="h-6 w-2/3 rounded-xl bg-slate-200/80 dark:bg-white/10 animate-pulse" />
            <div className="h-24 w-full rounded-2xl bg-slate-200/70 dark:bg-white/5 animate-pulse" />
            <div className="h-16 w-5/6 rounded-2xl bg-slate-200/70 dark:bg-white/5 animate-pulse" />
          </div>
        </div>
      </div>
    </section>
  );
}
