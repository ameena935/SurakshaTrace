// Centralized API client for SurakshaTrace. All backend calls live here.

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/+$/, "");

async function parseErrorResponse(response) {
  try {
    const data = await response.json();
    return data.error || data.detail || `Request failed (${response.status})`;
  } catch {
    return `Request failed with status ${response.status}`;
  }
}

function buildRequestInit({ text, file, forceRerun = false }) {
  if (file) {
    const formData = new FormData();
    formData.append("file", file);
    if (forceRerun) {
      formData.append("force_rerun", "true");
    }
    return {
      method: "POST",
      body: formData,
    };
  }
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, force_rerun: Boolean(forceRerun) }),
  };
}

export async function getHealth() {
  const res = await fetch(`${API_BASE_URL}/health`);
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function getIncidents() {
  const res = await fetch(`${API_BASE_URL}/incidents`);
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function getCachedAudit() {
  const res = await fetch(`${API_BASE_URL}/cached`);
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function auditIncident(input) {
  const res = await fetch(`${API_BASE_URL}/audit`, buildRequestInit(input));
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function askRulebook(question) {
  const res = await fetch(`${API_BASE_URL}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export function getRulebookPdfUrl(page, rulebookId) {
  const pageNum = Number(page) > 0 ? Number(page) : 1;
  const query = rulebookId ? `?rulebook_id=${encodeURIComponent(rulebookId)}` : "";
  return `${API_BASE_URL}/rulebook.pdf${query}#page=${pageNum}`;
}

export async function getRuleContext(ruleId, page, rulebookId) {
  const params = new URLSearchParams({ rule_id: ruleId });
  if (page !== null && page !== undefined) {
    params.set("page", String(page));
  }
  if (rulebookId) {
    params.set("rulebook_id", rulebookId);
  }
  const res = await fetch(`${API_BASE_URL}/rule-context?${params.toString()}`);
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function getRulebooks() {
  const res = await fetch(`${API_BASE_URL}/api/rulebooks`);
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function toggleRulebook(rulebookId, enabled = null) {
  const payload = enabled === null ? {} : { enabled: Boolean(enabled) };
  const res = await fetch(`${API_BASE_URL}/api/rulebooks/${encodeURIComponent(rulebookId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function deleteRulebook(rulebookId) {
  const res = await fetch(`${API_BASE_URL}/api/rulebooks/${encodeURIComponent(rulebookId)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function uploadRulebook(file, rulebookName) {
  const formData = new FormData();
  formData.append("file", file);
  if (rulebookName && rulebookName.trim()) {
    formData.append("rulebook_name", rulebookName.trim());
  }
  const res = await fetch(`${API_BASE_URL}/api/rulebooks/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function getPastAudits() {
  const res = await fetch(`${API_BASE_URL}/api/audits`);
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function getPastAuditById(auditId) {
  const res = await fetch(`${API_BASE_URL}/api/audits/${encodeURIComponent(auditId)}`);
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function deletePastAudit(auditId) {
  const res = await fetch(`${API_BASE_URL}/api/audits/${encodeURIComponent(auditId)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function getRetrievalDiagnostics() {
  const res = await fetch(`${API_BASE_URL}/api/diagnostics/retrieval`);
  if (!res.ok) throw new Error(await parseErrorResponse(res));
  return res.json();
}

export async function streamAuditIncident(input, onProgress, onTimeline) {
  const res = await fetch(`${API_BASE_URL}/audit/stream`, buildRequestInit(input));
  if (!res.ok) {
    throw new Error(await parseErrorResponse(res));
  }
  if (!res.body) {
    throw new Error("Streaming not supported by browser response.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let finalResult = null;

  const processFrame = (rawFrame) => {
    const lines = rawFrame.split(/\r?\n/);
    let eventName = "message";
    const dataLines = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const payload = JSON.parse(dataLines.join("\n"));

    if (eventName === "progress" && payload.stage) {
      onProgress?.(payload.stage);
    } else if (eventName === "timeline" && Array.isArray(payload.steps)) {
      onTimeline?.(payload.steps);
    } else if (eventName === "result") {
      onProgress?.("done");
      finalResult = payload.data;
    } else if (eventName === "error") {
      throw new Error(payload.error || "Streaming audit failed.");
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";
    for (const frame of frames) {
      if (frame.trim()) processFrame(frame);
    }
  }

  if (buffer.trim()) {
    processFrame(buffer);
  }

  if (!finalResult) {
    throw new Error("Audit stream ended without a final result.");
  }
  return finalResult;
}
