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
  const scale = maxValue > 0 ? maxValue : 1;
  const totalValue = values.reduce((acc, curr) => acc + curr, 0);
  const avgValue = format(totalValue / (data.length || 1));
  const ticks = [maxValue, maxValue * 0.75, maxValue * 0.5, maxValue * 0.25, 0].map((tick) => format(Math.round(tick)));
  const label = (item: ChartBarData, idx: number) => String(item.label ?? item.day ?? idx + 1);
  const labelEvery = Math.max(1, Math.ceil(data.length / 8));
  const lastIndex = data.length - 1;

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
            {data.map((item, idx) => <span key={idx}>{idx % labelEvery === 0 || idx === lastIndex ? label(item, idx) : ''}</span>)}
          </div>
        </div>
      )}

      <div className="ui-panel-foot">
        <span>{data.length ? `${label(data[0], 0)} — ${label(data[lastIndex], lastIndex)}` : 'لا توجد فترة'}</span>
        <strong className="tabular" style={{ color: 'var(--text)' }}>{`الإجمالي: ${totalValue.toLocaleString()}`}</strong>
      </div>
    </section>
  );
};
