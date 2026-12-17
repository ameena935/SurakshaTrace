"""Pydantic schemas for SurakshaTrace timeline extraction, hybrid RAG retrieval, and DSO inquiry verdicts."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

VerdictStatus = Literal[
    "Compliant",
    "Procedural Warning",
    "Critical Violation",
    "No Governing SOP",
]


class IncidentMetadata(BaseModel):
    division: str = Field("Unknown Division", description="Railway zone/division and section from the log.")
    train_no: str = Field("Unknown", description="Train number/name or locomotive identifier.")
    station: str = Field("Unknown", description="Station or yard name/code where the incident occurred.")
    territory_type: str = Field(
        "Absolute Block",
        description="Signalling/block territory such as 'Absolute Block', 'Automatic Block', or 'Unspecified'.",
    )
    inquiry_classification: str = Field(
        "Signal Safety Inquiry",
        description="Classification such as 'SPAD Inquiry', 'Defective Signal Inquiry', 'Shunting Violation', or 'Non-Safety / Service Report'.",
    )


class TimelineStep(BaseModel):
    step_number: int = Field(..., description="1-based chronological step index.")
    timestamp: str = Field(..., description="Time from report, or 'Unknown' if not specified.")
    actor: str = Field(..., description="Railway role/person performing the action, or 'Unknown'.")
    action: str = Field(..., description="Discrete operational action extracted from the report.")


class TimelineResponse(BaseModel):
    incident_metadata: IncidentMetadata = Field(default_factory=IncidentMetadata)
    steps: list[TimelineStep]


class AuditVerdict(BaseModel):
    status: VerdictStatus
    rulebook_name: str = Field("", description="Source rulebook name from supplied headers, or empty if No Governing SOP.")
    rule_cited: str = Field(..., description="Rule ID from supplied headers, or empty if No Governing SOP.")
    page_number: Optional[int] = Field(None, description="Page number from supplied headers, or null if No Governing SOP.")
    evidence_quote: str = Field(..., description="Verbatim quote copied from the supplied rule text.")
    explanation: str = Field(..., description="Exactly 2 sentences explaining the audit verdict.")
    recommended_action: str = Field("", description="Concise 1-sentence corrective or preventive action.")
    accountable_official: str = Field(
        "",
        description="Responsible railway role/official and duty breached (or upheld), or empty for No Governing SOP.",
    )
    required_authority_form: str = Field(
        "",
        description="Prescribed railway authority form or mandatory safety action, grounded in supplied rules or empty.",
    )
    no_sop_reason: str = Field(
        "",
        description="When status is 'No Governing SOP', concise tag such as 'Out of Ch. III Scope', 'Non-Operational Event', or 'Low Confidence'.",
    )
    cascades_from_step: Optional[int] = Field(
        None,
        description="Prior step_number whose lapse directly caused or invalidated this step, or null.",
    )
    cascade_reason: str = Field(
        "",
        description="Short 1-sentence explanation when cascades_from_step is set.",
    )
    compliant_procedure: list[str] = Field(
        default_factory=list,
        description="3-4 step compliant railway procedure prescribed by the cited rule for violations/warnings.",
    )


class BatchVerdictItem(AuditVerdict):
    step_number: int = Field(..., description="Matching step_number from the supplied operational step.")


class BatchAuditResponse(BaseModel):
    verdicts: list[BatchVerdictItem]
    preventive_recommendations: list[str] = Field(
        default_factory=list,
        description="2 to 3 actionable divisional safety directives based on the violations found.",
    )


class RetrievedChunk(BaseModel):
    rule_id: str
    page: int
    text: str
    score: float
    rulebook_id: str = "gsr_ch3"
    rulebook_name: str = "G&SR Ch. III – Signals"


class StepAuditResult(BaseModel):
    step: TimelineStep
    verdict: AuditVerdict
    retrieval_score: float
    retrieved_chunks: list[RetrievedChunk]
    quote_unverified: bool = False


class AuditSummary(BaseModel):
    total: int
    critical: int
    warnings: int
    compliant: int
    no_sop: int


class AuditTimings(BaseModel):
    timeline_llm_ms: float = 0.0
    embedding_ms: float = 0.0
    retrieval_ms: float = 0.0
    critic_llm_ms: float = 0.0
    total_ms: float = 0.0
    cached: bool = False


class AuditResponse(BaseModel):
    incident_metadata: IncidentMetadata = Field(default_factory=IncidentMetadata)
    summary: AuditSummary
    steps: list[StepAuditResult]
    preventive_recommendations: list[str] = Field(default_factory=list)
    timings: Optional[AuditTimings] = None


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, description="Question about the loaded G&SR rulebook.")


class AskCitation(BaseModel):
    rulebook_name: str = ""
    rule_id: str
    page: int
    quote: str


class AskLLMResponse(BaseModel):
    answer: str
    citations: list[AskCitation]


class AskResponse(BaseModel):
    answer: str
    citations: list[AskCitation]
    abstained: bool = False
    retrieval_score: float = 0.0


class RulebookSelectRequest(BaseModel):
    rulebook_id: str = Field(..., min_length=1)
