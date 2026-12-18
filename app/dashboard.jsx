'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { date, percent, periods, RUB_FRACTION_DIGITS, rub, tickDate } from './ledger';
import { OperationList } from './operations';
import { useApi } from './use-api';
import { Icon, LoadError, Message } from './ui';

export default function Dashboard() {
  const market = useApi('/v1/market');
  const [period, setPeriod] = useState('7d');
  const history = useApi(`/v1/market/history?period=${period}`);
  const price = market.data?.price_rub;
  const values = history.data?.points.filter(point => point.price_rub != null);
  const change = values?.length > 1 && Number(values[0].price_rub) > 0
    ? (values.at(-1).price_rub / values[0].price_rub - 1) * 100 : null;

  return (
    <>
      <div className="market-grid">
        <section className="panel chart-panel" aria-labelledby="chart-title">
          <div className="panel-heading">
            <div><h2 id="chart-title"><img src="/mark.svg" alt="" width="26" height="26" /> Кирилик <span>KIR / RUB</span></h2>
              <div className="rate">{rub(price)} {change != null && <small className={change < 0 ? 'negative' : ''}>{change > 0 ? '+' : ''}{change.toFixed(2).replace('.', ',')} %</small>}</div>
            </div>
            <div className="segmented" role="group" aria-label="Период графика">
              {Object.entries(periods).map(([key, label]) =>
                <button type="button" key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>)}
            </div>
          </div>
          <div className="chart-body" aria-busy={history.loading}>
            {history.loading && <div className="chart-placeholder"><Message icon="trend" title="Загружаем историю" /></div>}
            {history.error && <div className="chart-placeholder"><LoadError retry={history.retry} /></div>}
            {history.data && <PriceChart key={period} data={history.data} />}
          </div>
          <div className="chart-footer">
            <span><i /> Цена 1 KIR</span>
            <span>{history.data ? `Срез: ${date(history.data.as_of)}` : 'Время: UTC'}</span>
          </div>
        </section>
        <section className="panel shortcuts">
          <div className="panel-heading"><h2>Мой кошелёк</h2><Link href="/my-wallet" aria-label="Открыть кошелёк"><Icon name="external" /></Link></div>
          <div className="wallet-actions">
            <Link href="/my-wallet?action=send"><span><Icon name="send" /></span>Отправить</Link>
            <Link href="/my-wallet?action=receive"><span><Icon name="receive" /></span>Получить</Link>
            <Link href="/my-wallet?action=profile"><span><Icon name="person" /></span>Профиль</Link>
          </div>
          <div className="metric">
            <span className="icon-tile"><Icon name="percent" /></span>
            <div>Комиссия за перевод<small>Сжигается при переводе</small></div><strong>{percent(market.data?.fee_percent)}</strong>
          </div>
          {market.error && <div className="metric-notice" role="status">Данные недоступны <button className="text-link" onClick={market.retry}>Повторить</button></div>}
        </section>
      </div>
      <OperationList title="Последние переводы" subtitle="Новые записи публичного журнала" preview />
    </>
  );
}

