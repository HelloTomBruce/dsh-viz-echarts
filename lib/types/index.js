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
import { defineTool } from "@deepseek-ai/dsh-tools";
export const name = "viz";
export const inject = ["tools", "systemPrompt"];
/** Per-session chart id counters, keyed by the session object identity. */
const counters = new WeakMap();
function nextVizId(sessionKey) {
    const next = (counters.get(sessionKey) ?? 0) + 1;
    counters.set(sessionKey, next);
    return `viz-${next}`;
}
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
/**
 * Narrow the flat DSL arguments into the discriminated spec union.
 * Throws on missing per-kind required fields; cross-field value rules are
 * left to {@link validateSpec}.
 */
function parseSpec(raw) {
    const base = {
        title: raw.title,
        ...(raw.unit === undefined ? {} : { unit: raw.unit }),
    };
    const series = raw.series;
    switch (raw.kind) {
        case "bar":
        case "line": {
            if (raw.labels === undefined)
                throw new Error(`kind=${raw.kind} requires labels`);
            if (series === undefined)
                throw new Error(`kind=${raw.kind} requires series`);
            return {
                ...base,
                kind: raw.kind,
                labels: raw.labels,
                series,
                ...(raw.stacked === true ? { stacked: true } : {}),
                ...(raw.fill === true ? { fill: true } : {}),
                ...(raw.horizontal === true ? { horizontal: true } : {}),
                ...(raw.thresholds !== undefined && raw.thresholds.length > 0
                    ? { thresholds: raw.thresholds }
                    : {}),
            };
        }
        case "pie": {
            if (raw.labels === undefined)
                throw new Error("kind=pie requires labels");
            if (series === undefined)
                throw new Error("kind=pie requires series");
            return {
                ...base,
                kind: "pie",
                labels: raw.labels,
                series,
                ...(raw.donut === true ? { donut: true } : {}),
            };
        }
        case "gauge": {
            if (raw.value === undefined)
                throw new Error("kind=gauge requires value");
            return {
                ...base,
                kind: "gauge",
                value: raw.value,
                ...(raw.min === undefined ? {} : { min: raw.min }),
                ...(raw.max === undefined ? {} : { max: raw.max }),
            };
        }
        case "radar": {
            if (raw.labels === undefined)
                throw new Error("kind=radar requires labels");
            if (series === undefined)
                throw new Error("kind=radar requires series");
            return {
                ...base,
                kind: "radar",
                labels: raw.labels,
                series,
                ...(raw.max === undefined ? {} : { max: raw.max }),
            };
        }
        case "scatter": {
            if (raw.pointSeries === undefined)
                throw new Error("kind=scatter requires pointSeries");
            return {
                ...base,
                kind: "scatter",
                series: raw.pointSeries.map((s) => ({
                    name: s.name,
                    points: s.points.map((p) => [p[0], p[1]]),
                    ...(s.color === undefined ? {} : { color: s.color }),
                })),
                ...(raw.xLabel === undefined ? {} : { xLabel: raw.xLabel }),
                ...(raw.yLabel === undefined ? {} : { yLabel: raw.yLabel }),
            };
        }
        case "heatmap": {
            if (raw.xLabels === undefined)
                throw new Error("kind=heatmap requires xLabels");
            if (raw.yLabels === undefined)
                throw new Error("kind=heatmap requires yLabels");
            if (raw.values === undefined)
                throw new Error("kind=heatmap requires values");
            return {
                ...base,
                kind: "heatmap",
                xLabels: raw.xLabels,
                yLabels: raw.yLabels,
                values: raw.values,
            };
        }
    }
}
/** Validate labels + numeric series shared by bar/line/pie/radar. */
function checkLabeledSeries(spec, allowNull) {
    if (spec.labels.length === 0)
        return "labels must be non-empty";
    if (spec.labels.length > 64)
        return "labels is capped at 64 entries";
    if (spec.series.length === 0)
        return "series must be non-empty";
    if (spec.series.length > 8)
        return "series is capped at 8 entries";
    for (const series of spec.series) {
        if (series.data.length !== spec.labels.length) {
            return `series "${series.name}" has ${series.data.length} values but labels has ${spec.labels.length}`;
        }
        for (const value of series.data) {
            if (value === null) {
                if (!allowNull)
                    return `null gaps are line-chart only (series "${series.name}")`;
            }
            else if (typeof value !== "number" || !Number.isFinite(value)) {
                return `series "${series.name}" contains a non-finite or non-number value`;
            }
        }
    }
    return undefined;
}
/** Hand-check the cross-field rules the schema DSL cannot express. */
function validateSpec(spec) {
    if (spec.title.trim() === "")
        return "title must be non-empty";
    switch (spec.kind) {
        case "bar":
        case "line": {
            const invalid = checkLabeledSeries(spec, spec.kind === "line");
            if (invalid !== undefined)
                return invalid;
            if (spec.kind === "line" && spec.stacked === true)
                return "stacked is bar-chart only";
            if (spec.kind === "line" && spec.horizontal === true)
                return "horizontal is bar-chart only";
            if (spec.kind === "bar" && spec.fill === true)
                return "fill is line-chart only";
            for (const t of spec.thresholds ?? []) {
                if (!Number.isFinite(t.value))
                    return "threshold value must be a finite number";
            }
            return undefined;
        }
        case "pie": {
            const invalid = checkLabeledSeries(spec, false);
            if (invalid !== undefined)
                return invalid;
            if (spec.series.length > 1)
                return "pie renders one series; pass only the first";
            const series = spec.series[0];
            if (series !== undefined &&
                series.data.some((v) => typeof v === "number" && v < 0)) {
                return `pie values must be non-negative (series "${series.name}")`;
            }
            return undefined;
        }
        case "gauge": {
            if (!Number.isFinite(spec.value))
                return "gauge value must be a finite number";
            const min = spec.min ?? 0;
            const max = spec.max ?? 100;
            if (!(min < max))
                return "gauge min must be less than max";
            return undefined;
        }
        case "radar": {
            if (spec.labels.length < 3)
                return "radar needs at least 3 dimensions (labels)";
            const invalid = checkLabeledSeries(spec, false);
            if (invalid !== undefined)
                return invalid;
            if (spec.max !== undefined && spec.max <= 0)
                return "radar max must be positive";
            return undefined;
        }
        case "scatter": {
            if (spec.series.length === 0)
                return "pointSeries must be non-empty";
            if (spec.series.length > 8)
                return "pointSeries is capped at 8 entries";
            for (const series of spec.series) {
                if (series.points.length === 0)
                    return `point series "${series.name}" must be non-empty`;
                for (const point of series.points) {
                    if (!Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
                        return `point series "${series.name}" contains a non-finite coordinate`;
                    }
                }
            }
            return undefined;
        }
        case "heatmap": {
            if (spec.xLabels.length === 0)
                return "xLabels must be non-empty";
            if (spec.xLabels.length > 64)
                return "xLabels is capped at 64 entries";
            if (spec.yLabels.length === 0)
                return "yLabels must be non-empty";
            if (spec.yLabels.length > 24)
                return "yLabels is capped at 24 entries";
            if (spec.values.length !== spec.yLabels.length) {
                return `values has ${spec.values.length} rows but yLabels has ${spec.yLabels.length}`;
            }
            for (let y = 0; y < spec.values.length; y += 1) {
                const row = spec.values[y];
                if (row === undefined || row.length !== spec.xLabels.length) {
                    return `values row ${y} must have ${spec.xLabels.length} cells`;
                }
                for (const cell of row) {
                    if (cell !== null &&
                        (typeof cell !== "number" || !Number.isFinite(cell))) {
                        return `values row ${y} contains a non-finite or non-number cell`;
                    }
                }
            }
            return undefined;
        }
    }
}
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
                    vizId: { type: "string", required: true },
                    kind: { type: "string", required: true },
                    title: { type: "string", required: true },
                },
            },
            render: (_args, value) => [
                {
                    type: "text",
                    text: `Chart "${value.title}" (${value.kind}, id ${value.vizId}) rendered in the conversation.`,
                },
            ],
            // The full spec is replayable from the viz/render event; the card meta
            // carries a compact projection for the tool row itself.
            presentationMeta: (args, value) => ({
                vizId: value.vizId,
                kind: args.kind,
                title: args.title,
                series: (args.series ?? args.pointSeries ?? []).map((s) => s.name),
            }),
        },
        isConcurrencySafe: () => false,
        execute(args, exec) {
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
            if (!exec.agent) {
                // The chart is a durable per-session artifact; a non-agent caller has
                // no session log to hold it. Reject rather than silently no-op.
                throw new Error("viz_chart requires an owning agent session");
            }
            const vizId = nextVizId(exec.agent.session);
            // Engine-resolved location: the assembler derives the chat anchor from
            // the event's own position in the log, so no turn/step coordinates are
            // recorded here.
            const data = { vizId, spec };
            exec.agent.session.append("viz/render", data);
            return Promise.resolve({ vizId, kind: spec.kind, title: spec.title });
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