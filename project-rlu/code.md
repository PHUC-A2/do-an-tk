<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Mô phỏng phân trang LRU</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header class="hero"><div><p class="eyebrow">Phòng thí nghiệm bộ nhớ ảo</p><h1>Mô phỏng thuật toán LRU</h1><p>Ít được sử dụng gần đây nhất (Least Recently Used) — theo dõi Bảng trang (Page Table), RAM và thứ tự sử dụng gần đây.</p></div></header>
  <main>
    <section class="grid">
      <article class="card"><h2>Cấu hình mô phỏng</h2><label>Số lượng khung trang (Frame)<input id="frameCount" type="number" min="1" max="20" value="3"></label><label>Chuỗi truy cập trang (Page)<span class="input-with-action"><input id="reference" value="1, 2, 3, 1, 4, 2"><button id="randomReference" type="button">Ngẫu nhiên</button></span></label><label>Tốc độ mô phỏng<select id="speed"><option value="1000">Chậm</option><option value="600" selected>Bình thường</option><option value="220">Nhanh</option></select></label><div id="message" class="message" role="alert"></div><div class="controls"><button id="start" class="primary" type="button">Chạy</button><button id="play" type="button" disabled>Tiếp tục</button><button id="step" type="button" disabled>Bước tiếp</button><button id="pause" type="button" disabled>Tạm dừng</button><button id="reset" type="button">Làm lại</button></div></article>
      <article class="card"><h2>Giải thích bước hiện tại</h2><div id="stepBadge" class="badge">Chờ khởi tạo</div><p id="explanation">Nhập dữ liệu và nhấn Chạy để bắt đầu mô phỏng.</p></article>
    </section>
    <section class="grid memory-grid">
      <article class="card"><h2>Không gian địa chỉ ảo & RAM vật lý</h2><div id="virtualPages" class="virtual-pages"></div><h3>RAM vật lý</h3><div id="frames" class="frames"></div></article>
      <article class="card"><h2>Bảng trang (Page Table) & thứ tự LRU</h2><div class="subhead">Mới nhất → Cũ nhất</div><div id="lruOrder" class="lru-order"></div><div class="table-wrap page-table-wrap"><table class="page-table"><thead><tr><th>Trang ảo</th><th>Số hiệu khung trang</th><th>Present / Valid</th></tr></thead><tbody id="pageTable"></tbody></table></div></article>
    </section>
    <section class="card"><h2>Nhật ký truy cập</h2><div class="table-wrap"><table><thead><tr><th>Bước</th><th>Trang (Page)</th><th>Kết quả</th><th>Trang thay thế</th><th>Thứ tự LRU hiện tại</th></tr></thead><tbody id="history"></tbody></table></div></section>
    <section class="card"><h2>Thống kê kết quả</h2><div class="stats"><div><span>Tổng truy cập</span><strong id="total">0</strong></div><div><span>Truy cập thành công (Hit)</span><strong id="hits">0</strong></div><div><span>Lỗi trang (Fault)</span><strong id="faults">0</strong></div><div><span>Tỷ lệ truy cập thành công</span><strong id="hitRate">0%</strong></div><div><span>Tỷ lệ lỗi trang</span><strong id="faultRate">0%</strong></div></div></section>
  </main>
  <script src="script.js?v=2"></script>
