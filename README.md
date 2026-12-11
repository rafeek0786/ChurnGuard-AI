# ChurnGuard AI

**Customer Churn Prediction and Retention Intelligence**

A local, CPU-friendly machine-learning workspace for exploring churn signals, comparing four models and producing explainable, advisory retention actions. Built with Python, Scikit-learn, Streamlit and Plotly.

> **Rebuilt portfolio edition.** This is a new, validated rebuild—not a claim that lost original code/history was recovered unchanged. The included generator creates explicitly synthetic data. Its evaluation does not establish real-world customer performance.

![ChurnGuard AI running on explicitly synthetic demonstration data](docs/screenshots/overview-desktop.png)

## What works

- CSV upload with bounded size, rows, cardinality and binary-label validation.
- Exploratory analysis, missing-value and duplicate checks, identifier/known leakage exclusions.
- Logistic Regression, Decision Tree, Random Forest and SVM pipelines.
- **Split before fitting** imputation, one-hot encoding and scaling. Three-fold training-only CV selects the model; holdout accuracy, precision, recall, F1, ROC AUC and confusion matrices are measured afterward.
- Single-customer and batch inference with the fitted pipeline; unseen categories supported.
- Supported native feature importance or absolute standardized coefficients; unavailable SVM importance is identified honestly.
- Advisory, non-automatic retention recommendations.
- Working evaluation JSON, comparison/scored CSV and portable HTML-report downloads.
- Optional private local model saving. No uploaded Joblib/pickle execution, model API, automatic customer contact or paid service.

## Windows quick start

Use Python 3.11+ and a terminal in this project directory:

```powershell
py -3.11 scripts/install.py --dev
```

The installer creates a separate environment **outside the repository and OneDrive**. By default:

```powershell
& "$env:USERPROFILE\Documents\PortfolioRebuild-Private\envs\ChurnGuard-AI\Scripts\python.exe" -m streamlit run app.py --server.address 127.0.0.1
```

Open the loopback URL printed by Streamlit. Use **Synthetic demo → Train & compare → Train & evaluate four models**. Then try Customer risk and Reports. Stop with **Ctrl+C**; no background service is installed.

If your Documents path is redirected to cloud storage, set an unsynchronized location before installation:

```powershell
$env:PORTFOLIO_PRIVATE_ROOT = Join-Path $env:LOCALAPPDATA 'PortfolioRebuild-Private'
py -3.11 scripts/install.py --dev
```

Use the same variable on later runs. Private-directory permissions are checked before saving a model. Do not bypass an ACL failure or place private data into the source folder. The server binds to `127.0.0.1`; this is a local single-user application, not a public multi-tenant service.

## Tests and reproducible evaluation

With the isolated environment's Python:

```powershell
python -m pytest -q
python scripts/evaluate_demo.py --output docs/demo_evaluation.json --rows 1800
```

The latter creates actual measured synthetic-demo results, not preset scores. See [verification](docs/VERIFICATION.md) for executed checks and limitations. `requirements-lock.txt` records tested versions; the installer uses these constraints. For your own isolated environment: `python -m pip install -r requirements-dev.txt -c requirements-lock.txt`.

## Upload contract

CSV, maximum 15 MB / 20,000 rows / 40 columns. Choose a target containing both binary classes (`0/1`, `No/Yes`, or `Retained/Churn`). At least 80 unique rows and ten examples per class are required. Missing target labels are rejected; missing feature values are learned/imputed only inside training folds. Recognized identifiers and post-outcome fields are excluded. High-cardinality features and infinite values are rejected instead of silently producing a model.

The demo schema is `tenure_months`, `monthly_charge`, `support_tickets`, `contract`, `autopay`, `online_security`, `churn`. Other validated pre-outcome columns are supported. Numeric text with blank entries is converted without learning statistics. Custom CSV semantics still need domain review; a blacklist cannot identify every possible future-information leak.

## Honest interpretation

- Model scores are **not independently calibrated business probabilities**.
- Bands are UI heuristics: Low `<0.35`, Medium `0.35–<0.65`, High `≥0.65`.
- A model can be wrong; feature importance is not causation.
- Synthetic demos demonstrate implementation, not deployment readiness or fairness.
- No inference result authorizes unsolicited contact, discounts or account changes.
- Real longitudinal/customer data may require group/time-based validation, monitoring, consent and a reviewed decision policy.

## Project map

```text
app.py                     interactive local dashboard
churnguard/data.py         generator, validation, export safety
churnguard/modeling.py     pipelines, train-only selection, inference
churnguard/reporting.py    real evaluation/report exports
churnguard/storage.py      private local artifact guard
tests/                     functional and leakage regressions
scripts/                   installation and reproducible evaluation
docs/                      architecture, workflow, data card, interview prep
```

[Architecture](docs/ARCHITECTURE.md) · [Workflow](docs/WORKFLOW.md) · [Data card](docs/DATA_CARD.md) · [Interview preparation](docs/INTERVIEW_PREP.md) · [Dependency notices](THIRD_PARTY_NOTICES.md)

License: MIT for this source. Third-party dependencies retain their own licenses. No customer dataset or trained private artifact is distributed.

