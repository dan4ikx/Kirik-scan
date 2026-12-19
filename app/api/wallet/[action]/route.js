const origin = 'https://kirik.api.dn4k.dev';
const routes = {
  create: { method: 'POST', path: '/v1/wallets' },
  profile: { method: 'GET', path: '/v1/auth/me' },
  transfer: { method: 'POST', path: '/v1/transfers' },
  exchange: { method: 'POST', path: '/v1/stars/exchange' },
  activity: { method: 'GET', path: '/v1/stars/activity?limit=5' },
};

const responseHeaders = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };

function failure(status, code, message) {
  return Response.json({ error: { code, message } }, { status, headers: responseHeaders });
}

async function forward(request, { params }) {
  const { action } = await params;
  const route = Object.hasOwn(routes, action) && routes[action];
  if (!route || request.method !== route.method) return failure(404, 'not_found', 'Действие не найдено');

  const site = request.headers.get('sec-fetch-site');
  const source = request.headers.get('origin');
  const host = request.headers.get('host');
  if ((site && site !== 'same-origin' && site !== 'none') ||
      (source && source !== `https://${host}` && source !== `http://${host}`)) {
    return failure(403, 'invalid_origin', 'Запрос должен быть отправлен со страницы KirikScan');
  }

  const headers = new Headers({ Accept: 'application/json' });
  for (const name of ['X-Wallet-Address', 'X-Seed-Hash', 'Idempotency-Key']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let body;
  if (action === 'exchange') {
    const order = await request.json().catch(() => null);
    const { direction, amount_stars } = order ?? {};
    const field = direction === 'buy' ? 'max_debit_kir' : 'min_credit_kir';
    if (!['buy', 'sell'].includes(direction) ||
        typeof amount_stars !== 'string' || !/^\d{1,17}(\.\d{1,2})?$/.test(amount_stars) ||
        typeof order[field] !== 'string' || !/^\d{1,20}(\.\d{1,8})?$/.test(order[field])) {
      return failure(422, 'invalid_exchange', 'Проверьте параметры обмена');
    }
    body = JSON.stringify({ direction, amount_stars, [field]: order[field] });
    headers.set('Content-Type', 'application/json');
  }
  if (action === 'transfer') {
    try {
      const { recipient, amount_kir } = await request.json();
      if (typeof recipient !== 'string' || !/^\d{128}$/.test(recipient) ||
          typeof amount_kir !== 'string' || !/^\d{1,20}(?:\.\d{1,8})?$/.test(amount_kir)) {
        return failure(422, 'invalid_transfer', 'Проверьте адрес получателя и сумму');
      }
      body = JSON.stringify({ recipient, amount_kir });
      headers.set('Content-Type', 'application/json');
    } catch {
      return failure(422, 'invalid_transfer', 'Проверьте адрес получателя и сумму');
    }
  }

  try {
    const upstream = await fetch(`${origin}${route.path}`, {
      method: request.method, headers, body, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    return new Response(await upstream.text(), { status: upstream.status, headers: responseHeaders });
  } catch {
    return failure(502, 'upstream_unavailable', 'Сервис кошелька временно недоступен');
  }
}

export const GET = forward;
export const POST = forward;
