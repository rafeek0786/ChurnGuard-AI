# Demonstration workflow

1. Start locally; the UI clearly labels synthetic demo data.
2. Inspect EDA and data-quality checks; preview records only if appropriate.
3. Train all four pipelines. Observe actual CV/holdout metrics and confusion matrices.
4. Explain why the active model is selected by training CV F1 rather than the highest test score.
5. Inspect supported importance; describe association rather than causation.
6. Assess a customer, then score a CSV or the explicitly selected first ten dataset rows.
7. Review risk-band semantics and advisory retention suggestions.
8. Download evaluation JSON, comparison/scored CSV and HTML report.
9. Optionally save a private model; never commit it or load an untrusted pickle.
10. Stop with Ctrl+C. No app is installed as a background service.

For a real upload, verify consent and feature timing first. A missing label is an error; an unsupported or invalid value is not converted into a fabricated observation. Changing the dataset or target invalidates the previous model in session state.