function PriceChart({ data }) {
  const id = useId();
  const [active, setActive] = useState(null);
  const { points, period } = data;
  const values = points.map(({ price_rub }) => price_rub == null ? null : Number(price_rub));
  const known = values.flatMap((value, index) => value != null && Number.isFinite(value) ? [{ index, value }] : []);
  const lastIndex = points.length - 1;
  const first = known[0];
  const last = known.at(-1);
  const x = (index) => index / Math.max(lastIndex, 1) * 100;
  const low = known.length ? Math.min(...known.map(({ value }) => value)) : 0;
  const high = known.length ? Math.max(...known.map(({ value }) => value)) : 1;
  const padding = high === low ? Math.abs(high) * 0.08 || 0.01 : (high - low) * 0.12;
  const bottom = Math.max(0, low - padding);
  const top = high + padding;
  const y = (value) => (1 - (value - bottom) / (top - bottom)) * 100;
  const indices = lastIndex > 0 ? [...new Set([0, 0.25, 0.5, 0.75, 1].map((fraction) => Math.round(lastIndex * fraction)))] : lastIndex === 0 ? [0] : [];
  const runs = [];
  for (const point of known) {
    if (!runs.length || runs.at(-1).at(-1).index + 1 !== point.index) runs.push([]);
    runs.at(-1).push(point);
  }
  const selected = known.find(({ index }) => index === active);

  function onPointer(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const index = Math.round((event.clientX - rect.left) / rect.width * lastIndex);
    setActive(known.reduce((nearest, point) =>
      Math.abs(point.index - index) < Math.abs(nearest.index - index) ? point : nearest).index);
  }

  function onKey(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const index = known.findIndex((point) => point.index === (active ?? last.index));
    setActive(known[Math.max(0, Math.min(known.length - 1, index + (event.key === 'ArrowLeft' ? -1 : 1)))].index);
  }

  return (
    <div className={`price-chart${first ? ' has-data' : ''}`}>
      {first && <div className="price-axis" aria-hidden="true">
        {[1, 2 / 3, 1 / 3, 0].map((fraction) => {
          const value = bottom + (top - bottom) * fraction;
          const maxDigits = Math.max(2, Math.min(RUB_FRACTION_DIGITS, 1 - Math.floor(Math.log10(top - bottom))));
          return <span key={fraction}>{Intl.NumberFormat('ru-RU', { maximumFractionDigits: maxDigits }).format(value)}</span>;
        })}
      </div>}
      <div className="plot-column">
        <div className="plot" tabIndex={first ? 0 : undefined}
          aria-label={first ? 'График цены. Стрелки влево и вправо переключают точки' : undefined}
          onPointerMove={first ? onPointer : undefined} onPointerDown={first ? onPointer : undefined}
          onPointerLeave={() => setActive(null)} onKeyDown={first ? onKey : undefined}
          onFocus={() => { if (last) setActive(last.index); }} onBlur={() => setActive(null)}>
          {!first && <Message icon="trend" title="История цены пока пуста">График появится после расчёта первой цены</Message>}
          {first && <>
            {known.length === 1 && <span className="price-guide" style={{ top: `${y(first.value)}%` }} />}
            <svg className="curve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id={id} x2="0" y2="1" gradientUnits="objectBoundingBox">
                <stop stopColor="var(--accent)" stopOpacity=".19" /><stop offset="1" stopColor="var(--accent)" stopOpacity=".01" />
              </linearGradient></defs>
              {runs.map((run) => {
                const line = run.map(({ index, value }, i) => `${i ? 'L' : 'M'}${x(index)},${y(value)}`).join(' ');
                return (
                  <g key={run[0].index}>
                    <path fill={`url(#${id})`} d={`${line} L${x(run.at(-1).index)},100 L${x(run[0].index)},100 Z`} />
                    <path className="chart-line" d={line} />
                  </g>
                );
              })}
            </svg>
            {runs.filter((run) => run.length === 1 && run[0] !== last).map(([point]) =>
              <span key={point.index} className="chart-point" style={{ left: `${x(point.index)}%`, top: `${y(point.value)}%` }} />)}
            <span className="chart-point" style={{ left: `${x(last.index)}%`, top: `${y(last.value)}%` }} />
            {selected && <>
              <span className="chart-cursor" style={{ left: `${x(selected.index)}%` }} />
              <span className="chart-point" style={{ left: `${x(selected.index)}%`, top: `${y(selected.value)}%` }} />
            </>}
            <output className={`chart-tooltip${selected ? '' : ' sr-only'}`} aria-live="polite">
              {selected && <>{rub(points[selected.index].price_rub)} <small>{date(points[selected.index].starts_at)}</small></>}
            </output>
          </>}
        </div>
        <div className="time-axis" aria-hidden="true">
          {indices.map((index) => <time key={index} dateTime={points[index].starts_at}>{tickDate(points[index].starts_at, period)}</time>)}
        </div>
      </div>
    </div>
  );
}
