# Architecture

```mermaid
flowchart LR
  CSV[Private local CSV / labelled synthetic generator] --> V[Bounded validation]
  V --> S[Stratified train / holdout split]
  S --> CV[Training-only 3-fold CV pipelines]
  CV --> M[Select by train CV F1]
  M --> E[Untouched holdout evaluation]
  M --> P[Fitted preprocessing + model inference]
  E --> UI[Streamlit + Plotly workspace]
  P --> UI
  UI --> R[CSV / JSON / HTML downloads]
  M --> L[Optional protected local Joblib artifact]
```

The UI is an adapter; validation, training, prediction and reporting are independently testable. Models have their own cloned preprocessors in every CV fold. Selection uses no holdout outcomes. The application does not load arbitrary serialized uploads or call external model APIs.

Source resides in the public project; environments, private artifacts and uploaded data must stay outside it. Inputs are held in local session memory unless the user explicitly saves an artifact in validated protected storage. The model bundle includes a one-row training reference for UI defaults, so it is intentionally not published. CSV exports neutralize common spreadsheet-formula prefixes; HTML escapes user-supplied provenance.

Bounds protect a CPU-only laptop, not a multi-tenant production server. CSV validation cannot certify causal correctness, fairness, complete semantic leakage absence or privacy against a compromised operating-system account.

