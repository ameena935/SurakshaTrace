import { Building2, MapPin, ShieldAlert, TrainFront } from "lucide-react";

export default function IncidentDossierBanner({ metadata, activeRulebookName }) {
  const meta = metadata || {};
  const division = meta.division || "Unknown Division";
  const trainNo = meta.train_no || "Unknown";
  const station = meta.station || "Unknown";
  const territory = meta.territory_type || "Absolute Block";
  const classification = meta.inquiry_classification || "Signal Safety Inquiry";

  const isAutomatic = territory.toLowerCase().includes("automatic");

  return (
    <section className="w-full px-4 sm:px-8 lg:px-12 mt-8 animate-fade-up">
      <div className="rounded-3xl bg-white dark:bg-[#111827] p-5 sm:p-6 shadow-sm border border-orange-100 dark:border-white/10 space-y-4">
        {/* Top Formal DSO Audit Report Header (visible in both report view & print preview) */}
        <div className="border-b-2 border-[#0F172A] dark:border-white/20 pb-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/indian-railways-logo.jpg"
              alt="Indian Railways Emblem"
              className="h-14 w-14 rounded-full object-cover shadow-sm ring-1 ring-orange-200 dark:ring-white/20 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#F97316]">
                Indian Railways • SurakshaTrace Forensic Verification
              </p>
              <h1 className="text-lg sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
                Divisional Safety Officer (DSO) Preliminary Audit Report
              </h1>
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-600 dark:text-slate-300 shrink-0">
            <p className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              {activeRulebookName || "G&SR Ch. III – Signals"}
            </p>
            <p className="font-semibold">{new Date().toLocaleDateString()}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#F97316]">
            Official Incident Dossier
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 dark:bg-[#F97316]/15 px-3 py-1 text-xs font-extrabold text-[#F97316] border border-orange-200/80 dark:border-[#F97316]/30">
            <ShieldAlert className="h-3.5 w-3.5" />
            {classification}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Division & Section */}
          <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-3 border border-orange-100/80 dark:border-white/10">
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              <Building2 className="h-3.5 w-3.5 text-[#F97316]" />
              Division &amp; Section
            </div>
            <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate" title={division}>
              {division}
            </p>
          </div>

          {/* Train / Loco No. */}
          <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-3 border border-orange-100/80 dark:border-white/10">
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              <TrainFront className="h-3.5 w-3.5 text-[#F97316]" />
              Train / Loco No.
            </div>
            <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate" title={trainNo}>
              {trainNo}
            </p>
          </div>

          {/* Station & Block Territory */}
          <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-3 border border-orange-100/80 dark:border-white/10">
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              <MapPin className="h-3.5 w-3.5 text-[#F97316]" />
              Station / Block Territory
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate" title={station}>
                {station}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-extrabold border ${
                  isAutomatic
                    ? "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30"
                    : "bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/15"
                }`}
              >
                {territory}
              </span>
            </div>
          </div>

          {/* Inquiry Classification */}
          <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-3 border border-orange-100/80 dark:border-white/10">
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              <ShieldAlert className="h-3.5 w-3.5 text-[#F97316]" />
              Inquiry Classification
            </div>
            <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC] truncate" title={classification}>
              {classification}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
