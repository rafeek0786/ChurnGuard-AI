# Premium demonstration workflow

## Start locally

Use Python3.11 and Node.js22.12+ with npm. In the project folder:

```powershell
py -3.11 scripts/install.py --dev
& "$env:USERPROFILE\Documents\PortfolioRebuild-Private\envs\ChurnGuard-AI\Scripts\python.exe" scripts/start.py
```

Open http://127.0.0.1:8601. If using an unsynchronized `PORTFOLIO_PRIVATE_ROOT`, use its environment consistently. Setup builds the frontend; start serves the built UI/API without enabling LAN or a background service. Stop with Ctrl+C.

## Evidence-first walkthrough

1. **Read provenance.** Default data is explicitly synthetic. Risk/model panels stay unavailable before actual computation.
2. **Inspect executive evidence.** Outcome/data-quality counts and supported tenure segments derive from current validated records. Currency is not inferred; segments are descriptive rules.
3. **Run analysis.** One background worker fits four preserved pipelines. Navigation/status remain separate from native computation.
4. **Explain selection.** Model studio presents training-only CV choice, followed by holdout accuracy/precision/recall/F1/ROC AUC and confusion matrices. Highest test score does not select the pipeline.
5. **Review records.** Search, filter and page Customer intelligence; open a profile. CG references are generated row pointers; source values/outcomes are evidence, not invented identities.
6. **Use the matrix carefully.** Read available source-feature axes and its≤500record preview label; use full-table pagination/export for all bounded records. Missing axes/scores are not fabricated.
7. **Assess an individual.** Prediction desk derives controls from model features. Missing values use fitted preprocessing; observed min/max are not hard prediction limits.
8. **Score a batch.** Upload compatible features and inspect actual inferred records. Size/cell rejection requires narrowing input, not silent truncation.
9. **Export evidence.** Prediction/batch CSV, comparison CSV, JSON or HTML keep source/model/time and limitations. No customer/contact/subscription action is authorized.
10. **Replace deliberately.** A consented CSV/target or restored demo must validate before replacing the session. Previous results are invalidated; older running jobs cannot commit into new data.

## Limits and responsible use

Premium upload≤15MB/20,000rows/40columns; training≤6,000unique rows/2million estimated encoded cells. One training job and one CSV operation at a time; four RAM sessions expire after30idle minutes. Restart clears ephemeral state. Invalidating a job does not claim native computation stopped; stale results are discarded.

Real uploads need consent, feature-timing review and lawful handling. Missing labels are errors. Synthetic performance does not validate real businesses; association is not causation. Keep actual datasets, reports, screenshots and model artifacts outside the public source folder.

Optional legacy `app.py` runs via Streamlit on loopback8501. Its private model saving remains behind the unchanged storage guard; the premium UI does not silently save model files.

See [API contract](API.md) and [actual verification](VERIFICATION.md). Screenshots/CI badges do not prove unexecuted hardware, native Save As or clean-install checks passed.
