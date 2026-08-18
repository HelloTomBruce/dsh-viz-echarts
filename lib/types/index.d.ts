/**
 * The model-facing `viz_chart` tool. It validates a declarative chart spec
 * and returns a compact textual confirmation to the model; rendering is the
 * client half's concern. The spec itself needs no plugin-owned persistence:
 * the harness logs the call as a standard `tool/call` event (arguments and
 * all), and the Web Client owns that call's card through the keyed
 * `tool.call.toolview` seat, re-deriving the spec from the logged arguments
 * with the same `parseSpec`/`validateSpec` pair. A session containing charts
 * therefore replays on ANY harness build — no unknown event types, no
 * ignorable-marker workaround.
 * @module dsh-viz-echarts
 */
import type { Context } from "@deepseek-ai/cordis";
export declare const name = "viz";
export declare const inject: string[];
export declare function apply(ctx: Context): void;
export type { VizChartSpec, VizSeries } from "./spec.ts";
//# sourceMappingURL=index.d.ts.map