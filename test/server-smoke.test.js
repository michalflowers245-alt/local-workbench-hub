import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import net from 'node:net';

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer(child, url, getOutput) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`测试服务器提前退出：${getOutput()}`);
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`测试服务器启动超时：${getOutput()}`);
}

test('隔离配置下可检查、启动本机服务并阻止跨站调用', async (t) => {
  const tempRoot = await mkdtemp(path.join(tmpdir(), 'local-workbench-hub-smoke-'));
  const hubPort = await freePort();
  const servicePort = await freePort();
  const offlinePort = await freePort();
  const pidFile = path.join(tempRoot, 'mock-service.pid');
  const runtimeFiles = ['server.mjs', 'index.html', 'app.js', 'styles.css'];
  for (const file of runtimeFiles) {
    await copyFile(path.join(sourceRoot, file), path.join(tempRoot, file));
  }
  await writeFile(path.join(tempRoot, 'mock-service.mjs'), `
    import { createServer } from 'node:http';
    import { writeFile } from 'node:fs/promises';
    const server = createServer((request, response) => {
      response.writeHead(request.url === '/health' ? 200 : 404, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: request.url === '/health' }));
    });
    server.listen(Number(process.env.PORT), '127.0.0.1', async () => {
      await writeFile(process.env.HUB_TEST_PID_FILE, String(process.pid));
    });
  `);

  const config = {
    workbenches: [
      {
        id: 'smoke-local-app', kind: 'workbench', name: '临时在线工作台', subtitle: '合成服务',
        group: '内容与创作', number: '01', url: `http://127.0.0.1:${servicePort}/`,
        healthPath: '/health', description: '隔离冒烟服务。', mark: '本机',
        start: {
          type: 'command', command: process.execPath,
          args: [path.join(tempRoot, 'mock-service.mjs')], cwd: tempRoot,
          env: { PORT: String(servicePort), HUB_TEST_PID_FILE: pidFile }
        }
      },
      {
        id: 'smoke-offline-app', kind: 'workbench', name: '临时离线工作台', subtitle: '无启动方式',
        group: '教学与学习', number: '02', url: `http://127.0.0.1:${offlinePort}/`,
        healthPath: '/health', description: '隔离离线状态。', mark: '本机'
      },
      {
        id: 'smoke-external-link', kind: 'external', name: '临时外链', subtitle: '外部网站',
        group: '项目链接', number: '03', url: 'https://example.com/',
        description: '外链样例。', mark: '链接', meta: 'example.com'
      }
    ]
  };
  await writeFile(path.join(tempRoot, 'workbenches.json'), JSON.stringify(config));

  let output = '';
  const child = spawn(process.execPath, [path.join(tempRoot, 'server.mjs')], {
    cwd: tempRoot,
    env: { ...process.env, PORT: String(hubPort) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });

  t.after(async () => {
    try {
      const pid = Number(await readFile(pidFile, 'utf8'));
      if (Number.isInteger(pid) && pid > 1) process.kill(pid, 'SIGTERM');
    } catch {}
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1500))]);
    }
    await rm(tempRoot, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${hubPort}`;
  await waitForServer(child, `${base}/`, () => output);
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-security-policy') || '', /default-src 'self'/);

  const initialResponse = await fetch(`${base}/api/status`);
  assert.equal(initialResponse.status, 200);
  const initial = await initialResponse.json();
  assert.equal(initial.workbenches.length, 3);
  assert.equal(initial.workbenches.find((item) => item.id === 'smoke-external-link').kind, 'external');
  assert.deepEqual(initial.statuses.map((item) => item.state), ['offline', 'offline']);

  const blocked = await fetch(`${base}/api/start`, {
    method: 'POST',
    headers: { origin: 'https://attacker.example', 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'smoke-local-app' })
  });
  assert.equal(blocked.status, 403);

  const origin = `http://127.0.0.1:${hubPort}`;
  const started = await fetch(`${base}/api/start`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'smoke-local-app' })
  });
  const startResult = await started.json();
  assert.equal(started.status, 200);
  assert.equal(startResult.ok, true);
  assert.match(startResult.message, /已启动/);

  const onlineStatus = await (await fetch(`${base}/api/status`)).json();
  assert.deepEqual(onlineStatus.statuses.map((item) => item.state), ['online', 'offline']);

  const repeated = await fetch(`${base}/api/start`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'smoke-local-app' })
  });
  const repeatResult = await repeated.json();
  assert.equal(repeatResult.ok, true);
  assert.equal(repeatResult.message, '已在运行。');

  const startAll = await fetch(`${base}/api/start-all`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: '{}'
  });
  const allResult = await startAll.json();
  assert.equal(allResult.results.length, 1);
  assert.equal(allResult.results[0].ok, true);
});
