/* ===================================
   FES NOW — Main App Logic
   =================================== */

const STATE = {
  data: null,
  currentTab: 'now',
  modal: null,
};

const STATUS_LABELS = {
  calm: 'ゆとりあり',
  warn: '注意',
  alert: '動く時',
};

// ============ INIT ============
async function init() {
  await loadData();
  bindEvents();
  startTimer();
}

async function loadData() {
  try {
    const res = await fetch('./data/demo.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    STATE.data = await res.json();
    renderAll();
  } catch (e) {
    console.error('Failed to load data:', e);
    showError('データを読み込めませんでした。リロードしてください。');
  }
}

function showError(msg) {
  document.getElementById('meters-container').innerHTML =
    `<div style="text-align:center; padding: 40px; color: var(--red);">${msg}</div>`;
}

function renderAll() {
  renderHeader();
  renderNow();
  renderConnect();
  renderFaq();
  renderBadge();
}

function renderHeader() {
  const { festival } = STATE.data;
  document.getElementById('festival-name').textContent = festival.name;
  document.getElementById('festival-subtitle').textContent = festival.subtitle;
}

// ============ NOW TAB ============
function renderNow() {
  const { now, festival, meters } = STATE.data;

  // Hero
  document.getElementById('venue-count').textContent = now.venueCount.toLocaleString();
  const trendStr = `${now.trend5min >= 0 ? '+' : ''}${now.trend5min} 人`;
  document.getElementById('venue-trend').textContent = trendStr;

  // Progress
  const pct = (now.venueCount / festival.capacity) * 100;
  document.getElementById('venue-progress').style.width = `${Math.min(100, pct)}%`;
  document.getElementById('venue-pct').textContent = `${pct.toFixed(1)}%`;
  document.getElementById('venue-cap').textContent = `/ ${festival.capacity.toLocaleString()}人`;

  // Status pill
  const overall = computeOverallStatus();
  const pill = document.getElementById('status-pill');
  pill.dataset.status = overall;
  document.getElementById('status-label').textContent = STATUS_LABELS[overall];

  // Meters
  const container = document.getElementById('meters-container');
  container.innerHTML = meters.map(renderMeterCard).join('');
  container.querySelectorAll('.meter-card').forEach(card => {
    card.addEventListener('click', () => openMeterModal(card.dataset.id));
  });
}

function renderMeterCard(meter) {
  const stale = computeStale(meter.lastUpdateMin);

  // Value display
  let valueHtml = '';
  let barHtml = '';

  if (meter.type === 'remaining') {
    valueHtml = `残 <strong>${meter.value}</strong> ${meter.unit || ''}`;
  } else if (meter.type === 'level') {
    const cells = Array.from({ length: meter.max }, (_, i) =>
      `<div class="meter-bar-cell ${i < meter.value ? 'filled' : ''}"></div>`
    ).join('');
    valueHtml = `<strong>${meter.value}</strong> / ${meter.max}`;
    barHtml = `<div class="meter-bar">${cells}</div>`;
  }

  // Trend
  let trendHtml = '';
  if (meter.trend1h !== undefined && meter.trend1h !== null) {
    const arrow = meter.trend1h > 0 ? '↑' : meter.trend1h < 0 ? '↓' : '→';
    const cls = meter.trend1h > 0 ? 'meter-trend-up' : meter.trend1h < 0 ? 'meter-trend-down' : '';
    const sign = meter.trend1h > 0 ? '+' : '';
    trendHtml = `
      <div class="meter-trend ${cls}">
        ${sign}${meter.trend1h} ${arrow}
        <span class="meter-trend-tag">直近1H</span>
      </div>`;
  }

  const staleClass = (stale === 'medium' || stale === 'high') ? 'meter-meta-stale' : '';
  const staleHint = stale === 'high' ? ' / 更新お願い' : '';

  return `
    <button class="meter-card" data-id="${meter.id}" data-status="${meter.status || 'normal'}" data-stale="${stale}">
      <div class="meter-icon">${meter.icon}</div>
      <div class="meter-body">
        <div class="meter-name">${meter.name}</div>
        <div class="meter-value">${valueHtml}</div>
        ${barHtml}
        ${meter.comment ? `<div class="meter-comment">${escapeHtml(meter.comment)}</div>` : ''}
        <div class="meter-meta ${staleClass}">${meter.lastUpdate} by ${escapeHtml(meter.lastUpdater)}${staleHint}</div>
      </div>
      ${trendHtml}
    </button>
  `;
}

function computeStale(min) {
  if (min === undefined || min === null) return 'fresh';
  if (min <= 5) return 'fresh';
  if (min <= 30) return 'medium';
  return 'high';
}

function computeOverallStatus() {
  const { meters, alerts } = STATE.data;
  const openAlerts = alerts.filter(a => a.status !== 'resolved').length;
  const hasAlertMeter = meters.some(m => m.status === 'alert');
  const hasWarnMeter = meters.some(m => m.status === 'warn');

  if (hasAlertMeter || openAlerts >= 3) return 'alert';
  if (hasWarnMeter || openAlerts >= 1) return 'warn';
  return 'calm';
}

// ============ CONNECT TAB ============
function renderConnect() {
  const { alerts } = STATE.data;
  const container = document.getElementById('alerts-container');
  container.innerHTML = alerts.map(renderAlertCard).join('');

  container.querySelectorAll('.alert-btn[data-action]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const card = e.target.closest('.alert-card');
      handleAlertAction(card.dataset.id, btn.dataset.action);
    });
  });
}

