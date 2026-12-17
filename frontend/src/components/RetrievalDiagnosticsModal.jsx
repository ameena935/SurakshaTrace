import { useEffect, useState } from "react";
import { Activity, CheckCircle2, Loader2, ShieldCheck, X } from "lucide-react";
import { getRetrievalDiagnostics } from "../api";

export default function RetrievalDiagnosticsModal({ isOpen, onClose }) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setError("");
    getRetrievalDiagnostics()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load retrieval diagnostics.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const cov = data?.coverage;
  const vec = data?.vector;
  const hyb = data?.hybrid;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0B1120]/60 backdrop-blur-sm p-4 animate-view-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="RAG Retrieval Diagnostics"
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-3xl bg-white dark:bg-[#111827] shadow-2xl border border-orange-100 dark:border-white/10 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-100 dark:border-white/10 bg-[#FFFBF5] dark:bg-[#0B1120]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl orange-gradient text-white">
              <Activity className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                RAG Accuracy &amp; Retrieval Telemetry
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Live Vector (FAISS) vs. Hybrid (FAISS + BM25 RRF) benchmark • Zero LLM calls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Diagnostics"
            className="rounded-full p-2 text-slate-400 hover:bg-orange-100 hover:text-[#F97316] dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading && (
            <div className="flex items-center justify-center py-12 gap-2 text-sm font-bold text-[#F97316]">
              <Loader2 className="h-5 w-5 animate-spin" />
              Running retrieval benchmark across ground_truth.json &amp; adversarial traps...
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-500/15 p-4 text-xs font-bold text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30">
              {error}
            </div>
          )}

          {!loading && data && (
            <>
              {/* Top Metric Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 border border-orange-100 dark:border-white/10">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Hybrid Precision@1
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-[#F97316]">
                    {hyb.precision_at_1}%
                  </p>
                  <p className="text-[11px] text-slate-500">Vector: {vec.precision_at_1}%</p>
                </div>

                <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 border border-orange-100 dark:border-white/10">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Hybrid MRR
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {hyb.mrr.toFixed(3)}
                  </p>
                  <p className="text-[11px] text-slate-500">Vector: {vec.mrr.toFixed(3)}</p>
                </div>

                <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 border border-orange-100 dark:border-white/10">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Dual-Gate Honesty Lock
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {hyb.honesty_lock_accuracy}%
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {hyb.abstain_hits}/{hyb.abstain_total} traps caught
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 border border-orange-100 dark:border-white/10">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Rulebook Coverage
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    {cov.total_chunks}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {cov.gr_count} GR • {cov.sr_count} SR (p.{cov.page_min}-{cov.page_max})
                  </p>
                </div>
              </div>

              {/* Per-Case Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0B1120] text-slate-500 dark:text-slate-400 font-extrabold uppercase">
                    <tr>
                      <th className="px-3.5 py-2.5">Case</th>
                      <th className="px-3.5 py-2.5">Expected</th>
                      <th className="px-3.5 py-2.5">Vector Top-3</th>
                      <th className="px-3.5 py-2.5">Hybrid Top-3 (Cos / BM25)</th>
                      <th className="px-3.5 py-2.5">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                    {hyb.rows.map((row, idx) => {
                      const vRow = vec.rows[idx];
                      return (
                        <tr key={row.label} className="hover:bg-orange-50/40 dark:hover:bg-white/5">
                          <td className="px-3.5 py-2 font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                            {row.label}
                          </td>
                          <td className="px-3.5 py-2 font-semibold text-slate-500">{row.expected}</td>
                          <td className="px-3.5 py-2 text-slate-600 dark:text-slate-300">
                            {vRow?.top3.join(", ")} ({vRow?.cosine.toFixed(2)})
                          </td>
                          <td className="px-3.5 py-2 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                            {row.top3.join(", ")} ({row.cosine.toFixed(2)} / {row.bm25.toFixed(1)})
                          </td>
                          <td className="px-3.5 py-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              {row.outcome}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-4 w-4 text-[#F97316]" />
                <span>
                  RRF k={data.thresholds.rrf_k} • SIM_THRESHOLD={data.thresholds.sim_threshold} • BM25_MIN={data.thresholds.bm25_min}
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
