'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useApi } from './use-api';
import { isAddress, isHash, isOperationId, operationHref, walletHref } from './ledger';
import { Icon } from './ui';

export function HeaderNav() {
  const pathname = usePathname();
  const health = useApi('/health');
  const status = health.loading ? 'Проверка API' : health.data?.status === 'ok' ? 'API на связи' : 'API недоступен';
  const operations = pathname === '/operations' || pathname.startsWith('/operations/');

  return (
    <>
      <nav aria-label="Основная навигация">
        <Link href="/" aria-current={pathname === '/' ? 'page' : undefined}>Обзор</Link>
        <Link href="/operations" aria-current={operations ? 'page' : undefined}>Операции</Link>
        <Link href="/my-wallet" aria-current={pathname === '/my-wallet' ? 'page' : undefined}>Мой кошелёк</Link>
      </nav>
      <div className={`status ${health.data?.status === 'ok' ? 'online' : health.error ? 'offline' : ''}`} role="status">
        <i aria-hidden="true" /><span>{status}</span>
      </div>
    </>
  );
}

export function SearchPanel() {
  const pathname = usePathname();
  const home = pathname === '/';
  const router = useRouter();
  const input = useRef(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    function shortcut(event) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      input.current?.focus();
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);

  function submit(event) {
    event.preventDefault();
    const term = query.trim();
    const number = term.replace(/^#\s*/, '');
    let href;
    if (isAddress(term)) href = walletHref(term);
    else if (isHash(term)) href = operationHref(term.toLowerCase());
    else if (isOperationId(number)) href = operationHref(number);
    else {
      setError(term ? 'Введите 128 цифр адреса, 256 символов хеша или положительный номер операции' : 'Введите адрес, хеш или номер операции');
      input.current.focus();
      return;
    }
    setError('');
    setQuery('');
    router.push(href);
  }

  return (
    <section className={`search-panel${home ? '' : ' compact'}`} aria-label="Поиск по журналу">
      {home && <div className="hero-art" aria-hidden="true" />}
      <div className="search-content">
        {home && <>
          <div className="eyebrow"><span />Публичный обозреватель</div>
          <h1>Обзор Кирилика</h1>
          <p>Курс к рублю, кошельки и переводы в одном месте</p>
        </>}
        <form role="search" onSubmit={submit} noValidate>
          <div className="search-box">
            <Icon name="search" />
            <input ref={input} type="search" id="query" placeholder="Адрес кошелька, хеш или номер операции"
              aria-label="Адрес кошелька, хеш или номер операции" aria-describedby={error ? 'search-error' : undefined}
              aria-invalid={error ? true : undefined} autoComplete="off" autoCapitalize="off" spellCheck={false}
              value={query} onChange={(event) => { setQuery(event.target.value); setError(''); }} />
            <kbd aria-hidden="true">/</kbd>
            <button type="submit" className="primary">Найти <Icon name="arrow-right" /></button>
          </div>
          {error && <div id="search-error" className="search-error" role="status">{error}</div>}
        </form>
      </div>
    </section>
  );
}
