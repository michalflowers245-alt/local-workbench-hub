const state = { workbenches: [], statuses: new Map(), filter: '全部', query: '', loading: new Set() };
const groupNotes = {
  '教学与学习': ['01', '课程、测评与个人学习'],
  '内容与创作': ['02', '研究、表达与内容成品'],
  '经营与协作': ['03', '公司、团队与协作流程'],
  '投资研究': ['04', '市场资料与研究记录'],
  '项目链接': ['05', '外部网站与项目入口']
};
const groupOrder = ['教学与学习', '内容与创作', '经营与协作', '投资研究', '项目链接'];
const count = (id) => state.statuses.get(id)?.state || 'checking';
const catalogItems = () => state.workbenches;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function visibleItems() {
  const needle = state.query.trim().toLocaleLowerCase();
  return catalogItems().filter((item) => {
    const groupMatch = state.filter === '全部' || item.group === state.filter;
    const textMatch = !needle || `${item.name} ${item.subtitle} ${item.description} ${item.group}`.toLocaleLowerCase().includes(needle);
    return groupMatch && textMatch;
  });
}
function badgeMarkup(item) {
  if (item.kind === 'external') return '<span class="status-badge project">外部链接</span>';
  const current = count(item.id);
  const labels = { online: '运行中', offline: '未启动', starting: '启动中', error: '检查失败', checking: '检查中' };
  return `<span class="status-badge ${current === 'online' ? 'online' : current === 'starting' ? 'starting' : current === 'error' ? 'error' : ''}" data-status="${escapeHtml(item.id)}">${labels[current] || '检查中'}</span>`;
}
function actionMarkup(item) {
  if (item.kind === 'external') return `<a class="card-button" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">打开网站</a>`;
  const current = count(item.id);
  if (current === 'online') return `<a class="card-button" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">打开</a>`;
  const disabled = current === 'starting' || state.loading.has(item.id) ? 'disabled' : '';
  const label = current === 'starting' || state.loading.has(item.id) ? '启动中…' : '启动并打开';
  return `<button class="card-button" data-start="${escapeHtml(item.id)}" ${disabled}>${label}</button>`;
}
function render() {
  const items = visibleItems();
  const root = document.querySelector('#workbench-groups');
  root.innerHTML = groupOrder.map((group) => {
    const entries = items.filter((item) => item.group === group);
    if (!entries.length) return '';
    const [number, note] = groupNotes[group];
    const cards = entries.map((item) => {
      const metadata = item.meta || (item.kind === 'external' ? new URL(item.url).hostname : '127.0.0.1:' + new URL(item.url).port);
      return `<article class="workbench-card"><span class="card-number">${escapeHtml(item.number)}</span><div class="card-main"><div class="card-titleline"><h4>${escapeHtml(item.name)}</h4><span class="card-subtitle">${escapeHtml(item.subtitle)}</span></div><p class="card-description">${escapeHtml(item.description)}</p><div class="card-meta"><span>${escapeHtml(item.mark)}</span><i></i><span>${escapeHtml(metadata)}</span></div></div><div class="card-actions">${badgeMarkup(item)}${actionMarkup(item)}</div></article>`;
    }).join('');
    return `<section class="group-block"><div class="group-heading"><span class="group-number">${number} / INDEX</span><h3>${escapeHtml(group)}</h3><p>${escapeHtml(note)}</p></div><div class="group-items">${cards}</div></section>`;
  }).join('');
  document.querySelector('#empty-state').hidden = items.length > 0;
  root.hidden = items.length === 0;
  const localItems = state.workbenches.filter((item) => item.kind !== 'external');
  const online = localItems.filter((item) => count(item.id) === 'online').length;
  const offline = localItems.length - online;
  document.querySelector('#online-count').textContent = String(online).padStart(2, '0');
  document.querySelector('#offline-count').textContent = String(offline).padStart(2, '0');
  document.querySelector('#progress-fill').style.width = `${localItems.length ? online / localItems.length * 100 : 0}%`;
}
function timeText(date) {
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(date));
}
async function refreshStatus() {
  const button = document.querySelector('#refresh');
  button?.classList.add('rotating');
  try {
    const response = await fetch('/api/status', { cache: 'no-store' });
    if (!response.ok) throw new Error('状态服务暂不可用');
    const data = await response.json();
    state.workbenches = data.workbenches;
    state.statuses = new Map(data.statuses.map((item) => [item.id, item]));
    render();
    document.querySelector('#last-checked').textContent = `更新于 ${timeText(data.checkedAt)}`;
  } catch (error) { showToast(error.message, true); }
  finally { button?.classList.remove('rotating'); }
}
let toastTimer;
function showToast(message, error = false) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.toggle('error', error);
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}
async function startOne(id, openAfter = false) {
  const item = state.workbenches.find((entry) => entry.id === id);
  if (!item || state.loading.has(id)) return;
  let tab = null;
  if (openAfter) tab = window.open('about:blank', '_blank');
  state.loading.add(id);
  render();
  try {
    const response = await fetch('/api/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.message || '启动失败');
    if (openAfter && tab) tab.location.replace(item.url);
    showToast(`${item.name}：${result.message}`);
  } catch (error) { if (tab) tab.close(); showToast(error.message, true); }
  finally { state.loading.delete(id); await refreshStatus(); render(); }
}
async function startAll() {
  const button = document.querySelector('#start-all');
  if (button.disabled) return;
  button.disabled = true;
  button.querySelector('span').textContent = '正在启动…';
  showToast('正在启动已确认的本机工作台；此过程不会打开一排新窗口。');
  try {
    const response = await fetch('/api/start-all', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const result = await response.json();
    const failed = result.results.filter((item) => !item.ok);
    const success = result.results.length - failed.length;
    showToast(failed.length ? `已启动或已运行 ${success} 个，${failed.length} 个需要查看日志。` : `已启动或已运行 ${success} 个工作台。`, failed.length > 0);
    await refreshStatus();
    if (failed.length) console.info('启动未完成项', failed);
  } catch (error) { showToast(error.message, true); }
  finally { button.disabled = false; button.querySelector('span').textContent = '启动全部工作台'; }
}
document.querySelector('#filters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  state.filter = button.dataset.filter;
  document.querySelectorAll('.filter').forEach((item) => item.classList.toggle('active', item === button));
  render();
});
document.querySelector('#search').addEventListener('input', (event) => { state.query = event.target.value; render(); });
document.querySelector('#workbench-groups').addEventListener('click', (event) => {
  const button = event.target.closest('[data-start]');
  if (button) startOne(button.dataset.start, true);
});
document.querySelector('#refresh').addEventListener('click', refreshStatus);
document.querySelector('#check-all').addEventListener('click', refreshStatus);
document.querySelector('#start-all').addEventListener('click', startAll);
document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); document.querySelector('#search').focus(); }
  if (event.key === 'Escape') document.querySelector('#search').blur();
});
await refreshStatus();
setInterval(refreshStatus, 30000);
