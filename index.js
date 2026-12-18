const { spawnSync } = require('node:child_process');
const { readFileSync, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { join } = require('node:path');
const next = require('next');

function hasProductionBuild() {
  try {
    const manifest = JSON.parse(readFileSync(join(__dirname, '.next', 'required-server-files.json'), 'utf8'));
    return Array.isArray(manifest.files) && manifest.files.length > 0 && manifest.files.every((file) => {
      const info = statSync(join(__dirname, file), { throwIfNoEntry: false });
      return info?.isFile() && info.size > 0;
    });
  } catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return false;
    throw error;
  }
}

async function start() {
  const dev = process.argv.includes('--dev');
  const hostname = process.env.HOST || '0.0.0.0';
  const port = Number(process.env.PORT || 25321);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT должен быть целым числом от 1 до 65535');
  }

  if (!dev && !hasProductionBuild()) {
    console.log('Production-сборка отсутствует или неполная. Собираем KirikScan…');
    const build = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
      cwd: __dirname, stdio: 'inherit',
    });
    if (build.error) throw build.error;
    if (build.status !== 0 || !hasProductionBuild()) throw new Error('Не удалось собрать KirikScan');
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
