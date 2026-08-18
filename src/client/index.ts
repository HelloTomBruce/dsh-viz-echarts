/** Browser plugin: owns the `viz_chart` tool card through the keyed
 * `tool.call.toolview` seat, re-deriving the chart spec from the logged
 * `tool/call` arguments (live and replay alike), and still folds legacy
 * pre-0.2 `viz/render` events into keyed Chat nodes for old session logs. */

import { useEffect, useMemo, useRef } from 'react'
import { createElement } from 'react'
import type {
  ChatConversationViewNode, ConversationNodeDefinition, ClientContext, ToolCallBlock,
} from '@deepseek-ai/dsh-client-runtime/client'
import type { ChatNodeViewProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import { parseSpec, type VizChartRawArgs, type VizChartSpec } from '../spec.ts'
import { createVizChart } from './chart.ts'

/* ------------------------------------------------------------------------
 * Legacy path: pre-0.2 builds persisted each chart as a custom `viz/render`
 * session event. Those events are no longer emitted (they break replay on
 * harness builds without this plugin), but old logs still carry them, so the
 * fold below keeps rendering them. The augmentation is type-level only.
 * --------------------------------------------------------------------- */

/** Durable payload of the legacy `viz/render` session event. */
interface VizRenderEventData {
  readonly vizId: string
  readonly spec: VizChartSpec
}

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /** Legacy chart event (pre-0.2); retained so old logs still fold. */
    'viz/render': VizRenderEventData
  }
}

/** Final keyed Chat payload: one fully-resolved chart spec. */
export type VizChatData = VizChartSpec

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ChatNodeDataMap {
    /** One declarative chart, rendered as a canvas. */
    'viz-chart': VizChatData
  }
}

interface VizState {
  readonly spec: VizChartSpec
}

/** Single-event business: one legacy `viz/render` event is one chart node. */
export const vizChartDefinition: ConversationNodeDefinition<VizState> = {
  kind: 'viz-chart',
  target: 'chat',
  match: event => event.type === 'viz/render'
    ? { id: event.data.vizId, role: 'start' }
    : null,
  start: (_context, match) => {
    if (match.event.type !== 'viz/render') throw new Error('viz-chart start requires viz/render')
    return { spec: match.event.data.spec }
  },
  // Single-event family: nothing updates a chart once rendered.
  update: context => context.state,
  buildViewNode: (context): ChatConversationViewNode | null => {
    if (context.start === undefined || context.state === undefined) return null
    return {
      key: context.key,
      kind: 'viz-chart',
      id: context.id,
      target: 'chat',
      anchorSeq: context.start.event.seq,
      location: context.start.location,
      visibility: 'visible',
      data: context.state.spec,
    }
  },
}

/* ------------------------------------------------------------------------
 * Shared chart frame.
 * --------------------------------------------------------------------- */

const CHART_HEIGHT = 300

function ChartFrame({ spec }: { spec: VizChartSpec }) {
  const hostRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const host = hostRef.current
    if (host === null) return
    // createVizChart owns echarts init + resize observer; dispose tears both down.
    const handle = createVizChart(host, spec)
    return () => { handle.dispose() }
  }, [spec])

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
  }))
}

/** Legacy chat-node renderer: adapt the keyed Chat node to the shared frame. */
function VizChartView({ node }: Pick<ChatNodeViewProps<'viz-chart'>, 'node'>) {
  return createElement(ChartFrame, { spec: node.data })
}

/* ------------------------------------------------------------------------
 * Current path: the viz_chart tool card IS the chart.
 * --------------------------------------------------------------------- */

/** Raw args live on the running call; the settled node backfills them from the in-window tool/call. */
function argsRawOf(block: ToolCallBlock): string | undefined {
  return 'kind' in block ? block.call?.argsRaw ?? undefined : block.argsRaw
}

/** Compact presentationMeta written by the host (fallback label source). */
function metaTitleOf(block: ToolCallBlock): string | undefined {
  if (!('kind' in block)) return undefined
  const meta = block.meta
  if (typeof meta !== 'object' || meta === null) return undefined
  const title = (meta as { title?: unknown }).title
  return typeof title === 'string' ? title : undefined
}

type ParsedChart =
  | { readonly spec: VizChartSpec }
  | { readonly error: string }

/** Re-derive the chart spec from the logged call arguments on the shared parse path. */
function specFromBlock(block: ToolCallBlock): ParsedChart {
  const argsRaw = argsRawOf(block)
  if (argsRaw === undefined) {
    return { error: metaTitleOf(block) ?? 'Chart arguments unavailable (call scrolled out of the window)' }
  }
  try {
    return { spec: parseSpec(JSON.parse(argsRaw) as VizChartRawArgs) }
  } catch (error) {
    return { error: `viz_chart: ${(error as Error).message}` }
  }
}

/** The `viz_chart` tool card: render the chart, or a quiet one-line fallback. */
function VizChartToolView({ block }: ToolCallViewProps) {
  const parsed = useMemo(() => specFromBlock(block), [block])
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
    }, `Chart: ${parsed.error}`)
  }
  return createElement(ChartFrame, { spec: parsed.spec })
}

export const inject = ['conversationEvents', 'slots']

/** Register the legacy fold, its Chat renderer, and the viz_chart tool card. */
export function apply(ctx: ClientContext): void {
  ctx.conversationEvents.register(vizChartDefinition)
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'viz-chart',
  }, VizChartView))
  ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
    name: 'tool.call.toolview',
    key: 'viz_chart',
  }, VizChartToolView))
}
