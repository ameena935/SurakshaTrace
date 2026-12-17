"""Side-by-side evaluation of 'vector' (FAISS) vs 'hybrid' (FAISS + BM25 RRF) retrieval with MRR, Precision@K, and Dual-Gate Honesty Lock telemetry."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.agents import (
    classify_no_sop_reason,
    get_bm25_min,
    get_sim_threshold,
    load_retrieval_resources,
    retrieve_sop_with_stats,
    should_abstain_honesty_lock,
)

GROUND_TRUTH_PATH = PROJECT_ROOT / "data" / "sample_incidents" / "ground_truth.json"
STEP_LINE_RE = re.compile(r"^\d+\.\s+(?:At\s+\d{2}:\d{2}\s+hrs,\s*)?(.*)$", re.IGNORECASE)

ADVERSARIAL_TRAPS = [
    {
        "label": "trap#pantry_ac",
        "query": "The pantry car ran out of tea and passengers complained about the AC.",
        "expected_reason": "Non-Operational Event",
    },
    {
        "label": "trap#ch4_caution",
        "query": "Guard issued Caution Order T/A 602 under Chapter IV Working of Trains Generally.",
        "expected_reason": "Out of Ch. III Scope",
    },
    {
        "label": "trap#ohe_block",
        "query": "Traction Foreman requested an emergency OHE overhead equipment power block.",
        "expected_reason": "Out of Ch. III Scope",
    },
]


def extract_numbered_actions(file_path: Path) -> list[str]:
    """Extract the 4 discrete incident lines directly without calling any LLM."""
    actions: list[str] = []
    for raw_line in file_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        match = STEP_LINE_RE.match(line)
        if match:
            actions.append(match.group(1).strip())
    return actions


def evaluate_mode(mode: str, cases: list[dict], sim_threshold: float, bm25_min: float) -> dict:
    governed_total = 0
    top1_hits = 0
    top3_hits = 0
    mrr_sum = 0.0
    abstain_total = 0
    abstain_hits = 0
    rows: list[dict] = []

    for case in cases:
        cos, bm25_sc, chunks = retrieve_sop_with_stats(case["query"], top_k=3, mode=mode)
        abstained = should_abstain_honesty_lock(
            cos,
            bm25_sc,
            sim_threshold,
            bm25_min,
            mode,
            action_text=case["query"],
        )
        top_ids = [c.rule_id for c in chunks]
        expected = case["expected_rule_id"]

        if expected:
            governed_total += 1
            t1 = (not abstained) and len(top_ids) > 0 and top_ids[0] == expected
            t3 = (not abstained) and expected in top_ids[:3]
            if (not abstained) and expected in top_ids[:3]:
                rank = top_ids.index(expected) + 1
                mrr_sum += 1.0 / rank
            top1_hits += int(t1)
            top3_hits += int(t3)
            outcome = "TOP1" if t1 else ("TOP3" if t3 else ("ABSTAINED" if abstained else "MISS"))
            tag = ""
        else:
            abstain_total += 1
            abstain_hits += int(abstained)
            tag = classify_no_sop_reason(case["query"])
            outcome = f"ABSTAIN_OK ({tag})" if abstained else "NO_ABSTAIN"

        rows.append(
            {
                "label": case["label"],
                "expected": expected or "(Abstain)",
                "cosine": cos,
                "bm25": bm25_sc,
                "top3": top_ids,
                "abstained": abstained,
                "no_sop_reason": tag,
                "outcome": outcome,
            }
        )

    return {
        "mode": mode,
        "governed_total": governed_total,
        "top1_hits": top1_hits,
        "top3_hits": top3_hits,
        "precision_at_1": round((top1_hits / governed_total * 100.0), 1) if governed_total else 0.0,
        "precision_at_3": round((top3_hits / governed_total * 100.0), 1) if governed_total else 0.0,
        "mrr": round((mrr_sum / governed_total), 4) if governed_total else 0.0,
        "abstain_total": abstain_total,
        "abstain_hits": abstain_hits,
        "honesty_lock_accuracy": round((abstain_hits / abstain_total * 100.0), 1) if abstain_total else 0.0,
        "rows": rows,
    }


def compute_chunk_coverage(metadata: list[dict]) -> dict:
    if not metadata:
        return {"total_chunks": 0, "gr_count": 0, "sr_count": 0, "page_min": 0, "page_max": 0, "avg_chars": 0}
    sr_count = sum(1 for c in metadata if str(c["rule_id"]).upper().startswith("SR"))
    gr_count = len(metadata) - sr_count
    pages = [int(c["page"]) for c in metadata]
    lengths = [len(str(c["text"])) for c in metadata]
    return {
        "total_chunks": len(metadata),
        "gr_count": gr_count,
        "sr_count": sr_count,
        "page_min": min(pages),
        "page_max": max(pages),
        "avg_chars": round(sum(lengths) / len(lengths)),
    }


def run_retrieval_diagnostics() -> dict:
    """Run vector vs hybrid diagnostics (0 LLM calls) for API telemetry and CLI benchmarking."""
    _index, metadata, _embedder, _bm25 = load_retrieval_resources()
    sim_threshold = get_sim_threshold()
    bm25_min = get_bm25_min()

    gt = json.loads(GROUND_TRUTH_PATH.read_text(encoding="utf-8"))
    cases: list[dict] = []
    for key, inc in gt.items():
        actions = extract_numbered_actions(PROJECT_ROOT / inc["file"])
        for step_gt, action_text in zip(inc["steps"], actions):
            cases.append(
                {
                    "label": f"{key}#S{step_gt['step_number']}",
                    "query": action_text,
                    "expected_rule_id": step_gt["expected_rule_id"],
                }
            )

    for trap in ADVERSARIAL_TRAPS:
        cases.append(
            {
                "label": trap["label"],
                "query": trap["query"],
                "expected_rule_id": "",
            }
        )

    vec_res = evaluate_mode("vector", cases, sim_threshold, bm25_min)
    hyb_res = evaluate_mode("hybrid", cases, sim_threshold, bm25_min)

    return {
        "thresholds": {"sim_threshold": sim_threshold, "bm25_min": bm25_min, "rrf_k": 60},
        "coverage": compute_chunk_coverage(metadata),
        "vector": vec_res,
        "hybrid": hyb_res,
    }


def main() -> None:
    report = run_retrieval_diagnostics()
    vec_res = report["vector"]
    hyb_res = report["hybrid"]
    cov = report["coverage"]
    th = report["thresholds"]

    print(
        f"\n=== RETRIEVAL COMPARISON (SIM_THRESHOLD={th['sim_threshold']:.2f}, BM25_MIN={th['bm25_min']:.1f}, NO LLM CALLS) ==="
    )
    print(
        f"Index Coverage: {cov['total_chunks']} chunks ({cov['gr_count']} GR, {cov['sr_count']} SR), "
        f"PDF pages {cov['page_min']}-{cov['page_max']}, avg {cov['avg_chars']} chars/rule\n"
    )
    print(f"{'Case':<16} | {'Expected':<10} | {'Vector Top-3 (cos)':<30} | {'Hybrid Top-3 (cos / bm25)':<36} | {'V / H'}")
    print("-" * 124)
    for vr, hr in zip(vec_res["rows"], hyb_res["rows"]):
        v_str = f"{','.join(vr['top3'][:3])} ({vr['cosine']:.2f})"
        h_str = f"{','.join(hr['top3'][:3])} ({hr['cosine']:.2f}/{hr['bm25']:.1f})"
        print(
            f"{vr['label']:<16} | {vr['expected']:<10} | {v_str:<30} | {h_str:<36} | {vr['outcome']} / {hr['outcome']}"
        )

    print("\n=== ACCURACY SUMMARY (SIDE BY SIDE) ===")
    print(f"{'Metric':<32} | {'Vector (FAISS)':<18} | {'Hybrid (FAISS+BM25 RRF)'}")
    print("-" * 78)
    print(
        f"{'Precision@1 (Top-1 Accuracy)':<32} | {vec_res['top1_hits']}/{vec_res['governed_total']} ({vec_res['precision_at_1']:5.1f}%)       | "
        f"{hyb_res['top1_hits']}/{hyb_res['governed_total']} ({hyb_res['precision_at_1']:5.1f}%)"
    )
    print(
        f"{'Precision@3 (Top-3 Accuracy)':<32} | {vec_res['top3_hits']}/{vec_res['governed_total']} ({vec_res['precision_at_3']:5.1f}%)       | "
        f"{hyb_res['top3_hits']}/{hyb_res['governed_total']} ({hyb_res['precision_at_3']:5.1f}%)"
    )
    print(
        f"{'MRR (Mean Reciprocal Rank)':<32} | {vec_res['mrr']:<18.4f} | {hyb_res['mrr']:.4f}"
    )
    print(
        f"{'Dual-Gate Honesty Lock':<32} | {vec_res['abstain_hits']}/{vec_res['abstain_total']} ({vec_res['honesty_lock_accuracy']:5.1f}%)       | "
        f"{hyb_res['abstain_hits']}/{hyb_res['abstain_total']} ({hyb_res['honesty_lock_accuracy']:5.1f}%)"
    )


if __name__ == "__main__":
    main()
