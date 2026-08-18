/** Browser plugin: owns the `viz_chart` tool card through the keyed
 * `tool.call.toolview` seat, re-deriving the chart spec from the logged
 * `tool/call` arguments (live and replay alike), and still folds legacy
 * pre-0.2 `viz/render` events into keyed Chat nodes for old session logs. */
import { useEffect, useMemo, useRef } from 'react';
import { createElement } from 'react';
import { parseSpec } from "../spec.js";
import { createVizChart } from "./chart.js";
/** Single-event business: one legacy `viz/render` event is one chart node. */
export const vizChartDefinition = {
    kind: 'viz-chart',
    target: 'chat',
    match: event => event.type === 'viz/render'
        ? { id: event.data.vizId, role: 'start' }
        : null,
    start: (_context, match) => {
        if (match.event.type !== 'viz/render')
            throw new Error('viz-chart start requires viz/render');
        return { spec: match.event.data.spec };
    },
    // Single-event family: nothing updates a chart once rendered.
    update: context => context.state,
    buildViewNode: (context) => {
        if (context.start === undefined || context.state === undefined)
            return null;
        return {
            key: context.key,
            kind: 'viz-chart',
            id: context.id,
            target: 'chat',
            anchorSeq: context.start.event.seq,
            location: context.start.location,
            visibility: 'visible',
            data: context.state.spec,
        };
    },
};
/* ------------------------------------------------------------------------
 * Shared chart frame.
 * --------------------------------------------------------------------- */
const CHART_HEIGHT = 300;
function ChartFrame({ spec }) {
    const hostRef = useRef(null);
    useEffect(() => {
        const host = hostRef.current;
        if (host === null)
            return;
        // createVizChart owns echarts init + resize observer; dispose tears both down.
        const handle = createVizChart(host, spec);
        return () => { handle.dispose(); };
    }, [spec]);
    return createElement('div', {
        style: {
            margin: '8px 0',
            padding: '4px 8px 8px',
            border: '1px solid var(--dsh-border, #e3e6ea)',
            borderRadius: '8px',
            background: 'var(--dsh-surface, #ffffff)',
            overflow: 'hidden',
        },
    }, createElement('div', {
        ref: hostRef,
        style: { width: '100%', minWidth: 220, height: CHART_HEIGHT },
    }));
}
/** Legacy chat-node renderer: adapt the keyed Chat node to the shared frame. */
function VizChartView({ node }) {
    return createElement(ChartFrame, { spec: node.data });
}
/* ------------------------------------------------------------------------
 * Current path: the viz_chart tool card IS the chart.
 * --------------------------------------------------------------------- */
/** Raw args live on the running call; the settled node backfills them from the in-window tool/call. */
function argsRawOf(block) {
    return 'kind' in block ? block.call?.argsRaw ?? undefined : block.argsRaw;
}
/** Compact presentationMeta written by the host (fallback label source). */
function metaTitleOf(block) {
    if (!('kind' in block))
        return undefined;
    const meta = block.meta;
    if (typeof meta !== 'object' || meta === null)
        return undefined;
    const title = meta.title;
    return typeof title === 'string' ? title : undefined;
}
/** Re-derive the chart spec from the logged call arguments on the shared parse path. */
function specFromBlock(block) {
    const argsRaw = argsRawOf(block);
    if (argsRaw === undefined) {
        return { error: metaTitleOf(block) ?? 'Chart arguments unavailable (call scrolled out of the window)' };
    }
    try {
        return { spec: parseSpec(JSON.parse(argsRaw)) };
    }
    catch (error) {
        return { error: `viz_chart: ${error.message}` };
    }
}
/** The `viz_chart` tool card: render the chart, or a quiet one-line fallback. */
function VizChartToolView({ block }) {
    const parsed = useMemo(() => specFromBlock(block), [block]);
    if ('error' in parsed) {
        return createElement('div', {
            style: {
                margin: '4px 0',
                padding: '6px 10px',
                border: '1px solid var(--dsh-border, #e3e6ea)',
                borderRadius: '8px',
                color: 'var(--dsh-text-secondary, #6b7280)',
                fontSize: '12px',
            },
        }, `Chart: ${parsed.error}`);
    }
    return createElement(ChartFrame, { spec: parsed.spec });
}
export const inject = ['conversationEvents', 'slots'];
/** Register the legacy fold, its Chat renderer, and the viz_chart tool card. */
export function apply(ctx) {
    ctx.conversationEvents.register(vizChartDefinition);
    ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
        name: 'conversation.chat.node',
        key: 'viz-chart',
    }, VizChartView));
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
        name: 'tool.call.toolview',
        key: 'viz_chart',
    }, VizChartToolView));
}
//# sourceMappingURL=index.js.map