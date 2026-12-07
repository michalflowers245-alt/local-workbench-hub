import { createServer } from 'node:http';
import { readFile, mkdir, open } from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4190);
const UID = typeof process.getuid === 'function' ? process.getuid() : 0;
const LOG_DIR = path.join(ROOT, 'logs');
const CONFIG_FILE = path.join(ROOT, 'workbenches.json');
const ALLOWED_GROUPS = new Set(['教学与学习', '内容与创作', '经营与协作', '投资研究', '项目链接']);
const BASE_ENV = {
  HOME: process.env.HOME || '',
  USER: process.env.USER || '',
  LOGNAME: process.env.LOGNAME || '',
  PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
  LANG: process.env.LANG || 'en_US.UTF-8',
  TMPDIR: process.env.TMPDIR || '/tmp'
};
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8'
};
const inFlight = new Map();

function validateConfig(config) {
  if (!config || !Array.isArray(config.workbenches) || config.workbenches.length > 100) {
    throw new Error('配置文件需要包含 workbenches 数组。');
  }
  const ids = new Set();
  for (const item of config.workbenches) {
    if (!item || !/^[a-z0-9-]{1,50}$/.test(String(item.id || ''))) {
      throw new Error('每个工作台都需要由小写字母、数字和短横线组成的 id。');
    }
    if (ids.has(item.id)) throw new Error('工作台 id 不能重复：' + item.id);
    ids.add(item.id);
    if (!item.name || !ALLOWED_GROUPS.has(item.group)) {
      throw new Error('工作台需要名称，并使用 README 中列出的分组：' + item.id);
    }
    let url;
    try { url = new URL(item.url); }
    catch { throw new Error('工作台 URL 无效：' + item.id); }
    if (item.kind === 'workbench') {
      if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname)) {
        throw new Error('本机工作台 URL 只能指向回环地址：' + item.id);
      }
      if (typeof item.healthPath !== 'string' || !item.healthPath.startsWith('/') || item.healthPath.startsWith('//')) {
        throw new Error('本机工作台需要以单个斜线开头的 healthPath：' + item.id);
      }
      if (item.start) {
        if (item.start.type === 'launchctl') {
          if (!/^[A-Za-z0-9.-]+$/.test(String(item.start.label || ''))) {
            throw new Error('LaunchAgent label 格式无效：' + item.id);
          }
        } else if (item.start.type === 'command') {
          if (typeof item.start.command !== 'string' || !item.start.command || typeof item.start.cwd !== 'string' || !item.start.cwd || !Array.isArray(item.start.args || []) || (item.start.args || []).some(arg => typeof arg !== 'string')) {
            throw new Error('命令启动项需要 command、cwd 和 args：' + item.id);
          }
          if (item.start.env && (typeof item.start.env !== 'object' || Array.isArray(item.start.env) || Object.entries(item.start.env).some(([key, value]) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || typeof value !== 'string'))) {
            throw new Error('启动环境变量必须是键值对象：' + item.id);
          }
        } else {
          throw new Error('启动类型只能是 launchctl 或 command：' + item.id);
        }
      }
    } else if (item.kind === 'external') {
      if (!['http:', 'https:'].includes(url.protocol) || item.start) {
        throw new Error('外部链接只能使用 HTTP(S)，且不能配置启动命令：' + item.id);
      }
    } else {
      throw new Error('kind 只能是 workbench 或 external：' + item.id);
    }
  }
  return config.workbenches;
}

async function loadWorkbenches() {
  try {
    const text = await readFile(CONFIG_FILE, 'utf8');
    return validateConfig(JSON.parse(text));
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.warn('未找到 workbenches.json。请复制 workbenches.example.json 并填写本机配置。');
      return [];
    }
    throw error;
  }
}

const workbenches = await loadWorkbenches();

function isLoopback(req) {
  const address = req.socket.remoteAddress || '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function isSameOrigin(req) {
  const allowedHosts = new Set(['127.0.0.1:' + PORT, 'localhost:' + PORT]);
  const allowedOrigins = new Set(['http://127.0.0.1:' + PORT, 'http://localhost:' + PORT]);
  return allowedHosts.has(req.headers.host) && (!req.headers.origin || allowedOrigins.has(req.headers.origin));
}

async function probe(url, milliseconds = 1100) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(milliseconds), redirect: 'manual' });
    const result = { ok: response.status >= 200 && response.status < 400, code: response.status };
    await response.body?.cancel();
    return result;
  } catch {
    return { ok: false, code: null };
  }
}

