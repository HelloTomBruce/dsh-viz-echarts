/** Browser plugin: folds durable `viz/render` events into a keyed Chat node
 * and registers the canvas renderer for it. */
import type { ConversationNodeDefinition, ClientContext } from '@deepseek-ai/dsh-client-runtime/client';
import type { VizChartSpec } from '../spec.ts';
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
/** Single-event business: one `viz/render` event is one chart node. */
export declare const vizChartDefinition: ConversationNodeDefinition<VizState>;
export declare const inject: string[];
/** Register the viz Definition and the keyed Chat renderer. */
export declare function apply(ctx: ClientContext): void;
export {};
//# sourceMappingURL=index.d.ts.map