/**
 * The declarative chart vocabulary shared by the `viz_chart` tool (host) and
 * the conversation-node renderer (client). A spec is plain JSON: it crosses
 * the tool boundary, persists in the session log as `viz/render`, and is
 * re-rendered verbatim on replay, so it must stay self-contained — no
 * functions, no references to live state.
 *
 * The spec is a discriminated union on `kind`. Evolution is additive only:
 * new kinds and new optional fields keep every previously logged event
 * replayable.
 */
/** Supported chart shapes. */
export type VizChartKind = 'bar' | 'line' | 'pie' | 'gauge' | 'radar' | 'scatter' | 'heatmap';
/** One named series of numbers, aligned with the spec's labels. */
export interface VizSeries {
    /** Series name, used in the legend and tooltips. */
    readonly name: string;
    /** Values aligned by index with the spec's labels; `null` gaps are line-only. */
    readonly data: readonly (number | null)[];
    /** Optional CSS color (hex/rgb/named); the renderer cycles a palette when absent. */
    readonly color?: string;
    /** bar/line only: bind this series to the right-hand y-axis (e.g. mixed units). */
    readonly axis?: 'left' | 'right';
}
/** A horizontal reference line on a bar/line chart (threshold, target, limit). */
export interface VizThreshold {
    /** Axis value where the line is drawn. */
    readonly value: number;
    /** Optional label shown at the line. */
    readonly label?: string;
    /** Optional CSS color; defaults to a warning red. */
    readonly color?: string;
}
interface VizSpecBase {
    /** Chart title shown above the plot. */
    readonly title: string;
    /** Optional unit suffix appended to values (e.g. "%", "kWh"). */
    readonly unit?: string;
}
/** Category chart: bars or lines over shared category labels. */
export interface VizBarLineSpec extends VizSpecBase {
    readonly kind: 'bar' | 'line';
    /** Category labels (x-axis ticks; y-axis ticks when `horizontal`). */
    readonly labels: readonly string[];
    /** One or more series. */
    readonly series: readonly VizSeries[];
    /** bar only: stack series instead of grouping them (part-to-whole per category). */
    readonly stacked?: boolean;
    /** line only: fill the area under the line. */
    readonly fill?: boolean;
    /** bar only: horizontal bars (better for long category labels / rankings). */
    readonly horizontal?: boolean;
    /** Optional reference lines (thresholds, targets, limits). */
    readonly thresholds?: readonly VizThreshold[];
}
/** Part-to-whole shares; renders the first series only. */
export interface VizPieSpec extends VizSpecBase {
    readonly kind: 'pie';
    /** Slice names. */
    readonly labels: readonly string[];
    /** Only the first series is rendered; values must be non-negative. */
    readonly series: readonly VizSeries[];
    /** Render as a donut with the total in the center. */
    readonly donut?: boolean;
}
/** Single-value KPI dial (e.g. PUE, SOC, load factor). */
export interface VizGaugeSpec extends VizSpecBase {
    readonly kind: 'gauge';
    /** The KPI value. */
    readonly value: number;
    /** Dial minimum; defaults to 0. */
    readonly min?: number;
    /** Dial maximum; defaults to 100. */
    readonly max?: number;
}
/** Multi-dimensional comparison over shared dimensions (labels). */
export interface VizRadarSpec extends VizSpecBase {
    readonly kind: 'radar';
    /** Dimension names (3–12); one indicator each. */
    readonly labels: readonly string[];
    /** One or more series; `null` gaps are not supported. */
    readonly series: readonly VizSeries[];
    /** Optional shared indicator maximum; defaults to the padded data maximum. */
    readonly max?: number;
}
/** One named series of (x, y) points. */
export interface VizPointSeries {
    /** Series name, used in the legend and tooltips. */
    readonly name: string;
    /** Points as [x, y] pairs. */
    readonly points: readonly (readonly [number, number])[];
    /** Optional CSS color; the renderer cycles a palette when absent. */
    readonly color?: string;
}
/** Correlation between two numeric variables. */
export interface VizScatterSpec extends VizSpecBase {
    readonly kind: 'scatter';
    readonly series: readonly VizPointSeries[];
    /** Optional x-axis name (e.g. "温度 ℃"). */
    readonly xLabel?: string;
    /** Optional y-axis name (e.g. "功率 kW"). */
    readonly yLabel?: string;
}
/** Matrix intensity over two category axes (e.g. hour-of-day × day-of-week). */
export interface VizHeatmapSpec extends VizSpecBase {
    readonly kind: 'heatmap';
    /** Column labels (x-axis). */
    readonly xLabels: readonly string[];
    /** Row labels (y-axis). */
    readonly yLabels: readonly string[];
    /** Rows aligned with `yLabels`, cells aligned with `xLabels`; `null` = no data. */
    readonly values: readonly (readonly (number | null)[])[];
}
/** A complete declarative chart description. */
export type VizChartSpec = VizBarLineSpec | VizPieSpec | VizGaugeSpec | VizRadarSpec | VizScatterSpec | VizHeatmapSpec;
/** Durable payload of the `viz/render` session event. */
export interface VizRenderEventData {
    /** Producer-owned stable id (viz-<n> per calling session). */
    readonly vizId: string;
    /** The chart to render. */
    readonly spec: VizChartSpec;
}
declare module '@deepseek-ai/dsh-session/types' {
    interface SessionEventMap {
        /**
         * Renders one declarative chart as a keyed Chat node.
         * @mode emit
         * @param data - stable identity, Turn/Step coordinates, and the full chart spec.
         */
        'viz/render': VizRenderEventData;
    }
}
export {};
//# sourceMappingURL=spec.d.ts.map