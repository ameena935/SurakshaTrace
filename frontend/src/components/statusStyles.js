import { AlertTriangle, CheckCircle2, FileCheck2, HelpCircle, OctagonAlert } from "lucide-react";

export const STATUS_CONFIG = {
  "Critical Violation": {
    label: "Critical Violation",
    icon: OctagonAlert,
    badgeBg: "bg-red-50 dark:bg-red-500/15",
    badgeText: "text-red-700 dark:text-red-300",
    badgeBorder: "border-red-200 dark:border-red-500/30",
    dot: "bg-red-500",
    pulse: true,
  },
  "Procedural Warning": {
    label: "Procedural Warning",
    icon: AlertTriangle,
    badgeBg: "bg-amber-50 dark:bg-amber-500/15",
    badgeText: "text-amber-700 dark:text-amber-300",
    badgeBorder: "border-amber-200 dark:border-amber-500/30",
    dot: "bg-amber-500",
    pulse: false,
  },
  Compliant: {
    label: "Compliant",
    icon: CheckCircle2,
    badgeBg: "bg-emerald-50 dark:bg-emerald-500/15",
    badgeText: "text-emerald-700 dark:text-emerald-300",
    badgeBorder: "border-emerald-200 dark:border-emerald-500/30",
    dot: "bg-emerald-500",
    pulse: false,
  },
  "Covered by Local SWR": {
    label: "Covered by Local SWR",
    icon: FileCheck2,
    badgeBg: "bg-sky-50 dark:bg-sky-500/15",
    badgeText: "text-sky-700 dark:text-sky-300",
    badgeBorder: "border-sky-200 dark:border-sky-500/30",
    dot: "bg-sky-500",
    pulse: false,
  },
  "No Governing SOP": {
    label: "No Governing SOP",
    icon: HelpCircle,
    badgeBg: "bg-slate-100 dark:bg-slate-500/20",
    badgeText: "text-slate-600 dark:text-slate-300",
    badgeBorder: "border-slate-200 dark:border-slate-500/30",
    dot: "bg-slate-400",
    pulse: false,
  },
};

export function getStatusConfig(status, noSopReason = "") {
  const base = STATUS_CONFIG[status] || STATUS_CONFIG["No Governing SOP"];
  if (status === "No Governing SOP" && noSopReason) {
    return { ...base, label: `No Governing SOP (${noSopReason})` };
  }
  return base;
}
