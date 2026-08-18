/**
 * The declarative chart vocabulary shared by the `viz_chart` tool (host) and
 * the tool-card renderer (client). A spec is plain JSON: it crosses the tool
 * boundary as the call arguments, persists in the session log inside the
 * harness-owned `tool/call` event, and is re-rendered verbatim on replay, so
 * it must stay self-contained — no functions, no references to live state.
 *
 * Persistence note: charts ride the standard `tool/call` event (a known type
 * in every harness build) instead of a plugin-owned session event, so a log
 * containing charts replays on any harness — with the plugin installed the
 * call card renders as a chart, without it the card degrades to the generic
 * tool row. (Pre-0.2 builds emitted a custom `viz/render` event; the client
 * still folds those for old logs — see `client/index.ts`.)
 *
 * The spec is a discriminated union on `kind`. Evolution is additive only:
 * new kinds and new optional fields keep every previously logged call
 * replayable.
 */
/**
 * Narrow the flat DSL arguments into the discriminated spec union.
 * Throws on missing per-kind required fields; cross-field value rules are
 * left to {@link validateSpec}. Pure and host-free: the host validates at
 * execute time and the client re-derives the spec from the logged `tool/call`
 * arguments on the exact same path.
 */
export function parseSpec(raw) {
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
export function validateSpec(spec) {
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
//# sourceMappingURL=spec.js.map