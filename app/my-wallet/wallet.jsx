'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { isAddress, kir, rub, shorten, walletHref } from '../ledger';
import { OperationList } from '../operations';
import { Copy, Icon, Message } from '../ui';
import { newVault, normalizeSeed, openVault, readVault, removeVault, saveVault, seedHash, walletApi } from './vault';
import Transfer from './transfer';
import { StarsAsset, Exchange, useMarket } from './stars';
import { Receive } from './qr';

export default function Wallet() {
  const [ready, setReady] = useState(false);
  const [stored, setStored] = useState(null);
  const [session, setSession] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState('');
  const currentAccess = useRef(null);

  useEffect(() => {
    try { setStored(readVault()); }
    catch { setError('Браузер заблокировал локальное хранилище'); }
    setReady(true);
  }, []);

  async function activate(access, data) {
    const hash = await seedHash(data.seed);
    currentAccess.current = access;
    setSession({ access, data, hash });
    setStored(access.version);
    setRestoring(false);
  }

  async function persist(access, data) {
    await activate(await saveVault(access, data), data);
  }

  function lock() {
    currentAccess.current = null;
    setSession(null);
    setStored(readVault());
  }

  async function forget() {
    await removeVault(session.access);
    currentAccess.current = null;
    setSession(null);
    setStored(null);
  }

  if (!ready || error) return <section className="panel"><Message title={error || 'Открываем хранилище'} /></section>;
  if (session) return <Account session={session} persist={(data) => persist(currentAccess.current, data)} lock={lock} forget={forget} />;
  if (stored && restoring) return <Setup persist={persist} replace={stored} cancel={() => setRestoring(false)} />;
  if (stored) return <Unlock stored={stored} activate={activate} refresh={() => setStored(readVault())} restore={() => setRestoring(true)} />;
  return <Setup persist={persist} />;
}

function PasswordField({ value, onChange, existing = false }) {
  return <label className="field">
    Локальный пароль{!existing && <small>Минимум 10 символов. Пароль защищает хранилище в этом браузере</small>}
    <input type="password" autoComplete={existing ? 'current-password' : 'new-password'}
      value={value} onChange={(event) => onChange(event.target.value)} required minLength={existing ? undefined : 10} />
  </label>;
}

function Unlock({ stored, activate, refresh, restore }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { access, data } = await openVault(stored, password);
      await activate(access, data);
    } catch {
      setError('Не удалось открыть хранилище. Проверьте локальный пароль');
      refresh();
    } finally { setBusy(false); }
  }

  return <section className="panel wallet-form">
    <span className="icon-tile"><Icon name="lock" /></span>
    <h1>Открыть кошелёк</h1>
    <p>Кошелёк сохранён в этом браузере. Введите локальный пароль, чтобы открыть его</p>
    <form onSubmit={submit}>
      <PasswordField existing value={password} onChange={setPassword} />
      {error && <div className="search-error" role="status">{error}</div>}
      <button className="primary" disabled={busy}>{busy ? 'Открываем…' : 'Открыть'}</button>
      <button type="button" className="button" onClick={restore} disabled={busy}>Восстановить из копии</button>
    </form>
  </section>;
}

