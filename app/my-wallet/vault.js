const storageKey = 'kirikscan.wallet.v1';
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const base64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const bytes = (value) => Uint8Array.from(atob(value), (letter) => letter.charCodeAt(0));

export function normalizeSeed(seed) {
  return seed.normalize('NFKD').toLowerCase().trim().split(/\s+/).join(' ');
}

export async function seedHash(seed) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(normalizeSeed(seed)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function deriveKey(password, salt) {
  const input = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: 600_000 },
    input, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export function readVault() {
  return localStorage.getItem(storageKey);
}

export async function newVault(password, version = null) {
  const salt = base64(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, key: await deriveKey(password, salt), version };
}

export async function openVault(raw, password) {
  const { salt, iv, ciphertext } = JSON.parse(raw);
  const key = await deriveKey(password, salt);
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv) }, key, bytes(ciphertext));
  return { access: { key, salt, version: raw }, data: JSON.parse(decoder.decode(plaintext)) };
}

export async function saveVault(access, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, access.key, encoder.encode(JSON.stringify(data)));
  const version = JSON.stringify({ salt: access.salt, iv: base64(iv), ciphertext: base64(ciphertext) });
  await compareAndWrite(access.version, version);
  return { ...access, version };
}

async function compareAndWrite(expected, value) {
  const write = () => {
    if (readVault() !== expected) throw new Error('Хранилище изменилось в другой вкладке. Заблокируйте кошелёк и откройте снова');
    if (value === null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, value);
  };
  if (navigator.locks) await navigator.locks.request(storageKey, write);
  else write();
}

export function removeVault(access) {
  return compareAndWrite(access.version, null);
}

export async function walletApi(action, { address, hash, pending } = {}) {
  const headers = new Headers();
  if (address && hash) {
    headers.set('X-Wallet-Address', address);
    headers.set('X-Seed-Hash', hash);
  }
  if (pending) {
    headers.set('Idempotency-Key', pending.key);
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(`/api/wallet/${action}`, {
    method: ['profile', 'activity'].includes(action) ? 'GET' : 'POST', headers, cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    body: pending ? JSON.stringify(action === 'exchange' ? pending.order :
      { recipient: pending.recipient, amount_kir: pending.amount }) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error?.message ?? 'Сервис кошелька временно недоступен'), {
    status: response.status, code: data.error?.code,
  });
  return data;
}
