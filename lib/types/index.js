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
import { defineTool } from "@deepseek-ai/dsh-tools";
import { parseSpec, validateSpec, } from "./spec.js";
export const name = "viz";
export const inject = ["tools", "systemPrompt"];
const SERIES_ITEMS = {
    type: "object",
    additionalProperties: false,
    properties: {
        name: {
            type: "string",
            required: true,
            description: "Series name shown in the legend.",
        },
        data: {
            type: "array",
            required: true,
            description: "Numbers aligned by index with labels. Use null for a gap (line charts only).",
            items: { type: "json", description: "A number, or null for a gap." },
        },
        color: {
            type: "string",
            description: 'Optional CSS color, e.g. "#e05260" or "rgb(32,128,96)".',
        },
        axis: {
            type: "string",
            enum: ["left", "right"],
            description: "bar/line only: bind this series to the right y-axis for mixed-unit overlays.",
        },
    },
};
const THRESHOLD_ITEMS = {
    type: "object",
    additionalProperties: false,
    properties: {
        value: {
            type: "number",
            required: true,
            description: "Axis value where the reference line is drawn.",
        },
        label: {
            type: "string",
            description: 'Optional label shown at the line, e.g. "告警阈值".',
        },
        color: {
            type: "string",
            description: "Optional CSS color; defaults to a warning red.",
        },
    },
};
const POINT_SERIES_ITEMS = {
    type: "object",
    additionalProperties: false,
    properties: {
        name: {
            type: "string",
            required: true,
            description: "Series name shown in the legend.",
        },
        points: {
            type: "array",
            required: true,
            description: "Points as [x, y] pairs, e.g. [[22, 410], [26, 455]].",
            items: {
                type: "array",
                description: "One [x, y] pair of finite numbers.",
                items: { type: "number" },
            },
        },
        color: { type: "string", description: "Optional CSS color." },
    },
};
const DESCRIPTION = `Render a chart in the conversation. Use this whenever the user asks you to visualize, plot, or chart data, or when a comparison/trend is much clearer as a picture than as a table. Do NOT use this for tabular lookups or a single number in prose (unless it is a KPI — use gauge).

Pick a kind and pass the fields it needs:
- bar: compare categories. Fields: labels + series. Options: stacked (part-to-whole per category), horizontal (rankings / long labels), thresholds (reference lines), series.axis:"right" (mixed units).
- line: trend over ordered categories. Fields: labels + series. Options: fill (area), thresholds, series.axis:"right". Only line tolerates null gaps in data.
- pie: part-to-whole shares of ONE series (first only, non-negative). Fields: labels + series. Option: donut (total shown in the center).
- gauge: one KPI value on a dial (PUE, SOC, load factor). Fields: value; optional min (default 0) and max (default 100).
- radar: multi-dimensional profile over 3–12 dimensions. Fields: labels (dimensions) + series; optional shared max.
- scatter: correlation between two numeric variables. Fields: pointSeries ([x, y] pairs); optional xLabel / yLabel.
- heatmap: intensity matrix over two category axes (e.g. hour-of-day x day-of-week). Fields: xLabels + yLabels + values (rows aligned with yLabels, cells with xLabels; null = no data).

Keep series small (labels <= 64, series <= 8) and prefer a clear title.`;
export function apply(ctx) {
    ctx.systemPrompt.section({
        name: "tool:viz_chart",
        order: 112,
        text: "Use the viz_chart tool to render charts inline in the conversation when the user asks for a visualization or when a chart communicates better than prose: bar (compare, stack, rank), line (trend, area, null gaps), pie/donut (shares), gauge (single KPI), radar (multi-dimension profile), scatter (correlation), heatmap (two-axis intensity matrix). Bar/line support threshold reference lines and right-axis series for mixed units. Keep series small (≤ 64 points) and prefer a clear title.",
    });
    ctx.tools.register(defineTool({
        name: "viz_chart",
        description: DESCRIPTION,
        parameters: {
            kind: {
                type: "string",
                required: true,
                enum: ["bar", "line", "pie", "gauge", "radar", "scatter", "heatmap"],
                description: "bar: compare categories. line: trend over ordered categories. pie: part-to-whole shares. gauge: single KPI dial. radar: multi-dimension profile. scatter: numeric correlation. heatmap: two-axis intensity matrix.",
            },
            title: {
                type: "string",
                required: true,
                description: "Chart title shown above the plot.",
            },
            unit: {
                type: "string",
                description: 'Optional unit suffix appended to values, e.g. "%" or "kWh".',
            },
            labels: {
                type: "array",
                description: "bar/line/pie/radar: category labels (x-axis ticks, slice names, or radar dimensions).",
                items: { type: "string" },
            },
            series: {
                type: "array",
                description: "bar/line/pie/radar: named numeric series, each aligned by index with labels.",
                items: SERIES_ITEMS,
            },
            stacked: {
                type: "boolean",
                description: "bar only: stack series instead of grouping them.",
            },
            fill: {
                type: "boolean",
                description: "line only: fill the area under the line.",
            },
            horizontal: {
                type: "boolean",
                description: "bar only: horizontal bars (rankings, long labels).",
            },
            donut: {
                type: "boolean",
                description: "pie only: render as a donut with the total in the center.",
            },
            thresholds: {
                type: "array",
                description: "bar/line only: reference lines (limits, targets, alert thresholds).",
                items: THRESHOLD_ITEMS,
            },
            value: { type: "number", description: "gauge only: the KPI value." },
            min: {
                type: "number",
                description: "gauge only: dial minimum (default 0).",
            },
            max: {
                type: "number",
                description: "gauge: dial maximum (default 100). radar: shared indicator maximum (default: padded data max).",
            },
            pointSeries: {
                type: "array",
                description: "scatter only: named series of [x, y] point pairs.",
                items: POINT_SERIES_ITEMS,
            },
            xLabel: {
                type: "string",
                description: 'scatter only: x-axis name, e.g. "温度 ℃".',
            },
            yLabel: {
                type: "string",
                description: 'scatter only: y-axis name, e.g. "功率 kW".',
            },
            xLabels: {
                type: "array",
                description: "heatmap only: column labels.",
                items: { type: "string" },
            },
            yLabels: {
                type: "array",
                description: "heatmap only: row labels.",
                items: { type: "string" },
            },
            values: {
                type: "array",
                description: "heatmap only: rows aligned with yLabels, cells aligned with xLabels; null = no data.",
                items: {
                    type: "array",
                    description: "One row of cells (numbers or null).",
                    items: {
                        type: "json",
                        description: "A number, or null for no data.",
                    },
                },
            },
        },
        output: {
            schema: {
                type: "object",
                additionalProperties: false,
                properties: {
                    kind: { type: "string", required: true },
                    title: { type: "string", required: true },
                },
            },
            render: (_args, value) => [
                {
                    type: "text",
                    text: `Chart "${value.title}" (${value.kind}) rendered in the conversation.`,
                },
            ],
            // The full spec is replayable from the tool/call arguments; the card
            // meta carries a compact projection for fallback presentation paths.
            presentationMeta: (args, value) => ({
                kind: value.kind,
                title: args.title,
                series: (args.series ?? args.pointSeries ?? []).map((s) => s.name),
            }),
        },
        isConcurrencySafe: () => false,
        execute(args) {
            let spec;
            try {
                spec = parseSpec(args);
            }
            catch (error) {
                throw new Error(`viz_chart: invalid spec — ${error.message}`);
            }
            const invalid = validateSpec(spec);
            if (invalid !== undefined)
                throw new Error(`viz_chart: invalid spec — ${invalid}`);
            return Promise.resolve({ kind: spec.kind, title: spec.title });
        },
        presentCall: (args) => ({
            card: "generic",
            title: `Chart: ${args.title}`,
            kind: "other",
            rawInput: args,
        }),
        presentResult: (args, result) => result.isError
            ? undefined
            : { card: "generic", title: `Chart: ${args.title}` },
    }));
}
//# sourceMappingURL=index.js.map