"""Phase 6: End-to-end forensic accuracy evaluation against ground_truth.json and Honesty Lock test."""

from __future__ import annotations

import json
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.agents import read_incident_file, run_audit

GROUND_TRUTH_PATH = PROJECT_ROOT / "data" / "sample_incidents" / "ground_truth.json"
ABSTENTION_TEXT = "The pantry car ran out of tea and passengers complained about the AC."


def evaluate_end_to_end() -> int:
    gt = json.loads(GROUND_TRUTH_PATH.read_text(encoding="utf-8"))

    total_steps = 0
    rule_matches = 0
    page_matches = 0
    status_matches = 0
    verbatim_passes = 0

    print("\n=== SURAKSHATRACE END-TO-END EVALUATION ===")
    for key, inc in gt.items():
        text = read_incident_file(PROJECT_ROOT / inc["file"])
        audit = run_audit(text, use_cache=False)
        expected_steps = inc["steps"]
        print(f"\n[{key}] {inc['title']} | extracted={len(audit.steps)} expected={len(expected_steps)}")
        if audit.timings:
            print(f"  Timings: total={audit.timings.total_ms}ms (timeline={audit.timings.timeline_llm_ms}ms, critic={audit.timings.critic_llm_ms}ms)")

        for exp, actual in zip(expected_steps, audit.steps):
            total_steps += 1
            v = actual.verdict
            exp_rule = exp["expected_rule_id"]
            exp_page = exp["expected_page"]
            exp_status = exp["expected_status"]

            r_ok = v.rule_cited == exp_rule
            p_ok = v.page_number == exp_page
            s_ok = v.status == exp_status
            v_ok = not actual.quote_unverified

            rule_matches += int(r_ok)
            page_matches += int(p_ok)
            status_matches += int(s_ok)
            verbatim_passes += int(v_ok)

            print(
                f"  Step {exp['step_number']}: status={v.status!r} (exp {exp_status!r}) | "
                f"rule={v.rule_cited!r} (exp {exp_rule!r}) | page={v.page_number} (exp {exp_page}) | "
                f"verbatim_ok={v_ok}"
            )

    # Test standalone Honesty Lock paragraph
    abstention_res = run_audit(ABSTENTION_TEXT, use_cache=False)
    abstain_ok = len(abstention_res.steps) > 0 and all(
        s.verdict.status == "No Governing SOP" for s in abstention_res.steps
    )
    print(f"\n[Honesty Lock Standalone] steps={len(abstention_res.steps)} | all_no_sop={abstain_ok}")

    rule_acc = (rule_matches / total_steps * 100.0) if total_steps else 0.0
    page_acc = (page_matches / total_steps * 100.0) if total_steps else 0.0
    status_acc = (status_matches / total_steps * 100.0) if total_steps else 0.0
    verbatim_acc = (verbatim_passes / total_steps * 100.0) if total_steps else 0.0

    print("\n=== FINAL METRICS ===")
    print(f"Citation Rule Accuracy : {rule_matches}/{total_steps} ({rule_acc:.1f}%)")
    print(f"Citation Page Accuracy : {page_matches}/{total_steps} ({page_acc:.1f}%)")
    print(f"Verdict Status Accuracy: {status_matches}/{total_steps} ({status_acc:.1f}%)")
    print(f"Verbatim Guard Pass    : {verbatim_passes}/{total_steps} ({verbatim_acc:.1f}%)")
    print(f"Honesty Lock Standalone: {'PASS' if abstain_ok else 'FAIL'}")

    return 0 if (rule_matches == total_steps and abstain_ok) else 1


if __name__ == "__main__":
    raise SystemExit(evaluate_end_to_end())
