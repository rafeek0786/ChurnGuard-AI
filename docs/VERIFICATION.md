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
