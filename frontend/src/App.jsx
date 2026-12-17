import { useEffect, useMemo, useState } from "react";
import { Activity, AlertCircle, X } from "lucide-react";
import {
  deletePastAudit,
  getCachedAudit,
  getHealth,
  getIncidents,
  getPastAuditById,
  getPastAudits,
  getRulebooks,
  streamAuditIncident,
} from "./api";
import AskRulebookDrawer from "./components/AskRulebookDrawer";
import ControlBar from "./components/ControlBar";
import { AboutSection, EmptyState } from "./components/EmptyState";
import HeroSection from "./components/HeroSection";
import IncidentDossierBanner from "./components/IncidentDossierBanner";
import Navbar from "./components/Navbar";
import PastAuditsDrawer from "./components/PastAuditsDrawer";
import ProgressStepper from "./components/ProgressStepper";
import QuickSelectRow, { HONESTY_LOCK_TEXT } from "./components/QuickSelectRow";
import RetrievalDiagnosticsModal from "./components/RetrievalDiagnosticsModal";
import RulebookManagerModal from "./components/RulebookManagerModal";
import RuleContextModal from "./components/RuleContextModal";
import SplitResults from "./components/SplitResults";
import SummaryStrip from "./components/SummaryStrip";

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [indexedChunks, setIndexedChunks] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [rulebooksData, setRulebooksData] = useState(null);

  const [selectedIncidentId, setSelectedIncidentId] = useState("custom");
  const [reportText, setReportText] = useState("");
  const [uploadedFile, setUploadedFile] = useState(null);
  const [showCustomTextarea, setShowCustomTextarea] = useState(false);
  const [forceRerun, setForceRerun] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressStage, setProgressStage] = useState("extracting_timeline");
  const [streamingSteps, setStreamingSteps] = useState(null);
  const [auditResult, setAuditResult] = useState(null);
  const [isCachedDemo, setIsCachedDemo] = useState(false);
  const [selectedStepNum, setSelectedStepNum] = useState(1);

  const [previewRuleTarget, setPreviewRuleTarget] = useState(null);
  const [showRulebookModal, setShowRulebookModal] = useState(false);
  const [showPastAuditsDrawer, setShowPastAuditsDrawer] = useState(false);
  const [pastAudits, setPastAudits] = useState([]);
  const [loadingPastAudits, setLoadingPastAudits] = useState(false);
  const [loadingAuditId, setLoadingAuditId] = useState("");
  const [deletingAuditId, setDeletingAuditId] = useState("");
  const [pastAuditsError, setPastAuditsError] = useState("");
  const [showDiagnosticsModal, setShowDiagnosticsModal] = useState(false);
  const [errorToast, setErrorToast] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [healthData, incList, rbData, auditsRes] = await Promise.all([
          getHealth().catch(() => null),
          getIncidents().catch(() => []),
          getRulebooks().catch(() => null),
          getPastAudits().catch(() => null),
        ]);
        if (!active) return;
        if (healthData && typeof healthData.chunks === "number") {
          setIndexedChunks(healthData.chunks);
        }
        if (rbData) {
          setRulebooksData(rbData);
          if (typeof rbData.enabled_chunks === "number") {
            setIndexedChunks(rbData.enabled_chunks);
          }
        }
        if (auditsRes && Array.isArray(auditsRes.audits)) {
          setPastAudits(auditsRes.audits);
        }
        if (Array.isArray(incList) && incList.length > 0) {
          setIncidents(incList);
          setSelectedIncidentId(incList[0].id);
          setReportText(incList[0].text);
        }
      } catch (err) {
        if (active) setErrorToast(err.message || "Could not connect to backend.");
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!errorToast) return;
    const timer = setTimeout(() => setErrorToast(""), 7000);
    return () => clearTimeout(timer);
  }, [errorToast]);

  const enabledRulebooks = useMemo(() => {
    const books = rulebooksData?.rulebooks || [];
    return books.filter((r) => r.enabled !== false);
  }, [rulebooksData]);

  const activeRulebookLabel = useMemo(() => {
    if (enabledRulebooks.length === 0) return "No Rulebook Enabled";
    if (enabledRulebooks.length === 1) return enabledRulebooks[0].name;
    return `${enabledRulebooks[0].name} + ${enabledRulebooks.length - 1} more`;
  }, [enabledRulebooks]);

  const handleRulebookUpdated = (updated) => {
    setRulebooksData(updated);
    if (typeof updated?.enabled_chunks === "number") {
      setIndexedChunks(updated.enabled_chunks);
    } else if (typeof updated?.total_chunks === "number") {
      setIndexedChunks(updated.total_chunks);
    }
  };

  const applyAuditResult = (data, cached = false) => {
    setAuditResult(data);
    setIsCachedDemo(cached);
    const steps = data?.steps || [];
    const firstCritical = steps.find((s) => s.verdict?.status === "Critical Violation");
    setSelectedStepNum(firstCritical?.step?.step_number ?? steps[0]?.step?.step_number ?? 1);
  };

  const handleSelectIncident = (id) => {
    setSelectedIncidentId(id);
    setUploadedFile(null);
    if (id === "honesty_lock") {
      setReportText(HONESTY_LOCK_TEXT);
      setShowCustomTextarea(true);
      return;
    }
    if (id === "custom") {
      setShowCustomTextarea(true);
      return;
    }
    const found = incidents.find((i) => i.id === id);
    if (found) {
      setReportText(found.text);
    }
  };

  const handleQuickSelect = (id, text) => {
    setSelectedIncidentId(id);
    setUploadedFile(null);
    setReportText(text);
    if (id === "honesty_lock") {
      setShowCustomTextarea(true);
    }
  };

  const handleSelectFile = (file) => {
    setUploadedFile(file);
    setSelectedIncidentId("custom");
  };

  const handleAnalyze = async () => {
    if (!uploadedFile && !reportText.trim()) {
      setErrorToast("Please select an incident, paste text, or upload a .txt/.pdf file.");
      return;
    }
    setErrorToast("");
    setIsAnalyzing(true);
    setProgressStage("extracting_timeline");
    setStreamingSteps(null);
    setAuditResult(null);

    try {
      const input = uploadedFile
        ? { file: uploadedFile, forceRerun }
        : { text: reportText, forceRerun };
      const result = await streamAuditIncident(
        input,
        (stage) => setProgressStage(stage),
        (steps) => setStreamingSteps(steps)
      );
      applyAuditResult(result, false);
      getPastAudits()
        .then((res) => {
          if (res && Array.isArray(res.audits)) setPastAudits(res.audits);
        })
        .catch(() => {});
    } catch (err) {
      setErrorToast(err.message || "Audit failed. Verify backend server and GEMINI_API_KEY.");
    } finally {
      setIsAnalyzing(false);
      setStreamingSteps(null);
    }
  };

  const handleLoadCached = async () => {
    setErrorToast("");
    setIsAnalyzing(true);
    try {
      const cached = await getCachedAudit();
      applyAuditResult(cached, true);
    } catch (err) {
      setErrorToast(err.message || "Could not load cached demo.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRefreshPastAudits = async () => {
    setLoadingPastAudits(true);
    setPastAuditsError("");
    try {
      const res = await getPastAudits();
      setPastAudits(res?.audits || []);
    } catch (err) {
      setPastAuditsError(err.message || "Could not load past audits.");
    } finally {
      setLoadingPastAudits(false);
    }
  };

  const handleOpenPastAudits = () => {
    setShowPastAuditsDrawer(true);
    handleRefreshPastAudits();
  };

  const handleSelectPastAudit = async (auditId) => {
    setLoadingAuditId(auditId);
    setPastAuditsError("");
    try {
      const record = await getPastAuditById(auditId);
      if (!record?.audit_result) {
        throw new Error("Saved audit payload is empty.");
      }
      applyAuditResult(record.audit_result, false);
      setShowPastAuditsDrawer(false);
      setTimeout(() => {
        document.getElementById("audit-results-anchor")?.scrollIntoView({ behavior: "smooth" });
      }, 80);
    } catch (err) {
      setPastAuditsError(err.message || "Failed to load saved audit.");
    } finally {
      setLoadingAuditId("");
    }
  };

  const handleDeletePastAudit = async (auditId) => {
    setDeletingAuditId(auditId);
    setPastAuditsError("");
    try {
      const res = await deletePastAudit(auditId);
      setPastAudits(res?.audits || []);
    } catch (err) {
      setPastAuditsError(err.message || "Failed to delete past audit.");
    } finally {
      setDeletingAuditId("");
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#FFFBF5] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-200">
      <Navbar
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onOpenDiagnostics={() => setShowDiagnosticsModal(true)}
        onOpenPastAudits={handleOpenPastAudits}
        onOpenRulebooks={() => setShowRulebookModal(true)}
        pastAuditsCount={pastAudits.length}
        enabledRulebooksCount={enabledRulebooks.length}
      />

      <main>
        <HeroSection />

        <ControlBar
          incidents={incidents}
          selectedIncidentId={selectedIncidentId}
          onSelectIncident={handleSelectIncident}
          reportText={reportText}
          onChangeReportText={(val) => {
            setReportText(val);
            setSelectedIncidentId("custom");
          }}
          uploadedFile={uploadedFile}
          onSelectFile={handleSelectFile}
          onClearFile={() => setUploadedFile(null)}
          showCustomTextarea={showCustomTextarea}
          onToggleCustomTextarea={() => setShowCustomTextarea((s) => !s)}
          onAnalyze={handleAnalyze}
          onLoadCached={handleLoadCached}
          isAnalyzing={isAnalyzing}
          indexedChunks={indexedChunks}
          activeRulebookName={activeRulebookLabel}
          enabledRulebookCount={enabledRulebooks.length}
          onOpenRulebookManager={() => setShowRulebookModal(true)}
          forceRerun={forceRerun}
          onToggleForceRerun={() => setForceRerun((v) => !v)}
        />

        <QuickSelectRow
          incidents={incidents}
          selectedIncidentId={selectedIncidentId}
          onSelectQuickIncident={handleQuickSelect}
        />

        {isAnalyzing && (
          <ProgressStepper stage={progressStage} streamingSteps={streamingSteps} />
        )}

        {!isAnalyzing && auditResult && (
          <div id="audit-results-anchor">
            <IncidentDossierBanner
              metadata={auditResult.incident_metadata}
              activeRulebookName={activeRulebookLabel}
            />
            <SummaryStrip
              summary={auditResult.summary}
              timings={auditResult.timings}
              onPrint={() => window.print()}
              isCachedDemo={isCachedDemo}
            />
            <SplitResults
              steps={auditResult.steps || []}
              selectedStepNum={selectedStepNum}
              onSelectStep={setSelectedStepNum}
              preventiveRecommendations={auditResult.preventive_recommendations || []}
              onOpenRulePreview={setPreviewRuleTarget}
            />
          </div>
        )}

        {!isAnalyzing && !auditResult && <EmptyState />}

        <AboutSection />

        <footer className="no-print border-t border-orange-100/80 dark:border-white/10 py-5 px-4 sm:px-8 lg:px-12 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Documents <span className="text-[#F97316] mx-1">→</span> Embeddings{" "}
            <span className="text-[#F97316] mx-1">→</span> FAISS + BM25 RRF{" "}
            <span className="text-[#F97316] mx-1">→</span> Retrieval{" "}
            <span className="text-[#F97316] mx-1">→</span> Gemini{" "}
            <span className="text-[#F97316] mx-1">→</span> Grounded Answer
          </p>

          <button
            type="button"
            onClick={() => setShowDiagnosticsModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#111827] border border-orange-200 dark:border-white/15 px-3.5 py-1.5 text-xs font-extrabold text-[#F97316] hover:border-[#F97316] shadow-sm transition-colors"
          >
            <Activity className="h-3.5 w-3.5" />
            Retrieval Diagnostics
          </button>
        </footer>
      </main>

      <RuleContextModal
        targetRule={previewRuleTarget}
        onClose={() => setPreviewRuleTarget(null)}
      />

      <RulebookManagerModal
        isOpen={showRulebookModal}
        onClose={() => setShowRulebookModal(false)}
        rulebooksData={rulebooksData}
        onRulebookUpdated={handleRulebookUpdated}
      />

      <PastAuditsDrawer
        isOpen={showPastAuditsDrawer}
        onClose={() => setShowPastAuditsDrawer(false)}
        audits={pastAudits}
        loadingList={loadingPastAudits}
        loadingAuditId={loadingAuditId}
        deletingAuditId={deletingAuditId}
        error={pastAuditsError}
        onRefresh={handleRefreshPastAudits}
        onSelectAudit={handleSelectPastAudit}
        onDeleteAudit={handleDeletePastAudit}
      />

      <RetrievalDiagnosticsModal
        isOpen={showDiagnosticsModal}
        onClose={() => setShowDiagnosticsModal(false)}
      />

      <AskRulebookDrawer />

      {/* Error Toast */}
      {errorToast && (
        <div
          role="alert"
          className="no-print fixed bottom-16 right-5 z-50 max-w-md rounded-2xl bg-[#0F172A] dark:bg-[#111827] text-white px-4 py-3.5 shadow-2xl border border-red-400/40 flex items-start gap-3 animate-fade-up"
        >
          <AlertCircle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm font-semibold leading-snug">{errorToast}</p>
          <button
            type="button"
            onClick={() => setErrorToast("")}
            className="ml-1 rounded-full p-1 text-slate-400 hover:text-white"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
