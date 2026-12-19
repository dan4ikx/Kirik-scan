const origin = 'https://kirik.api.dn4k.dev';

const paths = [
  '/health',
  '/v1/market',
  '/v1/market/history',
  '/v1/market/quote',
  '/v1/stars/market',
  '/v1/stars/quote',
  '/v1/wallets/:address(\\d{128})',
  '/v1/operations',
  '/v1/operations/:id(\\d{1,19})',
  '/v1/operations/by-hash/:hash([a-fA-F0-9]{256})',
];

export default {
  async rewrites() {
    return paths.map((path) => ({
      source: `/ledger-api${path}`,
      destination: `${origin}${path.replace(/\([^)]+\)/g, '')}`,
    }));
  },
};