</body>
</html>
'use strict';
const $ = id => document.getElementById(id);
let steps = [], stepIndex = 0, timer = null, frameCount = 0;
function parseInput() {
  const count = Number($('frameCount').value); if (!Number.isSafeInteger(count) || count < 1 || count > 20) return { error: 'Số lượng khung trang (Frame) phải là số nguyên từ 1 đến 20.' };
  const text = $('reference').value.trim(); if (!text) return { error: 'Chuỗi truy cập không được để trống.' };
  const parts = text.split(',').map(x => x.trim()); if (parts.some(x => !/^\d+$/.test(x))) return { error: 'Chuỗi truy cập chỉ được chứa số trang nguyên không âm.' };
  if (parts.map(Number).some(page => !Number.isSafeInteger(page))) return { error: 'Giá trị trang vượt giới hạn tính toán an toàn.' };
  return { count, refs: parts.map(Number) };
}
function buildLRUSteps(refs, count) {
  const virtualPages = [...new Set(refs)], frames = Array(count).fill(null), order = [], steps = []; let hits = 0, faults = 0;
  const pageTable = Object.fromEntries(virtualPages.map(page => [page, { frame: null, present: 0 }]));
  refs.forEach((page, index) => {
    const frame = frames.indexOf(page); let result, victim = null, victimFrame = null, activeFrame = frame, action = 'hit';
    if (frame >= 0) { hits++; result = 'Hit'; order.splice(order.indexOf(page), 1); order.unshift(page); }
    else {
      faults++; result = 'Fault';
      const empty = frames.indexOf(null);
      if (empty >= 0) { activeFrame = empty; frames[empty] = page; pageTable[page] = { frame: empty, present: 1 }; order.unshift(page); action = 'load'; }
      else { victim = order.at(-1); victimFrame = frames.indexOf(victim); pageTable[victim] = { frame: null, present: 0 }; frames[victimFrame] = page; pageTable[page] = { frame: victimFrame, present: 1 }; order.pop(); order.unshift(page); activeFrame = victimFrame; action = 'replace'; }
    }
    steps.push({ step: index + 1, page, result, victim, victimFrame, frames: [...frames], order: [...order], pageTable: Object.fromEntries(Object.entries(pageTable).map(([key, value]) => [key, { ...value }])), hits, faults, activeFrame, action, virtualPages: [...virtualPages] });
  });
  return steps;
}
function say(text, kind = '') { const el = $('message'); el.textContent = text; el.className = 'message ' + kind; }
function setConfigDisabled(disabled) { $('frameCount').disabled = disabled; $('reference').disabled = disabled; $('randomReference').disabled = disabled; $('speed').disabled = disabled; }
function start() { const input = parseInput(); if (input.error) return say(input.error); pause(); frameCount = input.count; steps = buildLRUSteps(input.refs, input.count); stepIndex = 0; setConfigDisabled(true); render(); $('step').disabled = false; $('play').disabled = false; say('Đã khởi tạo mô phỏng LRU.', 'ok'); }
function render() {
  if (!stepIndex) { $('stepBadge').textContent = 'Chờ khởi tạo'; $('stepBadge').className = 'badge'; $('explanation').textContent = 'Nhập dữ liệu và nhấn Chạy để bắt đầu mô phỏng.'; renderMemory(null); renderHistory(); renderStats(null); return; }
  const s = steps[stepIndex - 1]; $('stepBadge').textContent = s.result === 'Hit' ? 'Truy cập thành công (Hit)' : 'Lỗi trang (Fault)'; $('stepBadge').className = 'badge ' + (s.result === 'Hit' ? 'hit' : 'fault');
  $('explanation').textContent = s.result === 'Hit' ? `Trang ${s.page} đã tồn tại trong RAM. Ghi nhận truy cập thành công (Hit) và đưa trang lên vị trí mới nhất trong thứ tự LRU.` : s.victim === null ? `Trang ${s.page} chưa tồn tại và RAM còn khung trống. Nạp trang vào khung trống và cập nhật Bảng trang (Page Table).` : `Trang ${s.page} phát sinh lỗi trang (Fault). Trang ${s.victim} nằm cuối danh sách LRU nên là trang ít được sử dụng gần đây nhất và bị thay thế.`;
  renderMemory(s); renderHistory(); renderStats(s); $('step').disabled = stepIndex >= steps.length;
}
function renderMemory(s) {
  const inputCount = Math.max(1, Number($('frameCount').value) || 1), count = frameCount || inputCount;
  const refs = (steps.length ? steps.map(step => step.page) : $('reference').value.split(',').map(x => Number(x.trim())).filter(x => Number.isInteger(x) && x >= 0));
  const virtualPages = [...new Set(refs)];
  $('virtualPages').innerHTML = virtualPages.map(page => {
    const entry = s ? s.pageTable[page] : null, frame = entry ? entry.frame : null, active = s && s.page === page;
    return `<span class="virtual-page ${frame !== null ? 'present' : ''} ${active ? 'active-page' : ''}" title="${frame !== null ? 'Có trong RAM' : 'Chưa nạp vào RAM'}"><b>P${page}</b><small>${frame !== null ? `Khung ${frame}` : 'Chưa nạp'}</small></span>`;
  }).join('');
  $('frames').innerHTML = Array.from({ length: count }, (_, i) => {
    const active = s && s.activeFrame === i, action = s && active ? s.action : ''; const className = `frame ${active ? 'active' : ''} ${action === 'replace' ? 'victim' : action === 'load' ? 'loaded' : ''}`;
    return `<div class="${className}"><span>Khung trang ${i}</span><strong>${s ? s.frames[i] === null ? '—' : s.frames[i] : '—'}</strong><small>${s && s.frames[i] !== null ? 'Có mặt (Present): 1' : 'Trống'}</small></div>`;
  }).join('');
  if (!s) { $('lruOrder').innerHTML = ''; $('pageTable').innerHTML = ''; return; }
  $('lruOrder').innerHTML = s.order.map((p, i) => `<i class="${i === s.order.length - 1 ? 'oldest' : ''}" title="${i === 0 ? 'Mới nhất' : 'Cũ hơn'}">P${p}</i>`).join('');
  $('pageTable').innerHTML = s.virtualPages.map(page => {
    const entry = s.pageTable[page];
    return `<tr><td><b>P${page}</b></td><td>${entry.present ? entry.frame : '—'}</td><td>${entry.present ? '1' : '0'}</td></tr>`;
  }).join('');
}
function renderHistory() {
  $('history').innerHTML = steps.slice(0, stepIndex).map(s => `<tr><td>${s.step}</td><td><b>${s.page}</b></td><td>${s.result === 'Hit' ? 'Truy cập thành công (Hit)' : 'Lỗi trang (Fault)'}</td><td>${s.victim === null ? '—' : s.victim}</td><td>${s.order.map(p => 'P' + p).join(' → ')}</td></tr>`).join('');
}
function renderStats(s) {
  const state = s || { hits: 0, faults: 0 }, total = stepIndex; $('total').textContent = total; $('hits').textContent = state.hits; $('faults').textContent = state.faults; $('hitRate').textContent = total ? (100 * state.hits / total).toFixed(1) + '%' : '0%'; $('faultRate').textContent = total ? (100 * state.faults / total).toFixed(1) + '%' : '0%';
}
function step() { if (stepIndex < steps.length) { stepIndex++; render(); } if (stepIndex >= steps.length) pause(); }
function play() { if (!steps.length || stepIndex >= steps.length) return; clearInterval(timer); timer = setInterval(step, Number($('speed').value)); $('pause').disabled = false; $('play').disabled = true; $('start').disabled = true; $('step').disabled = true; }
function pause() { clearInterval(timer); timer = null; $('pause').disabled = true; $('play').disabled = !steps.length || stepIndex >= steps.length; $('start').disabled = false; if (steps.length && stepIndex < steps.length) $('step').disabled = false; else if (steps.length) $('step').disabled = true; }
function generateRandomReference() {
  const count = Math.max(1, Number($('frameCount').value) || 3), length = 10 + Math.floor(Math.random() * 6), pageLimit = Math.max(5, count * 3);
  const refs = Array.from({ length }, () => Math.floor(Math.random() * pageLimit));
  $('reference').value = refs.join(', ');
  reset();
  say(`Đã tạo chuỗi ngẫu nhiên gồm ${length} trang.`, 'ok');
}
function reset() { pause(); setConfigDisabled(false); steps = []; stepIndex = 0; frameCount = 0; $('start').disabled = false; $('play').disabled = true; $('step').disabled = true; $('pause').disabled = true; $('history').innerHTML = ''; $('pageTable').innerHTML = ''; say(''); render(); }
$('start').onclick = start; $('play').onclick = play; $('step').onclick = step; $('pause').onclick = pause; $('reset').onclick = reset; $('randomReference').onclick = generateRandomReference; $('speed').onchange = () => { if (timer) play(); }; render();
:root{--ink:#2a2d3a;--muted:#6d7286;--bg:#f3f1ff;--card:#fff;--line:#dddaf2;--primary:#6750a4;--dark:#36275b;--violet:#8b79c9}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,sans-serif;color:var(--ink);background:var(--bg)}.hero{padding:32px max(20px,calc((100% - 1180px)/2));color:#fff;background:linear-gradient(115deg,var(--dark),var(--primary))}.hero h1{margin:2px 0 4px;font-size:clamp(26px,4vw,38px)}.hero p{margin:0}.eyebrow{text-transform:uppercase;letter-spacing:.16em;font-weight:800;font-size:12px;color:#d9d2ff}
main{max-width:1180px;margin:24px auto;padding:0 18px 44px;display:grid;gap:18px}.grid{display:grid;grid-template-columns:1.15fr .85fr;gap:18px}.memory-grid{grid-template-columns:1fr 1fr}.card{min-width:0;padding:20px;background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:0 10px 28px #3c2a6812}h2{margin:0 0 16px;font-size:17px}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse}th,td{padding:9px 8px;border-bottom:1px solid var(--line);text-align:left}th{font-size:11px;text-transform:uppercase;color:var(--muted)}
label{display:grid;gap:6px;margin-bottom:12px}input,select,button{font:inherit;border:1px solid #bab3d5;border-radius:9px;padding:9px 10px;background:#fff;color:var(--ink)}input:focus,select:focus,button:focus-visible{outline:3px solid #6750a430;border-color:var(--primary)}button{cursor:pointer;font-weight:750;transition:.16s}button:hover:not(:disabled){transform:translateY(-1px);background:#f0edff}button.primary{background:var(--primary);border-color:var(--primary);color:#fff}button:disabled{opacity:.45;cursor:not-allowed}.controls{display:flex;flex-wrap:wrap;gap:8px}.message{min-height:22px;color:#b42318}.message.ok{color:#18794e}.badge{display:inline-block;padding:5px 10px;border-radius:999px;background:#eeeaff;color:var(--primary);font-size:12px;font-weight:800}.badge.hit{background:#dcfce7;color:#166534}.badge.fault{background:#fff1d6;color:#9a6700}
.input-with-action{display:flex;gap:8px}.input-with-action input{min-width:0;flex:1}.input-with-action button{white-space:nowrap}
.virtual-pages{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}.virtual-page{min-width:74px;padding:8px;border:1px solid var(--line);border-radius:9px;background:#faf9ff;text-align:center}.virtual-page.present{border-color:#6750a4;background:#eeeaff}.virtual-page b,.virtual-page small{display:block}.virtual-page small{color:var(--muted);font-size:10px}
.virtual-page.active-page{border-color:#6750a4;box-shadow:0 0 0 4px #6750a420;background:#e9e3ff}.frame.active{border-color:#6750a4;box-shadow:0 0 0 5px #6750a420}.frame.loaded{border-color:#18794e;box-shadow:0 0 0 5px #18794e20}.frame.victim{border-color:#c2410c;box-shadow:0 0 0 5px #c2410c20}.page-table-wrap{margin-top:12px}.page-table{width:100%;border-collapse:collapse}.page-table th,.page-table td{text-align:center}.page-table th:first-child,.page-table td:first-child{text-align:left}
.frames{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:10px}.frame{min-height:100px;padding:12px;border:2px solid var(--line);border-radius:12px;background:#faf9ff;text-align:center}.frame.active{border-color:var(--primary);box-shadow:0 0 0 4px #6750a414}.frame span{display:block;color:var(--muted);font-size:11px}.frame strong{display:block;font-size:30px;margin:8px 0}.subhead{color:var(--muted);font-size:12px;margin-bottom:8px}.lru-order{display:flex;flex-wrap:wrap;align-items:center;gap:7px;min-height:42px}.lru-order i{display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--primary);color:#fff;font-style:normal;font-weight:800}.lru-order i.oldest{background:#e0dced;color:var(--dark)}.page-table{display:grid;gap:6px;margin-top:12px}.page-row{display:flex;justify-content:space-between;padding:7px 9px;border:1px solid var(--line);border-radius:8px;font-size:13px}
.stats{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}.stats div{padding:12px;border-radius:10px;background:#f4f2ff}.stats span{display:block;color:var(--muted);font-size:12px}.stats strong{font-size:19px}
@media(max-width:800px){.grid,.memory-grid{grid-template-columns:1fr}.stats{grid-template-columns:repeat(2,1fr)}}@media(max-width:460px){main{padding-inline:10px}.card{padding:15px}.stats{grid-template-columns:1fr}.input-with-action{flex-direction:column}.input-with-action button{width:100%}}
