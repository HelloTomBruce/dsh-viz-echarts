/**
 * ECharts-backed renderer for viz specs. This module owns the echarts module
 * registration (tree-shaken `echarts/core` — the tsdown client bundle inlines
 * it, since only react is external in the dsh web loader) and the
 * VizChartSpec → ECharts option mapping. The React component owns mount and
 * unmount via `createVizChart`; the spec itself stays renderer-agnostic.
 *
 * The mapping is curatorial: the model fills data, this file picks every
 * presentation default once (palette, grid, tooltip, axis behavior).
 */

import * as echarts from 'echarts/core'
import {
  BarChart,
  GaugeChart,
  HeatmapChart,
  LineChart,
  PieChart,
  RadarChart,
  ScatterChart,
} from 'echarts/charts'
import {
  GraphicComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ComposeOption } from 'echarts/core'
import type {
  BarSeriesOption,
  GaugeSeriesOption,
  HeatmapSeriesOption,
  LineSeriesOption,
  PieSeriesOption,
  RadarSeriesOption,
  ScatterSeriesOption,
} from 'echarts/charts'
import type {
  GraphicComponentOption,
  GridComponentOption,
  LegendComponentOption,
  RadarComponentOption,
  TitleComponentOption,
  TooltipComponentOption,
  VisualMapComponentOption,
} from 'echarts/components'
import type {
  VizBarLineSpec,
  VizChartSpec,
  VizGaugeSpec,
  VizHeatmapSpec,
  VizPieSpec,
  VizRadarSpec,
  VizScatterSpec,
  VizSeries,
} from '../spec.ts'

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  RadarChart,
  GaugeChart,
  ScatterChart,
  HeatmapChart,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  MarkLineComponent,
  RadarComponent,
  VisualMapComponent,
  GraphicComponent,
  CanvasRenderer,
])

/** Renderer palette, ordered for categorical distinction. */
export const VIZ_PALETTE = [
  '#3b82f6', '#e05260', '#22a06b', '#e8a13a',
  '#8b5cf6', '#0ea5a5', '#d6539b', '#7a8a2f',
] as const

const THRESHOLD_COLOR = '#e05260'
const HEATMAP_RANGE = ['#eff6ff', '#3b82f6'] as const

export type VizChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | RadarSeriesOption
  | GaugeSeriesOption
  | ScatterSeriesOption
  | HeatmapSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | TitleComponentOption
  | TooltipComponentOption
  | RadarComponentOption
  | VisualMapComponentOption
  | GraphicComponentOption
>

function formatValue(value: number, unit: string | undefined): string {
  const abs = Math.abs(value)
  const text = abs >= 1000
    ? value.toLocaleString('en-US', { maximumFractionDigits: 0 })
    : String(Math.round(value * 100) / 100)
  return unit === undefined ? text : `${text}${unit}`
}

/** Series colors: explicit spec color wins, else the palette cycles. */
function seriesColors(series: readonly { readonly color?: string }[]): string[] {
  return series.map((s, i) => s.color ?? VIZ_PALETTE[i % VIZ_PALETTE.length]!)
}

function hasLegend(spec: { readonly kind: string; readonly series: readonly unknown[] }): boolean {
  return spec.kind !== 'pie' && spec.kind !== 'heatmap' && spec.series.length > 1
}

function baseOption(
  spec: { readonly title: string; readonly kind: string; readonly series?: readonly unknown[] },
  legend = false,
): VizChartOption {
  return {
    title: { text: spec.title, left: 'center', top: 6 },
    ...(legend ? { legend: { bottom: 4, itemWidth: 12, itemHeight: 12 } } : {}),
  }
}

