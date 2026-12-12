<p align="center"><img src="docs/logo.svg" width="76" alt="ChurnGuard AI original logo" /></p>

# ChurnGuard AI

**Customer intelligence with evidence behind every score.**

![Original emerald branding; not an application screenshot](docs/banner.svg)

[![Functional checks](https://github.com/rafeek0786/ChurnGuard-AI/actions/workflows/tests.yml/badge.svg)](https://github.com/rafeek0786/ChurnGuard-AI/actions/workflows/tests.yml)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-local%20API-009688?logo=fastapi&logoColor=white)
[![MIT](https://img.shields.io/badge/License-MIT-064E3B)](LICENSE)

A custom **React + TypeScript** customer-intelligence workspace with a **FastAPI adapter and the existing leakage-safe Python ML pipelines**. Premium emerald, mint and off-white presentation, real source-labelled analysis, customer-record profiles and bounded local processing. No paid API or GPU.

> **Rebuilt portfolio edition.** A new rebuild and subsequent interface upgrade, not a claim that lost original history was recovered unchanged. Synthetic demonstrations are labelled; their results do not establish real customer performance, calibrated business probabilities or realized retention savings.

![Actual premium workspace on explicitly synthetic demonstration data](docs/screenshots/premium-overview-desktop.png)

## Quick Start — Windows

> **Machine-specific:** These steps use Mohammed Rafeek’s existing project folder and private Python environment. Other users should follow the general installation instructions below.

1. In VS Code, choose **File → Open Folder…** and open **Desktop → projects → ChurnGuard-AI**.
2. Choose **Terminal → New Terminal**. Use a **PowerShell** terminal.
3. Copy this single command, paste it into the terminal, and press **Enter**:

   ```powershell
   & "$env:USERPROFILE\Documents\PortfolioRebuild-Private\envs\ChurnGuard-AI\Scripts\python.exe" scripts/start.py
   ```

4. Open **http://127.0.0.1:8601** in your browser.
5. To stop the application, click the same terminal and press **Ctrl+C**.

## Explore the workspace

| Workspace | Working behavior |
|---|---|
| Executive overview | Actual outcome/data-quality summaries, risk distribution after inference, interactive source-feature risk matrix and descriptive tenure segments |
| Customer intelligence | Search, risk/segment filters, pagination and full record-evidence dialogs with generated row references |
| Model studio | Four preserved pipelines, training-only CV selection, actual holdout metrics/confusion matrices and supported native importance |
| Prediction desk | Schema-driven individual inference, compatible CSV batch scoring and refresh of current-record scores |
| Evidence & reports | Actual prediction/batch CSV, comparison CSV, evaluation JSON, standalone HTML and labelled synthetic sample download |

The custom interface includes responsive navigation, collapsible sidebar, keyboard focus/skip link, dialog controls, reduced-motion styling and loading/empty/error states. Untrained panels do not show preset scores.

### Preserved model behavior

- Logistic Regression, Decision Tree, Random Forest and SVM in `churnguard/modeling.py`.
- **Split before fitting** imputation/encoding/scaling. Three-fold training-only CV selects the model; untouched holdout accuracy, precision, recall, F1 and ROC AUC are measured afterward.
- The exact fitted pipeline for inference, including supported missing values/unseen categories.
- Existing bands: Low `<0.35`, Medium `0.35–<0.65`, High `≥0.65`. These remain uncalibrated model-score heuristics.
- Formula-safe CSV, escaped HTML, advisory retention guidance and the legacy Streamlit entry point.

No untrusted serialized model is loaded. No customer is contacted, discount applied or subscription changed automatically.

## Windows quick start

Requirements: **Python 3.11** and **Node.js 22.12+** with npm (Node 22 LTS recommended). In this project folder:

```powershell
py -3.11 scripts/install.py --dev
& "$env:USERPROFILE\Documents\PortfolioRebuild-Private\envs\ChurnGuard-AI\Scripts\python.exe" scripts/start.py
```

Open **http://127.0.0.1:8601**. Setup creates/reuses a separate Python environment outside the repository/OneDrive, installs API dependencies and builds `frontend`. The start command serves the production UI/API together on loopback with proxy headers disabled. **Ctrl+C** stops the owned server; no service or LAN listener is installed. Node is needed for setup/development/builds, not for serving an already built UI through Python.

If Documents is cloud-redirected, choose an unsynchronized location before installation and every later run:

```powershell
$env:PORTFOLIO_PRIVATE_ROOT = Join-Path $env:LOCALAPPDATA 'PortfolioRebuild-Private'
py -3.11 scripts/install.py --dev
& "$env:PORTFOLIO_PRIVATE_ROOT\envs\ChurnGuard-AI\Scripts\python.exe" scripts/start.py
```

Private-directory validation stays strict; do not bypass ACL failures or add unexpected principals. The premium API holds data, fitted models and scores in bounded RAM sessions. Restart clears them. Downloads are saved only when explicitly chosen; optional legacy model saving still requires protected private storage.

### Existing isolated environments and development

Use that environment's Python, or your own separate environment:

```powershell
python -m pip install -r requirements-dev.txt -c requirements-lock.txt
cd frontend
npm ci
npm run build
cd ..
python scripts/start.py
```

For frontend development, keep API port8601 running and use `npm run dev` inside `frontend` (loopback5171). Its proxy preserves same-origin Host/Origin; it does not enable CORS or trust forwarded headers.

Legacy Streamlit remains separately runnable:

```powershell
& "$env:USERPROFILE\Documents\PortfolioRebuild-Private\envs\ChurnGuard-AI\Scripts\python.exe" -m streamlit run app.py --server.address 127.0.0.1 --server.port 8501
```

## Demonstrate real functionality

1. Read the explicit synthetic/private-upload source label. Model-dependent panels are unavailable until actual analysis.
2. Run model analysis. One background worker fits/evaluates four candidates and actually scores current records.
3. Inspect training-CV selection, holdout metrics, confusion matrices and supported importance. The highest test score does not select the model.
4. Search/filter/page customer records and open a profile. `CG-…` identifiers are generated row pointers, not invented identities.
5. Score an individual or compatible CSV. Review model bands and advisory recommendations.
6. Export source/model/time-labelled evidence. Replacing data invalidates previous results; stale running jobs cannot overwrite the new dataset.

## Data and laptop limits

- UTF-8 CSV **≤15 MB / 20,000 rows / 40 columns**; choose a binary target with both classes (`0/1`, `No/Yes`, `Retained/Churn`).
- At least80 unique rows and ten examples per class. Missing labels are rejected; known identifiers/post-outcome fields are excluded from fitting.
- Numeric-text/blank preparation stays stateless; learned preprocessing fits only inside training folds.
- Premium API training **≤6,000 unique rows / 2 million estimated dense encoded cells**; batch inference is cell-bounded too. Larger input gets a correction message, never silent sampling. Existing core/legacy20,000-row behavior is unchanged.
- One global training worker, one CSV operation at a time, dataset/batch bound32MB, at most four local sessions with30-minute idle expiry.
- Matrix preview≤500 records; record pages≤100. Full bounded scores remain available through export.

Tenure segments are descriptive rules, not learned clusters: New≤12months, Established≤36, Long-tenure>36; unsupported/missing tenure is Unsegmented. Currency is not inferred. Importance is model association, not proven causation. Real longitudinal data may require group/time-based validation, consent, fairness review and domain policy; a blacklist cannot detect every semantic leak.

## Local security and privacy

The API requires loopback peer/Host and same Origin, rejects untrusted forwarded headers, and separates unpredictable HttpOnly/SameSite cookies from mutation CSRF tokens. API responses are not cached. Private uploads are authorized before parsing and stay in memory rather than spilling into OS temp. Static serving stays inside the built frontend.

This is **not account authentication, public multi-tenancy, HTTPS/LAN deployment or protection against a compromised OS account**. Keep real datasets, exported records, model artifacts, environments and private screenshots outside source control/cloud folders. See [API boundary and limits](docs/API.md).

## Tests and actual evidence

```powershell
python -m pytest -q
python -m pip check
python scripts/evaluate_demo.py --output docs/demo_evaluation.json --rows 1800
cd frontend
npm run test
npm run typecheck
npm run build
```

Use the isolated environment's Python. Lock files record resolved Python/frontend versions. The evaluation command computes synthetic results, not preset accuracy. Executed results/remaining checks are recorded only after execution in [verification](docs/VERIFICATION.md); the real CI badge is not a manually claimed pass count.

| Earlier Streamlit interface | Premium custom interface |
|---|---|
| [Actual earlier desktop](docs/screenshots/overview-desktop.png) | [Actual premium desktop, matching viewport](docs/screenshots/premium-overview-desktop-viewport.png) |
| [Actual earlier narrow view](docs/screenshots/overview-mobile.png) | [Actual premium narrow view](docs/screenshots/premium-overview-mobile.png) |
| [Actual earlier model view](docs/screenshots/evaluation-desktop.png) | [Actual premium model studio](docs/screenshots/premium-models-desktop.png) |

[Premium customer profile](docs/screenshots/premium-customer-profile.png) · [Untrained premium state](docs/screenshots/premium-before-analysis-desktop.png) · [Premium narrow-screen view](docs/screenshots/premium-overview-mobile.png)

Branding SVGs are original design assets, not screenshots or measured results. Public app captures use labelled synthetic data only. Browser response checks and native Save As are separate verification claims.

## Project map

```text
frontend/                  React/TypeScript/Vite UI, SVG analytics and tests
churnguard/api.py           local boundary, session and background-job adapter
churnguard/data.py          preserved validation and synthetic generator
churnguard/modeling.py      preserved training/CV/holdout/inference pipeline
churnguard/reporting.py     preserved actual report generation
churnguard/storage.py       preserved private storage guard
app.py                     retained legacy Streamlit interface
scripts/start.py           production-build loopback startup
scripts/install.py         private environment and frontend build setup
tests/                     ML, legacy UI and API regressions
docs/                      actual evidence, architecture, workflow and data card
```

[Architecture](docs/ARCHITECTURE.md) · [Workflow](docs/WORKFLOW.md) · [API](docs/API.md) · [Data card](docs/DATA_CARD.md) · [Interview preparation](docs/INTERVIEW_PREP.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

**License:** MIT for original source/branding; dependencies retain their licenses. No private customer dataset, original sensitive history or trained private model is distributed.
