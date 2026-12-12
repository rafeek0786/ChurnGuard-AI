# Premium interface verification

Executed against the saved React/FastAPI upgrade on Windows with Python 3.11.9, Node 24.22.0 and npm 11.19.1. CI targets Node 22 LTS. Synthetic fixtures only; no private customer dataset was used.

## Final executed checks

- Complete Python suite: **41 passed in 22.88 seconds**, including the preserved 15 core/legacy tests and 26 API regressions. Thirteen upstream warnings: twelve existing SVC probability deprecations and one Starlette/httpx test-client deprecation. Warnings were not hidden.
- Frontend: **5 Vitest tests passed in 5.59 seconds**. Source labels, neutral unavailable scores, actual-record dialogs, focus restoration, error handling and bounded search requests are covered with explicitly controlled API fixtures.
- TypeScript: passed through `tsc -b`, including the production build.
- Production build: passed in **4.21 seconds**, 1,703 transformed modules; JS 271.87 kB (84.37 kB gzip), CSS 42.24 kB (9.70 kB gzip). Timings are measured on this host, not portable promises.
- `python -m pip check`: no broken requirements. npm installation audited 166 packages and reported zero vulnerabilities; this is a point-in-time package audit, not a security certification.
- Original `data.py`, `modeling.py`, `reporting.py`, `storage.py` and legacy `app.py`: unchanged against the previous release, verified with Git diff.

## Real integrated browser workflow

`python scripts/check_premium.py` passed using the production build, an owned loopback API process and headless Chromium/Playwright. It actually trained all four existing pipelines and scored all **1,800** generated records; no backend/model responses were mocked in this audit.

Verified: labelled untrained state; four-model fitting/scoring; customer profile; pagination; singular search result; risk filter; model studio; individual inference; actual 1,800-row batch inference; JSON download event/filename and authenticated response contents; HTML/comparison/prediction/batch response bytes; 390×844 reflow; 720×450 reflow (equivalent CSS width for 200% on a 1440px desktop); modal keyboard focus containment; invalid CSV rejection preserving the active model; valid CSV import clearing old results and showing the private-upload label; and absence of browser page errors. Native browser zoom/OS display scaling were not exercised directly.

Measured computed text contrast against actual backgrounds: page description and eyebrow **4.96:1**, KPI secondary copy **4.85:1**, panel description **4.71:1**, footer **4.96:1**. These sampled styles pass AA normal-text contrast; this is not a comprehensive accessibility certification.

Six genuine premium captures are retained in `docs/screenshots/`: untrained desktop, trained desktop full page, trained desktop matching viewport, customer profile, model studio and mobile. Earlier Streamlit screenshots remain for honest before/after comparison. All public captures use generated, explicitly labelled synthetic data.

**Download limitation:** the audit verifies the actual UI download event and authenticated API bytes. It does not claim native Save As or a physical file-save dialog passed; automation previously encountered restricted temporary-file saving on this host.

Initial browser attempts failed because the new runner expected a navigation title as the page heading, a text-only row locator, plural wording for one record, an incorrect export filename and an incorrect CSV score-column name. Actual DOM/API diagnostics identified those selector/contract mistakes; assertions were aligned with the saved UI and existing ML export schema. A later measured footer contrast failure was corrected in the stylesheet, then the complete workflow passed. No model threshold or validation rule was weakened.

## Security, bounds and provenance

API regressions cover loopback peers, Host/Origin/forwarded headers, CSRF/session isolation, request and dataset bounds, memory-only multipart processing before scoring, early authorization, stale-job rejection, static-file traversal and actual exports. Large multipart data stays in RAM under bounded limits; no framework-global spool patch is used. Batch input provenance is `uploaded_private`, independent of `training_source`; a synthetic-trained model cannot relabel uploaded rows synthetic. A focused regression verifies both labels.

New API training is deliberately limited to 6,000 unique rows and two million estimated dense cells, with one fitting worker. The existing core/legacy limits are preserved. Sessions are RAM-only and expire; restart loses this workspace's uploaded data and fitted state. See [API contract](API.md).

Windows tooling initially hit native realpath and temporary-cache rename failures. Vite uses its supported preserveSymlinks option, and the executed automation used a process-local writable temporary directory. No ACLs or private-storage checks were relaxed. The existing environment was reused; a clean-machine installer run is not claimed.

