import { useEffect } from "react";
import { BookCheck, Lock, SearchCheck, ShieldCheck, X } from "lucide-react";

export default function AboutModal({ isOpen, onClose }) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const pillars = [
    {
      icon: SearchCheck,
      title: "Agent 1 – Story Organizer",
      desc: "Extracts a strict chronological list of discrete railway actions from unstructured incident reports without inventing timestamps or actors.",
    },
    {
      icon: BookCheck,
      title: "Agent 2 – Rulebook Speed-Reader (No LLM)",
      desc: "Embeds each action locally with all-MiniLM-L6-v2 and queries FAISS over G&SR Chapter III (Signals) to fetch top-3 intact rules.",
    },
    {
      icon: ShieldCheck,
      title: "Agent 3 – Third Umpire + Verbatim Guard",
      desc: "Evaluates compliance strictly against retrieved rules and programmatically verifies every evidence quote appears verbatim in the manual.",
    },
    {
      icon: Lock,
      title: "Honesty Lock Abstention",
      desc: "If similarity falls below threshold (or no retrieved clause governs the action), SurakshaTrace outputs 'No Governing SOP' rather than guessing.",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy-deep/60 backdrop-blur-sm p-4 animate-view-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-white dark:bg-navy-card p-6 sm:p-8 shadow-2xl border border-orange-100 dark:border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF6A00]">
              About SurakshaTrace
            </p>
            <h2
              id="about-modal-title"
              className="mt-1 text-xl sm:text-2xl font-extrabold text-[#0B1B3A] dark:text-white"
            >
              The AI Third Umpire for Indian Railways
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About dialog"
            className="rounded-full p-2 text-slate-400 hover:bg-orange-50 hover:text-[#FF6A00] dark:hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {pillars.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.title}
                className="rounded-2xl bg-[#FFF8F3] dark:bg-navy-deep/80 p-4 border border-orange-100 dark:border-white/10"
              >
                <Icon className="h-5 w-5 text-[#FF6A00] mb-2" />
                <h3 className="text-sm font-extrabold text-[#0B1B3A] dark:text-white">
                  {p.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {p.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
