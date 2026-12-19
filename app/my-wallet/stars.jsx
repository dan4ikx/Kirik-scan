'use client';

import { useEffect, useState } from 'react';
import { api, date, kir, percent, rub } from '../ledger';
import { walletApi } from './vault';

const starFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const stars = value => value == null ? '—' : `${starFormat.format(value)} Stars`;
function units(value) {
  const [whole, fraction = ''] = String(value).split('.');
  return BigInt(whole + fraction.padEnd(8, '0'));
}

function Star() {
  return <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="20" fill="#392d17" />
    <path fill="#ffc342" d="M20 5 24.7 15 36 16.4 27.7 24 30 35 20 29.4 10 35 12.3 24 4 16.4 15.3 15Z"/>
    <path fill="#ffe299" d="M20 5V21L4 16.4 15.3 15Z"/>
    <path fill="#ed9822" d="M20 21 36 16.4 27.7 24 30 35Z"/>
  </svg>;
}

function useLive(path, delay = 0) {
  const [state, setState] = useState({});
  useEffect(() => {
    if (!path) { setState({}); return; }
    const controller = new AbortController();
    let loading = false;
    async function update() {
      if (loading) return;
      loading = true;
      try {
        const data = await api(path, controller.signal);
        if (!controller.signal.aborted) setState({ path, data });
      } catch (error) {
        if (!controller.signal.aborted) setState({ path, error });
      } finally { loading = false; }
    }
    const first = setTimeout(update, delay);
    const timer = setInterval(update, 5000);
    return () => { controller.abort(); clearTimeout(first); clearInterval(timer); };
  }, [path, delay]);
  return path && state.path === path ? state : {};
}

export function useMarket() {
  return useLive('/v1/stars/market');
}

export function StarsAsset({ profile, hidden, market }) {
  const price = market.data?.price_rub_per_star;
  return <div className="asset stars-asset">
    <Star />
    <div><strong>Telegram Stars</strong><small>{price ? `${rub(price)} за 1 Star` : 'Stars'}</small>
      {!hidden && profile?.stars_expires_at && <small>Сгорят {date(profile.stars_expires_at)}</small>}
    </div>
    <div><strong>{hidden ? '•••• Stars' : stars(profile?.balance_stars)}</strong>
      <small>{hidden ? '•••• ₽' : price && profile?.balance_stars != null ? `≈ ${rub(price * profile.balance_stars)}` : '—'}</small>
      {!hidden && Number(profile?.reserved_stars) > 0 && <small>В резерве: {stars(profile.reserved_stars)}</small>}
    </div>
  </div>;
}

function Activity({ address, hash, refresh }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    let active = true;
    walletApi('activity', { address, hash }).then(
      data => { if (active) setItems(data.items); },
      () => { if (active) setItems(null); }
    );
    return () => { active = false; };
  }, [address, hash, refresh]);
  if (!items) return <p>История Stars недоступна</p>;
  if (!items.length) return null;
  return <div className="star-history">
    <h3>Последние операции</h3>
    {items.map(item => <div className="trade-line" key={item.operation_hash}>
      <span>{item.direction === 'buy' ? 'Покупка' : item.direction === 'sell' ? 'Продажа' : 'Сгорание'}
        <small>{date(item.created_at)}</small></span>
      <strong>{stars(item.amount_stars)}{item.direction && <small>{kir(item.debited_kir ?? item.credited_kir)}</small>}</strong>
    </div>)}
  </div>;
}