Hosted CI/publication must be independently verified after the queued commit is pushed. Local test success alone is not a publication claim. No real-customer validity, fairness, calibration or measured retention savings is established.

---

## Preserved earlier-release evidence

# Executed verification

11 December 2026. Rebuilt edition; all evaluations were computed, not copied from the lost project.

## Python application checks

Windows, Python 3.11.9, separate local virtual environment. Exact dependencies are in `requirements-lock.txt`.

- `python -m pytest -q`: **15 passed in 19.58 seconds** on the latest full application run.
- Covers actual four-model training, disjoint holdout indices, training-only imputer statistics and model selection, unseen categories, missing numeric inputs, invalid labels/data, bounded CSV inputs, formula-safe CSV, escaped HTML and input immutability.
- Two Streamlit AppTest regressions exercise actual training, single/batch scoring, report controls, empty upload state and invalid target selection.
- `python -m pip check`: passed, no broken requirements.
- `python -m compileall -q app.py churnguard scripts tests`: passed before the final small UI update; the full application tests passed afterward.
- Eight upstream `SVC(probability=True)` deprecation warnings occurred with Scikit-learn 1.9.1. Its supported API still works; warnings were not hidden. The tested version is constrained. A future dependency upgrade must migrate/calibrate the SVM and re-evaluate rather than reuse these results.

## Actual synthetic evaluation

Executed `python scripts/evaluate_demo.py --output docs/demo_evaluation.json --rows 1800`, seed 42. Measured wall time **2.310 seconds** for that run, not a hardware-independent promise. Six signals; 1,440 training and 360 untouched test rows.

| Model | Training CV F1 | Test accuracy | Test precision | Test recall | Test F1 |
|---|---:|---:|---:|---:|---:|
| Logistic Regression (selected by CV) | 0.6768 | 0.7000 | 0.5250 | 0.7241 | 0.6087 |
| Decision Tree | 0.6005 | 0.6806 | 0.5038 | 0.5776 | 0.5382 |
| Random Forest | 0.6259 | 0.7028 | 0.5287 | 0.7155 | 0.6081 |
| SVM | 0.6471 | 0.6833 | 0.5057 | 0.7586 | 0.6069 |

Highest holdout accuracy does **not** select the active pipeline. Synthetic scores do not establish real customer performance or calibration. Full metrics, versions, timestamps, confusion matrices and provenance: [demo_evaluation.json](demo_evaluation.json).

## Browser evidence

Executed the actual loopback-only app with Chromium/Playwright, desktop 1440px wide and narrow 390×844px. **Nine check groups passed:** demo provenance, four-model fitting, confusion matrix, single inference, batch inference, five download events and actual HTTP response contents, narrow-page horizontal overflow, CSV upload/target-based model invalidation and absence of page errors.

Actual screenshots, synthetic data only:

- [Overview](screenshots/overview-desktop.png)
- [Measured evaluation](screenshots/evaluation-desktop.png)
- [Customer scoring](screenshots/customer-risk-desktop.png)
- [Narrow screen](screenshots/overview-mobile.png)

**File-save limitation:** native automation downloads were canceled while saving browser temporary files on this host. The test explicitly checks real download events and their actual HTTP response bytes; it does not claim native file saving passed. CSV/JSON/HTML contents passed independently. Ordinary browser Save As remains a manual check.

Initial test-server connections across separate automation command sessions timed out. The owned server/browser runner resolved that connection boundary without weakening assertions. It stops only its own process.

Optional browser checks (Node.js required):

```powershell
npm install
npx playwright install chromium
python scripts/check_browser.py
```

## Limits

- No real customer dataset, fairness validation or longitudinal production benchmark.
- Identifier/leakage exclusions cannot identify every semantic leak; review uploaded columns.
- The private-storage guard rejects unexpected Windows ACL principals. It was not relaxed for an automation permission rule. Clean-machine installation is not claimed.
- Local single-user app; no public authenticated server or LAN listener.
- GitHub Actions workflow included; hosted execution is unverified until a remote run actually finishes.
- Publication is recorded in the parent progress document. A local commit alone is not proof of a push.
