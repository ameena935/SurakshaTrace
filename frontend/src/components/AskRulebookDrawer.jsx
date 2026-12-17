import { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageSquareText,
  Send,
  ShieldOff,
  Sparkles,
  X,
} from "lucide-react";
import { askRulebook, getRulebookPdfUrl } from "../api";

const SUGGESTED_QUESTIONS = [
  "When can a Loco Pilot pass an approach Stop signal at 'on' or defective?",
  "Can Outer, Home, or last Stop signals be taken 'off' for shunting?",
  "What written authority is needed to pass a defective Shunt signal?",
];

export default function AskRulebookDrawer() {
  const [isOpen, setIsOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  const submitQuestion = async (qText) => {
    const trimmed = qText.trim();
    if (!trimmed || loading) return;
    setQuestion(trimmed);
    setLoading(true);
    setError("");

    try {
      const data = await askRulebook(trimmed);
      setResponse(data);
    } catch (err) {
      setError(err.message || "Failed to query the G&SR rulebook.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitQuestion(question);
  };

  return (
    <>
      {/* Floating Button on both #home and #results */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="no-print fixed bottom-3 right-4 sm:right-6 z-40 inline-flex items-center gap-2 rounded-full orange-gradient px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-xl shadow-orange-500/35 hover:brightness-105 active:scale-[0.98] transition-all"
      >
        <MessageSquareText className="h-4 w-4" />
        <span>Ask the Rulebook</span>
      </button>

      {/* Side Drawer */}
      {isOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-navy-deep/50 backdrop-blur-[2px]"
            onClick={() => setIsOpen(false)}
          />

          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Ask the Rulebook"
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-white dark:bg-[#111827] shadow-2xl border-l border-orange-100 dark:border-white/10 animate-view-enter"
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-3 border-b border-orange-100 dark:border-white/10 px-5 py-4 bg-[#FFFBF5] dark:bg-[#0B1120]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl orange-gradient text-white shadow-md shadow-orange-500/20">
                  <BookOpen className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-[#0B1B3A] dark:text-white">
                    Ask the Rulebook
                  </h2>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    G&amp;SR Ch. III – Signals • Verbatim Grounded Q&amp;A
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Ask the Rulebook drawer"
                className="rounded-full p-2 text-slate-400 hover:bg-orange-100 hover:text-[#FF6A00] dark:hover:bg-white/10 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 3 Suggested Questions */}
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FF6A00] mb-2">
                  <Sparkles className="h-3.5 w-3.5" />
                  Suggested G&amp;SR Questions
                </p>
                <div className="space-y-2">
                  {SUGGESTED_QUESTIONS.map((sq) => (
                    <button
                      key={sq}
                      type="button"
                      disabled={loading}
                      onClick={() => submitQuestion(sq)}
                      className="w-full text-left rounded-2xl bg-[#FFF8F3] dark:bg-navy-deep/75 px-3.5 py-2.5 text-xs font-semibold text-[#0B1B3A] dark:text-slate-200 border border-orange-100 dark:border-white/10 hover:border-[#FF6A00] hover:text-[#FF6A00] transition-colors disabled:opacity-50"
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <div className="rounded-2xl bg-red-50 dark:bg-red-500/15 p-3.5 text-xs font-bold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30">
                  {error}
                </div>
              )}

              {/* Loading Skeleton */}
              {loading && (
                <div className="rounded-2xl bg-[#FFF8F3] dark:bg-navy-deep/70 p-4 border border-orange-100 dark:border-white/10 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#FF6A00]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Searching top-4 G&amp;SR clauses &amp; verifying quotes...
                  </div>
                  <div className="h-3 w-5/6 rounded bg-orange-100 dark:bg-white/10 animate-pulse" />
                  <div className="h-3 w-2/3 rounded bg-orange-100 dark:bg-white/10 animate-pulse" />
                </div>
              )}

              {/* Grounded Answer + Citation Chips */}
              {!loading && response && (
                <div className="space-y-4 animate-fade-up">
                  {response.abstained || response.citations?.length === 0 ? (
                    <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/70 p-4 border border-slate-200 dark:border-white/10 flex items-start gap-3">
                      <ShieldOff className="h-5 w-5 text-slate-500 dark:text-slate-300 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                          {response.answer}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          No supporting rule was verified in the enabled G&amp;SR rulebooks.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="rounded-2xl bg-[#FFF8F3] dark:bg-navy-deep/80 p-4 border border-orange-100 dark:border-white/10">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF6A00]">
                            Grounded Answer
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Verbatim Verified
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed text-[#0B1B3A] dark:text-slate-100 font-medium whitespace-pre-line">
                          {response.answer}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                          Citations (Click to open PDF page)
                        </p>
                        <div className="space-y-2.5">
                          {response.citations.map((cit, idx) => (
                            <div
                              key={`${cit.rule_id}-${cit.page}-${idx}`}
                              className="rounded-2xl border border-orange-100 dark:border-white/10 bg-white dark:bg-navy-deep/60 p-3.5 shadow-sm"
                            >
                              <a
                                href={getRulebookPdfUrl(cit.page)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-full orange-gradient px-3 py-1 text-xs font-extrabold text-white shadow-sm hover:brightness-105 transition-all"
                              >
                                <span>
                                  {cit.rulebook_name ? `${cit.rulebook_name} • ` : ""}Rule {cit.rule_id} • Page {cit.page}
                                </span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                              <blockquote className="mt-2 text-xs italic leading-relaxed text-slate-600 dark:text-slate-300 border-l-2 border-[#FF6A00] pl-2.5">
                                &ldquo;{cit.quote}&rdquo;
                              </blockquote>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Question Input Footer */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-orange-100 dark:border-white/10 p-4 bg-white dark:bg-navy-card"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask about signals, shunting, SPAD, T/369..."
                  className="flex-1 rounded-full border border-orange-200 dark:border-white/15 bg-[#FFF8F3] dark:bg-navy-deep px-4 py-2.5 text-xs sm:text-sm text-[#0B1B3A] dark:text-white placeholder:text-slate-400 focus:border-[#FF6A00] focus:ring-2 focus:ring-[#FF6A00]/20 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading || !question.trim()}
                  aria-label="Send question"
                  className="flex h-10 w-10 items-center justify-center rounded-full orange-gradient text-white shadow-md shadow-orange-500/25 hover:brightness-105 disabled:opacity-50 transition-all shrink-0"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
