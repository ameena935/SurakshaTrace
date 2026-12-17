import { ArrowRight } from "lucide-react";

function detectSignalModel(actionText, ruleCited, status, authorityForm) {
  const lower = `${actionText} ${ruleCited} ${authorityForm}`.toLowerCase();
  const isSignalRelated =
    /\b(signal|home|outer|starter|routing|calling-on|calling on|shunt|distant|aspect|on'|'on'|defective|points)\b/i.test(
      lower
    );
  if (!isSignalRelated) return null;

  let signalKind = "Fixed Stop Signal";
  if (lower.includes("calling-on") || lower.includes("calling on")) signalKind = "Calling-On Signal";
  else if (lower.includes("shunt")) signalKind = "Disc Shunt Signal";
  else if (lower.includes("starter")) signalKind = "Starter Stop Signal";
  else if (lower.includes("home")) signalKind = "Home Stop Signal";
  else if (lower.includes("distant")) signalKind = "Distant Signal";

  const isCompliant = status === "Compliant";
  const isDefective = lower.includes("defective");

  const reportedAspect = isCompliant
    ? "Caution / Proceed Aspect (Observed & Called Out)"
    : isDefective
    ? `${signalKind}: Defective / Passed without Authority`
    : lower.includes("calling-on")
    ? "Calling-On: Taken 'OFF' while train moving"
    : lower.includes("shunting") || lower.includes("shunt")
    ? "Fixed Stop Signal taken 'OFF' for Shunting"
    : `${signalKind}: 'ON' (Danger) — Passed without Stop`;

  const mandatoryAspect = isCompliant
    ? "Crew Mutual Aspect Callout Confirmed"
    : isDefective
    ? `Place at 'ON' (Red) + ${authorityForm || "Written Authority T/369(3b)"}`
    : lower.includes("calling-on")
    ? "Train Dead Stop at Stop Signal First, then Calling-On 'OFF'"
    : lower.includes("shunt")
    ? "Shunt / Hand Signal Only (+ T/369(3b) if defective)"
    : `Dead Stop at 'ON' (Red) + ${authorityForm || "Written Authority"}`;

  return {
    signalKind,
    isCompliant,
    reportedAspect,
    mandatoryAspect,
  };
}

function SignalPostSvg({ state }) {
  // state: "danger_breach" | "off_caution" | "mandatory_red" | "compliant_green"
  const redOn = state === "danger_breach" || state === "mandatory_red";
  const yellowOn = state === "off_caution";
  const greenOn = state === "compliant_green";

  return (
    <svg viewBox="0 0 64 90" className="h-16 w-12 shrink-0" fill="none">
      <rect x="28" y="48" width="8" height="38" rx="3" fill="#334155" />
      <rect x="18" y="82" width="28" height="5" rx="2.5" fill="#475569" />
      <rect x="16" y="6" width="32" height="56" rx="14" fill="#0F172A" stroke="#94A3B8" strokeWidth="2" />
      <circle cx="32" cy="19" r="6" fill={redOn ? "#EF4444" : "#334155"} />
      <circle cx="32" cy="34" r="6" fill={yellowOn ? "#F59E0B" : "#334155"} />
      <circle cx="32" cy="49" r="6" fill={greenOn ? "#22C55E" : "#334155"} />
    </svg>
  );
}

export default function SignalVisualizer({ action, ruleCited, status, requiredAuthorityForm }) {
  const model = detectSignalModel(action, ruleCited, status, requiredAuthorityForm);
  if (!model) return null;

  return (
    <div className="mt-5 rounded-2xl bg-slate-50 dark:bg-[#0B1120] p-4 border border-slate-200/80 dark:border-white/10">
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-3">
        Signal Aspect &amp; Interlocking Visualizer ({model.signalKind})
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div className="flex items-center gap-3 rounded-xl bg-white dark:bg-[#111827] p-3 border border-slate-200/70 dark:border-white/10">
          <SignalPostSvg state={model.isCompliant ? "off_caution" : "danger_breach"} />
          <div>
            <p className="text-[10px] font-extrabold uppercase text-red-600 dark:text-red-400">
              Reported State
            </p>
            <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {model.reportedAspect}
            </p>
          </div>
        </div>

        <ArrowRight className="h-4 w-4 text-[#F97316] mx-auto hidden sm:block" />

        <div className="flex items-center gap-3 rounded-xl bg-white dark:bg-[#111827] p-3 border border-emerald-200/80 dark:border-emerald-500/25">
          <SignalPostSvg state={model.isCompliant ? "compliant_green" : "mandatory_red"} />
          <div>
            <p className="text-[10px] font-extrabold uppercase text-emerald-600 dark:text-emerald-400">
              Mandatory Rulebook State
            </p>
            <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {model.mandatoryAspect}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
