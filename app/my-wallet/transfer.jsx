'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { Scanner } from './qr';
import { api, isAddress, kir, operationHref, percent, shorten } from '../ledger';
import { walletApi } from './vault';

const rejected = new Set(['insufficient_balance', 'invalid_amount', 'amount_below_minimum',
  'self_transfer', 'wallet_not_found', 'invalid_credentials', 'invalid_transfer', 'validation_error',
  'ledger_limit', 'wallet_upgrade_required']);

export default function Transfer({ session, persist, onBusy, onSent }) {
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [review, setReview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { pending, address } = session.data;
  const onRead = useCallback(value => {
    setRecipient(value);
    setError('');
    setResult(null);
  }, []);

  function updateBusy(value) {
    setBusy(value);
    onBusy(value);
  }

  async function prepare(event) {
    event.preventDefault();
    setError('');
    const target = recipient.trim();
    const normalized = amount.trim().replace(',', '.');
    if (!isAddress(target) || target === address) {
      setError('Введите адрес другого кошелька: 128 цифр');
      return;
    }
    if (!/^\d{1,20}(?:\.\d{1,8})?$/.test(normalized) || !/[1-9]/.test(normalized)) {
      setError('Введите положительную сумму с точностью до 8 знаков после запятой');
      return;
    }
    updateBusy(true);
    try {
      const quote = await api(`/v1/market/quote?amount_kir=${encodeURIComponent(normalized)}`);
      setReview({ recipient: target, amount: quote.gross_kir, quote });
    } catch (cause) {
      setError(cause.status === 422 ? 'Сумма не подходит для перевода с текущей комиссией' : 'Не удалось рассчитать комиссию');
    } finally { updateBusy(false); }
  }

  async function send() {
    updateBusy(true);
    setError('');
    const transfer = pending ?? { recipient: review.recipient, amount: review.amount, key: crypto.randomUUID() };
    try {
      if (!pending) {
        await persist({ ...session.data, pending: transfer });
        setReview(null);
      }
    } catch (cause) {
      setError(cause.message);
      updateBusy(false);
      return;
    }

    try {
      const operation = await walletApi('transfer', { address, hash: session.hash, pending: transfer });
      setResult(operation);
      setRecipient('');
      setAmount('');
      onSent();
    } catch (cause) {
      if (!rejected.has(cause.code)) {
        setError('Результат ещё не подтверждён. Повторите проверку: используется тот же ключ, сумма не спишется повторно');
        updateBusy(false);
        return;
      }
      setError(cause.message);
    }

    try { await persist({ ...session.data, pending: null }); }
    catch { setError('Не удалось обновить локальное хранилище. Откройте кошелёк заново, чтобы проверить перевод'); }
    finally { updateBusy(false); }
  }

  return <section className="wallet-form">
    <h2>Отправить KIR</h2>
    {result && <div className="transfer-result" role="status">
      <strong>Перевод выполнен</strong>
      <Link className="text-link" href={operationHref(result.operation_hash)}>Открыть операцию</Link>
    </div>}
    {pending ? <>
      <p>Перевод на {kir(pending.amount)} для {shorten(pending.recipient)} ожидает проверки</p>
      <button className="primary" disabled={busy} onClick={send}>{busy ? 'Проверяем…' : 'Проверить перевод'}</button>
    </> : review ? <div className="transfer-review">
      <dl className="data-list">
        <div className="data-line"><dt>Получатель</dt><dd className="full"><code>{review.recipient}</code></dd></div>
        <div className="data-line"><dt>Спишется</dt><dd>{kir(review.quote.gross_kir)}</dd></div>
        <div className="data-line"><dt>Комиссия ({percent(review.quote.fee_percent)})</dt><dd>{kir(review.quote.fee_burned_kir)}</dd></div>
        <div className="data-line"><dt>Получатель получит</dt><dd>{kir(review.quote.credited_kir)}</dd></div>
      </dl>
      <p>Комиссия рассчитана на момент проверки</p>
      <div className="wallet-profile-actions">
        <button type="button" className="primary" onClick={send} disabled={busy}>{busy ? 'Отправляем…' : 'Подтвердить перевод'}</button>
        <button type="button" className="button" onClick={() => setReview(null)} disabled={busy}>Изменить</button>
      </div>
    </div> : <form onSubmit={prepare}>
      <label className="field">Адрес получателя<textarea className="recipient" rows={recipient.length > 40 ? 6 : 2} value={recipient} onChange={(event) => setRecipient(event.target.value)} inputMode="numeric" autoComplete="off" placeholder="128 цифр" required /></label>
      {!busy && <Scanner address={address} onRead={onRead} />}
      <label className="field">Сумма в KIR<input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" autoComplete="off" placeholder="0,00" required /></label>
      <button className="primary" disabled={busy}>{busy ? 'Рассчитываем…' : 'Проверить сумму'}</button>
    </form>}
    {error && <div className="search-error" role="status">{error}</div>}
  </section>;
}