async function statusOf(item) {
  const primary = await probe(new URL(item.healthPath, item.url));
  const fallback = primary.ok ? primary : await probe(item.url);
  return {
    id: item.id,
    state: fallback.ok ? 'online' : (inFlight.has(item.id) ? 'starting' : 'offline'),
    checkedAt: new Date().toISOString(),
    code: fallback.code
  };
}

async function allStatus() {
  return Promise.all(workbenches.filter(item => item.kind === 'workbench').map(statusOf));
}

function execFileAsync(command, args) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 5000, encoding: 'utf8' }, (error, stdout, stderr) => {
      if (error) reject(new Error((stderr || error.message || '命令执行失败').trim()));
      else resolve(stdout.trim());
    });
  });
}

async function spawnDetached(item) {
  const starter = item.start;
  if (!starter) throw new Error('这个工作台没有配置启动方式。');
  if (starter.type === 'launchctl') {
    await execFileAsync('/bin/launchctl', ['kickstart', 'gui/' + UID + '/' + starter.label]);
    return;
  }
  await mkdir(LOG_DIR, { recursive: true });
  const log = await open(path.join(LOG_DIR, item.id + '.log'), 'a', 0o600);
  const child = spawn(starter.command, starter.args || [], {
    cwd: starter.cwd,
    env: { ...BASE_ENV, ...(starter.env || {}) },
    stdio: ['ignore', log.fd, log.fd],
    detached: true,
    shell: false
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 140);
    child.once('error', error => { clearTimeout(timer); reject(error); });
  }).finally(() => log.close());
  child.unref();
}

async function startOne(id) {
  const item = workbenches.find(entry => entry.id === id && entry.kind === 'workbench');
  if (!item) return { id, ok: false, message: '未找到这个本机工作台。' };
  const current = await statusOf(item);
  if (current.state === 'online') return { id, ok: true, message: '已在运行。' };
  if (inFlight.has(id)) return inFlight.get(id);
  const operation = (async () => {
    try {
      await spawnDetached(item);
      const deadline = Date.now() + 32000;
      while (Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 450));
        if ((await statusOf(item)).state === 'online') return { id, ok: true, message: '已启动，可以打开。' };
      }
      return { id, ok: false, message: '启动请求已发出，服务仍未响应；可查看本机 logs 文件夹里的启动日志。' };
    } catch (error) {
      return { id, ok: false, message: '启动失败：' + error.message };
    } finally {
      inFlight.delete(id);
    }
  })();
  inFlight.set(id, operation);
  return operation;
}

function sendJson(res, status, value) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(JSON.stringify(value));
}

async function readJson(req) {
  let raw = '';
  for await (const part of req) {
    raw += part;
    if (raw.length > 3000) throw new Error('请求内容过大');
  }
  return JSON.parse(raw || '{}');
}

const server = createServer(async (req, res) => {
  if (!isLoopback(req) || !isSameOrigin(req)) {
    return sendJson(res, 403, { error: '仅允许从本机总入口访问。' });
  }
  const pathname = new URL(req.url, 'http://127.0.0.1:' + PORT).pathname;
  if (req.method === 'GET' && pathname === '/api/status') {
    const publicItems = workbenches.map(item => ({
      id: item.id,
      kind: item.kind,
      name: item.name,
      subtitle: item.subtitle || '',
      group: item.group,
      number: item.number || '',
      url: item.url,
      description: item.description || '',
      mark: item.mark || '',
      meta: item.meta || ''
    }));
    return sendJson(res, 200, {
      workbenches: publicItems,
      statuses: await allStatus(),
      checkedAt: new Date().toISOString()
    });
  }
  if (req.method === 'POST' && pathname === '/api/start') {
    try {
      return sendJson(res, 200, await startOne(String((await readJson(req)).id || '')));
    } catch (error) {
      return sendJson(res, 400, { ok: false, message: error.message });
    }
  }
  if (req.method === 'POST' && pathname === '/api/start-all') {
    const launchable = workbenches.filter(item => item.kind === 'workbench' && item.start);
    const results = await Promise.all(launchable.map(item => startOne(item.id)));
    return sendJson(res, 200, { results, statuses: await allStatus() });
  }
  if (req.method !== 'GET' || pathname.includes('..')) {
    return sendJson(res, 404, { error: 'Not found' });
  }
  const fileName = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!['index.html', 'styles.css', 'app.js'].includes(fileName)) {
    return sendJson(res, 404, { error: 'Not found' });
  }
  try {
    const filePath = path.join(ROOT, fileName);
    const body = await readFile(filePath);
    res.writeHead(200, {
      'content-type': MIME[path.extname(filePath)],
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
    });
    res.end(body);
  } catch {
    sendJson(res, 500, { error: '总入口文件读取失败。' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('Workbench hub listening at http://127.0.0.1:' + PORT);
});
