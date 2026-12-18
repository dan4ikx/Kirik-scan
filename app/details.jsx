'use client';

import Link from 'next/link';
import { date, isHash, kir, percent, rub } from './ledger';
import { OperationList } from './operations';
import { useApi } from './use-api';
import { Address, Copy, Icon, LoadError, Message } from './ui';

function DataLine({ label, children, copy, full = false }) {
  return (
    <div className="data-line">
      <dt>{label}</dt>
      <dd className={full ? 'full' : undefined}>
        <div>{children}</div>
        {copy != null && <Copy value={String(copy)} label={label} />}
      </dd>
    </div>
  );
}

function DetailState({ request, label }) {
  if (request.loading) return <section className="panel"><Message title="Загружаем данные" /></section>;
  return (
    <section className="panel">
      {request.error?.status === 404
        ? <Message icon="search" title={`${label} не найден${label === 'Операция' ? 'а' : ''}`}>Проверьте введённые данные и повторите поиск</Message>
        : <LoadError retry={request.retry} />}
    </section>
  );
}

export function WalletPage({ address }) {
  const request = useApi(`/v1/wallets/${address}`);
  const wallet = request.data;
  if (!wallet) return <DetailState request={request} label="Кошелёк" />;

  return (
    <>
      <section className="panel detail-panel">
        <div className="panel-heading">
          <div><h1>Кошелёк</h1><p>Публичный профиль</p></div>
          <span className="icon-tile"><Icon name="wallet" /></span>
        </div>
        <div className="detail-summary">
          <span>Доступный баланс</span>
          <strong>{kir(wallet.balance_kir)}</strong>
          <span>{wallet.value_rub == null ? 'Рублёвая оценка пока недоступна' : `≈ ${rub(wallet.value_rub)}`}</span>
        </div>
        <dl className="data-list">
          <DataLine label="Адрес" copy={wallet.address} full><code>{wallet.address}</code></DataLine>
          <DataLine label="Открытый ключ" copy={wallet.public_key} full><code>{wallet.public_key}</code></DataLine>
          <DataLine label="Дата создания"><time dateTime={wallet.created_at}>{date(wallet.created_at)}</time></DataLine>
        </dl>
      </section>
      <OperationList address={address} title="История переводов" subtitle="Входящие и исходящие переводы" />
    </>
  );
}

const typeNames = { transfer: 'Перевод', topup: 'Пополнение', stars_sale: 'Продажа за Telegram Stars' };
const statusNames = { pending: 'Ожидает подтверждения', accepted: 'Подтверждена', declined: 'Отклонена', expired: 'Истёк срок подтверждения' };

export function OperationPage({ identifier }) {
  const request = useApi(`/v1/operations/${isHash(identifier) ? `by-hash/${identifier}` : identifier}`);
  const operation = request.data;
  if (!operation) return <DetailState request={request} label="Операция" />;
  const transfer = operation.type === 'transfer';

  return (
    <section className="panel detail-panel">
      <div className="panel-heading">
        <div>
          <h1>Операция{transfer ? ` #${operation.id}` : ''}</h1>
          <p>{typeNames[operation.type] ?? operation.type}</p>
        </div>
        <Link className="button" href="/operations"><Icon name="arrow-left" /> К журналу</Link>
      </div>
      {transfer && <div className="detail-summary"><span>Зачислено получателю</span><strong>{kir(operation.credited_kir)}</strong></div>}
      <dl className="data-list">
        <DataLine label="Хеш операции" copy={operation.operation_hash} full><code>{operation.operation_hash}</code></DataLine>
        <DataLine label="Время"><time dateTime={operation.created_at}>{date(operation.created_at)}</time></DataLine>
        {operation.status && <DataLine label="Статус">{statusNames[operation.status] ?? operation.status}</DataLine>}
        {operation.sender && <DataLine label={transfer ? 'Отправитель' : 'Кошелёк'} copy={operation.sender}><Address value={operation.sender} full /></DataLine>}
        {operation.recipient && <DataLine label={transfer ? 'Получатель' : 'Кошелёк'} copy={operation.recipient}><Address value={operation.recipient} full /></DataLine>}
        {transfer && <>
          <DataLine label="Сумма до комиссии">{kir(operation.gross_kir)}</DataLine>
          <DataLine label="Сожжено комиссией">{kir(operation.fee_burned_kir)} ({percent(operation.fee_percent)})</DataLine>
          <DataLine label="Цена Кирилика после перевода">{rub(operation.price_after_rub)}</DataLine>
          <DataLine label="Ключ повтора" copy={operation.request_id} full><code>{operation.request_id ?? '—'}</code></DataLine>
          <DataLine label="Подпись Ed25519" copy={operation.signature} full><code>{operation.signature ?? '—'}</code></DataLine>
        </>}
      </dl>
    </section>
  );
}
