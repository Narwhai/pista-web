import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { BpmService } from '../../../services/bpm';
import { LibraryService } from '../../../services/library';

/* ── Shared types ─────────────────────────────────────────────────────── */

export interface TempoEntry {
  label: string;
  count: number;
  widthPercent: number;
}

export interface BpmPoint {
  bpm: number;
  count: number;
}

export interface TempoCategory {
  label: string;
  range: string;
  count: number;
  percent: number;
  startAngle: number;
  endAngle: number;
  arcPath: string;
  color: string;
  midAngle: number;
  labelX: number;
  labelY: number;
}

export interface HeatCell {
  bpm: number;
  count: number;
  intensity: number; // 0–1
}

export interface TempoStats {
  median: number;
  mean: number;
  mode: number;
  min: number;
  max: number;
  stdDev: number;
  total: number;
  p25: number;
  p75: number;
}

/* ── Area chart constants ─────────────────────────────────────────────── */

const CHART_W = 700;
const CHART_H = 200;
const PAD = { top: 16, right: 20, bottom: 32, left: 44 };
const PLOT_W = CHART_W - PAD.left - PAD.right;
const PLOT_H = CHART_H - PAD.top - PAD.bottom;

/* ── Donut chart constants ────────────────────────────────────────────── */

const DONUT_SIZE = 220;
const DONUT_CX = DONUT_SIZE / 2;
const DONUT_CY = DONUT_SIZE / 2;
const DONUT_R_OUTER = 95;
const DONUT_R_INNER = 58;

const CATEGORY_COLORS = [
  'var(--color-primary)',
  'var(--color-secondary)',
  'var(--color-accent)',
  'oklch(0.65 0.15 80)',   // warm amber
  'oklch(0.60 0.16 150)',  // teal
  'oklch(0.55 0.14 280)',  // violet
];

/* ── Heatmap constants ────────────────────────────────────────────────── */

const HEAT_CELL_W = 6;
const HEAT_CELL_H = 28;
const HEAT_GAP = 1;

