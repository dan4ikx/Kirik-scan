const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');
const next = require('next');

async function start() {
  const dev = process.argv.includes('--dev');
  const hostname = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT должен быть целым числом от 1 до 65535');
  }

  if (!dev && !existsSync(join(__dirname, '.next', 'BUILD_ID'))) {
    console.log('Production-сборка не найдена. Собираем KirikScan…');
    const build = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
      cwd: __dirname, stdio: 'inherit',
    });
    if (build.error) throw build.error;
    if (build.status !== 0) throw new Error('Не удалось собрать KirikScan');
  }

  const app = next({ dev, dir: __dirname, hostname, port });
  const handle = app.getRequestHandler();
  await app.prepare();

  const server = createServer(async (request, response) => {
    try {
      await handle(request, response);
    } catch (error) {
      console.error(error);
      if (!response.headersSent) response.writeHead(500);
      if (!response.writableEnded) response.end('Internal Server Error');
    }
  });

  server.once('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });
  server.listen(port, hostname, () => {
    const displayHost = hostname.includes(':') ? `[${hostname}]` : hostname;
    console.log(`KirikScan: http://${displayHost}:${port}`);
  });
}

start().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
