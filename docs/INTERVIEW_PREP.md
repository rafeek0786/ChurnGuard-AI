# Interview preparation

**What problem does this solve?** It compares churn classifiers and turns model output into reviewable retention guidance; it does not claim automatic business decisions or guaranteed revenue uplift.

**How is leakage prevented?** Split before preprocessing; imputation/scaling/encoding are pipeline steps fitted inside each CV fold. Model selection uses training CV only. Identifiers and recognized post-outcome fields are excluded; unknown semantic leaks still require domain review.

**Why four models?** Logistic Regression offers a linear baseline, a depth-limited tree captures simple interactions, Random Forest reduces tree variance, and an RBF SVM offers a nonlinear comparison.

**Why F1?** It balances precision and recall for a demonstration with an imbalanced positive class. A real business should choose a metric/threshold from validated costs and constraints, not merely maximize a score.

**Why not choose the highest test F1?** That uses the test set as a tuning set. Here training CV selects first; test metrics are a final comparison, not an input to selection.

**How are unseen categories handled?** OneHotEncoder uses handle_unknown='ignore'; the same fitted pipeline transforms every inference batch. Missing numeric features use training medians.

**Is the score a probability of real churn?** It is a model-specific estimate without independent calibration or external validation. The UI explicitly labels its bands as heuristics.

**Does importance explain a physical cause?** No. Tree importance and absolute standardized coefficients describe model behavior; correlation, confounding and unstable features remain possible.

**What happens on invalid input?** Invalid/missing labels, excessive file/row/category counts and nonfinite values produce readable errors. No silent truncation or invented zero readings.

**How is private data protected?** Processing is local, public screenshots use synthetic records, runtime/model storage stays outside OneDrive/GitHub with restricted Windows ACLs, and serialized model uploads are not accepted.

**What would production need?** Temporal/group-aware external validation, calibration, drift monitoring, access controls, auditability, fairness review, consent and experiment-based retention uplift measurement.

