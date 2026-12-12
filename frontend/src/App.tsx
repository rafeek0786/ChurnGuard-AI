import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Database,
  FileBarChart2,
  FlaskConical,
  Layers3,
  LayoutDashboard,
  Leaf,
  LoaderCircle,
  Menu,
  PanelLeftClose,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
  Users,
  X,
} from "lucide-react";
import { post, request, upload } from "./api";
import type { Customer, Page, State } from "./types";
import {
  number,
  OutcomeChart,
  percent,
  pretty,
  RiskDonut,
  RiskMatrix,
} from "./charts";
type View = "overview" | "customers" | "models" | "predictions" | "reports";
const views: { id: View; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Executive overview", icon: LayoutDashboard },
  { id: "customers", label: "Customer intelligence", icon: Users },
  { id: "models", label: "Model studio", icon: FlaskConical },
  { id: "predictions", label: "Prediction desk", icon: Target },
  { id: "reports", label: "Evidence & reports", icon: FileBarChart2 },
];
const titles: Record<View, string> = {
  overview: "Executive overview",
  customers: "Customer intelligence",
  models: "Model studio",
  predictions: "Prediction desk",
  reports: "Evidence & reports",
};
function Badge({ risk }: { risk: string | null }) {
  return (
    <span className={`risk-badge ${risk ? risk.toLowerCase() : "neutral"}`}>
      <i />
      {risk ? risk + " risk" : "Not scored"}
    </span>
  );
}
function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Layers3 size={25} />
      </div>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prior = document.activeElement as HTMLElement | null;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current
      ?.querySelector<HTMLElement>(
        "button:not([disabled]),input:not([disabled])",
      )
      ?.focus();
    function keys(event: KeyboardEvent) {
      if (event.key === "Escape") closeRef.current();
      if (event.key === "Tab" && ref.current) {
        const nodes = [
          ...ref.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]',
          ),
        ];
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", keys);
    return () => {
      document.body.style.overflow = priorOverflow;
      document.removeEventListener("keydown", keys);
      prior?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
        className={`modal ${wide ? "wide" : ""}`}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
export default function App() {
  const [state, setState] = useState<State | null>(null),
    [view, setView] = useState<View>("overview"),
    [collapsed, setCollapsed] = useState(false),
    [mobileOpen, setMobileOpen] = useState(false),
    [initialError, setInitialError] = useState(""),
    [notice, setNotice] = useState<{
      kind: "success" | "error";
      text: string;
    } | null>(null),
    [busy, setBusy] = useState(""),
    [training, setTraining] = useState(false),
    [jobLabel, setJobLabel] = useState(""),
    [search, setSearch] = useState(""),
    [risk, setRisk] = useState(""),
    [segment, setSegment] = useState(""),
    [page, setPage] = useState(1),
    [records, setRecords] = useState<Page>({
      items: [],
      total: 0,
      page: 1,
      pages: 1,
    }),
    [recordsLoading, setRecordsLoading] = useState(false),
    [recordsError, setRecordsError] = useState(""),
    [version, setVersion] = useState(0),
    [selected, setSelected] = useState<Customer | null>(null),
    [profileLoading, setProfileLoading] = useState(false),
    [importOpen, setImportOpen] = useState(false),
    [helpOpen, setHelpOpen] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [target, setTarget] = useState("churn"),
    [values, setValues] = useState<Record<string, string>>({}),
    [prediction, setPrediction] = useState<Customer | null>(null),
    [batchFile, setBatchFile] = useState<File | null>(null),
    [batchResult, setBatchResult] = useState<{
      items: Customer[];
      total: number;
      download_url?: string;
    } | null>(null),
    [inspectModel, setInspectModel] = useState("");
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const isBusy = !!busy || training;
  async function refresh() {
    const data = await request<State>("/api/state");
    if (!mounted.current) return;
    setState(data);
    setTarget(data.dataset.target);
    setInitialError("");
    setVersion((value) => value + 1);
    if (data.model && !inspectModel) setInspectModel(data.model.selected_model);
    return data;
  }
  useEffect(() => {
    mounted.current = true;
    refresh().catch((error) => setInitialError(error.message));
    return () => {
      mounted.current = false;
      if (poll.current) clearTimeout(poll.current);
    };
  }, []);
  useEffect(() => {
    if (!state) return;
    const next: Record<string, string> = {};
    for (const feature of state.feature_schema)
      next[feature.name] =
        feature.default === null ? "" : String(feature.default);
    setValues(next);
    setPrediction(null);
    setBatchResult(null);
    setSelected(null);
  }, [state?.dataset.id]);
  useEffect(() => {
    if (!state) return;
    const controller = new AbortController();
    setRecordsLoading(true);
    setRecordsError("");
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        page: String(page),
        page_size: "10",
      });
      if (search) params.set("search", search);
      if (risk) params.set("risk", risk);
      if (segment) params.set("segment", segment);
      request<Page>("/api/customers?" + params, { signal: controller.signal })
        .then((data) => {
          setRecords(data);
          setRecordsLoading(false);
        })
        .catch((error) => {
          if (error.name !== "AbortError") {
            setRecordsError(error.message);
            setRecordsLoading(false);
          }
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [state?.dataset.id, search, risk, segment, page, version]);
  function alertError(error: unknown) {
    setNotice({
      kind: "error",
      text:
        error instanceof Error
          ? error.message
          : "The request could not complete.",
    });
  }
  async function mutate(
    label: string,
    action: () => Promise<unknown>,
    success: string,
  ) {
    setBusy(label);
    setNotice(null);
    try {
      await action();
      await refresh();
      setNotice({ kind: "success", text: success });
    } catch (error) {
      alertError(error);
    } finally {
      setBusy("");
    }
  }
  async function trainModels() {
    if (!state) return;
    setTraining(true);
    setJobLabel("Fitting four independent pipelines…");
    setNotice(null);
    try {
      await post("/api/train", state.csrf_token, {});
      let attempts = 0;
      const tick = async () => {
        try {
          const job = await request<{
            status: string;
            error?: string;
            message?: string;
            detail?: string;
          }>("/api/job");
          if (["completed", "succeeded", "done"].includes(job.status)) {
            await refresh();
            setTraining(false);
            setJobLabel("");
            setNotice({
              kind: "success",
              text: "Actual model evaluation and customer scoring completed.",
            });
          } else if (["failed", "discarded"].includes(job.status)) {
            throw new Error(
              job.error ||
                job.detail ||
                job.message ||
                (job.status === "discarded"
                  ? "The dataset changed during analysis. Train the current dataset again."
                  : "Model analysis could not complete."),
            );
          } else if (attempts++ >= 180) {
            throw new Error(
              "Analysis is taking longer than expected. Refresh to inspect the actual job; no completion is assumed.",
            );
          } else {
            setJobLabel(
              "Training-only cross-validation · measuring holdout results",
            );
            poll.current = setTimeout(tick, 1000);
          }
        } catch (error) {
          setTraining(false);
          setJobLabel("");
          alertError(error);
        }
      };
      await tick();
    } catch (error) {
      setTraining(false);
      setJobLabel("");
      alertError(error);
    }
  }
  async function download(kind: string) {
    setBusy("export");
    setNotice(null);
    try {
      const response = await fetch("/api/export/" + kind, {
        credentials: "same-origin",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          typeof body.detail === "string"
            ? body.detail
            : `Export unavailable (${response.status}).`,
        );
      }
      const blob = await response.blob(),
        url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "churnguard_" + kind;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setNotice({
        kind: "success",
        text: "Export generated from the current local records. Your browser controls saving the file.",
      });
    } catch (error) {
      alertError(error);
    } finally {
      setBusy("");
    }
  }
  async function openRecord(id: string) {
    setProfileLoading(true);
    try {
      const result = await request<Page>(
        "/api/customers?" +
          new URLSearchParams({ search: id, page: "1", page_size: "10" }),
      );
      const item = result.items.find((record) => record.record_id === id);
      if (!item)
        throw new Error("This record is not available in the current dataset.");
      setSelected(item);
    } catch (error) {
      alertError(error);
    } finally {
      setProfileLoading(false);
    }
  }
  async function importDataset(event: FormEvent) {
    event.preventDefault();
    if (!file || !state) return;
    if (file.size > 15 * 1024 * 1024) {
      alertError(
        new Error(
          "Use a CSV no larger than 15 MB. Narrow the dataset instead of truncating it.",
        ),
      );
      return;
    }
    await mutate(
      "import",
      async () => {
        await upload("/api/upload", state.csrf_token, file, target);
        setImportOpen(false);
        setFile(null);
        setPage(1);
        setSearch("");
        setRisk("");
        setSegment("");
      },
      "Dataset validated. Previous model results were cleared.",
    );
  }
  function navigate(next: View) {
    setView(next);
    setMobileOpen(false);
    document.getElementById("main-content")?.focus();
    window.scrollTo({ top: 0 });
  }
  const model = state?.model,
    selectedMetrics =
      model?.comparison.find((row) => row.selected_by_train_cv) ||
      model?.comparison.find((row) => row.model === model.selected_model),
    sourceLabel = state
      ? state.dataset.source.toLowerCase().includes("synthetic") ||
        state.dataset.source === "demo"
        ? "Synthetic demonstration"
        : "Private uploaded data"
      : "Connecting";
  const featuresCount = state
    ? Array.isArray(state.dataset.features)
      ? state.dataset.features.length
      : state.dataset.features
    : 0;
  const exportButton = (kind: string, label: string, disabled = !model) => (
    <button
      className="button secondary"
      disabled={disabled || isBusy}
      onClick={() => download(kind)}
    >
      <ArrowDownToLine size={17} />
      {label}
    </button>
  );
  return (
    <div className={`app-shell ${collapsed ? "is-collapsed" : ""}`}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {mobileOpen && (
        <button
          className="nav-overlay"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Workspace navigation"
      >
        <button
          className="wordmark"
          onClick={() => navigate("overview")}
          aria-label="ChurnGuard AI overview"
        >
          <span className="brand-symbol">
            <img
              src="/brand.svg"
              alt=""
              aria-hidden="true"
              width="34"
              height="34"
            />
          </span>
          <span className="brand-copy">
            ChurnGuard<span>AI</span>
            <small>RETENTION INTELLIGENCE</small>
          </span>
        </button>
        <div className="workspace-label">
          <span>YOUR WORKSPACE</span>
          <span className="workspace-dot" />
        </div>
        <nav>
          {views.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${view === item.id ? "active" : ""}`}
              aria-current={view === item.id ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              onClick={() => navigate(item.id)}
            >
              <item.icon size={20} />
              <span>{item.label}</span>
              {item.id === "models" && model && <i className="nav-ready" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="private-note">
            <ShieldCheck size={21} />
            <div>
              <strong>Local by design</strong>
              <p>
                Data stays in this session.
                <br />
                No cloud model API.
              </p>
            </div>
          </div>
          <button className="nav-item" onClick={() => setHelpOpen(true)}>
            <CircleHelp size={19} />
            <span>Workspace guide</span>
          </button>
          <button
            className="nav-item collapse-control"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeftClose size={19} />
            <span>Collapse sidebar</span>
          </button>
          <div className="workspace-account">
            <span>CG</span>
            <div>
              <strong>Local workspace</strong>
              <small>Rebuilt portfolio edition</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Open navigation"
            >
              <Menu size={22} />
            </button>
            <span className="breadcrumb-root">Workspace</span>
            <ChevronRight size={14} />
            <strong>{titles[view]}</strong>
          </div>
          <div className="topbar-actions">
            <span
              className={`connection-pill ${initialError ? "offline" : ""}`}
            >
              <i />
              {initialError ? "Connection unavailable" : "Local session"}
            </span>
            <button
              className="icon-button"
              aria-label="Refresh workspace"
              title="Refresh actual backend data"
              disabled={isBusy}
              onClick={() => refresh().catch(alertError)}
            >
              <RefreshCw size={18} />
            </button>
            <span
              className="account-monogram"
              aria-label="ChurnGuard workspace"
            >
              CG
            </span>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          {!state ? (
            <div className="initial-state">
              {initialError ? (
                <>
                  <Database size={36} />
                  <h1>Workspace unavailable</h1>
                  <p>{initialError}</p>
                  <p>
                    Start the local backend, then retry. No demo numbers are
                    substituted.
                  </p>
                  <button
                    className="button primary"
                    onClick={() =>
                      refresh().catch((error) => setInitialError(error.message))
                    }
                  >
                    <RefreshCw size={17} />
                    Retry connection
                  </button>
                </>
              ) : (
                <>
                  <LoaderCircle className="spin" size={32} />
                  <h1>Opening your workspace</h1>
                  <p>Loading actual local dataset information…</p>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    <span />
                    CUSTOMER INTELLIGENCE PLATFORM
                  </div>
                  <h1>
                    {view === "overview"
                      ? "Clarity for every customer decision."
                      : titles[view]}
                  </h1>
                  <p>
                    {view === "overview"
                      ? "Understand your customer base. Find the signals. Act with evidence."
                      : view === "customers"
                        ? "Explore individual records and the evidence behind their model scores."
                        : view === "models"
                          ? "Four independent pipelines. One transparent evaluation."
                          : view === "predictions"
                            ? "Put a measured model to work, with human decisions at the center."
                            : "Export the evidence, including its assumptions and limitations."}
                  </p>
                </div>
                <div className="page-actions">
                  <button
                    className="button secondary"
                    onClick={() => setImportOpen(true)}
                    disabled={isBusy}
                  >
                    <Upload size={17} />
                    Import dataset
                  </button>
                  <button
                    className="button primary"
                    onClick={trainModels}
                    disabled={isBusy}
                  >
                    {training ? (
                      <LoaderCircle size={17} className="spin" />
                    ) : (
                      <Sparkles size={17} />
                    )}{" "}
                    {training
                      ? "Analyzing…"
                      : model
                        ? "Re-evaluate models"
                        : "Train & analyze"}
                  </button>
                </div>
              </div>
              <div className="dataset-ribbon">
                <span className="source-badge">
                  <Database size={14} />
                  {sourceLabel}
                </span>
                <span className="dataset-name">{state.dataset.name}</span>
                <span className="ribbon-divider" />
                <span>
                  {number(state.dataset.rows)} rows · {number(featuresCount)}{" "}
                  eligible signals
                </span>
                <button
                  onClick={() => setHelpOpen(true)}
                  className="text-button"
                >
                  How this works <ArrowUpRight size={13} />
                </button>
              </div>
              {training && (
                <div className="progress-banner" role="status">
                  <LoaderCircle className="spin" size={19} />
                  <div>
                    <strong>Actual model analysis in progress</strong>
                    <span>
                      {jobLabel}. Scores appear only after computation succeeds.
                    </span>
                  </div>
                  <div className="progress-track">
                    <i />
                  </div>
                </div>
              )}
              {notice && (
                <div
                  className={`feedback ${notice.kind}`}
                  role={notice.kind === "error" ? "alert" : "status"}
                >
                  {notice.kind === "success" ? (
                    <CheckCircle2 size={19} />
                  ) : (
                    <CircleHelp size={19} />
                  )}
                  <span>{notice.text}</span>
                  <button
                    className="icon-button"
                    aria-label="Dismiss message"
                    onClick={() => setNotice(null)}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              {(view === "overview" || view === "customers") && (
                <div className="kpi-grid">
                  <div className="kpi-card">
                    <div>
                      <span className="kpi-icon">
                        <Users size={19} />
                      </span>
                      <span className="micro-tag">VALIDATED</span>
                    </div>
                    <p>Customer records</p>
                    <strong>{number(state.summary.customer_count)}</strong>
                    <small>After exact duplicate handling</small>
                  </div>
                  <div className="kpi-card">
                    <div>
                      <span className="kpi-icon warm">
                        <Activity size={19} />
                      </span>
                      <span className="micro-tag neutral">OBSERVED</span>
                    </div>
                    <p>Recorded churn rate</p>
                    <strong>{percent(state.summary.churn_rate)}</strong>
                    <small>Actual outcome labels in this dataset</small>
                  </div>
                  <div className="kpi-card">
                    <div>
                      <span className="kpi-icon rose">
                        <Target size={19} />
                      </span>
                      <span className="micro-tag neutral">MODEL SCORE</span>
                    </div>
                    <p>Elevated model risk</p>
                    <strong>
                      {model && state.summary.high_risk_count !== null
                        ? number(state.summary.high_risk_count)
                        : "—"}
                    </strong>
                    <small>
                      {model
                        ? "High-band scores; not confirmed churn"
                        : "Available after actual model analysis"}
                    </small>
                  </div>
                  <div className="kpi-card featured">
                    <div>
                      <span className="kpi-icon">
                        <ShieldCheck size={19} />
                      </span>
                      <span className="micro-tag">HELD-OUT</span>
                    </div>
                    <p>Selected model F1</p>
                    <strong>
                      {selectedMetrics
                        ? selectedMetrics.test_f1.toFixed(3)
                        : "—"}
                    </strong>
                    <small>
                      {model ? model.selected_model : "No model evaluated yet"}
                    </small>
                  </div>
                </div>
              )}
              {view === "overview" && (
                <>
                  <div className="overview-top">
                    <Panel
                      title="A clear view of your customer base"
                      subtitle="Observed outcomes, not predicted business results"
                      action={
                        <span className="panel-chip">
                          CURRENT DATASET <ChevronDown size={12} />
                        </span>
                      }
                    >
                      <div className="landscape-summary">
                        <div>
                          <strong>
                            {number(state.summary.customer_count)}
                          </strong>
                          <span>validated customer records</span>
                        </div>
                        <p>
                          Every prediction starts with understanding the data
                          you actually have.
                        </p>
                      </div>
                      <OutcomeChart items={state.analytics.outcomes} />
                      <div className="evidence-strip">
                        <span>
                          <Check size={15} />
                          Split before fitting
                        </span>
                        <span>
                          <Check size={15} />
                          Training-only selection
                        </span>
                        <span>
                          <Check size={15} />
                          Untouched holdout
                        </span>
                      </div>
                    </Panel>
                    <Panel
                      title="Model risk distribution"
                      subtitle="Computed bands, clearly separated"
                      action={
                        <span className="subtle-icon">
                          <Target size={18} />
                        </span>
                      }
                    >
                      <RiskDonut
                        items={state.analytics.risk_distribution || []}
                        scored={state.summary.scored_count}
                      />
                      <p className="disclaimer">
                        Risk bands are heuristics. Scores are not independently
                        calibrated business probabilities.
                      </p>
                    </Panel>
                  </div>
                  <div className="overview-middle">
                    <Panel
                      title="Customer relationship map"
                      subtitle="Explore compatible signals and open the underlying record"
                      action={
                        <button
                          className="text-button"
                          onClick={() => navigate("customers")}
                        >
                          Explore records <ArrowUpRight size={15} />
                        </button>
                      }
                    >
                      <RiskMatrix
                        points={state.analytics.risk_matrix || []}
                        axes={state.analytics.risk_axes}
                        onSelect={openRecord}
                      />
                      <div className="chart-legend compact">
                        <span>
                          <i style={{ background: "#198b6a" }} />
                          Low
                        </span>
                        <span>
                          <i style={{ background: "#d39b47" }} />
                          Medium
                        </span>
                        <span>
                          <i style={{ background: "#b34b51" }} />
                          High
                        </span>
                        <span>
                          <i style={{ background: "#94a89d" }} />
                          Not scored
                        </span>
                      </div>
                    </Panel>
                    <section className="retention-card">
                      <span className="retention-icon">
                        <Sparkles size={24} />
                      </span>
                      <span className="eyebrow">RETENTION INTELLIGENCE</span>
                      <h2>
                        From a signal to
                        <br />a thoughtful next step.
                      </h2>
                      <p>
                        Review individual evidence and service context before
                        contacting a customer. No outreach, discounts or account
                        changes are performed.
                      </p>
                      <button
                        className="button"
                        onClick={() => navigate("customers")}
                      >
                        Review customer records <ArrowRight size={17} />
                      </button>
                      <div>
                        <ShieldCheck size={16} />
                        Advisory only. You stay in control.
                      </div>
                    </section>
                  </div>
                  <Panel
                    title="Customer segments"
                    subtitle="Transparent tenure rules, when the feature is available"
                    action={
                      <span className="panel-chip">
                        RULE-BASED · NOT LEARNED CLUSTERS
                      </span>
                    }
                  >
                    <div className="segment-grid">
                      {state.analytics.segments?.length ? (
                        state.analytics.segments.map((item, index) => (
                          <button
                            className="segment-card"
                            key={item.name}
                            onClick={() => {
                              setSegment(item.name);
                              setPage(1);
                              navigate("customers");
                            }}
                          >
                            <span className={`segment-icon s${index % 3}`}>
                              <Layers3 size={21} />
                            </span>
                            <span>
                              <strong>{item.name}</strong>
                              <small>
                                {item.name === "New"
                                  ? "Tenure up to 12 months"
                                  : item.name === "Established"
                                    ? "Tenure above 12, up to 36 months"
                                    : item.name === "Long-tenure"
                                      ? "Tenure above 36 months"
                                      : "No supported tenure segment"}
                              </small>
                            </span>
                            <div>
                              <b>{number(item.customers)}</b>
                              <small>
                                {percent(item.churn_rate)} observed churn
                              </small>
                            </div>
                            <ChevronRight size={17} />
                          </button>
                        ))
                      ) : (
                        <p className="muted">
                          Segmentation unavailable for this dataset. No customer
                          clusters are invented.
                        </p>
                      )}
                    </div>
                  </Panel>
                </>
              )}
              {view === "customers" && (
                <Panel
                  title="Customer records"
                  subtitle="Search, filter and inspect actual local records"
                  action={exportButton("predictions.csv", "Export predictions")}
                >
                  <div className="table-toolbar">
                    <label className="search-field">
                      <Search size={18} />
                      <input
                        aria-label="Search customer records"
                        placeholder="Search record IDs or values…"
                        value={search}
                        onChange={(event) => {
                          setSearch(event.target.value);
                          setPage(1);
                        }}
                      />
                    </label>
                    <label className="filter-field">
                      <span>Model risk</span>
                      <select
                        value={risk}
                        disabled={!model}
                        onChange={(event) => {
                          setRisk(event.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="">All scores</option>
                        {(
                          state.filters?.risk_bands || ["Low", "Medium", "High"]
                        ).map((value) => (
                          <option key={value}>{value}</option>
                        ))}
                      </select>
                    </label>
                    <label className="filter-field">
                      <span>Segment</span>
                      <select
                        value={segment}
                        onChange={(event) => {
                          setSegment(event.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="">All segments</option>
                        {(state.filters?.segments || []).map((value) => (
                          <option key={value}>{value}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {!model && (
                    <p className="inline-note">
                      <CircleHelp size={15} />
                      Scores are unavailable until training finishes. Observed
                      outcomes remain visible.
                    </p>
                  )}
                  {recordsError ? (
                    <div className="inline-error" role="alert">
                      {recordsError}
                      <button
                        className="text-button"
                        onClick={() => setVersion((value) => value + 1)}
                      >
                        Retry records
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="table-scroll" aria-busy={recordsLoading}>
                        <table className="customer-table">
                          <thead>
                            <tr>
                              <th>Record</th>
                              <th>Segment</th>
                              <th>Observed outcome</th>
                              <th>Model score</th>
                              <th>Risk band</th>
                              <th>
                                <span className="sr-only">Open record</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {records.items.map((record) => (
                              <tr key={record.record_id}>
                                <td>
                                  <button
                                    className="record-link"
                                    onClick={() => setSelected(record)}
                                  >
                                    <span className="record-avatar">
                                      {record.record_id.slice(-2)}
                                    </span>
                                    <span>
                                      {record.record_id}
                                      <small>Local row reference</small>
                                    </span>
                                  </button>
                                </td>
                                <td>{record.segment || "Unavailable"}</td>
                                <td>
                                  <span
                                    className={`outcome-label ${record.outcome === 1 ? "churned" : ""}`}
                                  >
                                    {record.outcome === 1
                                      ? "Churned"
                                      : record.outcome === 0
                                        ? "Retained"
                                        : "Unavailable"}
                                  </span>
                                </td>
                                <td>
                                  {record.risk_score === null ? (
                                    "Not scored"
                                  ) : (
                                    <div className="score-cell">
                                      <strong>
                                        {percent(record.risk_score)}
                                      </strong>
                                      <span>
                                        <i
                                          style={{
                                            width: percent(record.risk_score),
                                          }}
                                        />
                                      </span>
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <Badge risk={record.risk_band} />
                                </td>
                                <td>
                                  <button
                                    className="icon-button"
                                    aria-label={"Open " + record.record_id}
                                    onClick={() => setSelected(record)}
                                  >
                                    <ArrowUpRight size={17} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!records.items.length && !recordsLoading && (
                          <Empty title="No matching records">
                            Try a different search, segment or risk filter.
                            Nothing has been removed.
                          </Empty>
                        )}
                        {recordsLoading && (
                          <div className="table-loading" role="status">
                            <LoaderCircle className="spin" size={19} />
                            Loading records…
                          </div>
                        )}
                      </div>
                      <div className="pagination">
                        <span>
                          {number(records.total)} matching{" "}
                          {records.total === 1 ? "record" : "records"} · Page{" "}
                          {page} of {Math.max(1, records.pages)}
                        </span>
                        <div>
                          <button
                            className="button small secondary"
                            disabled={page <= 1 || recordsLoading}
                            onClick={() => setPage((value) => value - 1)}
                          >
                            <ChevronLeft size={16} />
                            Previous
                          </button>
                          <button
                            className="button small secondary"
                            disabled={
                              page >= records.pages ||
                              recordsLoading ||
                              !records.total
                            }
                            onClick={() => setPage((value) => value + 1)}
                          >
                            Next
                            <ChevronRight size={16} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                  <p className="disclaimer">
                    Generated IDs identify rows, not verified customer
                    identities. Model scores are uncalibrated; high risk is not
                    confirmed churn.
                  </p>
                </Panel>
              )}
              {view === "models" &&
                (!model ? (
                  <Panel
                    title="Start with an honest comparison"
                    subtitle="Logistic Regression · Decision Tree · Random Forest · SVM"
                  >
                    <Empty title="Your model studio is ready">
                      Train the current validated dataset to compare actual
                      held-out metrics. No accuracy or feature contribution is
                      shown before computation.
                    </Empty>
                    <div className="method-grid">
                      <div>
                        <b>01</b>
                        <h3>Separate the evidence</h3>
                        <p>
                          Split the dataset before fitting imputers, encoders or
                          scaling.
                        </p>
                      </div>
                      <div>
                        <b>02</b>
                        <h3>Select on training only</h3>
                        <p>
                          Three-fold cross-validation chooses the active model
                          by training F1.
                        </p>
                      </div>
                      <div>
                        <b>03</b>
                        <h3>Measure the holdout</h3>
                        <p>
                          Report the untouched holdout after model selection.
                        </p>
                      </div>
                    </div>
                  </Panel>
                ) : (
                  <>
                    <Panel
                      title="Measured performance comparison"
                      subtitle="The selected pipeline is chosen by training CV, never holdout rank"
                      action={exportButton("comparison.csv", "Comparison CSV")}
                    >
                      <div className="model-metrics">
                        {[
                          {
                            name: "Accuracy",
                            value: selectedMetrics?.test_accuracy,
                          },
                          {
                            name: "Precision",
                            value: selectedMetrics?.test_precision,
                          },
                          {
                            name: "Recall",
                            value: selectedMetrics?.test_recall,
                          },
                          { name: "F1 score", value: selectedMetrics?.test_f1 },
                        ].map((item) => (
                          <div key={item.name}>
                            <span>{item.name}</span>
                            <strong>
                              {item.value === undefined
                                ? "Unavailable"
                                : item.value.toFixed(3)}
                            </strong>
                            <small>Held-out evaluation</small>
                          </div>
                        ))}
                      </div>
                      <div className="table-scroll">
                        <table className="model-table">
                          <thead>
                            <tr>
                              <th>Pipeline</th>
                              <th>Training CV F1</th>
                              <th>Test accuracy</th>
                              <th>Test precision</th>
                              <th>Test recall</th>
                              <th>Test F1</th>
                            </tr>
                          </thead>
                          <tbody>
                            {model.comparison.map((row) => (
                              <tr
                                key={row.model}
                                className={
                                  row.selected_by_train_cv
                                    ? "selected-model"
                                    : ""
                                }
                              >
                                <td>
                                  <strong>{row.model}</strong>
                                  {row.selected_by_train_cv && (
                                    <span className="selected-chip">
                                      <Check size={12} />
                                      Selected by CV
                                    </span>
                                  )}
                                </td>
                                <td>{row.train_cv_f1.toFixed(3)}</td>
                                <td>{row.test_accuracy.toFixed(3)}</td>
                                <td>{row.test_precision.toFixed(3)}</td>
                                <td>{row.test_recall.toFixed(3)}</td>
                                <td>{row.test_f1.toFixed(3)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="disclaimer">
                        Synthetic demonstration results do not validate
                        performance on real customers. A fair business
                        evaluation may need time-based or grouped splits.
                      </p>
                    </Panel>
                    <div className="two-column">
                      <Panel
                        title="Confusion matrix"
                        subtitle="Actual held-out counts; rows actual, columns predicted"
                        action={
                          <select
                            aria-label="Inspect evaluated model"
                            className="plain-select"
                            value={inspectModel || model.selected_model}
                            onChange={(event) =>
                              setInspectModel(event.target.value)
                            }
                          >
                            {model.comparison.map((item) => (
                              <option key={item.model}>{item.model}</option>
                            ))}
                          </select>
                        }
                      >
                        <div className="confusion-grid">
                          <span />
                          <span>Predicted retained</span>
                          <span>Predicted churn</span>
                          {(
                            model.confusion_matrices[
                              inspectModel || model.selected_model
                            ] || []
                          ).map((row, index) => (
                            <div className="confusion-row" key={index}>
                              <span>
                                {index === 0
                                  ? "Actual retained"
                                  : "Actual churn"}
                              </span>
                              {row.map((value, column) => (
                                <strong
                                  key={column}
                                  className={
                                    index === column ? "correct" : "incorrect"
                                  }
                                >
                                  {number(value)}
                                </strong>
                              ))}
                            </div>
                          ))}
                        </div>
                      </Panel>
                      <Panel
                        title="What the selected model uses"
                        subtitle="Native importance or absolute standardized coefficients"
                      >
                        {model.feature_importance?.length ? (
                          <div className="importance-list">
                            {model.feature_importance
                              .slice(0, 8)
                              .map((item) => (
                                <div key={item.feature}>
                                  <div>
                                    <span>
                                      {pretty(
                                        item.feature.replace(
                                          /^numeric__|^categorical__/,
                                          "",
                                        ),
                                      )}
                                    </span>
                                    <strong>
                                      {item.importance.toFixed(3)}
                                    </strong>
                                  </div>
                                  <span className="importance-track">
                                    <i
                                      style={{
                                        width: `${(item.importance / (model.feature_importance[0].importance || 1)) * 100}%`,
                                      }}
                                    />
                                  </span>
                                </div>
                              ))}
                          </div>
                        ) : (
                          <Empty title="Native importance unavailable">
                            The selected SVM has no native importance values. No
                            factors are invented.
                          </Empty>
                        )}
                        <p className="disclaimer">
                          Model association is not causation. Importance does
                          not establish why a real customer left.
                        </p>
                      </Panel>
                    </div>
                  </>
                ))}
              {view === "predictions" &&
                (!model ? (
                  <Panel title="A fitted model is required">
                    <Empty title="Analyze before predicting">
                      Train the current dataset first. Prediction controls
                      remain unavailable until an actual fitted pipeline exists.
                    </Empty>
                  </Panel>
                ) : (
                  <div className="prediction-layout">
                    <Panel
                      title="Assess an individual record"
                      subtitle="The exact fitted preprocessing and model are reused"
                    >
                      <form
                        onSubmit={async (event) => {
                          event.preventDefault();
                          setBusy("predict");
                          setNotice(null);
                          try {
                            const input: Record<string, unknown> = {};
                            for (const feature of state.feature_schema)
                              input[feature.name] =
                                values[feature.name] === ""
                                  ? null
                                  : feature.type === "number"
                                    ? Number(values[feature.name])
                                    : values[feature.name];
                            setPrediction(
                              await post<Customer>(
                                "/api/predict",
                                state.csrf_token,
                                { values: input },
                              ),
                            );
                          } catch (error) {
                            alertError(error);
                          } finally {
                            setBusy("");
                          }
                        }}
                      >
                        <div className="prediction-fields">
                          {state.feature_schema.map((feature) => (
                            <label key={feature.name}>
                              <span>{pretty(feature.name)}</span>
                              {feature.type === "number" ? (
                                <input
                                  type="number"
                                  step="any"
                                  value={values[feature.name] ?? ""}
                                  placeholder="Missing: use fitted imputer"
                                  onChange={(event) =>
                                    setValues({
                                      ...values,
                                      [feature.name]: event.target.value,
                                    })
                                  }
                                />
                              ) : (
                                <select
                                  value={values[feature.name] ?? ""}
                                  onChange={(event) =>
                                    setValues({
                                      ...values,
                                      [feature.name]: event.target.value,
                                    })
                                  }
                                >
                                  <option value="">Missing value</option>
                                  {feature.options?.map((value) => (
                                    <option key={value}>{value}</option>
                                  ))}
                                </select>
                              )}
                              {feature.type === "number" &&
                                typeof feature.min === "number" &&
                                typeof feature.max === "number" && (
                                  <small>
                                    Observed range {number(feature.min)}–
                                    {number(feature.max)}; not a hard limit
                                  </small>
                                )}
                            </label>
                          ))}
                        </div>
                        <button
                          className="button primary"
                          disabled={isBusy}
                          type="submit"
                        >
                          {busy === "predict" ? (
                            <LoaderCircle className="spin" size={17} />
                          ) : (
                            <Target size={17} />
                          )}
                          Assess model risk
                        </button>
                      </form>
                      {prediction && (
                        <div className="prediction-result" role="status">
                          <div>
                            <span>Actual model churn score</span>
                            <strong>
                              {prediction.risk_score === null
                                ? "Unavailable"
                                : percent(prediction.risk_score)}
                            </strong>
                            <Badge risk={prediction.risk_band} />
                          </div>
                          <p>{prediction.recommendation}</p>
                          <small>
                            Advisory only. Uncalibrated score; no contact or
                            account action authorized.
                          </small>
                        </div>
                      )}
                    </Panel>
                    <div className="stack">
                      <Panel
                        title="Batch prediction"
                        subtitle="Score a compatible CSV using the active pipeline"
                      >
                        <label className="batch-drop">
                          <Upload size={26} />
                          <strong>
                            {batchFile
                              ? batchFile.name
                              : "Choose a customer CSV"}
                          </strong>
                          <span>
                            Up to 15 MB · Required fitted feature columns
                          </span>
                          <span>
                            Input: private uploaded CSV · Model training:{" "}
                            {sourceLabel}
                          </span>
                          <input
                            type="file"
                            accept=".csv,text/csv"
                            aria-label="Batch customer CSV"
                            onChange={(event) =>
                              setBatchFile(event.target.files?.[0] || null)
                            }
                          />
                        </label>
                        <button
                          className="button primary full-width"
                          disabled={!batchFile || isBusy}
                          onClick={async () => {
                            if (!batchFile) return;
                            setBusy("batch");
                            setNotice(null);
                            try {
                              if (batchFile.size > 15 * 1024 * 1024)
                                throw new Error(
                                  "Batch CSV exceeds 15 MB. Narrow it instead of truncating.",
                                );
                              setBatchResult(
                                await upload<{
                                  items: Customer[];
                                  total: number;
                                  download_url?: string;
                                }>("/api/batch", state.csrf_token, batchFile),
                              );
                              setNotice({
                                kind: "success",
                                text: "Batch scored with the actual fitted pipeline.",
                              });
                            } catch (error) {
                              alertError(error);
                            } finally {
                              setBusy("");
                            }
                          }}
                        >
                          {busy === "batch" ? (
                            <LoaderCircle className="spin" size={17} />
                          ) : (
                            <ArrowRight size={17} />
                          )}
                          Score uploaded records
                        </button>
                        {batchResult && (
                          <div className="batch-result">
                            <CheckCircle2 size={19} />
                            <span>
                              {number(batchResult.total)} actual scored{" "}
                              {batchResult.total === 1 ? "record" : "records"}
                            </span>
                            <button
                              className="text-button"
                              disabled={isBusy}
                              onClick={() => download("batch.csv")}
                            >
                              Download CSV
                              <ArrowDownToLine size={14} />
                            </button>
                          </div>
                        )}
                      </Panel>
                      <Panel
                        title="Refresh current dataset scores"
                        subtitle="No retraining or invented fallback scores"
                      >
                        <p className="body-copy">
                          Re-run inference on all validated records with the
                          active pipeline. The model and risk-band semantics
                          remain unchanged.
                        </p>
                        <button
                          className="button secondary"
                          disabled={isBusy}
                          onClick={() =>
                            mutate(
                              "score",
                              () => post("/api/score", state.csrf_token, {}),
                              "Current dataset scores refreshed from the fitted pipeline.",
                            )
                          }
                        >
                          <RefreshCw size={17} />
                          Score current records
                        </button>
                      </Panel>
                    </div>
                  </div>
                ))}
              {view === "reports" && (
                <>
                  <div className="report-intro">
                    <div>
                      <span className="report-icon">
                        <FileBarChart2 size={28} />
                      </span>
                      <h2>Evidence you can take with you.</h2>
                      <p>
                        Actual model results, source labels and limitations
                        travel with every report. No missing business outcomes
                        are filled in.
                      </p>
                    </div>
                    <div className="report-status">
                      <ShieldCheck size={21} />
                      <strong>
                        {model
                          ? "Actual evaluation available"
                          : "Evaluation not yet available"}
                      </strong>
                      <span>
                        {model
                          ? model.selected_model
                          : "Train the current dataset to enable model exports"}
                      </span>
                    </div>
                  </div>
                  <div className="report-grid">
                    {[
                      {
                        kind: "evaluation.json",
                        title: "Evaluation evidence",
                        text: "Measured metrics, model versions, timestamps, source and methodology.",
                        format: "JSON",
                      },
                      {
                        kind: "report.html",
                        title: "Presentation-ready report",
                        text: "Portable, escaped HTML with actual evaluation and clear caveats.",
                        format: "HTML",
                      },
                      {
                        kind: "comparison.csv",
                        title: "Model comparison",
                        text: "Consistent metric columns for all four evaluated pipelines.",
                        format: "CSV",
                      },
                      {
                        kind: "predictions.csv",
                        title: "Scored customer records",
                        text: "Actual predictions, heuristic risk bands and advisory recommendations.",
                        format: "CSV",
                      },
                    ].map((item) => (
                      <section className="report-card" key={item.kind}>
                        <span className="format-tag">{item.format}</span>
                        <h3>{item.title}</h3>
                        <p>{item.text}</p>
                        <button
                          className="button secondary"
                          disabled={!model || isBusy}
                          onClick={() => download(item.kind)}
                        >
                          <ArrowDownToLine size={17} />
                          Download {item.format}
                        </button>
                        {!model && (
                          <small>Requires actual model evaluation</small>
                        )}
                      </section>
                    ))}
                  </div>
                  <Panel
                    title="Data workspace"
                    subtitle="Validation and scope, without hidden changes"
                  >
                    <dl className="workspace-facts">
                      <div>
                        <dt>Source</dt>
                        <dd>{sourceLabel}</dd>
                      </div>
                      <div>
                        <dt>Outcome column</dt>
                        <dd>{state.dataset.target}</dd>
                      </div>
                      <div>
                        <dt>Missing feature values</dt>
                        <dd>{number(state.dataset.missing_values)}</dd>
                      </div>
                      <div>
                        <dt>Exact duplicates removed</dt>
                        <dd>{number(state.dataset.duplicates_removed)}</dd>
                      </div>
                      <div>
                        <dt>Excluded columns</dt>
                        <dd>
                          {state.dataset.excluded_columns.length
                            ? state.dataset.excluded_columns.join(", ")
                            : "None identified"}
                        </dd>
                      </div>
                      <div>
                        <dt>Processing</dt>
                        <dd>Local memory · no cloud model API</dd>
                      </div>
                    </dl>
                    <div className="workspace-actions">
                      {exportButton(
                        "sample.csv",
                        "Synthetic sample CSV",
                        false,
                      )}
                      <button
                        className="button secondary"
                        disabled={isBusy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Replace this session’s dataset with the explicitly synthetic demo? Current fitted results will be cleared.",
                            )
                          )
                            mutate(
                              "demo",
                              () =>
                                post("/api/dataset", state.csrf_token, {
                                  mode: "demo",
                                  target: "churn",
                                }),
                              "Synthetic demonstration loaded. Old model results were cleared.",
                            );
                        }}
                      >
                        <RefreshCw size={16} />
                        Use synthetic demo
                      </button>
                    </div>
                  </Panel>
                </>
              )}
              <footer className="workspace-footer">
                <span>
                  <Leaf size={14} />
                  ChurnGuard AI · Rebuilt portfolio edition
                </span>
                <span>Local evidence. Human decisions.</span>
              </footer>
            </>
          )}
        </main>
      </div>
      {profileLoading && (
        <div className="floating-status" role="status">
          <LoaderCircle className="spin" size={18} />
          Loading actual record…
        </div>
      )}
      {selected && (
        <Modal title="Customer record" onClose={() => setSelected(null)} wide>
          <div className="profile-heading">
            <span className="profile-avatar">
              <Users size={28} />
            </span>
            <div>
              <span className="eyebrow">LOCAL ROW REFERENCE</span>
              <h3>{selected.record_id}</h3>
              <p>
                {selected.segment || "Segment unavailable"} · {sourceLabel}
              </p>
            </div>
            <Badge risk={selected.risk_band} />
          </div>
          <div className="profile-score">
            <div>
              <span>Actual model churn score</span>
              <strong>
                {selected.risk_score === null
                  ? "Not scored"
                  : percent(selected.risk_score)}
              </strong>
            </div>
            <div>
              <span>Observed outcome</span>
              <strong>
                {selected.outcome === 1
                  ? "Churned"
                  : selected.outcome === 0
                    ? "Retained"
                    : "Unavailable"}
              </strong>
            </div>
          </div>
          <h4>Record evidence</h4>
          <dl className="profile-fields">
            {Object.entries(selected.fields).map(([name, value]) => (
              <div key={name}>
                <dt>{pretty(name)}</dt>
                <dd>
                  {value === null || value === undefined
                    ? "Unavailable"
                    : typeof value === "number"
                      ? number(value)
                      : String(value)}
                </dd>
              </div>
            ))}
          </dl>
          <div className="recommendation">
            <Sparkles size={21} />
            <div>
              <h4>Retention recommendation</h4>
              <p>
                {selected.recommendation ||
                  "Train a model to obtain an actual score-based recommendation. No suggestion has been fabricated."}
              </p>
            </div>
          </div>
          <p className="disclaimer">
            Scores are not independently calibrated. Native feature importance
            is association, not a proven cause. No customer is contacted
            automatically.
          </p>
        </Modal>
      )}
      {importOpen && (
        <Modal
          title="Import a customer dataset"
          onClose={() => setImportOpen(false)}
        >
          <p className="body-copy">
            A local CSV, validated before modeling. Import replaces this
            session’s dataset and invalidates its fitted results.
          </p>
          <form onSubmit={importDataset}>
            <label className="batch-drop large">
              <Upload size={30} />
              <strong>{file ? file.name : "Choose your CSV file"}</strong>
              <span>UTF-8 · Maximum 15 MB / 20,000 rows / 40 columns</span>
              <input
                type="file"
                accept=".csv,text/csv"
                aria-label="Customer dataset CSV"
                required
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </label>
            <label className="form-label">
              Binary outcome column
              <input
                aria-label="Binary outcome column"
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                required
                maxLength={80}
              />
              <small>
                0/1, No/Yes or Retained/Churn. Missing labels are rejected.
              </small>
            </label>
            <div className="privacy-callout">
              <ShieldCheck size={20} />
              <span>
                Processing stays local. Keep private datasets outside this
                source folder and GitHub.
              </span>
            </div>
            <button
              className="button primary full-width"
              disabled={!file || isBusy}
              type="submit"
            >
              {busy === "import" ? (
                <LoaderCircle className="spin" size={17} />
              ) : (
                <Upload size={17} />
              )}
              Validate & import dataset
            </button>
          </form>
        </Modal>
      )}
      {helpOpen && (
        <Modal
          title="Your evidence-first workspace"
          onClose={() => setHelpOpen(false)}
        >
          <div className="guide-list">
            <div>
              <Database />
              <h3>1. Know the source</h3>
              <p>
                Start with labelled synthetic data or import a consented CSV.
                Validation removes exact duplicates and known identifier/leakage
                columns from model inputs.
              </p>
            </div>
            <div>
              <FlaskConical />
              <h3>2. Measure before predicting</h3>
              <p>
                Train four independent pipelines. Training-only CV selects the
                model; held-out evaluation happens afterward.
              </p>
            </div>
            <div>
              <Users />
              <h3>3. Review each customer</h3>
              <p>
                Explore actual records, heuristic score bands and supported
                tenure segments. Generated IDs are local pointers, not verified
                identities.
              </p>
            </div>
            <div>
              <BookOpen />
              <h3>4. Keep the limitations</h3>
              <p>
                Scores are uncalibrated, feature association is not causation,
                and synthetic results do not validate real-world performance. No
                automated retention action is authorized.
              </p>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
