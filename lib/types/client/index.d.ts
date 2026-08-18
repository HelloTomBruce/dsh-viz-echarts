/** Browser plugin: owns the `viz_chart` tool card through the keyed
 * `tool.call.toolview` seat, re-deriving the chart spec from the logged
 * `tool/call` arguments (live and replay alike), and still folds legacy
 * pre-0.2 `viz/render` events into keyed Chat nodes for old session logs. */
import type { ConversationNodeDefinition, ClientContext } from '@deepseek-ai/dsh-client-runtime/client';
import { type VizChartSpec } from '../spec.ts';
/** Durable payload of the legacy `viz/render` session event. */
interface VizRenderEventData {
    readonly vizId: string;
    readonly spec: VizChartSpec;
}
declare module '@deepseek-ai/dsh-session/types' {
    interface SessionEventMap {
        /** Legacy chart event (pre-0.2); retained so old logs still fold. */
        'viz/render': VizRenderEventData;
    }
}
/** Final keyed Chat payload: one fully-resolved chart spec. */
export type VizChatData = VizChartSpec;
declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
    interface ChatNodeDataMap {
        /** One declarative chart, rendered as a canvas. */
        'viz-chart': VizChatData;
    }
}
interface VizState {
    readonly spec: VizChartSpec;
}
/** Single-event business: one legacy `viz/render` event is one chart node. */
export declare const vizChartDefinition: ConversationNodeDefinition<VizState>;
export declare const inject: string[];
/** Register the legacy fold, its Chat renderer, and the viz_chart tool card. */
export declare function apply(ctx: ClientContext): void;
export {};
//# sourceMappingURL=index.d.ts.map