export function Exchange({ session, persist, market, profile, hidden, refresh, busy, setBusy, onTrade }) {
  const { address, pendingTrade } = session.data;
  const [direction, setDirection] = useState(pendingTrade?.order.direction ?? 'buy');
  const [amount, setAmount] = useState(pendingTrade?.order.amount_stars ?? '1');
  const [review, setReview] = useState(null);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const buy = direction === 'buy';
  const normalized = amount.trim().replace(',', '.');
  const valid = /^\d{1,17}(\.\d{1,2})?$/.test(normalized) && /[1-9]/.test(normalized);
  const enabled = market.data?.exchange_enabled;
  const live = useLive(valid && enabled && !pendingTrade && !review
    ? `/v1/stars/quote?stars=${normalized}&direction=${direction}` : null, 250);
  const fixed = pendingTrade?.quote ?? review;
  const quote = fixed ?? live.data;
  const total = quote?.debited_kir ?? quote?.credited_kir;
  const balance = buy ? profile?.balance_kir : profile?.balance_stars;
  const short = quote && balance != null && units(balance) < units(buy ? total : quote.amount_stars);
  const warning = market.error ? 'Нет связи с биржей' : enabled === false ? 'Обмен временно отключён' :
    !valid ? 'Введите от 0,01 Stars, до двух знаков после запятой' :
    live.error ? (live.error.status === 422 ? 'Сумма вне допустимого диапазона' : 'Котировка недоступна') :
    short ? `Недостаточно ${buy ? 'KIR' : 'Stars'}` : '';

  function reset() {
    setError('');
    setReceipt(null);
    setReview(null);
  }

  async function execute() {
    setBusy(true);
    setError('');
    const trade = pendingTrade ?? {
      key: crypto.randomUUID(), quote,
      order: { direction, amount_stars: quote.amount_stars, [buy ? 'max_debit_kir' : 'min_credit_kir']: total },
    };
    try {
      if (!pendingTrade) await persist({ ...session.data, pendingTrade: trade });
      setReview(null);
      try {
        const result = await walletApi('exchange', { address, hash: session.hash, pending: trade });
        setReceipt(result);
        onTrade();
      } catch (cause) {
        if (!cause.status || cause.status >= 500 && cause.code !== 'stars_exchange_disabled') {
          setError('Нет подтверждения. Повторите запрос с тем же ключом, чтобы завершить обмен без двойного списания.');
          return;
        }
        setError(cause.code === 'stars_price_changed' ? 'Курс изменился. Проверьте новую сумму.' : cause.message);
      }
      await persist({ ...session.data, pendingTrade: null });
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }

  return <section className="wallet-form star-market">
    <header><Star /><div><h2>Stars / KIR</h2>
      <small>{rub(market.data?.price_rub_per_star)} за 1 Star · каждые 5 с</small></div></header>
    {!fixed && <>
      <div className="segmented wallet-switch" role="group" aria-label="Направление обмена">
        {['buy', 'sell'].map(side => <button key={side} disabled={busy} aria-pressed={direction === side}
          onClick={() => { reset(); setDirection(side); }}>{side === 'buy' ? 'Купить' : 'Продать'}</button>)}
      </div>
      <label className="field">Количество Stars
        <input inputMode="decimal" maxLength={20} value={amount} placeholder="0,01"
          onChange={e => { reset(); setAmount(e.target.value); }} />
      </label>
      {!hidden && <div className="trade-line"><small>Доступно: {buy ? kir(balance) : stars(balance)}</small>
        {!buy && Number(balance) > 0 && <button className="text-link" onClick={() => { reset(); setAmount(balance); }}>Продать всё</button>}
      </div>}
    </>}
    {fixed && <h3>{pendingTrade ? 'Обмен ждёт подтверждения' : 'Проверьте условия'}</h3>}
    <div className="star-quote">
      <div className="trade-line"><span>{buy ? 'Получите' : 'Отдадите'}</span><strong>{stars(quote?.amount_stars)}</strong></div>
      <div className="trade-line"><span>Комиссия {percent(quote?.fee_percent ?? market.data?.fee_percent)}</span><strong>{kir(quote?.fee_kir)}</strong></div>
      <div className="trade-line"><span>{buy ? 'Спишется до' : 'Получите от'}</span><strong>{kir(total)}</strong></div>
    </div>
    {market.data?.inactivity_days > 0 && <p>Stars сгорают через {market.data.inactivity_days} дн. после последнего обмена или подтверждённого вывода.</p>}
    {receipt && <div className="transfer-result" role="status">
      {receipt.direction === 'buy' ? 'Куплено' : 'Продано'} {stars(receipt.amount_stars)} за {kir(receipt.debited_kir ?? receipt.credited_kir)}
    </div>}
    {(error || (!pendingTrade && warning)) && <p className="search-error" role="alert">{error || warning}</p>}
    <button className="primary" disabled={busy || (!pendingTrade && (!quote || !enabled || balance == null || !!warning))}
      onClick={() => { if (fixed) execute(); else { reset(); setReview(quote); } }}>
      {busy ? 'Обмен…' : pendingTrade ? 'Повторить запрос' : fixed ? 'Подтвердить обмен' : buy ? 'Купить Stars' : 'Продать Stars'}
    </button>
    {review && <button className="button" disabled={busy} onClick={reset}>Изменить</button>}
    {!hidden && <Activity address={address} hash={session.hash} refresh={refresh} />}
  </section>;
}
