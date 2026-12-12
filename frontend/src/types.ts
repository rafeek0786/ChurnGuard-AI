export interface Feature {
  name: string;
  type: "number" | "category";
  default: string | number | null;
  options?: string[];
  min?: number | null;
  max?: number | null;
}
export interface Customer {
  record_id: string;
  fields: Record<string, unknown>;
  outcome: number | null;
  risk_score: number | null;
  risk_band: string | null;
  recommendation: string | null;
  segment: string | null;
}
export interface Comparison {
  model: string;
  train_cv_f1: number;
  test_accuracy: number;
  test_precision: number;
  test_recall: number;
  test_f1: number;
  test_roc_auc?: number;
  selected_by_train_cv: boolean;
}
export interface RiskPoint {
  record_id: string;
  x: number | null;
  y: number | null;
  risk_score: number | null;
  risk_band: string | null;
  segment: string | null;
}
export interface State {
  csrf_token: string;
  dataset: {
    id: string;
    source: string;
    name: string;
    rows: number;
    features: string[] | number;
    missing_values: number;
    duplicates_removed: number;
    excluded_columns: string[];
    columns: string[];
    target: string;
  };
  summary: {
    customer_count: number;
    churn_rate: number;
    scored_count: number;
    high_risk_count: number | null;
  };
  model: null | {
    selected_model: string;
    comparison: Comparison[];
    confusion_matrices: Record<string, number[][]>;
    feature_importance: { feature: string; importance: number }[];
    metadata: Record<string, unknown>;
  };
  feature_schema: Feature[];
  analytics: {
    outcomes: { name: string; value: number }[];
    segments?: { name: string; customers: number; churn_rate: number }[];
    risk_distribution?: { name: string; value: number }[];
    numeric_features?: string[];
    risk_matrix?: RiskPoint[];
    risk_axes?: { x: string | null; y: string | null };
    [key: string]: unknown;
  };
  filters?: { risk_bands: string[]; segments: string[] };
  limitations?: string[];
}
export interface Page {
  items: Customer[];
  total: number;
  page: number;
  pages: number;
}