@Component({
  selector: 'app-tempo-distribution',
  standalone: true,
  templateUrl: './tempo-distribution.html',
  styleUrl: './tempo-distribution.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TempoDistributionComponent {
  private bpm = inject(BpmService);
  private library = inject(LibraryService);

  private readonly distribution = this.bpm.distribution;

  /* ── Chart dimensions exposed to template ─────────────────────────── */

  readonly chartW = CHART_W;
  readonly chartH = CHART_H;
  readonly pad = PAD;
  readonly plotW = PLOT_W;
  readonly plotH = PLOT_H;
  readonly donutSize = DONUT_SIZE;

  /* ── 1. Horizontal bar chart (existing bucketed ranges) ───────────── */

  readonly entries = computed<TempoEntry[]>(() => {
    const dist = this.distribution();
    const order = [
      '0-59', '60-79', '80-99', '100-119',
      '120-139', '140-159', '160-179', '180-199', '200+',
    ];
    const maxCount = Math.max(0, ...order.map((l) => dist[l] ?? 0));
    return order.map((label) => {
      const count = dist[label] ?? 0;
      return { label, count, widthPercent: maxCount > 0 ? (count / maxCount) * 100 : 0 };
    });
  });

  readonly hasData = computed(() => this.entries().some((e) => e.count > 0));

  readonly coverageLabel = computed(() => {
    const s = this.bpm.status();
    if (!s || s.total === 0) return 'No BPM data yet';
    return `${s.analyzed}/${s.total} with BPM`;
  });

  /* ── Per-BPM frequency map (granular, from songs) ─────────────────── */

  private readonly bpmFrequency = computed<Map<number, number>>(() => {
    const freq = new Map<number, number>();
    for (const song of this.library.songs()) {
      if (song.bpm != null) {
        const rounded = Math.round(song.bpm);
        freq.set(rounded, (freq.get(rounded) ?? 0) + 1);
      }
    }
    return freq;
  });

  /** Sorted array of {bpm, count} covering every integer in the range. */
  private readonly bpmPoints = computed<BpmPoint[]>(() => {
    const freq = this.bpmFrequency();
    if (freq.size === 0) return [];
    const bpms = [...freq.keys()];
    const lo = Math.min(...bpms);
    const hi = Math.max(...bpms);
    const pts: BpmPoint[] = [];
    for (let b = lo; b <= hi; b++) {
      pts.push({ bpm: b, count: freq.get(b) ?? 0 });
    }
    return pts;
  });

  /* ── 2. Area / line chart ─────────────────────────────────────────── */

  readonly areaChartData = computed(() => {
    const pts = this.bpmPoints();
    if (pts.length < 2) return null;

    const maxCount = Math.max(...pts.map((p) => p.count));
    const bpmLo = pts[0].bpm;
    const bpmHi = pts[pts.length - 1].bpm;
    const bpmSpan = bpmHi - bpmLo || 1;

    const toX = (bpm: number) => PAD.left + ((bpm - bpmLo) / bpmSpan) * PLOT_W;
    const toY = (count: number) => PAD.top + PLOT_H - (count / maxCount) * PLOT_H;

    // Smoothed points for a nicer curve (simple moving average, window 3)
    const smoothed = pts.map((p, i) => {
      const lo = Math.max(0, i - 1);
      const hi = Math.min(pts.length - 1, i + 1);
      let sum = 0;
      let n = 0;
      for (let j = lo; j <= hi; j++) { sum += pts[j].count; n++; }
      return { bpm: p.bpm, count: sum / n };
    });

    // Line path
    const linePoints = smoothed.map((p) => `${toX(p.bpm)},${toY(p.count)}`);
    const linePath = `M${linePoints.join(' L')}`;

    // Area path (close to bottom)
    const areaPath = `${linePath} L${toX(smoothed[smoothed.length - 1].bpm)},${toY(0)} L${toX(smoothed[0].bpm)},${toY(0)} Z`;

    // X-axis ticks (every 10 or 20 BPM depending on range)
    const step = bpmSpan > 100 ? 20 : 10;
    const firstTick = Math.ceil(bpmLo / step) * step;
    const xTicks: { bpm: number; x: number }[] = [];
    for (let b = firstTick; b <= bpmHi; b += step) {
      xTicks.push({ bpm: b, x: toX(b) });
    }

    // Y-axis ticks
    const yStep = this.niceStep(maxCount, 4);
    const yTicks: { count: number; y: number }[] = [];
    for (let c = 0; c <= maxCount; c += yStep) {
      yTicks.push({ count: c, y: toY(c) });
    }

    return { linePath, areaPath, xTicks, yTicks, maxCount };
  });

  /* ── 3. Heatmap strip ─────────────────────────────────────────────── */

  readonly heatmapData = computed(() => {
    const pts = this.bpmPoints();
    if (pts.length === 0) return null;

    const maxCount = Math.max(...pts.map((p) => p.count));
    const cells: HeatCell[] = pts.map((p) => ({
      bpm: p.bpm,
      count: p.count,
      intensity: maxCount > 0 ? p.count / maxCount : 0,
    }));

    const totalW = cells.length * (HEAT_CELL_W + HEAT_GAP);

    // Tick labels every 20 BPM
    const bpmLo = pts[0].bpm;
    const bpmHi = pts[pts.length - 1].bpm;
    const step = 20;
    const firstTick = Math.ceil(bpmLo / step) * step;
    const ticks: { bpm: number; x: number }[] = [];
    for (let b = firstTick; b <= bpmHi; b += step) {
      const idx = b - bpmLo;
      ticks.push({ bpm: b, x: idx * (HEAT_CELL_W + HEAT_GAP) + HEAT_CELL_W / 2 });
    }

    return { cells, totalW, cellW: HEAT_CELL_W, cellH: HEAT_CELL_H, gap: HEAT_GAP, ticks };
  });

  /* ── 4. Donut chart ───────────────────────────────────────────────── */

  readonly donutData = computed<TempoCategory[]>(() => {
    const dist = this.distribution();
    const categories: { label: string; range: string; buckets: string[] }[] = [
      { label: 'Very Slow', range: '<80', buckets: ['0-59', '60-79'] },
      { label: 'Slow', range: '80–119', buckets: ['80-99', '100-119'] },
      { label: 'Moderate', range: '120–139', buckets: ['120-139'] },
      { label: 'Upbeat', range: '140–159', buckets: ['140-159'] },
      { label: 'Fast', range: '160–199', buckets: ['160-179', '180-199'] },
      { label: 'Very Fast', range: '200+', buckets: ['200+'] },
    ];

    const counts = categories.map((cat) =>
      cat.buckets.reduce((sum, b) => sum + (dist[b] ?? 0), 0),
    );
    const total = counts.reduce((a, b) => a + b, 0);
    if (total === 0) return [];

    let angle = -Math.PI / 2; // start at 12 o'clock
    const result: TempoCategory[] = [];

    for (let i = 0; i < categories.length; i++) {
      if (counts[i] === 0) continue;
      const pct = counts[i] / total;
      const sweep = pct * Math.PI * 2;
      const startAngle = angle;
      const endAngle = angle + sweep;
      const midAngle = startAngle + sweep / 2;

      const arcPath = this.describeArc(
        DONUT_CX, DONUT_CY,
        DONUT_R_OUTER, DONUT_R_INNER,
        startAngle, endAngle,
      );

      const labelR = DONUT_R_OUTER + 14;
      result.push({
        label: categories[i].label,
        range: categories[i].range,
        count: counts[i],
        percent: Math.round(pct * 100),
        startAngle, endAngle, arcPath,
        color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
        midAngle,
        labelX: DONUT_CX + Math.cos(midAngle) * labelR,
        labelY: DONUT_CY + Math.sin(midAngle) * labelR,
      });

      angle = endAngle;
    }

    return result;
  });

  /* ── 5. Statistics summary ────────────────────────────────────────── */

  readonly stats = computed<TempoStats | null>(() => {
    const songs = this.library.songs();
    const bpms = songs
      .filter((s) => s.bpm != null)
      .map((s) => Math.round(s.bpm!))
      .sort((a, b) => a - b);

    if (bpms.length === 0) return null;

    const n = bpms.length;
    const sum = bpms.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const median = n % 2 === 1
      ? bpms[Math.floor(n / 2)]
      : (bpms[n / 2 - 1] + bpms[n / 2]) / 2;

    // Mode
    const freq = this.bpmFrequency();
    let mode = bpms[0];
    let modeCount = 0;
    for (const [bpm, cnt] of freq) {
      if (cnt > modeCount) { mode = bpm; modeCount = cnt; }
    }

    // Standard deviation
    const variance = bpms.reduce((s, b) => s + (b - mean) ** 2, 0) / n;
    const stdDev = Math.sqrt(variance);

    // Percentiles
    const p25 = bpms[Math.floor(n * 0.25)];
    const p75 = bpms[Math.floor(n * 0.75)];

    return {
      median: Math.round(median),
      mean: Math.round(mean * 10) / 10,
      mode,
      min: bpms[0],
      max: bpms[n - 1],
      stdDev: Math.round(stdDev * 10) / 10,
      total: n,
      p25, p75,
    };
  });

  /* ── Helpers ──────────────────────────────────────────────────────── */

  /** Compute a nice round step for axis ticks. */
  private niceStep(max: number, targetTicks: number): number {
    const rough = max / targetTicks;
    const mag = Math.pow(10, Math.floor(Math.log10(rough)));
    const residual = rough / mag;
    let nice: number;
    if (residual <= 1.5) nice = 1;
    else if (residual <= 3) nice = 2;
    else if (residual <= 7) nice = 5;
    else nice = 10;
    return Math.max(1, nice * mag);
  }

  /** SVG arc path for a donut segment. */
  private describeArc(
    cx: number, cy: number,
    rOuter: number, rInner: number,
    startAngle: number, endAngle: number,
  ): string {
    const gap = 0.02; // small gap between segments
    const sa = startAngle + gap;
    const ea = endAngle - gap;
    if (ea <= sa) return '';

    const largeArc = ea - sa > Math.PI ? 1 : 0;

    const ox1 = cx + rOuter * Math.cos(sa);
    const oy1 = cy + rOuter * Math.sin(sa);
    const ox2 = cx + rOuter * Math.cos(ea);
    const oy2 = cy + rOuter * Math.sin(ea);
    const ix1 = cx + rInner * Math.cos(ea);
    const iy1 = cy + rInner * Math.sin(ea);
    const ix2 = cx + rInner * Math.cos(sa);
    const iy2 = cy + rInner * Math.sin(sa);

    return [
      `M${ox1},${oy1}`,
      `A${rOuter},${rOuter} 0 ${largeArc} 1 ${ox2},${oy2}`,
      `L${ix1},${iy1}`,
      `A${rInner},${rInner} 0 ${largeArc} 0 ${ix2},${iy2}`,
      'Z',
    ].join(' ');
  }

  /** Heatmap cell color: interpolate from base-300 → primary via oklch. */
  heatColor(intensity: number): string {
    // 0 → subdued / transparent, 1 → full primary
    if (intensity === 0) return 'var(--color-base-200)';
    const opacity = 0.15 + intensity * 0.85;
    return `color-mix(in oklch, var(--color-primary) ${Math.round(opacity * 100)}%, var(--color-base-200))`;
  }
}
