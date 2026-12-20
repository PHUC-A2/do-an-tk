/*
 * history-manager.js
 * Quản lý "Lịch sử mô phỏng" dùng chung cho SRTF · RR · LRU · Clock.
 * - Phiên ẩn danh: sessionStorage('sim_session_id') tạo bằng crypto.randomUUID() (có fallback).
 * - Lưu bằng LocalStorage, key riêng theo thuật toán: sim_history_<ALGO>.
 * - Chống trùng lặp theo input_data (JSON chuẩn hoá) so với bản ghi gần nhất.
 * - TTL 7 ngày, tự dọn hết hạn khi tải trang, giới hạn 20 bản ghi (FIFO), xử lý QuotaExceededError.
 * - UI: nút ở góc trên bên phải header -> panel danh sách -> xem chi tiết (chỉ đọc).
 */
(function () {
  'use strict';

  var SESSION_KEY = 'sim_session_id';
  var KEY_PREFIX = 'sim_history_';
  var MAX_RECORDS = 20;
  var TTL = 7 * 24 * 60 * 60 * 1000; // 7 ngày

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/></svg>';

  var config = null;
  var elements = {};
  var banner = null;

  /* ---------------------------------------------------------------- Tiện ích */

  function uuid() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
    } catch (error) { /* bỏ qua, dùng fallback */ }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) {
      var r = Math.random() * 16 | 0;
      var v = ch === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function getSessionId() {
    var id = null;
    try { id = window.sessionStorage.getItem(SESSION_KEY); } catch (error) { id = null; }
    if (!id) {
      id = uuid();
      try { window.sessionStorage.setItem(SESSION_KEY, id); } catch (error) { /* bỏ qua */ }
    }
    return id;
  }

  function storageKey(algorithm) {
    return KEY_PREFIX + algorithm;
  }

  function readRecords(algorithm) {
    try {
      var raw = window.localStorage.getItem(storageKey(algorithm));
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch (error) {
      return [];
    }
  }

  /* Ghi xuống LocalStorage; khi đầy bộ nhớ thì xóa 5 bản ghi cũ nhất rồi thử lại. */
  function persist(algorithm, records) {
    var key = storageKey(algorithm);
    var list = records.slice();
    for (var attempt = 0; attempt < 6; attempt++) {
      try {
        window.localStorage.setItem(key, JSON.stringify(list));
        return list;
      } catch (error) {
        if (list.length <= 5) {
          try { window.localStorage.removeItem(key); } catch (innerError) { /* bỏ qua */ }
          return [];
        }
        list = list.slice(0, list.length - 5);
      }
    }
    return list;
  }

  /* Xóa mọi bản ghi đã hết hạn (TTL). */
  function cleanup(algorithm) {
    var now = Date.now();
    var all = readRecords(algorithm);
    var kept = all.filter(function (record) {
      return record && typeof record.expires_at === 'number' && now <= record.expires_at;
    });
    if (kept.length !== all.length) persist(algorithm, kept);
    return kept;
  }

  function pad(value) {
    return value < 10 ? '0' + value : '' + value;
  }

  function formatTime(timestamp) {
    var date = new Date(timestamp || Date.now());
    return pad(date.getHours()) + ':' + pad(date.getMinutes()) + ' - ' +
      pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' + date.getFullYear();
  }

  function clone(value) {
    try { return JSON.parse(JSON.stringify(value)); } catch (error) { return value; }
  }

  function describeInput(input) {
    if (typeof config.describeInput === 'function') {
      try { return config.describeInput(input); } catch (error) { /* bỏ qua */ }
    }
    return '';
  }

  function describeSummary(summary) {
    if (typeof config.describeSummary === 'function') {
      try { return config.describeSummary(summary || {}); } catch (error) { /* bỏ qua */ }
    }
    return '';
  }

  /* ------------------------------------------------------------------- UI */

  function injectStyles() {
    if (document.getElementById('sh-styles')) return;
    var style = document.createElement('style');
    style.id = 'sh-styles';
    style.textContent = [
      '.sh-history-btn{display:inline-flex;align-items:center;gap:7px;margin-left:auto;margin-right:10px;height:36px;padding:0 12px;border:1px solid rgba(255,255,255,.35)!important;border-radius:999px!important;background:rgba(255,255,255,.12)!important;color:#fff!important;font-size:.82rem;font-weight:700;cursor:pointer}',
      'button.sh-history-btn:hover:not(:disabled){background:rgba(255,255,255,.26)!important;transform:none!important}',
      '.sh-history-btn svg{width:17px;height:17px}',
      '.sh-history-btn .sh-count{font-weight:600;opacity:.9}',
      '@media(max-width:640px){.sh-history-btn .sh-label{display:none}}',
      '.sh-overlay{position:fixed;inset:0;z-index:900;background:rgba(18,24,38,.46);opacity:0;visibility:hidden;transition:opacity .22s ease,visibility .22s ease}',
      '.sh-overlay.open{opacity:1;visibility:visible}',
      '.sh-panel{position:absolute;top:0;right:0;height:100%;width:min(470px,94vw);display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#172033);box-shadow:-18px 0 46px rgba(15,20,30,.3);transform:translateX(100%);transition:transform .26s ease}',
      '.sh-overlay.open .sh-panel{transform:translateX(0)}',
      '.sh-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px;border-bottom:1px solid var(--line,#dbe3f0)}',
      '.sh-head h2{margin:0;font-size:18px}',
      '.sh-sub{margin:3px 0 0;font-size:12px;color:var(--muted,#6b7280)}',
      '.sh-close{width:34px;height:34px;flex:0 0 34px;border:1px solid var(--line,#dbe3f0);border-radius:9px;background:transparent;color:inherit;font-size:20px;line-height:1;cursor:pointer}',
      'button.sh-close:hover:not(:disabled){background:rgba(127,127,127,.12);transform:none}',
      '.sh-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 20px;border-bottom:1px solid var(--line,#dbe3f0)}',
      '.sh-note{font-size:11px;color:var(--muted,#6b7280);line-height:1.4}',
      '.sh-clear{border:1px solid var(--red,#b42318)!important;border-radius:9px;background:transparent!important;color:var(--red,#b42318)!important;padding:7px 11px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}',
      'button.sh-clear:hover:not(:disabled){background:rgba(180,35,24,.1)!important;transform:none!important}',
      '.sh-list{flex:1;overflow:auto;padding:14px 16px;display:grid;gap:11px;align-content:start}',
      '.sh-empty{margin:24px 8px;color:var(--muted,#6b7280);font-size:13px;text-align:center;line-height:1.6}',
      '.sh-item{border:1px solid var(--line,#dbe3f0);border-radius:12px;padding:12px;background:rgba(127,127,127,.05)}',
      '.sh-item-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}',
      '.sh-algo{padding:3px 9px;border-radius:99px;background:var(--primary,var(--blue,#175cd3));color:#fff;font-size:11px;font-weight:800;letter-spacing:.04em}',
      '.sh-time{font-size:12px;color:var(--muted,#6b7280);font-variant-numeric:tabular-nums}',
      '.sh-current{margin-left:auto;padding:3px 9px;border-radius:99px;background:rgba(24,121,78,.14);color:#18794e;font-size:10.5px;font-weight:800;white-space:nowrap}',
      '.sh-line{margin:0 0 5px;font-size:12.5px;line-height:1.5;color:var(--ink,#172033);overflow-wrap:anywhere}',
      '.sh-input-line{color:var(--muted,#6b7280)}',
      '.sh-summary-line{font-weight:600}',
      '.sh-actions{display:flex;gap:8px;margin-top:9px}',
      '.sh-view{flex:1;border:1px solid var(--primary,var(--blue,#175cd3))!important;background:var(--primary,var(--blue,#175cd3))!important;color:#fff!important;border-radius:9px;padding:8px 10px;font-size:12.5px;font-weight:700;cursor:pointer}',
      'button.sh-view:hover:not(:disabled){filter:brightness(1.06);transform:none!important}',
      '.sh-del{border:1px solid var(--line,#dbe3f0)!important;background:transparent!important;color:var(--red,#b42318)!important;border-radius:9px;padding:8px 12px;font-size:12.5px;font-weight:700;cursor:pointer}',
      'button.sh-del:hover:not(:disabled){background:rgba(180,35,24,.1)!important;transform:none!important}',
      '.sh-banner{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:960;display:flex;align-items:center;gap:12px;max-width:min(92vw,780px);padding:11px 14px;border-radius:12px;background:#1f2937;color:#fff;box-shadow:0 14px 34px rgba(0,0,0,.34);font-size:13px;line-height:1.4}',
      '.sh-banner button{border:0;border-radius:8px;background:#fff;color:#1f2937;padding:8px 12px;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap}'
    ].join('');
    document.head.appendChild(style);
  }

  function buildButton() {
    var host = document.querySelector('.app-header-inner') ||
      document.querySelector('.app-header') ||
      document.querySelector('header') || document.body;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'sh-history-btn';
    button.setAttribute('aria-label', 'Mở lịch sử mô phỏng');
    button.innerHTML = ICON + '<span class="sh-label">Lịch sử</span> <span class="sh-count">(0/' + MAX_RECORDS + ')</span>';
    var userChip = host.querySelector('.user-chip');
    if (userChip) host.insertBefore(button, userChip);
    else host.appendChild(button);
    button.addEventListener('click', openPanel);
    elements.button = button;
    elements.count = button.querySelector('.sh-count');
  }

  function buildPanel() {
    var overlay = document.createElement('div');
    overlay.className = 'sh-overlay';
    overlay.innerHTML =
      '<aside class="sh-panel" role="dialog" aria-modal="true" aria-labelledby="shTitle">' +
      '<div class="sh-head"><div><h2 id="shTitle">Lịch sử mô phỏng</h2><p class="sh-sub"></p></div>' +
      '<button type="button" class="sh-close" aria-label="Đóng lịch sử">&times;</button></div>' +
      '<div class="sh-toolbar"><span class="sh-note">Tự động lưu khi mô phỏng hoàn tất · lưu 7 ngày · tối đa 20 bản ghi.</span>' +
      '<button type="button" class="sh-clear">Xóa toàn bộ lịch sử</button></div>' +
      '<div class="sh-list" role="list"></div></aside>';
    document.body.appendChild(overlay);

    elements.overlay = overlay;
    elements.sub = overlay.querySelector('.sh-sub');
    elements.list = overlay.querySelector('.sh-list');
    elements.close = overlay.querySelector('.sh-close');
    elements.clear = overlay.querySelector('.sh-clear');

    elements.close.addEventListener('click', closePanel);
    elements.clear.addEventListener('click', clearAll);
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closePanel();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && overlay.classList.contains('open')) closePanel();
    });
  }

  function renderCount(total) {
    if (elements.count) elements.count.textContent = '(' + total + '/' + MAX_RECORDS + ')';
    if (elements.sub) elements.sub.textContent = config.algorithm + ' · ' + total + '/' + MAX_RECORDS + ' bản ghi';
  }

  function buildItem(record, sessionId) {
    var item = document.createElement('article');
    item.className = 'sh-item';

    var top = document.createElement('div');
    top.className = 'sh-item-top';

    var algo = document.createElement('span');
    algo.className = 'sh-algo';
    algo.textContent = record.algorithm || config.algorithm;
    top.appendChild(algo);

    var time = document.createElement('span');
    time.className = 'sh-time';
    time.textContent = formatTime(record.updated_at || record.created_at);
    top.appendChild(time);

    if (record.session_id === sessionId) {
      var current = document.createElement('span');
      current.className = 'sh-current';
      current.textContent = 'Phiên hiện tại';
      top.appendChild(current);
    }
    item.appendChild(top);

    var inputLine = document.createElement('p');
    inputLine.className = 'sh-line sh-input-line';
    inputLine.textContent = 'Đầu vào: ' + describeInput(record.input_data);
    item.appendChild(inputLine);

    var summaryLine = document.createElement('p');
    summaryLine.className = 'sh-line sh-summary-line';
    summaryLine.textContent = 'Kết quả: ' + describeSummary(record.summary_result);
    item.appendChild(summaryLine);

    var actions = document.createElement('div');
    actions.className = 'sh-actions';

    var view = document.createElement('button');
    view.type = 'button';
    view.className = 'sh-view';
    view.textContent = 'Xem chi tiết';
    view.addEventListener('click', function () { openDetail(record); });
    actions.appendChild(view);

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'sh-del';
    remove.textContent = 'Xóa';
    remove.addEventListener('click', function () { removeRecord(record.record_id); });
    actions.appendChild(remove);

    item.appendChild(actions);
    return item;
  }

  function renderList() {
    if (!elements.list) return;
    var records = cleanup(config.algorithm);
    var sessionId = getSessionId();
    elements.list.innerHTML = '';

    if (!records.length) {
      var empty = document.createElement('p');
      empty.className = 'sh-empty';
      empty.textContent = 'Chưa có lịch sử. Hãy chạy mô phỏng đến khi hoàn tất để lưu lại kết quả.';
      elements.list.appendChild(empty);
    } else {
      records.forEach(function (record) {
        elements.list.appendChild(buildItem(record, sessionId));
      });
    }
    renderCount(records.length);
  }

  function openPanel() {
    if (!elements.overlay) return;
    renderList();
    elements.overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closePanel() {
    if (!elements.overlay) return;
    elements.overlay.classList.remove('open');
    document.body.style.overflow = '';
  }

  function removeRecord(recordId) {
    var records = cleanup(config.algorithm).filter(function (record) {
      return record.record_id !== recordId;
    });
    persist(config.algorithm, records);
    renderList();
  }

  function clearAll() {
    if (!window.confirm('Xóa toàn bộ lịch sử mô phỏng của ' + config.algorithm + '? Hành động này không thể hoàn tác.')) return;
    persist(config.algorithm, []);
    renderList();
  }

  function showBanner(text, onExit) {
    hideBanner();
    banner = document.createElement('div');
    banner.className = 'sh-banner';
    var textNode = document.createElement('span');
    textNode.textContent = text;
    var exit = document.createElement('button');
    exit.type = 'button';
    exit.textContent = 'Thoát chế độ xem lịch sử';
    exit.addEventListener('click', function () {
      hideBanner();
      if (typeof onExit === 'function') onExit();
    });
    banner.appendChild(textNode);
    banner.appendChild(exit);
    document.body.appendChild(banner);
  }

  function hideBanner() {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
  }

  function openDetail(record) {
    closePanel();
    try {
      config.restore(clone(record.input_data), { readOnly: true });
    } catch (error) {
      window.alert('Không thể hiển thị lại bản ghi này.');
      return;
    }
    if (typeof config.setInteractive === 'function') config.setInteractive(false);
    showBanner('Đang xem lại lịch sử ' + (record.algorithm || config.algorithm) + ' · ' +
      formatTime(record.updated_at || record.created_at) + ' — chế độ chỉ đọc, không thể chạy lại.', function () {
        if (typeof config.setInteractive === 'function') config.setInteractive(true);
      });
  }

  /* ---------------------------------------------------------------- Nghiệp vụ */

  function save() {
    if (!config || typeof config.getInput !== 'function') return;
    var input;
    try { input = config.getInput(); } catch (error) { return; }
    if (input === null || input === undefined) return;

    var summary = {};
    if (typeof config.getSummary === 'function') {
      try { summary = config.getSummary() || {}; } catch (error) { summary = {}; }
    }

    var normalized = JSON.stringify(input);
    var records = cleanup(config.algorithm);
    var sessionId = getSessionId();
    var now = Date.now();
    var latest = records[0];

    if (latest && JSON.stringify(latest.input_data) === normalized) {
      // Trùng dữ liệu đầu vào -> chỉ cập nhật, không tạo bản ghi mới.
      latest.updated_at = now;
      latest.session_id = sessionId;
      latest.summary_result = summary;
    } else {
      records.unshift({
        record_id: uuid(),
        session_id: sessionId,
        algorithm: config.algorithm,
        input_data: input,
        summary_result: summary,
        created_at: now,
        updated_at: now,
        expires_at: now + TTL
      });
      if (records.length > MAX_RECORDS) records = records.slice(0, MAX_RECORDS);
    }

    persist(config.algorithm, records);
    renderCount(cleanup(config.algorithm).length);
    if (elements.overlay && elements.overlay.classList.contains('open')) renderList();
  }

  function boot() {
    renderCount(cleanup(config.algorithm).length);
  }

  function init(options) {
    config = options || {};
    if (!config.algorithm) return;
    injectStyles();
    buildButton();
    buildPanel();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }

  window.SimHistory = {
    init: init,
    save: save,
    open: openPanel,
    close: closePanel,
    refresh: renderList
  };
})();
