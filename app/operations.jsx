'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, date, kir, operationHref, shorten } from './ledger';
import { useApi } from './use-api';
import { Address, Icon, LoadError, Message } from './ui';

export function OperationList({ title, subtitle, address, preview = false }) {
  const query = new URLSearchParams({ limit: preview ? '5' : '20' });
  if (address) query.set('address', address);
  const path = `/v1/operations?${query}`;
  const feed = useApi(path);

  return (
    <section className="panel operations-panel" aria-labelledby="operations-title">
      <div className="panel-heading">
        <div>
          {address || preview ? <h2 id="operations-title">{title}</h2> : <h1 id="operations-title">{title}</h1>}
          <p>{subtitle}</p>
        </div>
        {preview && <Link className="button all-transfers" href="/operations" aria-label="Все переводы">Все <span>переводы</span><Icon name="arrow-right" /></Link>}
      </div>
      {feed.loading && <Message icon="activity" title="Загружаем переводы" />}
      {feed.error && <LoadError retry={feed.retry} />}
      {feed.data && <OperationRows key={path} initial={feed.data} path={path} address={address} preview={preview} />}
    </section>
  );
}

function OperationRows({ initial, path, address, preview }) {
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.next_before_id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const request = useRef(null);
  useEffect(() => () => request.current?.abort(), []);

  async function more() {
    if (cursor == null || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(false);
    try {
      const page = await api(`${path}&before_id=${encodeURIComponent(cursor)}`, controller.signal);
      if (controller.signal.aborted) return;
      setItems((current) => [...current, ...page.items]);
      setCursor(page.next_before_id);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <>
      <div className="table-wrap">
        <table>
          <thead><tr>
            <th scope="col">Операция</th>
            <th scope="col">Отправитель</th>
            <th scope="col">Получатель</th>
            <th scope="col">Зачислено</th>
            <th scope="col">Время</th>
          </tr></thead>
          <tbody>
            {items.map((item) => {
              const incoming = address && item.recipient === address;
              const direction = address ? (incoming ? 'Входящий перевод' : 'Исходящий перевод') : 'Перевод';
              return (
                <tr key={item.operation_hash}>
                  <td><div className="table-operation">
                    <span className="row-icon"><Icon name={address ? (incoming ? 'arrow-left' : 'arrow-right') : 'activity'} /></span>
                    <div>
                      <Link className="identifier" title={item.operation_hash} href={operationHref(item.operation_hash)}>#{item.id}</Link>
                      <small>{direction}</small>
                    </div>
                  </div></td>
                  <td>{item.sender === address ? <span title={address}>{shorten(address)}</span> : <Address value={item.sender} />}</td>
                  <td>{item.recipient === address ? <span title={address}>{shorten(address)}</span> : <Address value={item.recipient} />}</td>
                  <td className="amount">{kir(item.credited_kir)}</td>
                  <td><time dateTime={item.created_at}>{date(item.created_at)}</time></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!items.length && <Message icon="activity" title="Переводов пока нет">
        {address ? 'У этого кошелька нет публичных переводов' : 'Новые переводы появятся здесь после записи в журнал'}
      </Message>}
      {!preview && cursor != null && (
        <div className="list-footer">
          {error && <span className="search-error" role="status">Не удалось загрузить следующую страницу</span>}
          <button type="button" className="button" onClick={more} disabled={loading}>
            {loading ? 'Загружаем…' : error ? 'Повторить' : 'Показать ещё'}
          </button>
        </div>
      )}
    </>
  );
}
