import React from 'react';
import { ChartColumn } from 'lucide-react';

export interface ChartBarData {
  day?: number;
  label?: string;
  value: number;
  isCurrent?: boolean;
}

interface BarChartProps {
  title: string;
  data: ChartBarData[];
  color?: 'teal' | 'red';
  periodLabel?: string;
  description?: string;
}

const format = (value: number) => value.toLocaleString('ar-EG-u-nu-latn', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('ar-EG-u-nu-latn', { notation: 'compact', maximumFractionDigits: 1 });

/** Rounds the axis up so its four gridline steps land on readable numbers (30, 120, 75 ألف) instead of 27.5 or 186,375. */
function niceScale(max: number) {
  if (max <= 0) return { top: 4, step: 1 };
  const raw = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].map(f => f * magnitude).find(candidate => candidate >= raw) ?? raw;
  const rounded = magnitude >= 1 ? Math.ceil(step) : step;
  return { top: rounded * 4, step: rounded };
}

/** Design-map bar chart: sage columns, accent for the current/hovered column, real labels only. */
export const BarChartComponent: React.FC<BarChartProps> = ({
  title,
  data,
  color = 'teal',
  periodLabel = '30 يوم',
  description,
}) => {
  const values = data.map((d) => (Number.isFinite(d.value) ? d.value : 0));
  const maxValue = Math.max(...values, 0);
  const { top: scale, step } = niceScale(maxValue);
  const totalValue = values.reduce((acc, curr) => acc + curr, 0);
  const avgValue = format(totalValue / (data.length || 1));
  const tickText = (value: number) => (scale >= 10_000 ? compact.format(value) : format(value));
  const ticks = [4, 3, 2, 1, 0].map((n) => tickText(n * step));
  const label = (item: ChartBarData, idx: number) => String(item.label ?? item.day ?? idx + 1);
  const labelEvery = Math.max(1, Math.ceil(data.length / 8));
  const lastIndex = data.length - 1;
  // The last column is always labelled, so a periodic label too close to it is dropped to avoid "29 30".
  const showLabel = (idx: number) => idx === lastIndex || (idx % labelEvery === 0 && lastIndex - idx >= Math.ceil(labelEvery / 2));

  return (
    <section className="ui-panel" aria-label={title}>
      <div className="ui-panel-head">
        <div>
          <h2 className="ui-panel-title"><ChartColumn aria-hidden size={18} />{title}</h2>
          <p className="ui-panel-desc">{description ?? <>متوسط لكل عمود: <strong className="tabular">{avgValue}</strong></>}</p>
        </div>
        {periodLabel && <span className={`ui-badge ${color === 'red' ? 'is-error' : 'is-neutral'}`}>{periodLabel}</span>}
      </div>

      {data.length === 0 ? (
        <div className="ui-empty"><span className="ui-empty-symbol"><ChartColumn aria-hidden /></span><h3>لا توجد قراءات في هذه الفترة</h3></div>
      ) : (
        <div className="ui-chart">
          <div className="ui-chart-axis" aria-hidden>{ticks.map((tick, i) => <span key={i}>{tick}</span>)}</div>
          <div className="ui-chart-plot">
            {data.map((item, idx) => {
              const heightPercent = Math.max(0, Math.round((values[idx] / scale) * 1000) / 10);
              const current = item.isCurrent ?? idx === lastIndex;
              return (
                <div key={idx} className="ui-chart-col" tabIndex={0} style={{ '--h': `${heightPercent}%` } as React.CSSProperties}>
                  <span className="ui-chart-tip" aria-hidden>{format(values[idx])}</span>
                  <div
                    role="img"
                    aria-label={`${label(item, idx)}: ${item.value}`}
                    title={`${label(item, idx)}: ${item.value}`}
                    className={`ui-chart-bar ${current ? 'is-current' : ''}`}
                    style={{ height: `${heightPercent}%`, '--d': `${idx * 22}ms`, ...(color === 'red' ? { background: current ? 'var(--error)' : 'color-mix(in srgb, var(--error) 28%, var(--surface))' } : {}) } as React.CSSProperties}
                  />
                </div>
              );
            })}
          </div>
          <div className="ui-chart-labels" aria-hidden>
            {data.map((item, idx) => <span key={idx}>{showLabel(idx) ? label(item, idx) : ''}</span>)}
          </div>
        </div>
      )}

      <div className="ui-panel-foot">
        <span>{data.length ? `${label(data[0], 0)} — ${label(data[lastIndex], lastIndex)}` : 'لا توجد فترة'}</span>
        <strong className="tabular" style={{ color: 'var(--text)' }}>{`الإجمالي: ${format(totalValue)}`}</strong>
      </div>
    </section>
  );
};
