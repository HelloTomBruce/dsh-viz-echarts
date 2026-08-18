/**
 * ECharts-backed renderer for viz specs. This module owns the echarts module
 * registration (tree-shaken `echarts/core` — the tsdown client bundle inlines
 * it, since only react is external in the dsh web loader) and the
 * VizChartSpec → ECharts option mapping. The React component owns mount and
 * unmount via `createVizChart`; the spec itself stays renderer-agnostic.
 *
 * The mapping is curatorial: the model fills data, this file picks every
 * presentation default once (palette, grid, tooltip, axis behavior).
 */
import type { ComposeOption } from 'echarts/core';
import type { BarSeriesOption, GaugeSeriesOption, HeatmapSeriesOption, LineSeriesOption, PieSeriesOption, RadarSeriesOption, ScatterSeriesOption } from 'echarts/charts';
import type { GraphicComponentOption, GridComponentOption, LegendComponentOption, RadarComponentOption, TitleComponentOption, TooltipComponentOption, VisualMapComponentOption } from 'echarts/components';
import type { VizChartSpec } from '../spec.ts';
/** Renderer palette, ordered for categorical distinction. */
export declare const VIZ_PALETTE: readonly ["#3b82f6", "#e05260", "#22a06b", "#e8a13a", "#8b5cf6", "#0ea5a5", "#d6539b", "#7a8a2f"];
export type VizChartOption = ComposeOption<BarSeriesOption | LineSeriesOption | PieSeriesOption | RadarSeriesOption | GaugeSeriesOption | ScatterSeriesOption | HeatmapSeriesOption | GridComponentOption | LegendComponentOption | TitleComponentOption | TooltipComponentOption | RadarComponentOption | VisualMapComponentOption | GraphicComponentOption>;
/** Map a declarative viz spec onto a complete ECharts option. */
export declare function buildChartOption(spec: VizChartSpec): VizChartOption;
export interface VizChartHandle {
    dispose(): void;
}
/**
 * Mount a chart for `spec` onto `el` and keep it sized to the element.
 * Returns a handle whose `dispose` tears down both the observer and the
 * echarts instance. DPR is handled by echarts itself.
 */
export declare function createVizChart(el: HTMLElement, spec: VizChartSpec): VizChartHandle;
//# sourceMappingURL=chart.d.ts.map