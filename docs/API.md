# Local browser API

The premium React interface adapts the existing `data.py`, `modeling.py` and `reporting.py`; their preprocessing, trained estimators, CV selection, scoring thresholds and reporting functions remain unchanged. The original Streamlit entry point remains available separately.

## Boundary and lifetime

- Bind Uvicorn to **127.0.0.1 only**, with proxy headers disabled. No wildcard CORS, LAN listener, credentials file or external model API.
- Requests require both a loopback peer and loopback Host (`127.0.0.1`, `localhost` or `[::1]`). Unexpected Host/Origin, duplicate Host, cross-site Fetch Metadata and forwarded/proxy headers are rejected before data access.
- Initial `GET /api/state` creates an unpredictable HttpOnly, SameSite=Strict browser cookie at `/api` and returns a separate `csrf_token`. Send `X-CSRF-Token` on every mutation. The cookie is intentionally not Secure on loopback HTTP; this is not an HTTPS deployment configuration.
- At most four memory-only workspaces; inactive workspaces expire after30minutes. A device ID or URL does not confer session access. No raw uploaded data/model file is persisted by this adapter.
- This is a local single-user workstation boundary, **not account authentication or a public multi-user service**. It cannot protect against malware or another fully privileged process in the same OS account.
- API responses are `Cache-Control: no-store`; static app HTML revalidates. A same-origin CSP, nosniff and frame denial reduce unintended embedding/content execution.

## Resource limits

Upload ≤15MB, ≤20,000rows and ≤40columns, plus existing data validation. Each dataset/batch is bounded32MB in memory. Authentication/CSRF precede multipart parsing. One CSV operation at a time is accepted. A per-request multipart parser keeps the file in RAM with its spool threshold above the hard streaming-body limit; private uploads cannot silently spill into the operating-system temp directory. Exactly one file and optional bounded target field are accepted. CSV parsing/batch prediction run outside the HTTP event loop. The custom API trains ≤6,000unique rows and at most2million estimated dense encoded cells; batch inference has the same cell bound. Larger inputs are rejected with a correction message—never silently sampled/truncated. The existing Python/Streamlit model function's20,000row contract is not changed.

Exactly one global training worker runs off the HTTP event loop. Replacing a dataset while a native fit runs invalidates its eventual result; it does not pretend the native computation was forcibly canceled. A graceful process shutdown waits for that owned worker. All other session state is short-lived RAM and disappears on server restart.

## Routes

| Method | Route | Behavior |
|---|---|---|
| GET | `/api/health` | Non-sensitive readiness/boundary description |
| GET | `/api/state` | Bootstrap/read own dataset, actual model results, schema/analytics, CSRF |
| POST | `/api/dataset` | JSON `{ "mode":"demo", "target":"churn" }`; replace with explicit synthetic demo |
| POST | `/api/upload` | Multipart `file`, optional `target` (default`churn`); validate before replacing |
| GET | `/api/customers` | Own searchable/filterable bounded page |
| POST | `/api/train` | Start actual asynchronous four-model analysis, then actual current-record scoring |
| GET | `/api/job` | Own job status: idle/running/completed/failed/discarded |
| POST | `/api/score` | Re-score own current dataset with its actual fitted pipeline |
| POST | `/api/predict` | JSON `{ "values": { ...exact current feature names... } }` |
| POST | `/api/batch` | Multipart `file`; actual inference, preview≤100 and complete bounded CSV |
| GET | `/api/export/{kind}` | Own exports described below |
| DELETE | `/api/session` | Clear this browser's owned memory state; invalidate any executing old job |

Customer query: `search` (≤120characters), `risk` (empty/Low/Medium/High), `segment` (supported values), `page`≥1 and `page_size`1–100. Response is `{items,total,page,pages,page_size}`. No score exists before actual fit/inference: `risk_score`, `risk_band` and `recommendation` are null; high-risk count is unavailable, not zero.

Each customer item has `record_id`, `fields`, `outcome`, `risk_score`, `risk_band`, `recommendation`, `segment`. IDs like`CG-00001` are generated row references, not invented identity/name/contact information. Uploaded fields are private session data. Identifiers remain excluded from fitting by the existing preparer, while actual source fields may be viewed/exported locally.

`/api/state` includes:

- `dataset`: id/source/name/rows/features/missing_values/duplicates_removed/excluded_columns/columns/target.
- `summary`: customer_count/churn_rate/scored_count/high_risk_count.
- `model`: null, or existing public evaluation plus selected native feature importance; private training/test index arrays are excluded.
- `feature_schema`: name/type/default plus category options or observed numeric min/max. Numeric extrema describe observations, not a mandated validity range.
- `analytics`: outcomes, descriptive segments, native risk-band distribution, numeric features, risk axes and a labelled≤500record matrix preview.
- `filters`, `limits`, and explicit model/data limitations.

Segments are **descriptive tenure rules**, never represented as learned clusters: ≤12months New, ≤36 Established, >36 Long-tenure. Missing/unsupported tenure is Unsegmented. Matrix axes use available numeric source fields; absent axes/scores remain unavailable. The matrix is labelled a preview and never substitutes for full-table pagination/export.

Job responses include `status`, dataset_id and started_at; terminal jobs include finished_at and, where relevant, detail/error_type. Successful fits use the exact existing `train(frame,target)` and actual `predict(bundle, prepared_features)`; stateless numeric-text/blank preparation is preserved and original fields are joined back to real scores. Dataset replacement cannot commit stale bundles or predictions.

Batch response: `{items,total,preview_limit:100,source:"uploaded_private",input_source:"uploaded_private",training_source,download_url:"/api/export/batch.csv"}`. Items retain original fields plus actual model_churn_score/risk_band/recommendation. Input provenance stays uploaded/private even if the active model was trained on the synthetic demo; model-training provenance is separate. Uploaded rows are not asserted to be verified real customer observations, used as the training dataset or used for evaluation.

## Downloads

Kinds: `sample.csv`, `predictions.csv`, `batch.csv`, `evaluation.json`, `comparison.csv`, `report.html`. Model-dependent exports refuse with409 when no current fitted model/results exist. CSV uses existing formula-neutralization. Prediction/batch CSV includes dataset_source, input_source, training_source, dataset_id, selected model and trained_at_utc. For batch exports, dataset_source/input_source identify the uploaded private CSV; training_source identifies the model-training dataset. A synthetic-trained model never relabels uploaded private rows as synthetic. Evaluation/report outputs preserve the existing synthetic/uncalibrated/association limitations. No missing outcomes, customer identities, predictions or business value are fabricated.

The built `frontend/dist` is served only if present. Static paths cannot escape it; unknown application paths receive the SPA entry, while unknown API paths return404. No source/private directory is exposed.

## Executed checks

Initial API suite: **21 passed in17.21seconds**, using one actual600row synthetic four-model fit, including numeric-text/blank input, session isolation, CSRF/Origin/Host/proxy/size boundaries, real scoring, pagination/filtering, actual export consistency and invalidation. Four existing SVC probability deprecation warnings and one upstream Starlette/httpx test-client warning were retained. A further controlled stale-success/static regression passed **3 tests in5.51seconds**. Additional memory-upload/early-authorization regressions were then added; final complete results belong in project verification after execution. No private database, model artifact, actual customer records or hardware was used.

Final complete release verification: **41 Python tests passed**, including 26 API tests and the batch/input-training provenance regression. The real production-build browser workflow also passed. See [verification](VERIFICATION.md) for executed timings, warnings and limitations.