function cartesianOption(spec: VizBarLineSpec): VizChartOption {
  const horizontal = spec.horizontal === true
  const hasRightAxis = spec.series.some(s => s.axis === 'right')
  const series: Array<BarSeriesOption | LineSeriesOption> = spec.series.map(
    (s: VizSeries): BarSeriesOption | LineSeriesOption => {
      const shared = {
        name: s.name,
        // null gaps: line charts break the line (connectNulls stays false);
        // validateSpec already rejected nulls for bar.
        data: [...s.data],
        ...(hasRightAxis ? { [horizontal ? 'xAxisIndex' : 'yAxisIndex']: s.axis === 'right' ? 1 : 0 } : {}),
      }
      if (spec.kind === 'bar') {
        return {
          type: 'bar',
          ...shared,
          barMaxWidth: 36,
          ...(spec.stacked === true ? { stack: 'total' } : {}),
        }
      }
      return {
        type: 'line',
        ...shared,
        showSymbol: true,
        symbolSize: 5,
        ...(spec.fill === true ? { areaStyle: { opacity: 0.15 } } : {}),
      }
    },
  )
  // Reference lines (thresholds/targets) ride the first series' markLine.
  const thresholds = spec.thresholds
  if (thresholds !== undefined && thresholds.length > 0 && series[0] !== undefined) {
    series[0].markLine = {
      symbol: 'none',
      lineStyle: { type: 'dashed', color: THRESHOLD_COLOR },
      data: thresholds.map(t => ({
        ...(horizontal ? { xAxis: t.value } : { yAxis: t.value }),
        ...(t.color !== undefined ? { lineStyle: { color: t.color } } : {}),
        label: { formatter: t.label === undefined ? '{c}' : `${t.label}: {c}` },
      })),
    }
  }
  const categoryAxis = {
    type: 'category' as const,
    data: [...spec.labels],
  }
  const valueAxis = {
    type: 'value' as const,
    axisLabel: { formatter: (v: number) => formatValue(v, spec.unit) },
  }
  const valueAxes = hasRightAxis
    ? [valueAxis, { ...valueAxis, ...(horizontal ? { position: 'top' as const } : { position: 'right' as const }) }]
    : valueAxis
  return {
    ...baseOption(spec, hasLegend(spec)),
    color: seriesColors(spec.series),
    tooltip: {
      trigger: 'axis',
      valueFormatter: v => (typeof v === 'number' ? formatValue(v, spec.unit) : '—'),
    },
    grid: {
      left: 12,
      right: hasRightAxis && !horizontal ? 48 : 16,
      top: hasRightAxis && horizontal ? 48 : 40,
      bottom: hasLegend(spec) ? 34 : 12,
      containLabel: true,
    },
    xAxis: horizontal ? valueAxes : categoryAxis,
    yAxis: horizontal ? categoryAxis : valueAxes,
    series,
  }
}

function pieOption(spec: VizPieSpec): VizChartOption {
  const series = spec.series[0]
  const donut = spec.donut === true
  const data = series === undefined
    ? []
    : spec.labels.map((label, i) => ({
      name: label,
      value: series.data[i] ?? 0,
      // A spec-level color applies to the first slice only; other slices
      // cycle the palette.
      ...(series.color !== undefined && i === 0 ? { itemStyle: { color: series.color } } : {}),
    }))
  const total = series === undefined
    ? 0
    : series.data.reduce<number>((sum, v) => sum + (v ?? 0), 0)
  return {
    color: [...VIZ_PALETTE],
    title: { text: spec.title, left: 'center', top: 6 },
    tooltip: {
      trigger: 'item',
      valueFormatter: v => (typeof v === 'number' ? formatValue(v, spec.unit) : '—'),
    },
    // Donut: total in the center via a graphic text element.
    ...(donut
      ? {
        graphic: [{
          type: 'text' as const,
          left: 'center',
          top: 'middle',
          style: {
            text: formatValue(total, spec.unit),
            fontSize: 20,
            fontWeight: 600,
            fill: '#3a3f45',
            align: 'center' as const,
          },
        }],
      }
      : {}),
    series: [{
      type: 'pie',
      radius: donut ? ['45%', '68%'] : '62%',
      center: ['50%', '56%'],
      data,
      label: { formatter: '{b}: {d}%' },
    }],
  }
}

function gaugeOption(spec: VizGaugeSpec): VizChartOption {
  const min = spec.min ?? 0
  const max = spec.max ?? 100
  return {
    title: { text: spec.title, left: 'center', top: 6 },
    series: [{
      type: 'gauge',
      min,
      max,
      startAngle: 210,
      endAngle: -30,
      progress: { show: true, width: 14 },
      axisLine: { lineStyle: { width: 14, color: [[1, '#e3e6ea']] } },
      axisTick: { distance: -20, length: 5 },
      splitLine: { distance: -24, length: 8 },
      axisLabel: { distance: -34, fontSize: 10 },
      pointer: { width: 4 },
      anchor: { show: true, size: 10 },
      detail: {
        valueAnimation: false,
        fontSize: 24,
        offsetCenter: [0, '70%'],
        formatter: v => formatValue(v, spec.unit),
      },
      data: [{ value: spec.value }],
    }],
  }
}

