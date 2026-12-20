/*
 * history-manager.js
 * Quản lý "Lịch sử mô phỏng" dùng chung cho SRTF · RR · LRU · Clock.
 * - Phiên ẩn danh: sessionStorage('sim_session_id') tạo bằng crypto.randomUUID() (có fallback).
 *   Tên hiển thị ẩn danh sinh ngẫu nhiên theo phiên: sessionStorage('sim_anon_name').
 * - Lưu bằng LocalStorage, key riêng theo thuật toán: sim_history_<ALGO>.
 * - Chống trùng lặp theo input_data (JSON chuẩn hoá) so với bản ghi gần nhất.
 * - TTL 7 ngày, tự dọn hết hạn khi tải trang, giới hạn 20 bản ghi (FIFO), xử lý QuotaExceededError.
 * - UI: nhấn Avatar -> dropdown -> "Lịch sử mô phỏng" -> panel danh sách -> xem chi tiết (chỉ đọc).
 */
(function () {
  'use strict';

  var SESSION_KEY = 'sim_session_id';
  var ANON_NAME_KEY = 'sim_anon_name';
  var KEY_PREFIX = 'sim_history_';
  var MAX_RECORDS = 20;
  var TTL = 7 * 24 * 60 * 60 * 1000; // 7 ngày

  var ICON_HISTORY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v4h4"/><path d="M12 8v4l3 2"/></svg>';
  var ICON_USER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M5.5 19c.7-3.2 3-5 6.5-5s5.8 1.8 6.5 5"/></svg>';
  var ICON_CARET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  var ICON_RENAME = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';

  var ANON_ANIMALS = ['Cáo', 'Sếu', 'Báo', 'Hạc', 'Cú', 'Sói', 'Rùa', 'Mèo', 'Nai', 'Ưng'];
  var ANON_TONES = ['Bạc', 'Xanh', 'Đen', 'Đỏ', 'Vàng', 'Tím', 'Trắng', 'Xám', 'Lam', 'Ngọc'];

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

  function randomAnonName() {
    var animal = ANON_ANIMALS[Math.floor(Math.random() * ANON_ANIMALS.length)];
    var tone = ANON_TONES[Math.floor(Math.random() * ANON_TONES.length)];
    return animal + ' ' + tone;
  }

  function setAnonName(name) {
    try { window.sessionStorage.setItem(ANON_NAME_KEY, name); } catch (error) { /* bỏ qua */ }
  }

  /* Tên ẩn danh ngẫu nhiên, ổn định trong phạm vi một phiên làm việc. */
  function getAnonName() {
    var name = null;
    try { name = window.sessionStorage.getItem(ANON_NAME_KEY); } catch (error) { name = null; }
    if (!name) {
      name = randomAnonName();
      setAnonName(name);
    }
    return name;
  }

  /* Cập nhật tên ẩn danh ở chip + đầu dropdown. */
  function applyAnonName(name) {
    if (elements.nameSpan) elements.nameSpan.textContent = name;
    if (elements.menuName) elements.menuName.textContent = name;
    if (elements.chip) elements.chip.setAttribute('aria-label', 'Tài khoản ẩn danh: ' + name);
  }

  /* Đổi tên ẩn danh: nhập tên tự chọn; bỏ trống để lấy tên ngẫu nhiên. */
  function renameAnon() {
    closeMenu();
    var current = getAnonName();
    openDialog({
      title: 'Đổi tên ẩn danh',
      message: 'Nhập tên mới (tối đa 24 ký tự). Để trống để lấy tên ngẫu nhiên.',
      withInput: true,
      defaultValue: current,
      confirmText: 'Lưu tên',
      onConfirm: function (value) {
        var name = String(value || '').trim().slice(0, 24);
        if (!name) {
          name = current;
          for (var attempt = 0; attempt < 12 && name === current; attempt++) name = randomAnonName();
        }
        setAnonName(name);
        applyAnonName(name);
      }
    });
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
      '.sh-user-chip{cursor:pointer;user-select:none;transition:background .16s}',
      '.sh-user-chip:hover{background:rgba(255,255,255,.2)}',
      '.sh-user-chip .sh-caret{width:14px;height:14px;display:inline-flex;align-items:center;justify-content:center;opacity:.8;transition:transform .16s}',
      '.sh-user-chip .sh-caret svg{width:14px;height:14px}',
      '.sh-user-chip.open .sh-caret{transform:rotate(180deg)}',
      '.sh-menu{position:fixed;z-index:920;min-width:236px;padding:8px;border-radius:14px;background:var(--card,#fff);color:var(--ink,#172033);border:1px solid var(--line,#dbe3f0);box-shadow:0 18px 40px rgba(15,20,30,.24);opacity:0;visibility:hidden;transform:translateY(-6px);transition:opacity .16s ease,transform .16s ease,visibility .16s}',
      '.sh-menu.open{opacity:1;visibility:visible;transform:translateY(0)}',
      '.sh-menu-head{display:flex;align-items:center;gap:10px;padding:8px 8px 10px;border-bottom:1px solid var(--line,#dbe3f0);margin-bottom:6px}',
      '.sh-menu-avatar{width:34px;height:34px;flex:0 0 34px;display:grid;place-items:center;border-radius:50%;background:var(--primary,var(--blue,#175cd3));color:#fff}',
      '.sh-menu-avatar svg{width:18px;height:18px}',
      '.sh-menu-head strong{display:block;font-size:13px;line-height:1.2}',
      '.sh-menu-head small{display:block;font-size:11px;color:var(--muted,#6b7280);line-height:1.3}',
      'button.sh-menu-item{display:flex;align-items:center;gap:9px;width:100%;padding:9px 10px;border:0!important;border-radius:10px;background:transparent!important;color:var(--ink,#172033)!important;font-size:13px;font-weight:600;cursor:pointer;text-align:left}',
      'button.sh-menu-item:hover:not(:disabled){background:rgba(127,127,127,.14)!important;transform:none!important}',
      '.sh-menu-item svg{width:16px;height:16px;flex:0 0 16px}',
      '.sh-menu-item .sh-count{margin-left:auto;font-size:11.5px;color:var(--muted,#6b7280);font-weight:700}',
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
      '.sh-banner button{border:0;border-radius:8px;background:#fff;color:#1f2937;padding:8px 12px;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap}',
      '.sh-dialog-overlay{position:fixed;inset:0;z-index:980;display:grid;place-items:center;padding:18px;background:rgba(18,24,38,.5);opacity:0;visibility:hidden;transition:opacity .2s ease,visibility .2s ease}',
      '.sh-dialog-overlay.open{opacity:1;visibility:visible}',
      '.sh-dialog{width:min(420px,94vw);padding:20px;border-radius:16px;background:var(--card,#fff);color:var(--ink,#172033);border:1px solid var(--line,#dbe3f0);box-shadow:0 24px 60px rgba(15,20,30,.34);transform:translateY(8px);transition:transform .2s ease}',
      '.sh-dialog-overlay.open .sh-dialog{transform:translateY(0)}',
      '.sh-dialog-title{margin:0 0 8px;font-size:17px}',
      '.sh-dialog-msg{margin:0 0 14px;font-size:13.5px;line-height:1.5;color:var(--muted,#6b7280)}',
      '.sh-dialog-input{width:100%;font:inherit;padding:10px 11px;border:1px solid var(--line,#dbe3f0);border-radius:10px;background:#fff;color:inherit}',
      '.sh-dialog-input:focus{outline:3px solid rgba(23,92,211,.2);border-color:var(--primary,#175cd3)}',
      '.sh-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}',
      '.sh-dialog-btn{padding:9px 14px;border:1px solid var(--line,#dbe3f0);border-radius:9px;background:transparent;color:inherit;font-size:13px;font-weight:750;cursor:pointer}',
      'button.sh-dialog-btn:hover:not(:disabled){background:rgba(127,127,127,.12);transform:none}',
      '.sh-dialog-ok{border-color:var(--primary,#175cd3);background:var(--primary,#175cd3);color:#fff}',
      'button.sh-dialog-ok:hover:not(:disabled){filter:brightness(1.06);background:var(--primary,#175cd3)}',
      '.sh-dialog-ok.danger{border-color:var(--red,#b42318);background:var(--red,#b42318)}',
      'button.sh-dialog-ok.danger:hover:not(:disabled){background:var(--red,#b42318)}'
    ].join('');
    document.head.appendChild(style);
  }

  /* Hộp thoại tùy biến thay cho prompt/confirm/alert của trình duyệt (bị chặn ở một số môi trường). */
  function openDialog(options) {
    options = options || {};
    var previous = document.querySelector('.sh-dialog-overlay');
    if (previous && previous.parentNode) previous.parentNode.removeChild(previous);

    var overlay = document.createElement('div');
    overlay.className = 'sh-dialog-overlay';

    var box = document.createElement('div');
    box.className = 'sh-dialog';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');

    var title = document.createElement('h3');
    title.className = 'sh-dialog-title';
    title.textContent = options.title || '';
    box.appendChild(title);

    if (options.message) {
      var message = document.createElement('p');
      message.className = 'sh-dialog-msg';
      message.textContent = options.message;
      box.appendChild(message);
    }

    var input = null;
    if (options.withInput) {
      input = document.createElement('input');
      input.type = 'text';
      input.className = 'sh-dialog-input';
      input.maxLength = 24;
      input.value = options.defaultValue || '';
      box.appendChild(input);
    }

    var actions = document.createElement('div');
    actions.className = 'sh-dialog-actions';

    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'sh-dialog-btn sh-dialog-cancel';
    cancel.textContent = options.cancelText || 'Hủy';
    if (options.hideCancel) cancel.style.display = 'none';
    actions.appendChild(cancel);

    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'sh-dialog-btn sh-dialog-ok' + (options.danger ? ' danger' : '');
    ok.textContent = options.confirmText || 'Đồng ý';
    actions.appendChild(ok);

    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    function destroy() {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      document.removeEventListener('keydown', onKey, true);
    }

    function confirm() {
      var value = input ? input.value : true;
      destroy();
      if (typeof options.onConfirm === 'function') options.onConfirm(value);
    }

    function onKey(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        destroy();
      } else if (event.key === 'Enter' && !input) {
        event.preventDefault();
        confirm();
      }
    }

    cancel.addEventListener('click', destroy);
    ok.addEventListener('click', confirm);
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) destroy();
    });
    document.addEventListener('keydown', onKey, true);

    if (input) {
      input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          confirm();
        }
      });
    }

    window.requestAnimationFrame(function () { overlay.classList.add('open'); });
    if (input) {
      input.focus();
      input.select();
    } else {
      ok.focus();
    }
  }

  /* Biến avatar (.user-chip) thành tài khoản ẩn danh + dropdown điều hướng. */
  function buildAccountMenu() {
    var host = document.querySelector('.app-header-inner') ||
      document.querySelector('.app-header') ||
      document.querySelector('header') || document.body;

    var chip = host.querySelector('.user-chip');
    if (!chip) {
      chip = document.createElement('div');
      chip.className = 'user-chip';
      chip.innerHTML = '<div class="user-avatar" aria-hidden="true">' + ICON_USER + '</div>';
      host.appendChild(chip);
    }

    var anonName = getAnonName();
    var sessionId = getSessionId();

    var nameSpan = chip.querySelector('span');
    if (!nameSpan) {
      nameSpan = document.createElement('span');
      chip.appendChild(nameSpan);
    }
    nameSpan.textContent = anonName;
    elements.nameSpan = nameSpan;

    var caret = document.createElement('span');
    caret.className = 'sh-caret';
    caret.setAttribute('aria-hidden', 'true');
    caret.innerHTML = ICON_CARET;
    chip.appendChild(caret);

    chip.classList.add('sh-user-chip');
    chip.setAttribute('role', 'button');
    chip.setAttribute('tabindex', '0');
    chip.setAttribute('aria-haspopup', 'true');
    chip.setAttribute('aria-expanded', 'false');
    chip.setAttribute('aria-label', 'Tài khoản ẩn danh: ' + anonName);

    var menu = document.createElement('div');
    menu.className = 'sh-menu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML =
      '<div class="sh-menu-head"><div class="sh-menu-avatar" aria-hidden="true">' + ICON_USER + '</div>' +
      '<div><strong></strong><small>Khách ẩn danh · #' + sessionId.slice(0, 8) + '</small></div></div>' +
      '<button type="button" class="sh-menu-item sh-menu-history" role="menuitem">' +
      ICON_HISTORY + '<span>Lịch sử mô phỏng</span><span class="sh-count">(0/' + MAX_RECORDS + ')</span></button>' +
      '<button type="button" class="sh-menu-item sh-menu-rename" role="menuitem">' +
      ICON_RENAME + '<span>Đổi tên ẩn danh</span></button>';
    menu.querySelector('strong').textContent = anonName;
    document.body.appendChild(menu);

    elements.chip = chip;
    elements.menu = menu;
    elements.menuName = menu.querySelector('strong');
    elements.count = menu.querySelector('.sh-count');

    chip.addEventListener('click', function (event) {
      event.stopPropagation();
      toggleMenu();
    });
    chip.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleMenu();
      }
    });
    menu.querySelector('.sh-menu-history').addEventListener('click', function () {
      closeMenu();
      openPanel();
    });
    menu.querySelector('.sh-menu-rename').addEventListener('click', function () {
      renameAnon();
    });
    document.addEventListener('click', function (event) {
      if (!menu.classList.contains('open')) return;
      if (chip.contains(event.target) || menu.contains(event.target)) return;
      closeMenu();
    });
    window.addEventListener('resize', function () { if (menu.classList.contains('open')) positionMenu(); });
    window.addEventListener('scroll', closeMenu, true);
  }

  function positionMenu() {
    if (!elements.chip || !elements.menu) return;
    var rect = elements.chip.getBoundingClientRect();
    var menuRect = elements.menu.getBoundingClientRect();
    var top = rect.bottom + 8;
    if (top + menuRect.height > window.innerHeight - 10) {
      top = Math.max(10, rect.top - menuRect.height - 8);
    }
    elements.menu.style.top = top + 'px';
    elements.menu.style.right = Math.max(10, window.innerWidth - rect.right) + 'px';
  }

  function toggleMenu() {
    if (elements.menu.classList.contains('open')) closeMenu();
    else openMenu();
  }

  function openMenu() {
    if (!elements.menu) return;
    elements.menu.classList.add('open');
    elements.chip.classList.add('open');
    elements.chip.setAttribute('aria-expanded', 'true');
    positionMenu();
  }

  function closeMenu() {
    if (!elements.menu || !elements.menu.classList.contains('open')) return;
    elements.menu.classList.remove('open');
    elements.chip.classList.remove('open');
    elements.chip.setAttribute('aria-expanded', 'false');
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
      if (event.key !== 'Escape') return;
      if (overlay.classList.contains('open')) closePanel();
      closeMenu();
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
    openDialog({
      title: 'Xóa toàn bộ lịch sử',
      message: 'Xóa toàn bộ lịch sử mô phỏng của ' + config.algorithm + '? Hành động này không thể hoàn tác.',
      confirmText: 'Xóa toàn bộ',
      danger: true,
      onConfirm: function () {
        persist(config.algorithm, []);
        renderList();
      }
    });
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
      openDialog({
        title: 'Không thể hiển thị',
        message: 'Không thể hiển thị lại bản ghi này.',
        confirmText: 'Đóng',
        hideCancel: true
      });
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
    buildAccountMenu();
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
