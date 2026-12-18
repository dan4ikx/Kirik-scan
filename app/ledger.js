export const isAddress = (value) => /^\d{128}$/.test(value);
export const isHash = (value) => /^[a-f0-9]{256}$/i.test(value);
export const isOperationId = (value) =>
  /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n;

export const walletHref = (address) => `/wallets/${address}`;
export const operationHref = (identifier) => `/operations/${identifier}`;
export const shorten = (value, size = 7) => `${value.slice(0, size)}…${value.slice(-size)}`;

export async function api(path, signal) {
  const timeout = AbortSignal.timeout(12000);
  const response = await fetch(`/ledger-api${path}`, {
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw Object.assign(new Error('Ошибка API'), { status: response.status });
  return JSON.parse(await response.text(), (key, value, context) =>
    (key === 'id' || key === 'next_before_id') && typeof value === 'number'
      ? context?.source ?? String(value)
      : value,
  );
}

// Format monetary strings without rounding them through binary floating point.
function decimal(value) {
  if (value == null) return '—';
  const [whole, fraction = ''] = String(value).split('.');
  const digits = fraction.replace(/0+$/, '');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  return digits ? `${grouped},${digits}` : grouped;
}

export const RUB_FRACTION_DIGITS = 5;
const rubles = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: RUB_FRACTION_DIGITS,
});

export const rub = (value) => value == null ? '—' : `${rubles.format(value)} ₽`;
export const kir = (value) => value == null ? '—' : `${decimal(value)} KIR`;
export const percent = (value) => value == null ? '—' : `${decimal(value)} %`;

const dateTime = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

export function date(value) {
  return `${dateTime.format(new Date(value))} UTC`;
}

export const periods = { '1h': '1 ч', '1d': '24 ч', '7d': '7 д' };

export function tickDate(value, period) {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'UTC',
    ...(period === '7d' ? { day: 'numeric', month: 'short' } : { hour: '2-digit', minute: '2-digit' }),
  }).format(new Date(value));
}