function renderAlertCard(alert) {
  const colorClass = `alert-${alert.color || 'amber'}`;
  const resolvedClass = alert.status === 'resolved' ? 'alert-resolved' : '';

  let actionsHtml = '';
  if (alert.status !== 'resolved') {
    if (alert.category === '救護' || alert.category === '交代希望') {
      actionsHtml = `
        <div class="alert-actions">
          <button class="alert-btn ${alert.status === 'in_progress' ? 'alert-btn-primary' : ''}" data-action="in_progress">
            ${alert.status === 'in_progress' ? '対応中' : '対応する'}
          </button>
          <button class="alert-btn" data-action="resolve">解決</button>
        </div>`;
    } else {
      actionsHtml = `
        <div class="alert-actions">
          <button class="alert-btn alert-btn-primary" data-action="confirm">確認</button>
          <button class="alert-btn" data-action="resolve">解決</button>
        </div>`;
    }
  }

  return `
    <div class="alert-card ${colorClass} ${resolvedClass}" data-id="${alert.id}">
      <div class="alert-head">
        <span class="alert-category-pill alert-pill-${alert.category}">${alert.category}</span>
        <span class="alert-time">${alert.time}</span>
      </div>
      <div class="alert-title">${escapeHtml(alert.title)}</div>
      <div class="alert-subtitle">${escapeHtml(alert.subtitle)}</div>
      ${actionsHtml}
    </div>
  `;
}

function handleAlertAction(id, action) {
  const alert = STATE.data.alerts.find(a => a.id === id);
  if (!alert) return;

  if (action === 'resolve') {
    alert.status = 'resolved';
    alert.color = 'calm';
    alert.category = '解決';
  } else if (action === 'in_progress' || action === 'confirm') {
    alert.status = 'in_progress';
  }

  renderConnect();
  renderBadge();
  renderNow(); // status pill recompute
}

function renderBadge() {
  const open = STATE.data.alerts.filter(a => a.status !== 'resolved').length;
  const badge = document.getElementById('connect-badge');
  badge.textContent = open;
  badge.classList.toggle('show', open > 0);
}

