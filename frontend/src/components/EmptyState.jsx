import { BookCheck, Lock, SearchCheck } from "lucide-react";

export function EmptyState() {
  return (
    <section className="no-print w-full px-4 sm:px-8 lg:px-12 mt-12 pb-12">
      <div className="rounded-3xl bg-white/90 dark:bg-[#111827] p-8 sm:p-12 text-center border border-orange-100 dark:border-white/10 shadow-sm">
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-[#FFFBF5] dark:bg-[#0B1120] border border-orange-100 dark:border-white/10 mb-5">
          <svg viewBox="0 0 80 80" className="h-14 w-14" fill="none">
            <circle cx="36" cy="36" r="22" stroke="#F97316" strokeWidth="4" />
            <path d="M52 52L68 68" stroke="#0F172A" strokeWidth="5" strokeLinecap="round" className="dark:stroke-[#F8FAFC]" />
            <path d="M27 36L33 42L45 30" stroke="#10B981" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <h3 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Ready for Forensic Signal Inspection
        </h3>
        <p className="mx-auto mt-2 max-w-xl text-sm sm:text-base text-slate-500 dark:text-slate-400">
          Choose a sample railway incident above, upload a <code>.txt</code> or <code>.pdf</code>{" "}
          report, or paste your own log and click <strong className="text-[#F97316]">Analyze Incident</strong>.
        </p>
      </div>
    </section>
  );
}

export function AboutSection() {
  const pillars = [
    {
      icon: SearchCheck,
      title: "3-Agent Forensic Pipeline",
      desc: "Story Organizer extracts timelines, Rulebook Speed-Reader embeds & searches local FAISS + BM25 G&SR chunks, and Third Umpire issues structured verdicts.",
    },
    {
      icon: Lock,
      title: "Honesty Lock Abstention",
      desc: "If similarity falls below threshold (or retrieved clauses don't govern an action), SurakshaTrace outputs 'No Governing SOP' instead of hallucinating.",
    },
    {
      icon: BookCheck,
      title: "Verbatim Guard Proof",
      desc: "Every cited rule number, page number, and evidence quote is programmatically verified as a verbatim substring of the G&SR manual.",
    },
  ];

  return (
    <section id="about-section" className="no-print w-full px-4 sm:px-8 lg:px-12 pb-16">
      <div className="rounded-3xl bg-white/90 dark:bg-[#111827] p-6 sm:p-8 border border-orange-100 dark:border-white/10">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#F97316]">
          About SurakshaTrace
        </p>
        <h3 className="mt-1 text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
          Zero-Hallucination Architecture for Railway Safety Audits
        </h3>
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.title}
                className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 border border-orange-100/80 dark:border-white/10"
              >
                <Icon className="h-5 w-5 text-[#F97316] mb-2" />
                <h4 className="text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">{p.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {p.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
