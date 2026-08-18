/**
 * The model-facing `viz_chart` tool. It validates a declarative chart spec,
 * persists it as a durable `viz/render` session event (so the Web Client
 * conversation node can render it live AND on replay), and returns a compact
 * textual confirmation to the model. Rendering is not this package's concern:
 * the client plugin folds `viz/render` into a keyed Chat node.
 *
 * The tool's parameter surface is flat (the DSL cannot express per-kind
 * conditional requiredness); `parseSpec` narrows the flat arguments into the
 * discriminated VizChartSpec union and `validateSpec` enforces the per-kind
 * cross-field rules.
 * @module dsh-viz-echarts
 */
import type { Context } from "@deepseek-ai/cordis";
export declare const name = "viz";
export declare const inject: string[];
export declare function apply(ctx: Context): void;
export type { VizChartSpec, VizRenderEventData, VizSeries } from "./spec.ts";
//# sourceMappingURL=index.d.ts.map