function Setup({ persist, replace = null, cancel }) {
  const [mode, setMode] = useState(replace ? 'import' : 'create');
  const [password, setPassword] = useState('');
  const [address, setAddress] = useState('');
  const [seed, setSeed] = useState('');
  const [backup, setBackup] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function importBackup(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    try {
      if (file.size > 16384) throw new Error();
      const text = await file.text();
      const foundAddress = text.match(/^Адрес:\s*(\d{128})[ \t]*$/m)?.[1];
      const foundSeed = text.match(/^Сид-фраза:[ \t]*(.+)$/m)?.[1]?.trim();
      if (!foundAddress || !foundSeed) throw new Error();
      setAddress(foundAddress);
      setSeed(foundSeed);
    } catch { setError('Выберите TXT-файл резервной копии KirikScan'); }
  }

  async function start(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (!crypto.subtle) throw new Error('Откройте сайт через HTTPS или localhost');
      if (readVault() !== replace) throw new Error('Хранилище изменилось. Перезагрузите страницу');
      const access = await newVault(password, replace);
      if (mode === 'create') {
        const created = await walletApi('create');
        setBackup({ access, data: { address: created.address, seed: created.seed_phrase, publicKey: created.public_key } });
        setPassword('');
      } else {
        const cleanAddress = address.trim();
        const cleanSeed = normalizeSeed(seed);
        if (!isAddress(cleanAddress)) throw new Error('Адрес должен состоять из 128 цифр');
        if (!/^(?:[a-z]+ ){23}[a-z]+$/.test(cleanSeed)) throw new Error('Введите 24 английских слова сид-фразы');
        const profile = await walletApi('profile', { address: cleanAddress, hash: await seedHash(cleanSeed) });
        await persist(access, { address: cleanAddress, seed: cleanSeed, publicKey: profile.public_key });
      }
    } catch (cause) { setError(cause.status === 401 ? 'Адрес или сид-фраза не подошли' : cause.message); }
    finally { setBusy(false); }
  }

  function download() {
    const data = backup.data;
    const text = `KirikScan — резервная копия кошелька\n\nАдрес: ${data.address}\nСид-фраза: ${data.seed}\nОткрытый ключ: ${data.publicKey}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'kirik-wallet-backup.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function finish(event) {
    event.preventDefault();
    if (!saved) return;
    setBusy(true);
    setError('');
    try { await persist(backup.access, backup.data); }
    catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }

  if (backup) return <section className="panel wallet-form wallet-backup">
    <span className="icon-tile"><Icon name="lock" /></span>
    <h1>Сохраните резервную копию</h1>
    <p>Для восстановления нужны адрес и сид-фраза. Скачайте TXT или сделайте снимок этого блока и храните копию отдельно</p>
    <Secrets data={backup.data} />
    <form onSubmit={finish}>
      <button type="button" className="button" onClick={download}>Скачать TXT</button>
      <label className="checkbox"><input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} required /> Я сохранил адрес и сид-фразу</label>
      {error && <div className="search-error" role="status">{error}</div>}
      <button className="primary" disabled={busy || !saved}>Открыть кошелёк</button>
    </form>
  </section>;

  return <section className="panel wallet-form">
    <span className="icon-tile"><Icon name="wallet" /></span>
    <h1>{replace ? 'Восстановить кошелёк' : 'Мой кошелёк'}</h1>
    <p>{replace ? 'Введите адрес и сид-фразу или загрузите TXT-копию, затем задайте новый локальный пароль' : 'Отправляйте и получайте Кирилики прямо из обозревателя'}</p>
    {!replace && <div className="segmented wallet-switch" role="group" aria-label="Режим входа">
      <button type="button" disabled={busy} aria-pressed={mode === 'create'} onClick={() => { setMode('create'); setError(''); }}>Создать кошелёк</button>
      <button type="button" disabled={busy} aria-pressed={mode === 'import'} onClick={() => { setMode('import'); setError(''); }}>Восстановить</button>
    </div>}
    <form onSubmit={start}>
      {mode === 'import' && <>
        <label className="field">Адрес кошелька<input value={address} onChange={(event) => setAddress(event.target.value)} inputMode="numeric" autoComplete="off" required /></label>
        <label className="field">Сид-фраза<textarea value={seed} onChange={(event) => setSeed(event.target.value)} autoComplete="off" spellCheck={false} autoCapitalize="off" rows={3} required /></label>
        <label className="field">Или загрузите резервную копию TXT<input type="file" accept=".txt,text/plain" onChange={importBackup} /></label>
      </>}
      <PasswordField value={password} onChange={setPassword} />
      {replace && <label className="checkbox"><input type="checkbox" required /> Заменить сохранённую на этом устройстве копию</label>}
      {error && <div className="search-error" role="status">{error}</div>}
      <button className="primary" disabled={busy}>{busy ? 'Подождите…' : mode === 'create' ? 'Создать кошелёк' : 'Восстановить кошелёк'}</button>
      {replace && <button type="button" className="button" onClick={cancel} disabled={busy}>Назад</button>}
    </form>
  </section>;
}

function Secrets({ data }) {
  return <div className="secret-block">
    <div><strong>Адрес кошелька</strong><code>{data.address}</code><Copy value={data.address} label="адрес" /></div>
    <div><strong>Сид-фраза</strong><ol>{data.seed.split(' ').map((word, index) => <li key={index}>{word}</li>)}</ol>
      <Copy value={data.seed} label="сид-фраза" /></div>
    <div><strong>Открытый ключ</strong><code>{data.publicKey}</code></div>
  </div>;
}

const colors = ['#bcff36', '#ffa1cd', '#8cbbff', '#ffc36b', '#af98ff'];

function Avatar({ data }) {
  const bits = data.address.slice(-15);
  return <svg className="avatar" viewBox="0 0 7 7" aria-hidden="true">
    <rect width="7" height="7" fill={colors[data.color ?? 0]} />
    {Array.from({ length: 25 }, (_, i) => {
      const x = i % 5, y = Math.floor(i / 5);
      const index = y * 3 + Math.min(x, 4 - x);
      return (Number(bits[index]) + index * 7) % 10 >= 5 &&
        <rect key={i} x={x + 1} y={y + 1} width="1" height="1" fill="#171717" />;
    })}
  </svg>;
}

function Sheet({ children, close, busy, title }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <button className="icon-button dismiss" aria-label="Закрыть" disabled={busy} onClick={close}><Icon name="close" /></button>
    {children}
  </dialog>;
}

function Profile({ session, persist, forget, lock, busy, setBusy }) {
  const { data, access } = session;
  const [name, setName] = useState(data.name || 'Мой кошелёк');
  const [color, setColor] = useState(data.color ?? 0);
  const [task, setTask] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  function select(next) {
    setTask(next === task ? '' : next);
    setPassword('');
    setError('');
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (task === 'edit') {
        await persist({ ...data, name: name.trim(), color });
        select('');
      } else {
        try { await openVault(access.version, password); }
        catch { setError('Проверьте локальный пароль'); return; }
        if (task === 'remove') await forget();
        else select('secrets');
      }
    } catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  return <section className="wallet-form profile">
    <h2>Профиль</h2>
    <div className="identity">
      <Avatar data={task === 'edit' ? { ...data, color } : data} />
      <strong>{data.name || 'Мой кошелёк'}</strong>
      <div><Link href={walletHref(data.address)}>{shorten(data.address, 9)}</Link> <Copy value={data.address} label="адрес" /></div>
    </div>
    <button className="setting" disabled={busy} onClick={() => select('edit')}><Icon name="person" />Имя и аватар<Icon name="arrow-right" /></button>
    {task === 'edit' && <form onSubmit={submit}>
      <label className="field">Имя на этом устройстве<input required maxLength={28} value={name} onChange={e => setName(e.target.value)} /></label>
      <div className="colors">{colors.map((value, i) => <button type="button" key={value} style={{ background: value }} aria-label={`Цвет ${i + 1}`} aria-pressed={color === i} onClick={() => setColor(i)}>{i === color && <Icon name="check" />}</button>)}</div>
      <button className="primary" disabled={busy || !name.trim()}>Сохранить</button>
    </form>}
    <button className="setting" disabled={busy} onClick={() => select(task === 'secrets' ? '' : 'verify')}><Icon name="eye" />{task === 'secrets' ? 'Скрыть данные' : 'Данные для восстановления'}<Icon name="arrow-right" /></button>
    {task === 'secrets' && <Secrets data={data} />}
    {task !== 'verify' && <>
      <button className="setting" disabled={busy} onClick={lock}><Icon name="lock" />Заблокировать кошелёк</button>
      <button className="setting danger" disabled={busy || Boolean(data.pending || data.pendingTrade)} onClick={() => select('remove')}><Icon name="close" />Удалить с устройства</button>
    </>}
    {(task === 'verify' || task === 'remove') && <form onSubmit={submit}>
      <p>{task === 'remove' ? 'Локальная копия будет удалена. Для восстановления понадобятся адрес и сид-фраза.' : 'Никому не сообщайте сид-фразу. Она даёт полный доступ к кошельку.'}</p>
      <PasswordField existing value={password} onChange={setPassword} />
      <button className="primary" disabled={busy}>{task === 'remove' ? 'Удалить локальную копию' : 'Показать сид-фразу'}</button>
    </form>}
    {error && <p className="search-error" role="status">{error}</p>}
  </section>;
}

function Account({ session, persist, lock, forget }) {
  const { address, pending } = session.data;
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [view, show] = useState(() => {
    const action = new URLSearchParams(window.location.search).get('action');
    return session.data.pendingTrade ? 'exchange' : pending ? 'send' : ['send', 'receive', 'profile', 'exchange'].includes(action) ? action : '';
  });
  const [hidden, setHidden] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
  const market = useMarket();
  const trading = view === 'exchange';

  useEffect(() => {
    let current = true;
    let loading = false;
    function load() {
      if (loading) return;
      loading = true;
      walletApi('profile', { address, hash: session.hash }).then(
      (data) => { if (current) { setProfile(data); setProfileError(''); } },
      (cause) => { if (current) setProfileError(cause.message); },
      ).finally(() => { loading = false; });
    }
    load();
    const timer = trading && setInterval(load, 5000);
    return () => { current = false; clearInterval(timer); };
  }, [address, session.hash, refresh, trading]);

  return <>
    <section className="wallet-cover" aria-labelledby="wallet-title">
      <div className="wallet-cover-top">
        <button className="account-name" onClick={() => show('profile')}><Avatar data={session.data} />{session.data.name || 'Мой кошелёк'}</button>
        <button className="button" aria-label="Заблокировать" onClick={lock} disabled={transferBusy}><Icon name="lock" /><span>Заблокировать</span></button>
      </div>
      <div className="wallet-balance">
        <div>Доступный баланс <button className="icon-button" aria-label={hidden ? 'Показать баланс' : 'Скрыть баланс'} onClick={() => setHidden(!hidden)}><Icon name="eye" /></button></div>
        <h1 id="wallet-title">{hidden ? '•••• KIR' : kir(profile?.balance_kir)}</h1>
        <p>{hidden ? '•••• ₽' : profile?.value_rub == null ? 'Рублёвая оценка недоступна' : `≈ ${rub(profile.value_rub)}`}</p>
      </div>
      <div className="wallet-cover-bottom">
        <Link className="wallet-address" href={walletHref(address)} title={address}>{shorten(address, 10)}</Link><Copy value={address} label="адрес кошелька" />
        {pending && <span className="pending-label">Есть перевод на проверке</span>}
      </div>
    </section>
    {profileError && <div className="panel"><Message title="Не удалось обновить баланс" retry={() => setRefresh((value) => value + 1)}>{profileError}</Message></div>}
    <div className="wallet-actions" aria-label="Действия кошелька">
      <button type="button" aria-pressed={view === 'send'} disabled={transferBusy} onClick={() => show('send')}><span><Icon name="send" /></span>Отправить</button>
      <button type="button" aria-pressed={view === 'receive'} disabled={transferBusy} onClick={() => show('receive')}><span><Icon name="receive" /></span>Получить</button>
      <a href="#wallet-history"><span><Icon name="receipt" /></span>История</a>
      <button type="button" aria-pressed={view === 'profile'} disabled={transferBusy} onClick={() => show('profile')}><span><Icon name="person" /></span>Профиль</button>
    </div>
    {view && <Sheet title={{ exchange: 'Биржа Stars', send: 'Отправить KIR', receive: 'Получить KIR', profile: 'Профиль' }[view]} busy={transferBusy} close={() => show('')}>
      {trading && <Exchange {...{ session, persist, market, hidden, refresh }} profile={profileError ? null : profile}
        busy={transferBusy} setBusy={setTransferBusy} onTrade={() => setRefresh(value => value + 1)} />}
      {view === 'send' && <Transfer session={session} persist={persist} onBusy={setTransferBusy} onSent={() => setRefresh((value) => value + 1)} />}
      {view === 'receive' && <Receive address={address} />}
      {view === 'profile' && <Profile {...{ session, persist, lock, forget }} busy={transferBusy} setBusy={setTransferBusy} />}
    </Sheet>}
    <section className="panel asset-panel">
      <div className="panel-heading"><div><h2>Активы</h2><p>Средства на вашем кошельке</p></div>
        <button className="primary" onClick={() => show('exchange')}>{session.data.pendingTrade ? 'Проверить обмен' : 'Биржа Stars'}<Icon name="arrow-right" /></button>
      </div>
      <div className="asset">
        <img src="/mark.svg" width="40" height="40" alt="" />
        <div><strong>Кирилик</strong><small>KIR</small></div>
        <div><strong>{hidden ? '•••• KIR' : kir(profile?.balance_kir)}</strong><small>{hidden ? '•••• ₽' : rub(profile?.value_rub)}</small></div>
      </div>
      <StarsAsset {...{ profile, hidden, market }} />
    </section>
    <div id="wallet-history">
      <OperationList key={refresh} title="История переводов" subtitle="Входящие и исходящие переводы" address={address} />
    </div>
  </>;
}
