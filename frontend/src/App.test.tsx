import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import App from "./App";
import type { State } from "./types";
const fixture: State = {
  csrf_token: "synthetic-test-csrf",
  dataset: {
    id: "fixture-v1",
    source: "synthetic_demo",
    name: "Generated fixture",
    rows: 100,
    features: ["tenure_months", "monthly_charge"],
    missing_values: 0,
    duplicates_removed: 0,
    excluded_columns: [],
    columns: ["tenure_months", "monthly_charge", "churn"],
    target: "churn",
  },
  summary: {
    customer_count: 100,
    churn_rate: 0.24,
    scored_count: 0,
    high_risk_count: null,
  },
  model: null,
  feature_schema: [
    { name: "tenure_months", type: "number", default: 12, min: 1, max: 72 },
    { name: "monthly_charge", type: "number", default: 55, min: 20, max: 120 },
  ],
  analytics: {
    outcomes: [
      { name: "Retained", value: 76 },
      { name: "Churned", value: 24 },
    ],
    risk_distribution: [],
    risk_axes: { x: "tenure_months", y: "monthly_charge" },
    risk_matrix: [
      {
        record_id: "CG-00001",
        x: 12,
        y: 55,
        risk_score: null,
        risk_band: null,
        segment: "New",
      },
    ],
    segments: [{ name: "New", customers: 25, churn_rate: 0.2 }],
  },
  filters: {
    risk_bands: ["Low", "Medium", "High"],
    segments: ["New", "Established", "Long-tenure"],
  },
};
const record = {
  record_id: "CG-00001",
  fields: { tenure_months: 12, monthly_charge: 55 },
  outcome: 0,
  risk_score: null,
  risk_band: null,
  recommendation: null,
  segment: "New",
};
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return new Response(
        JSON.stringify(
          url.startsWith("/api/state")
            ? fixture
            : url.startsWith("/api/customers")
              ? { items: [record], total: 1, page: 1, pages: 1 }
              : {},
        ),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }),
  );
  window.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("Grounded customer workspace", () => {
  it("labels synthetic data and keeps unavailable scores neutral", async () => {
    render(<App />);
    await screen.findByText("Clarity for every customer decision.");
    expect(screen.getByText("Synthetic demonstration")).toBeInTheDocument();
    expect(screen.getByText("No model evaluated yet")).toBeInTheDocument();
    expect(
      screen.getByText("Available after actual model analysis"),
    ).toBeInTheDocument();
    expect(screen.queryByText("99% accuracy")).not.toBeInTheDocument();
  });
  it("opens actual customer evidence with neutral unscored state", async () => {
    render(<App />);
    await screen.findByText("Clarity for every customer decision.");
    fireEvent.click(
      screen.getByRole("button", { name: "Customer intelligence" }),
    );
    await screen.findByRole("button", { name: "Open CG-00001" });
    fireEvent.click(screen.getByRole("button", { name: "Open CG-00001" }));
    const dialog = screen.getByRole("dialog", { name: "Customer record" });
    expect(within(dialog).getByText("CG-00001")).toBeInTheDocument();
    expect(within(dialog).getByText("55")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/No suggestion has been fabricated/),
    ).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("keeps modal text fields focused while editing and restores its trigger", async () => {
    render(<App />);
    await screen.findByText("Clarity for every customer decision.");
    const trigger = screen.getByRole("button", { name: "Import dataset" });
    trigger.focus();
    fireEvent.click(trigger);
    const input = screen.getByLabelText("Binary outcome column");
    input.focus();
    fireEvent.change(input, { target: { value: "cancelled" } });
    expect(input).toHaveFocus();
    expect(input).toHaveValue("cancelled");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(trigger).toHaveFocus();
  });
  it("displays backend failure without manufacturing a demo dataset", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ detail: "Local server unavailable" }), {
            status: 503,
          }),
      ),
    );
    render(<App />);
    expect(
      await screen.findByText("Workspace unavailable"),
    ).toBeInTheDocument();
    expect(screen.getByText("Local server unavailable")).toBeInTheDocument();
    expect(
      screen.queryByText("Synthetic demonstration"),
    ).not.toBeInTheDocument();
  });
  it("uses bounded customer pagination/search requests", async () => {
    render(<App />);
    await screen.findByText("Clarity for every customer decision.");
    fireEvent.click(
      screen.getByRole("button", { name: "Customer intelligence" }),
    );
    fireEvent.change(
      screen.getByRole("textbox", { name: "Search customer records" }),
      { target: { value: "CG-00001" } },
    );
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("search=CG-00001"),
        expect.objectContaining({ credentials: "same-origin" }),
      ),
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});
