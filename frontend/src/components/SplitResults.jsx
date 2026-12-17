import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileWarning,
  GitBranch,
  PlayCircle,
  Quote,
  ShieldAlert,
  ShieldOff,
  User,
  UserCheck,
} from "lucide-react";
import SignalVisualizer from "./SignalVisualizer";
import { getStatusConfig } from "./statusStyles";

const FILTER_OPTIONS = [
  { key: "ALL", label: "All Steps" },
  { key: "Critical Violation", label: "Critical Violations" },
  { key: "Procedural Warning", label: "Warnings" },
  { key: "Compliant", label: "Compliant" },
  { key: "No Governing SOP", label: "No Governing SOP" },
];

export default function SplitResults({
  steps,
  selectedStepNum,
  onSelectStep,
  preventiveRecommendations = [],
  onOpenRulePreview,
}) {
  const [showOtherRules, setShowOtherRules] = useState(false);
  const [showSimulator, setShowSimulator] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [actorFilter, setActorFilter] = useState("ALL");

  const statusCounts = useMemo(() => {
    const counts = {
      ALL: steps.length,
      "Critical Violation": 0,
      "Procedural Warning": 0,
      Compliant: 0,
      "No Governing SOP": 0,
    };
    for (const item of steps) {
      const st = item.verdict?.status || "No Governing SOP";
      if (st in counts) counts[st] += 1;
    }
    return counts;
  }, [steps]);

  const actorOptions = useMemo(() => {
    const seen = new Set();
    for (const item of steps) {
      const actor = (item.step?.actor || "").trim();
      if (actor && actor !== "Unknown") seen.add(actor);
    }
    return Array.from(seen);
  }, [steps]);

  const filteredSteps = useMemo(() => {
    return steps.filter((s) => {
      const status = s.verdict?.status || "No Governing SOP";
      const matchesStatus = statusFilter === "ALL" || status === statusFilter;
      const matchesActor = actorFilter === "ALL" || (s.step?.actor || "").trim() === actorFilter;
      return matchesStatus && matchesActor;
    });
  }, [steps, statusFilter, actorFilter]);

  useEffect(() => {
    setStatusFilter("ALL");
    setActorFilter("ALL");
  }, [steps]);

  useEffect(() => {
    if (filteredSteps.length === 0) return;
    const stillVisible = filteredSteps.some((s) => s.step.step_number === selectedStepNum);
    if (!stillVisible) {
      onSelectStep(filteredSteps[0].step.step_number);
    }
  }, [filteredSteps, selectedStepNum, onSelectStep]);

  const selectedItem =
    filteredSteps.find((s) => s.step.step_number === selectedStepNum) ||
    filteredSteps[0] ||
    null;

  useEffect(() => {
    setShowOtherRules(false);
    setShowSimulator(false);
  }, [selectedStepNum]);

  if (!steps.length) return null;

  const verdict = selectedItem?.verdict;
  const step = selectedItem?.step;
  const currentStatus = verdict?.status || "No Governing SOP";
  const cfg = verdict ? getStatusConfig(currentStatus, verdict.no_sop_reason) : null;
  const StatusIcon = cfg?.icon;
  const isNoSop = currentStatus === "No Governing SOP";
  const isViolationOrWarning =
    currentStatus === "Critical Violation" || currentStatus === "Procedural Warning";

  const otherChunks = selectedItem
    ? (selectedItem.retrieved_chunks || []).filter(
        (c) => !(c.rule_id === verdict.rule_cited && c.page === verdict.page_number)
      )
    : [];

  const citedChunk =
    selectedItem?.retrieved_chunks?.find(
      (c) => c.rule_id === verdict?.rule_cited && c.page === verdict?.page_number
    ) || selectedItem?.retrieved_chunks?.[0];

  const citedChunkText = citedChunk?.text || "";
  const citedRulebookName = verdict?.rulebook_name || citedChunk?.rulebook_name || "";

  const openModalForSelected = () => {
    if (!verdict?.rule_cited) return;
    onOpenRulePreview?.({
      rule_id: verdict.rule_cited,
      page_number: verdict.page_number,
      rulebook_id: citedChunk?.rulebook_id,
      rulebook_name: citedRulebookName,
      fallback_text: citedChunkText,
    });
  };

  const simSteps =
    verdict?.compliant_procedure && verdict.compliant_procedure.length > 0
      ? verdict.compliant_procedure
      : [
          verdict?.required_authority_form
            ? `Obtain/issue mandatory authority: ${verdict.required_authority_form}.`
            : "Verify all G&SR preconditions for the signal/movement before proceeding.",
          verdict?.recommended_action || "Follow the prescribed General & Subsidiary Rule strictly.",
          "Record Private Number / Log entry in the Station Master register.",
        ];

  return (
    <section className="w-full px-4 sm:px-8 lg:px-12 mt-6 pb-16">
      {/* Timeline Filtering & Actor Dropdown Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2">
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-all border ${
                  active
                    ? "orange-gradient text-white border-transparent shadow-md shadow-orange-500/20"
                    : "bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border-orange-100 dark:border-white/10 hover:border-[#F97316]"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 dark:bg-[#0B1120] text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {statusCounts[opt.key] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Actor / Role Dropdown Filter */}
        <div className="relative flex items-center gap-2 rounded-full bg-white dark:bg-[#111827] border border-orange-100 dark:border-white/10 px-3.5 py-1.5 shadow-sm">
          <User className="h-3.5 w-3.5 text-[#F97316] shrink-0" />
          <label htmlFor="actor-filter" className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Actor / Role:
          </label>
          <select
            id="actor-filter"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="appearance-none bg-transparent pr-5 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none cursor-pointer max-w-[220px] truncate"
          >
            <option value="ALL" className="text-slate-900">
              All Officials ({steps.length})
            </option>
            {actorOptions.map((actor) => (
              <option key={actor} value={actor} className="text-slate-900">
                {actor}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none h-3.5 w-3.5 text-[#F97316] -ml-4" />
        </div>
      </div>

      {/* Screen Split View */}
      {filteredSteps.length === 0 ? (
        <div className="no-print rounded-3xl bg-white dark:bg-[#111827] p-8 text-center border border-orange-100 dark:border-white/10">
          <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
            No timeline steps match the active filters.
          </p>
        </div>
      ) : (
        <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Vertical Forensic Timeline */}
          <div className="lg:col-span-5 space-y-3.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Chronological Timeline ({filteredSteps.length})
              </h3>
              <span className="text-xs font-medium text-slate-400">Select a step to inspect</span>
            </div>

            {filteredSteps.map((item, idx) => {
              const itemStatus = item.verdict?.status || "No Governing SOP";
              const sCfg = getStatusConfig(itemStatus, item.verdict.no_sop_reason);
              const SIcon = sCfg.icon;
              const isSelected = item.step.step_number === selectedItem.step.step_number;

              return (
                <button
                  key={item.step.step_number}
                  type="button"
                  onClick={() => onSelectStep(item.step.step_number)}
                  style={{ animationDelay: `${idx * 55}ms` }}
                  className={`animate-fade-up w-full text-left rounded-3xl p-5 transition-all border ${
                    isSelected
                      ? "bg-white dark:bg-[#111827] border-[#F97316] ring-2 ring-[#F97316]/25 shadow-xl shadow-orange-500/10"
                      : "bg-white/95 dark:bg-[#111827]/90 border-orange-100/90 dark:border-white/10 hover:border-[#F97316]/50 shadow-sm"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F172A] dark:bg-white/15 text-[11px] font-extrabold text-white">
                        {item.step.step_number}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#F97316]" />
                        {item.step.timestamp}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold border ${sCfg.badgeBg} ${sCfg.badgeText} ${sCfg.badgeBorder}`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${sCfg.dot} ${
                          sCfg.pulse ? "animate-pulse" : ""
                        }`}
                      />
                      <SIcon className="h-3 w-3" />
                      {sCfg.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#F97316] mb-1.5">
                    <User className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.step.actor}</span>
                  </div>

                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] leading-relaxed">
                    {item.step.action}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {item.verdict.rule_cited && (
                      <span className="text-xs font-bold text-slate-400">
                        Cited: {item.verdict.rulebook_name ? `${item.verdict.rulebook_name} • ` : ""}Rule{" "}
                        {item.verdict.rule_cited} • Page {item.verdict.page_number}
                      </span>
                    )}

                    {item.verdict.cascades_from_step && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 dark:bg-purple-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30">
                        <GitBranch className="h-3 w-3" />
                        Cascades from Step #{item.verdict.cascades_from_step}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* RIGHT: Sticky Evidence Inspector */}
          {selectedItem && (
            <div className="lg:col-span-7 lg:sticky lg:top-20">
              <div className="rounded-3xl bg-white dark:bg-[#111827] p-6 sm:p-8 shadow-xl border border-orange-100 dark:border-white/10">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-slate-100 dark:border-white/10">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                      Evidence Inspector • Step {step.step_number}
                    </p>
                    {verdict.rule_cited ? (
                      <div className="mt-1">
                        {citedRulebookName && (
                          <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#F97316]">
                            {citedRulebookName}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={openModalForSelected}
                          title="Click to inspect full rule context in G&SR manual"
                          className="inline-flex items-center gap-2 text-left text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] hover:text-[#F97316] dark:hover:text-[#F97316] transition-colors group"
                        >
                          <span className="underline decoration-[#F97316]/40 underline-offset-4 group-hover:decoration-[#F97316]">
                            Rule {verdict.rule_cited} • Page {verdict.page_number}
                          </span>
                          <ExternalLink className="h-4 w-4 text-[#F97316] shrink-0" />
                        </button>
                      </div>
                    ) : (
                      <h3 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        No Governing G&amp;SR Rule Cited
                      </h3>
                    )}
                  </div>

                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs sm:text-sm font-extrabold border ${cfg.badgeBg} ${cfg.badgeText} ${cfg.badgeBorder}`}
                  >
                    <StatusIcon className="h-4 w-4" />
                    {cfg.label}
                  </span>
                </div>

                {/* Cascading Violation Link */}
                {verdict.cascades_from_step && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-purple-50 dark:bg-purple-500/10 p-3.5 border border-purple-200 dark:border-purple-500/30">
                    <div className="flex items-start gap-2.5">
                      <GitBranch className="h-4 w-4 text-purple-600 dark:text-purple-300 shrink-0 mt-0.5" />
                      <div className="text-xs">
                        <p className="font-extrabold text-purple-800 dark:text-purple-200">
                          Cascading Dependency from Step #{verdict.cascades_from_step}
                        </p>
                        {verdict.cascade_reason && (
                          <p className="mt-0.5 text-purple-700 dark:text-purple-300">
                            {verdict.cascade_reason}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectStep(verdict.cascades_from_step)}
                      className="rounded-full bg-white dark:bg-[#0B1120] px-3 py-1 text-[11px] font-extrabold text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30 hover:border-purple-500"
                    >
                      Jump to Step #{verdict.cascades_from_step}
                    </button>
                  </div>
                )}

                {/* Action Recap */}
                <div className="mt-5 rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 border border-orange-100 dark:border-white/10">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500 dark:text-slate-400 mb-1">
                    <span>Time: {step.timestamp}</span>
                    <span>•</span>
                    <span>Actor: {step.actor}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {step.action}
                  </p>
                </div>

                {/* Role-Based Accountability & Required Authority Form Cards */}
                {(isViolationOrWarning ||
                  verdict.accountable_official ||
                  verdict.required_authority_form) &&
                  !isNoSop && (
                    <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-slate-50 dark:bg-[#0B1120] p-4 border border-slate-200/80 dark:border-white/10">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <UserCheck className="h-4 w-4 text-[#F97316]" />
                          Accountable Official
                        </div>
                        <p className="mt-1.5 text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {verdict.accountable_official || step.actor || "Concerned Operating Staff"}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-orange-50/75 dark:bg-[#F97316]/10 p-4 border border-orange-200/80 dark:border-[#F97316]/30">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#F97316]">
                          <FileWarning className="h-4 w-4" />
                          Required Authority Form / Action
                        </div>
                        <p className="mt-1.5 text-xs sm:text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {verdict.required_authority_form ||
                            verdict.recommended_action ||
                            "Strict G&SR compliance"}
                        </p>
                      </div>
                    </div>
                  )}

                {/* Signal Aspect & Track Interlocking Mini-Visualizer */}
                {!isNoSop && (
                  <SignalVisualizer
                    action={step.action}
                    ruleCited={verdict.rule_cited}
                    status={currentStatus}
                    requiredAuthorityForm={verdict.required_authority_form}
                  />
                )}

                {/* Verbatim Guard Warning if triggered */}
                {selectedItem.quote_unverified && (
                  <div className="mt-5 flex items-start gap-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 p-4 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200">
                    <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                    <div className="text-xs sm:text-sm font-semibold">
                      Verbatim Guard triggered (<code>quote_unverified: true</code>): The candidate
                      quote could not be matched verbatim in the retrieved rule text, so it is
                      withheld from proof.
                    </div>
                  </div>
                )}

                {/* Grey Card / Honesty Lock vs Highlighted Verbatim Quote */}
                {verdict.status === "No Governing SOP" ? (
                  <div className="mt-5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/70 p-5 border border-slate-200 dark:border-white/10 flex items-start gap-3">
                    <ShieldOff className="h-5 w-5 text-slate-500 dark:text-slate-300 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                        No matching rule found in the loaded G&amp;SR manual
                        {verdict.no_sop_reason ? ` (${verdict.no_sop_reason})` : ""}.
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Dual-Gate Honesty Lock abstained rather than citing an unindexed chapter or unverified SOP.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 rounded-2xl bg-gradient-to-br from-orange-50/90 to-amber-50/60 dark:from-[#0B1120] dark:to-[#0B1120]/80 p-5 border-l-4 border-[#F97316]">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#F97316]">
                        <Quote className="h-3.5 w-3.5" />
                        Verbatim G&amp;SR Rulebook Quote
                      </span>
                      {!selectedItem.quote_unverified && verdict.evidence_quote && (
                        <button
                          type="button"
                          onClick={openModalForSelected}
                          title="Click to preview full G&SR manual page & surrounding rules"
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 hover:ring-2 hover:ring-emerald-400/50 transition-all"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Verified in manual ✓
                        </button>
                      )}
                    </div>
                    <blockquote className="text-sm font-medium leading-relaxed text-[#0F172A] dark:text-[#F8FAFC] italic">
                      &ldquo;{verdict.evidence_quote}&rdquo;
                    </blockquote>
                  </div>
                )}

                {/* 2-Sentence Forensic Explanation + What-If Compliance Simulator */}
                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                      Third Umpire Analysis
                    </h4>
                    {isViolationOrWarning && (
                      <button
                        type="button"
                        onClick={() => setShowSimulator((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-full orange-gradient px-3 py-1 text-[11px] font-extrabold text-white shadow-sm hover:brightness-105 transition-all"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        {showSimulator ? "Hide Compliant Simulation" : "Simulate Compliant Action"}
                      </button>
                    )}
                  </div>
                  <p className="text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-200 font-medium">
                    {verdict.explanation}
                  </p>

                  {/* What-If Compliance Simulator Panel */}
                  {showSimulator && isViolationOrWarning && (
                    <div className="mt-4 rounded-2xl bg-emerald-50/80 dark:bg-emerald-500/10 p-4 border border-emerald-200 dark:border-emerald-500/30 animate-fade-up">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-2">
                        &ldquo;What-If&rdquo; Compliant Procedure Benchmark (Rule {verdict.rule_cited})
                      </p>
                      <ol className="space-y-1.5 text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                        {simSteps.map((sText, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white text-[10px] font-extrabold shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <span>{sText}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {verdict.recommended_action && (
                    <div className="mt-3 rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-3 border border-orange-100 dark:border-white/10">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F97316]">
                        Recommended Corrective Action
                      </span>
                      <p className="mt-0.5 text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-slate-200">
                        {verdict.recommended_action}
                      </p>
                    </div>
                  )}
                </div>

                {/* Similarity Score Bar */}
                <div className="mt-5 pt-5 border-t border-slate-100 dark:border-white/10">
                  <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                    <span className="text-slate-500 dark:text-slate-400">
                      FAISS Cosine Similarity Score
                    </span>
                    <span className="text-[#0F172A] dark:text-[#F8FAFC]">
                      {(selectedItem.retrieval_score * 100).toFixed(1)}% (
                      {selectedItem.retrieval_score.toFixed(4)})
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#0B1120] overflow-hidden">
                    <div
                      className="h-full rounded-full orange-gradient transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.max(4, selectedItem.retrieval_score * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Expandable Other Retrieved Rules */}
                {selectedItem.retrieved_chunks && selectedItem.retrieved_chunks.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-slate-100 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setShowOtherRules((v) => !v)}
                      className="flex w-full items-center justify-between rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] px-4 py-3 text-xs font-extrabold text-[#0F172A] dark:text-slate-200 hover:text-[#F97316] transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-[#F97316]" />
                        Other retrieved rules (
                        {otherChunks.length > 0
                          ? otherChunks.length
                          : selectedItem.retrieved_chunks.length}
                        )
                      </span>
                      {showOtherRules ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {showOtherRules && (
                      <div className="mt-3 space-y-3 animate-fade-up">
                        {(otherChunks.length > 0
                          ? otherChunks
                          : selectedItem.retrieved_chunks
                        ).map((chunk, i) => (
                          <div
                            key={`${chunk.rule_id}-${chunk.page}-${i}`}
                            className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B1120]/80 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC] mb-1.5">
                              <span>
                                {chunk.rulebook_name ? `${chunk.rulebook_name} • ` : ""}Rule {chunk.rule_id} • Page {chunk.page}
                              </span>
                              <span className="rounded-full bg-white dark:bg-[#111827] px-2.5 py-0.5 text-[11px] text-[#F97316] border border-orange-100 dark:border-white/10">
                                Score {chunk.score.toFixed(4)}
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                              {chunk.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* On-Screen Preventive Recommendations & Action Items */}
      {preventiveRecommendations.length > 0 && (
        <div className="no-print mt-8 rounded-3xl bg-white dark:bg-[#111827] p-6 shadow-sm border border-orange-100 dark:border-white/10 animate-fade-up">
          <div className="flex items-center gap-2 mb-3">
            <ClipboardCheck className="h-5 w-5 text-[#F97316]" />
            <h3 className="text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Preventive Recommendations &amp; Divisional Safety Directives
            </h3>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {preventiveRecommendations.map((rec, i) => (
              <li
                key={i}
                className="rounded-2xl bg-[#FFFBF5] dark:bg-[#0B1120] p-4 border border-orange-100 dark:border-white/10 text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-slate-200 flex items-start gap-2.5"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full orange-gradient text-white text-xs font-extrabold shrink-0">
                  {i + 1}
                </span>
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Print-Only Detailed Steps & Recommendations (Report Header, Dossier & Summary sit cleanly at top) */}
      <div className="hidden print-only space-y-5 mt-5 text-[#0F172A]">
        <div className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider border-b pb-1">
            Chronological Forensic Audit &amp; G&amp;SR Citations
          </h2>
          {steps.map((item) => (
              <div key={item.step.step_number} className="print-break-avoid border rounded-xl p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between font-extrabold">
                  <span>
                    Step {item.step.step_number} [{item.step.timestamp}] — {item.step.actor}
                  </span>
                  <span>
                    {item.verdict?.status || "No Governing SOP"}
                  </span>
                </div>
                <p className="font-medium">{item.step.action}</p>
                {item.verdict.cascades_from_step && (
                  <p className="font-bold text-purple-800">
                    Cascades from Step #{item.verdict.cascades_from_step}: {item.verdict.cascade_reason}
                  </p>
                )}
                {item.verdict.accountable_official && (
                  <p>
                    <span className="font-bold">Accountable Official:</span> {item.verdict.accountable_official}
                  </p>
                )}
                {item.verdict.required_authority_form && (
                  <p>
                    <span className="font-bold">Required Form / Action:</span> {item.verdict.required_authority_form}
                  </p>
                )}
                {item.verdict.rule_cited ? (
                  <div className="bg-slate-50 border-l-2 border-[#F97316] p-2 rounded">
                    <p className="font-extrabold">
                      {item.verdict.rulebook_name ? `${item.verdict.rulebook_name} • ` : ""}Rule{" "}
                      {item.verdict.rule_cited} • Page {item.verdict.page_number} (Similarity{" "}
                      {item.retrieval_score.toFixed(3)})
                    </p>
                    <p className="italic mt-1">&ldquo;{item.verdict.evidence_quote}&rdquo;</p>
                  </div>
                ) : (
                  <p className="italic text-slate-600">
                    No matching rule found in the loaded G&amp;SR manual
                    {item.verdict.no_sop_reason ? ` (${item.verdict.no_sop_reason})` : ""}.
                  </p>
                )}
                <p>{item.verdict.explanation}</p>
              </div>
          ))}
        </div>

        {preventiveRecommendations.length > 0 && (
          <div className="print-break-avoid border-2 border-[#0F172A] rounded-xl p-4 space-y-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wider flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-[#F97316]" />
              Preventive Recommendations &amp; Action Items
            </h2>
            <ol className="list-decimal list-inside space-y-1 text-xs">
              {preventiveRecommendations.map((rec, i) => (
                <li key={i} className="font-medium">
                  {rec}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
