import { useId } from "react";
import type { RiskPoint } from "./types";
export const pretty = (value: string) =>
  value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
export const number = (value: number) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value);
export const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
export function OutcomeChart({
  items,
}: {
  items: { name: string; value: number }[];
}) {
  const id = useId();
  const total = items.reduce((sum, item) => sum + item.value, 0);
  let start = 0;
  return (
    <div className="outcome-chart">
      <svg viewBox="0 0 640 108" role="img" aria-labelledby={id}>
        <title id={id}>
          Observed outcomes:{" "}
          {items
            .map((item) => `${item.name}, ${number(item.value)} records`)
            .join("; ")}
        </title>
        <defs>
          <clipPath id={`${id}-clip`}>
            <rect x="0" y="12" width="640" height="48" rx="12" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id}-clip)`}>
          {items.map((item, index) => {
            const x = start;
            const width = total ? (item.value / total) * 640 : 0;
            start += width;
            return (
              <rect
                key={item.name}
                x={x}
                y="12"
                width={width}
                height="48"
                fill={index === 0 ? "#0c7c5b" : "#d69741"}
              >
                <title>
                  {item.name}: {number(item.value)}
                </title>
              </rect>
            );
          })}
        </g>
        <text x="0" y="95" className="svg-label">
          0
        </text>
        <text x="640" y="95" textAnchor="end" className="svg-label">
          {number(total)} validated records
        </text>
      </svg>
      <div className="chart-legend">
        {items.map((item, index) => (
          <span key={item.name}>
            <i style={{ background: index === 0 ? "#0c7c5b" : "#d69741" }} />
            {item.name}
            <strong>{number(item.value)}</strong>
          </span>
        ))}
      </div>
    </div>
  );
}
export function RiskDonut({
  items,
  scored,
}: {
  items: { name: string; value: number }[];
  scored: number;
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  let offset = 0;
  const colors: Record<string, string> = {
    Low: "#0c7c5b",
    Medium: "#d69741",
    High: "#b34b51",
  };
  return (
    <div className="risk-donut">
      <div className="donut-wrap">
        <svg
          viewBox="0 0 180 180"
          role="img"
          aria-label={
            total
              ? `Computed risk bands, ${items.map((item) => `${item.name} ${item.value}`).join(", ")}`
              : "No model scores available"
          }
        >
          <circle
            cx="90"
            cy="90"
            r="69"
            fill="none"
            stroke="#edf1ee"
            strokeWidth="17"
          />
          {items.map((item) => {
            const amount = total ? (item.value / total) * 433.54 : 0;
            const current = offset;
            offset += amount;
            return (
              <circle
                key={item.name}
                cx="90"
                cy="90"
                r="69"
                fill="none"
                stroke={colors[item.name] || "#66766e"}
                strokeWidth="17"
                strokeDasharray={`${amount} ${433.54 - amount}`}
                strokeDashoffset={-current}
                transform="rotate(-90 90 90)"
              />
            );
          })}
        </svg>
        <div>
          <strong>{total ? number(scored) : "—"}</strong>
          <span>{total ? "scored records" : "awaiting analysis"}</span>
        </div>
      </div>
      <div className="donut-key">
        {items.length ? (
          items.map((item) => (
            <span key={item.name}>
              <i style={{ background: colors[item.name] || "#66766e" }} />
              {item.name}
              <strong>{number(item.value)}</strong>
            </span>
          ))
        ) : (
          <p>Train the four models to calculate actual risk scores.</p>
        )}
      </div>
    </div>
  );
}
export function RiskMatrix({
  points,
  axes,
  onSelect,
}: {
  points: RiskPoint[];
  axes?: { x: string | null; y: string | null };
  onSelect: (id: string) => void;
}) {
  const id = useId();
  const finite = points.filter(
    (point): point is RiskPoint & { x: number; y: number } =>
      typeof point.x === "number" &&
      typeof point.y === "number" &&
      Number.isFinite(point.x) &&
      Number.isFinite(point.y),
  );
  if (!finite.length || !axes?.x || !axes?.y)
    return (
      <div className="chart-empty">
        Run model analysis to show scored record points. A compatible view also
        requires two observed numeric features. No values are invented.
      </div>
    );
  const axisX = axes.x,
    axisY = axes.y;
  const xs = finite.map((p) => p.x),
    ys = finite.map((p) => p.y),
    xMin = Math.min(...xs),
    xMax = Math.max(...xs),
    yMin = Math.min(...ys),
    yMax = Math.max(...ys);
  const x = (value: number) => 60 + ((value - xMin) / (xMax - xMin || 1)) * 580;
  const y = (value: number) =>
    235 - ((value - yMin) / (yMax - yMin || 1)) * 190;
  const colors: Record<string, string> = {
    Low: "#198b6a",
    Medium: "#d39b47",
    High: "#b34b51",
  };
  return (
    <div className="matrix-wrap">
      <svg viewBox="0 0 700 290" role="img" aria-labelledby={id}>
        <title id={id}>
          Customer relationship matrix. Horizontal axis {pretty(axisX)};
          vertical axis {pretty(axisY)}. Select a point to view its actual
          record.
        </title>
        {[0, 1, 2, 3, 4].map((tick) => (
          <g key={tick}>
            <line
              x1="60"
              x2="640"
              y1={45 + tick * 47.5}
              y2={45 + tick * 47.5}
              stroke="#e8eeea"
              strokeDasharray="4 5"
            />
            <text
              x="48"
              y={50 + tick * 47.5}
              textAnchor="end"
              className="svg-label"
            >
              {number(yMax - ((yMax - yMin) * tick) / 4)}
            </text>
            <text
              x={60 + tick * 145}
              y="257"
              textAnchor="middle"
              className="svg-label"
            >
              {number(xMin + ((xMax - xMin) * tick) / 4)}
            </text>
          </g>
        ))}
        {finite.map((point) => (
          <circle
            key={point.record_id}
            cx={x(point.x)}
            cy={y(point.y)}
            r="4.5"
            fill={
              point.risk_band ? colors[point.risk_band] || "#879a90" : "#94a89d"
            }
            fillOpacity=".75"
            className="matrix-point"
            tabIndex={0}
            role="button"
            aria-label={`${point.record_id}, ${pretty(axisX)} ${number(point.x)}, ${pretty(axisY)} ${number(point.y)}, ${point.risk_band ? point.risk_band + " model risk" : "not scored"}`}
            onClick={() => onSelect(point.record_id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(point.record_id);
              }
            }}
          >
            <title>
              {point.record_id} ·{" "}
              {point.risk_score === null
                ? "Not scored"
                : percent(point.risk_score) + " uncalibrated score"}
            </title>
          </circle>
        ))}
        <text
          x="350"
          y="283"
          textAnchor="middle"
          className="svg-label axis-title"
        >
          {pretty(axisX)}
        </text>
        <text x="63" y="22" className="svg-label axis-title">
          {pretty(axisY)} · dataset units
        </text>
      </svg>
      <p className="chart-caption">
        {number(finite.length)} actual record points shown, bounded to 500.
        Generated record IDs are local row references.
      </p>
    </div>
  );
}
