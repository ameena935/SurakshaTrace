import { BookOpen, History, Moon, Sun } from "lucide-react";

export default function Navbar({
  darkMode,
  onToggleDark,
  onOpenDiagnostics,
  onOpenPastAudits,
  onOpenRulebooks,
  pastAuditsCount = 0,
  enabledRulebooksCount = 1,
}) {
  return (
    <header className="no-print sticky top-0 z-40 pt-4 px-4 sm:px-8 lg:px-12">
      <div className="w-full flex items-center justify-between gap-4">
        {/* Top-left brand */}
        <a
          href="#top"
          className="flex items-center gap-2.5 rounded-full bg-white/90 dark:bg-[#111827]/90 backdrop-blur-md px-4 py-2 shadow-sm border border-orange-100/80 dark:border-white/10 transition-transform hover:scale-[1.01]"
        >
          <img
            src="/indian-railways-logo.jpg"
            alt="Indian Railways SurakshaTrace Logo"
            className="h-12 w-12 rounded-full object-cover shadow-md shadow-orange-500/20 ring-1 ring-orange-200 dark:ring-white/20 shrink-0"
          />
          <span className="text-lg sm:text-xl font-extrabold tracking-tight">
            <span className="text-[#0F172A] dark:text-[#F8FAFC]">Suraksha</span>
            <span className="orange-text-gradient">Trace</span>
          </span>
        </a>

        {/* Top-right floating pill nav */}
        <nav className="flex items-center gap-1 sm:gap-1.5 rounded-full bg-white/90 dark:bg-[#111827]/90 backdrop-blur-md px-2.5 sm:px-3.5 py-1.5 shadow-sm border border-orange-100/80 dark:border-white/10">
          <a
            href="#top"
            className="hidden sm:inline-block rounded-full px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-orange-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            Home
          </a>
          <a
            href="#sample-incidents"
            className="hidden lg:inline-block rounded-full px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-orange-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            Sample Incidents
          </a>
          <button
            type="button"
            onClick={onOpenPastAudits}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-orange-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <History className="h-3.5 w-3.5 text-[#F97316]" />
            <span>Past Audits</span>
            {pastAuditsCount > 0 && (
              <span className="rounded-full bg-orange-100 dark:bg-orange-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-[#F97316]">
                {pastAuditsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenRulebooks}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] hover:bg-orange-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#F97316]" />
            <span>Rulebooks</span>
            <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
              {enabledRulebooksCount}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenDiagnostics}
            className="hidden md:inline-block rounded-full px-3 py-1.5 text-xs font-semibold text-[#F97316] hover:bg-orange-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          >
            Diagnostics
          </button>
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? "Switch to light theme" : "Switch to dark control-room theme"}
            title={darkMode ? "Light Theme" : "Dark Control-Room Theme"}
            className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-orange-50 dark:bg-white/10 text-[#F97316] dark:text-amber-300 hover:bg-orange-100 dark:hover:bg-white/20 transition-colors shrink-0"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </nav>
      </div>
    </header>
  );
}
