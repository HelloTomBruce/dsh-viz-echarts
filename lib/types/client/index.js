/** Browser plugin: folds durable `viz/render` events into a keyed Chat node
 * and registers the canvas renderer for it. */
import { useEffect, useRef } from 'react';
import { createElement } from 'react';
import { createVizChart } from "./chart.js";
/** Single-event business: one `viz/render` event is one chart node. */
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
const CHART_HEIGHT = 300;
function VizChartView({ node }) {
    const hostRef = useRef(null);
    useEffect(() => {
        const host = hostRef.current;
        if (host === null)
            return;
        // createVizChart owns echarts init + resize observer; dispose tears both down.
        const handle = createVizChart(host, node.data);
        return () => { handle.dispose(); };
    }, [node.data]);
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
export const inject = ['conversationEvents', 'slots'];
/** Register the viz Definition and the keyed Chat renderer. */
export function apply(ctx) {
    ctx.conversationEvents.register(vizChartDefinition);
    ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
        name: 'conversation.chat.node',
        key: 'viz-chart',
    }, VizChartView));
}
//# sourceMappingURL=index.js.map