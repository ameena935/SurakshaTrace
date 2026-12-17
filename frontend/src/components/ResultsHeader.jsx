import { ArrowLeft, Moon, Printer, Sun } from "lucide-react";

export default function ResultsHeader({
  incidentTitle,
  hasResult,
  onBackHome,
  onPrint,
  darkMode,
  onToggleDark,
}) {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-orange-100/90 dark:border-white/10 bg-white/90 dark:bg-navy-card/90 backdrop-blur-md">
      <div className="w-full px-4 sm:px-8 lg:px-12 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8F3] dark:bg-navy-deep px-3.5 py-2 text-xs sm:text-sm font-extrabold text-[#0B1B3A] dark:text-white border border-orange-200 dark:border-white/15 hover:border-[#FF6A00] hover:text-[#FF6A00] transition-colors shrink-0"
          >
            <ArrowLeft className="h-4 w-4 text-[#FF6A00]" />
            New Audit
          </button>

          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF6A00]">
              SurakshaTrace Dossier
            </p>
            <h1 className="truncate text-sm sm:text-base font-extrabold text-[#0B1B3A] dark:text-white">
              {incidentTitle || "Incident Forensic Audit"}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasResult && (
            <button
              type="button"
              onClick={onPrint}
              className="inline-flex items-center gap-1.5 rounded-full orange-gradient px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-orange-500/25 hover:brightness-105 transition-all"
            >
              <Printer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Print / Save as PDF</span>
              <span className="sm:hidden">Print</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-50 dark:bg-white/10 text-[#FF6A00] dark:text-amber-300 hover:bg-orange-100 dark:hover:bg-white/20 transition-colors"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