// ============ FAQ TAB ============
function renderFaq() {
  const { faq } = STATE.data;
  const container = document.getElementById('faqs-container');
  container.innerHTML = faq.map(item => `
    <details class="faq-card">
      <summary class="faq-summary">
        <span class="faq-icon">${item.icon}</span>
        <span class="faq-title">${escapeHtml(item.title)}</span>
        <span class="faq-arrow">›</span>
      </summary>
      <div class="faq-content">${escapeHtml(item.content)}</div>
    </details>
  `).join('');
}

// ============ MODAL ============
function openMeterModal(meterId) {
  const meter = STATE.data.meters.find(m => m.id === meterId);
  if (!meter) return;

  STATE.modal = { meterId, value: meter.value };

  document.getElementById('modal-title').textContent = `${meter.name}の報告`;
  document.getElementById('modal-meter-name').textContent =
    meter.type === 'remaining'
      ? `現在 残 ${meter.value} ${meter.unit || ''}`
      : `現在 ${meter.value} / ${meter.max}`;
  document.getElementById('modal-current').textContent = meter.value;
  document.getElementById('modal-comment').value = meter.comment || '';
  document.getElementById('report-modal').classList.add('show');
}

function closeMeterModal() {
  STATE.modal = null;
  document.getElementById('report-modal').classList.remove('show');
}

function adjustMeterValue(delta) {
  if (!STATE.modal) return;
  const meter = STATE.data.meters.find(m => m.id === STATE.modal.meterId);
  if (!meter) return;

  let newVal = STATE.modal.value + delta;
  if (meter.type === 'level') {
    newVal = Math.max(0, Math.min(meter.max, newVal));
  } else {
    newVal = Math.max(0, newVal);
  }

  STATE.modal.value = newVal;
  document.getElementById('modal-current').textContent = newVal;
}

function submitMeterReport() {
  if (!STATE.modal) return;
  const meter = STATE.data.meters.find(m => m.id === STATE.modal.meterId);
  if (!meter) return;

  meter.value = STATE.modal.value;
  meter.comment = document.getElementById('modal-comment').value.trim();
  meter.lastUpdate = '今';
  meter.lastUpdateMin = 0;
  meter.lastUpdater = 'あなた';

  // Auto-update status from value
  if (meter.type === 'level') {
    const ratio = meter.value / meter.max;
    if (ratio >= 0.9) meter.status = 'alert';
    else if (ratio >= 0.7) meter.status = 'warn';
    else meter.status = 'normal';
  } else if (meter.type === 'remaining') {
    const ratio = meter.value / meter.max;
    if (ratio <= 0.1) meter.status = 'alert';
    else if (ratio <= 0.2) meter.status = 'warn';
    else meter.status = 'normal';
  }

  closeMeterModal();
  renderNow();
}

// ============ EVENTS ============
function bindEvents() {
  // Tab switching
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Modal controls
  document.getElementById('btn-minus').addEventListener('click', () => adjustMeterValue(-1));
  document.getElementById('btn-plus').addEventListener('click', () => adjustMeterValue(1));
  document.getElementById('btn-cancel').addEventListener('click', closeMeterModal);
  document.getElementById('btn-submit').addEventListener('click', submitMeterReport);
  document.getElementById('report-modal').addEventListener('click', (e) => {
    if (e.target.id === 'report-modal') closeMeterModal();
  });

  // New alert (V2 stub)
  document.getElementById('btn-new-alert').addEventListener('click', () => {
    alert('新しい連絡を投稿する機能は次のバージョンで追加します');
  });
}

function switchTab(tab) {
  STATE.currentTab = tab;
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.querySelectorAll('.tab-content').forEach(c => {
    c.classList.toggle('active', c.id === `tab-${tab}`);
  });
}

// ============ TIMER ============
function startTimer() {
  function update() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    document.getElementById('header-time').textContent = `${hh}:${mm}`;
  }
  update();
  setInterval(update, 30000);
}

// ============ UTILS ============
function escapeHtml(str) {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Boot
init();
