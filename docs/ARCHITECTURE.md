# Architecture

The premium React/TypeScript UI is served with its same-origin FastAPI adapter. Existing validation, training, prediction and reporting functions are reused; no preset score or replacement selection policy is introduced. Legacy Streamlit remains separately runnable.

```mermaid
flowchart LR
  React[React / TypeScript executive workspace] --> Boundary[Loopback peer / Host / Origin]
  Boundary --> Session[Owned HttpOnly session + CSRF]
  Session --> Validate[Bounded in-memory CSV validation]
  Demo[Explicit synthetic generator] --> Validate
  Validate --> Data[RAM dataset + prepared features]
  Data --> Worker[Single background training worker]
  Worker --> Split[Existing stratified train / holdout split]
  Split --> CV[Independent preprocessors + training-only CV]
  CV --> Select[Select highest training CV F1]
  Select --> Eval[Untouched holdout metrics]
  Select --> Score[Actual fitted-pipeline inference]
  Eval --> State[Current model / records / analytics]
  Score --> State
  State --> React
  State --> Exports[Source-labelled CSV / JSON / HTML]
  Legacy[Retained Streamlit adapter] --> Validate
```

## Responsibilities

| Module | Role |
|---|---|
| `frontend/src` | Emerald workspace, interactive SVG analytics, paginated profiles, dynamic prediction forms, reports and UI states |
| `churnguard/api.py` | Local HTTP/session boundary, RAM-only multipart parsing, background jobs, stale-result rejection and exports |
| `churnguard/data.py` | Existing bounds/label validation, identifier/leakage exclusion and stateless type preparation |
| `churnguard/modeling.py` | Preserved split-before-fit pipelines, four candidates, train-only CV selection, holdout metrics and inference |
| `churnguard/reporting.py` | Preserved report generation without training/test row-index disclosure |
| `churnguard/storage.py` | Preserved strict private artifact guard for setup/legacy saving |
| `scripts/start.py` | Built frontend/API on127.0.0.1; proxy headers disabled, no service |
| `app.py` | Retained legacy Streamlit UI and regression coverage |

## Lifetime and resource bounds

Datasets, prepared features, fitted bundles and bounded batch results stay in browser-owned RAM sessions. At most four sessions,30-minute idle expiry. No CSV/model/prediction is persisted automatically. Restart loses ephemeral state; downloads are explicit chosen outputs.

Session/CSRF checks precede multipart parsing. A per-request parser's spool threshold is above the hard streaming body limit, preventing OS-temp spill. One CSV operation at a time is accepted. Dataset/batch memory≤32MB; uploads≤15MB/20,000rows/40columns. The premium API trains≤6,000unique rows and2million estimated encoded cells; batch inference is cell-bounded too. Inputs are rejected, never silently sampled. Existing core/legacy bounds are unchanged.

One native training job runs off the HTTP event loop. It snapshots both original frame and prepared features, preserving numeric-text/missing-value semantics and actual profile fields. Dataset replacement invalidates older completion/inference commits. Native fits may finish after invalidation; the service does not pretend to forcibly cancel them. Graceful shutdown waits for the owned worker. CSV parsing/batch inference also run off the event loop.

Record queries page bounded results; the500record matrix is explicitly a preview. Segments are descriptive tenure rules when supported, not learned clusters. Generated IDs are row pointers, not verified identities. Columnwise searching and narrow matrix projection avoid unnecessary full duplicate string/profile loading.

## Local browser boundary

Startup binds only127.0.0.1. The API additionally validates loopback peer/Host, exact Origin, cross-site Fetch Metadata and mutation CSRF, rejecting duplicate Host and untrusted forwarded headers. Cookies are unpredictable, HttpOnly and SameSite=Strict. Non-Secure cookies are intentional on loopback HTTP; this is not an HTTPS/LAN design. No wildcard CORS or account system is provided.

API no-store, restricted built-static serving, CSP, nosniff and frame denial reduce unintended caching/embedding/execution. These controls protect a local browser workflow, not against administrator/malware or another fully privileged process in the same OS account.

## Preserved model integrity and privacy

Each fold fits its own imputation/encoding/scaling. Holdout outcomes never choose the model. Scores/bands retain existing semantics; no untrusted serialized upload or external inference API is used. Retention guidance authorizes no action. Native importance is association, not cause; synthetic results do not establish business performance, fairness or calibration.

Public source/branding contain no private data. Environments, actual customer exports and saved artifacts stay outside source/cloud folders. The legacy model bundle can include a source-derived one-row reference and is intentionally not published. Existing formula-safe CSV/escaped HTML remain active.