function radarOption(spec: VizRadarSpec): VizChartOption {
  let dataMax = 0
  for (const s of spec.series) {
    for (const v of s.data) {
      if (v !== null && v > dataMax) dataMax = v
    }
  }
  const max = spec.max ?? (dataMax > 0 ? Math.ceil(dataMax * 1.1) : 1)
  return {
    ...baseOption(spec, hasLegend(spec)),
    color: seriesColors(spec.series),
    tooltip: { trigger: 'item' },
    radar: {
      indicator: spec.labels.map(name => ({ name, max })),
      radius: '62%',
      center: ['50%', '56%'],
    },
    series: [{
      type: 'radar',
      data: spec.series.map(s => ({
        name: s.name,
        value: s.data.map(v => v ?? 0),
        ...(s.color !== undefined
          ? { itemStyle: { color: s.color }, lineStyle: { color: s.color } }
          : {}),
      })),
    }],
  }
}

function scatterOption(spec: VizScatterSpec): VizChartOption {
  return {
    ...baseOption(spec, hasLegend(spec)),
    color: seriesColors(spec.series),
    tooltip: { trigger: 'item' },
    grid: { left: 12, right: 16, top: 40, bottom: hasLegend(spec) ? 34 : 12, containLabel: true },
    xAxis: {
      type: 'value',
      scale: true,
      ...(spec.xLabel !== undefined ? { name: spec.xLabel, nameLocation: 'middle' as const, nameGap: 26 } : {}),
    },
    yAxis: {
      type: 'value',
      scale: true,
      ...(spec.yLabel !== undefined ? { name: spec.yLabel } : {}),
      axisLabel: { formatter: (v: number) => formatValue(v, spec.unit) },
    },
    series: spec.series.map((s): ScatterSeriesOption => ({
      type: 'scatter',
      name: s.name,
      data: s.points.map(p => [...p]),
      symbolSize: 8,
    })),
  }
}

function heatmapOption(spec: VizHeatmapSpec): VizChartOption {
  const data: Array<[number, number, number]> = []
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  spec.values.forEach((row, y) => {
    row.forEach((v, x) => {
      if (v === null) return
      data.push([x, y, v])
      if (v < min) min = v
      if (v > max) max = v
    })
  })
  if (min > max) {
    min = 0
    max = 1
  }
  return {
    title: { text: spec.title, left: 'center', top: 6 },
    tooltip: {
      trigger: 'item',
      // p.value is [xIndex, yIndex, value]; map back to axis labels.
      formatter: p => {
        const v = (p as unknown as { value: [number, number, number] }).value
        const yLabel = spec.yLabels[v[1]] ?? String(v[1])
        const xLabel = spec.xLabels[v[0]] ?? String(v[0])
        return `${yLabel} ${xLabel}<br/>${formatValue(v[2], spec.unit)}`
      },
    },
    grid: { left: 12, right: 16, top: 40, bottom: 52, containLabel: true },
    xAxis: { type: 'category', data: [...spec.xLabels] },
    yAxis: { type: 'category', data: [...spec.yLabels] },
    visualMap: {
      min,
      max,
      calculable: false,
      orient: 'horizontal',
      left: 'center',
      bottom: 4,
      inRange: { color: [...HEATMAP_RANGE] },
      formatter: v => formatValue(typeof v === 'number' ? v : Number(v), spec.unit),
    },
    series: [{ type: 'heatmap', data }],
  }
}

/** Map a declarative viz spec onto a complete ECharts option. */
export function buildChartOption(spec: VizChartSpec): VizChartOption {
  switch (spec.kind) {
    case 'bar':
    case 'line': return cartesianOption(spec)
    case 'pie': return pieOption(spec)
    case 'gauge': return gaugeOption(spec)
    case 'radar': return radarOption(spec)
    case 'scatter': return scatterOption(spec)
    case 'heatmap': return heatmapOption(spec)
  }
}

export interface VizChartHandle {
  dispose(): void
}

/**
 * Mount a chart for `spec` onto `el` and keep it sized to the element.
 * Returns a handle whose `dispose` tears down both the observer and the
 * echarts instance. DPR is handled by echarts itself.
 */
export function createVizChart(el: HTMLElement, spec: VizChartSpec): VizChartHandle {
  const chart = echarts.init(el, null, { devicePixelRatio: window.devicePixelRatio || 1 })
  chart.setOption(buildChartOption(spec))
  const observer = new ResizeObserver(() => { chart.resize() })
  observer.observe(el)
  return {
    dispose() {
      observer.disconnect()
      chart.dispose()
    },
  }
}
