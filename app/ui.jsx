'use client';

import Link from 'next/link';
import { useState } from 'react';
import { shorten, walletHref } from './ledger';

export function Icon({ name, className = '' }) {
  return <svg className={`icon ${className}`} aria-hidden="true"><use href={`/icons.svg#${name}`} /></svg>;
}

export function Brand({ small = false }) {
  const size = small ? 24 : 36;
  return (
    <Link className="brand" href="/" aria-label="KirikScan — главная">
      <img src="/mark.svg" width={size} height={size} alt="" />
      <span>Kirik<span className="brand-accent">Scan</span></span>
    </Link>
  );
}

export function Message({ icon = 'info', title, children, retry }) {
  return (
    <div className="message" role="status">
      <span className="icon-tile"><Icon name={icon} /></span>
      <strong>{title}</strong>
      {children && <div>{children}</div>}
      {retry && <button className="button" onClick={retry}>Повторить</button>}
    </div>
  );
}

export function LoadError({ retry }) {
  return <Message title="Не удалось загрузить данные" retry={retry}>Проверьте подключение и попробуйте снова</Message>;
}

export function Copy({ value, label }) {
  const [state, setState] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState('Скопировано');
    } catch {
      setState('Не удалось скопировать');
    }
  }

  return (
    <span className="copy-wrap">
      <button type="button" className="icon-button" aria-label={`Скопировать: ${label}`} title={state || 'Скопировать'} onClick={copy}>
        <Icon name={state === 'Скопировано' ? 'check' : 'copy'} />
      </button>
      <span className="sr-only" role="status">{state}</span>
    </span>
  );
}

export function Address({ value, full = false }) {
  if (!value) return '—';
  return <Link className={`identifier ${full ? 'full' : ''}`} title={value} href={walletHref(value)}>{full ? value : shorten(value)}</Link>;
}
