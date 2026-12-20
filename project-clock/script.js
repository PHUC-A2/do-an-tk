'use strict';
const $ = id => document.getElementById(id);
let frameCount = 0;
let timeline = [];
let cursor = 0;
let timer = null;

function parseInput() {
  const count = Number($('frameCount').value);
  if (!Number.isSafeInteger(count) || count < 1 || count > 20) {
    return { error: 'Số lượng khung trang (Frame) phải là số nguyên từ 1 đến 20.' };
  }

  const text = $('reference').value.trim();
  if (!text) return { error: 'Chuỗi tham chiếu không được để trống.' };
  if (/,\s*,/.test(text) || /^,|,$/.test(text)) {
    return { error: 'Chuỗi tham chiếu có dấu phân tách rỗng. Hãy nhập các số trang cách nhau bằng dấu phẩy hoặc khoảng trắng.' };
  }

  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (!parts.length) return { error: 'Chuỗi tham chiếu không được để trống.' };
  if (parts.some(part => !/^\d+$/.test(part))) {
    return { error: 'Chuỗi tham chiếu chỉ được chứa số trang nguyên không âm, phân tách bằng dấu phẩy hoặc khoảng trắng.' };
  }

  const refs = parts.map(Number);
  if (refs.some(page => !Number.isSafeInteger(page))) {
    return { error: 'Giá trị trang vượt giới hạn tính toán an toàn.' };
  }
  return { count, refs };
}

function pageTableState(frames, virtualPages) {
  return virtualPages.map(page => {
    const frame = frames.indexOf(page);
    return { page, frame: frame >= 0 ? frame : null, present: frame >= 0 ? 1 : 0 };
  });
}

function snapshot({
  accessId,
  step,
  page,
  result,
  frames,
  bits,
  hand,
  hits,
  faults,
  replacements,
  victim,
  victimFrame,
  action,
  checkedFrame,
  beforeBit,
  afterBit,
  scanText,
  accessEnd
}) {
  return {
    accessId,
    step,
    page,
    result,
    frames: [...frames],
    bits: [...bits],
    hand,
    hits,
    faults,
    replacements,
    victim,
    victimFrame,
    action,
    checkedFrame,
    beforeBit,
    afterBit,
    scanText,
    accessEnd
  };
}

function buildClockTimeline(refs, count) {
  const virtualPages = [...new Set(refs)];
  const frames = Array(count).fill(null);
  const bits = Array(count).fill(0);
  let hand = 0;
  let hits = 0;
  let faults = 0;
  let replacements = 0;
  const timelineItems = [];

  refs.forEach((page, index) => {
    const accessId = index + 1;
    const found = frames.indexOf(page);

    if (found >= 0) {
      hits++;
      bits[found] = 1;
      timelineItems.push(snapshot({
        accessId,
        step: accessId,
        page,
        result: 'Hit',
        frames,
        bits,
        hand,
        hits,
        faults,
        replacements,
        victim: null,
        victimFrame: null,
        action: 'hit',
        checkedFrame: found,
        beforeBit: 1,
        afterBit: 1,
        scanText: `Trang P${page} đã tồn tại tại khung ${found}. Đánh dấu truy cập thành công (Hit); Reference Bit giữ hoặc đặt thành 1. Clock Hand không di chuyển.`,
        accessEnd: true
      }));
      return;
    }

    faults++;
    const empty = frames.indexOf(null);
    if (empty >= 0) {
      frames[empty] = page;
      bits[empty] = 1;
      hand = (empty + 1) % count;
      timelineItems.push(snapshot({
        accessId,
        step: accessId,
        page,
        result: 'Fault',
        frames,
        bits,
        hand,
        hits,
        faults,
        replacements,
        victim: null,
        victimFrame: null,
        action: 'load',
        checkedFrame: empty,
        beforeBit: 0,
        afterBit: 1,
        scanText: `Trang P${page} chưa có trong RAM. Nạp vào khung trống ${empty}; Reference Bit được đặt từ 0 thành 1. Không xảy ra thay thế.`,
        accessEnd: true
      }));
      return;
    }

    let victim = null;
    let victimFrame = null;
    while (true) {
      const checkedFrame = hand;
      const beforeBit = bits[checkedFrame];

      if (beforeBit === 1) {
        bits[checkedFrame] = 0;
        timelineItems.push(snapshot({
          accessId,
          step: accessId,
          page,
          result: 'Fault',
          frames,
          bits,
          hand: checkedFrame,
          hits,
          faults,
          replacements,
          victim: null,
          victimFrame: null,
          action: 'second-chance',
          checkedFrame,
          beforeBit: 1,
          afterBit: 0,
          scanText: `Khung ${checkedFrame} có Reference Bit = 1. Đặt bit về 0 để cấp cơ hội thứ hai, giữ P${frames[checkedFrame]}, rồi chuyển Clock Hand sang khung tiếp theo.`,
          accessEnd: false
        }));
        hand = (hand + 1) % count;
        continue;
      }

      victimFrame = checkedFrame;
      victim = frames[checkedFrame];
      frames[checkedFrame] = page;
      bits[checkedFrame] = 1;
      replacements++;
      hand = (hand + 1) % count;
      timelineItems.push(snapshot({
        accessId,
        step: accessId,
        page,
        result: 'Fault',
        frames,
        bits,
        hand,
        hits,
        faults,
        replacements,
        victim,
        victimFrame,
        action: 'replace',
        checkedFrame,
        beforeBit: 0,
        afterBit: 1,
        scanText: `Khung ${checkedFrame} có Reference Bit = 0. Chọn P${victim} làm nạn nhân, thay bằng P${page}, đặt Reference Bit = 1 và di chuyển Clock Hand sang khung ${hand}.`,
        accessEnd: true
      }));
      break;
    }
  });

  return { virtualPages, timeline: timelineItems };
}

function say(text, kind = '') {
  $('message').textContent = text;
  $('message').className = 'message ' + kind;
}

function setConfigDisabled(disabled) {
  $('frameCount').disabled = disabled;
  $('reference').disabled = disabled;
  $('randomReference').disabled = disabled;
  $('speed').disabled = disabled;
}

function start() {
  const input = parseInput();
  if (input.error) return say(input.error, 'error');
  pause();
  frameCount = input.count;
  const simulation = buildClockTimeline(input.refs, input.count);
  window.clockVirtualPages = simulation.virtualPages;
  timeline = simulation.timeline;
  cursor = 0;
  setConfigDisabled(true);
  renderInitial();
  $('step').disabled = !timeline.length;
  $('play').disabled = !timeline.length;
  say('Đã khởi tạo mô phỏng Clock.', 'ok');
}

function ringPosition(index, count) {
  const angle = -90 + index * (360 / count);
  const radians = angle * Math.PI / 180;
  const radius = count <= 6 ? 42 : 43;
  return { left: 50 + radius * Math.cos(radians), top: 50 + radius * Math.sin(radians), angle };
}

function renderRing(state) {
  const ring = $('clockRing');
  const count = frameCount || Number($('frameCount').value) || 1;
  ring.className = 'clock-ring' + (count > 10 ? ' compact' : '');
  ring.querySelectorAll('.clock-frame').forEach(frame => frame.remove());

  for (let i = 0; i < count; i++) {
    const pos = ringPosition(i, count);
    const frame = document.createElement('div');
    frame.className = 'clock-frame';
    frame.style.left = pos.left + '%';
    frame.style.top = pos.top + '%';
    if (state) {
      if (state.hand === i) frame.classList.add('active');
      if (state.checkedFrame === i) frame.classList.add(state.action === 'replace' ? 'victim' : 'checked');
      if (state.action === 'load' && state.checkedFrame === i) frame.classList.add('loaded');
      if (state.action === 'hit' && state.checkedFrame === i) frame.classList.add('hit');
    }
    const page = state && state.frames && state.frames[i] != null ? `P${state.frames[i]}` : 'Trống';
    const bit = state && state.bits ? state.bits[i] : 0;
    frame.innerHTML = `<div><span>Khung ${i}</span><strong>${page}</strong><b class="bit ${bit ? 'one' : ''}">R=${bit}</b></div>`;
    ring.appendChild(frame);
  }

  let hand = ring.querySelector('.clock-hand');
  if (!hand) {
    hand = document.createElement('div');
    hand.className = 'clock-hand';
    hand.style.transform = 'rotate(-90deg)';
    ring.appendChild(hand);
  }
  if (state) {
    const pos = ringPosition(state.hand, count);
    const previous = Number(hand.dataset.angle ?? pos.angle);
    let delta = ((pos.angle - previous + 540) % 360) - 180;
    const continuous = previous + delta;
    hand.dataset.angle = String(continuous);
    hand.style.transform = `rotate(${continuous}deg)`;
  }
}

function renderVirtualPages(state) {
  if (!window.clockVirtualPages) {
    $('virtualPages').innerHTML = '<span class="hint">Chuỗi trang sẽ xuất hiện sau khi nhấn Chạy.</span>';
    return;
  }

  $('virtualPages').innerHTML = window.clockVirtualPages.map(page => {
    let frame = null;
    let present = false;
    if (state) {
      frame = state.frames.indexOf(page);
      present = frame >= 0;
    }
    const active = state && state.page === page;
    const replaced = state && state.action === 'replace' && state.victim === page;
    const fault = state && active && state.result === 'Fault';
    const hit = state && active && state.result === 'Hit';
    const classes = [
      'virtual-page',
      present ? 'present' : '',
      active ? 'active-page' : '',
      replaced ? 'replaced-page' : '',
      fault ? 'fault-page' : '',
      hit ? 'hit-page' : ''
    ].filter(Boolean).join(' ');
    return `<span class="${classes}" title="${present ? 'Có trong RAM' : 'Chưa có trong RAM'}"><b>P${page}</b><small>${present ? `Khung ${frame}` : 'Chưa nạp'} · Present=${present ? 1 : 0}</small></span>`;
  }).join('');
}

function renderPageTable(state) {
  if (!state) {
    $('pageTable').innerHTML = '';
    return;
  }
  $('pageTable').innerHTML = pageTableState(state.frames, window.clockVirtualPages || []).map(entry =>
    `<tr><td><b>P${entry.page}</b></td><td>${entry.frame === null ? '—' : entry.frame}</td><td>${entry.present}</td></tr>`
  ).join('');
}

function renderStats(state) {
  if (!state) {
    $('hits').textContent = '0';
    $('faults').textContent = '0';
    $('replacements').textContent = '0';
    $('total').textContent = '0';
    $('hitRate').textContent = '0%';
    $('faultRate').textContent = '0%';
    $('faultCount').textContent = '0';
    return;
  }
  $('hits').textContent = state.hits;
  $('faults').textContent = state.faults;
  $('replacements').textContent = state.replacements;
  $('total').textContent = state.step;
  $('hitRate').textContent = state.step ? (100 * state.hits / state.step).toFixed(1) + '%' : '0%';
  $('faultRate').textContent = state.step ? (100 * state.faults / state.step).toFixed(1) + '%' : '0%';
  $('faultCount').textContent = state.faults;
}

function renderHistory() {
  if (!cursor) {
    $('history').innerHTML = '';
    return;
  }
  const completedAccesses = timeline.slice(0, cursor).filter(item => item.accessEnd);
  $('history').innerHTML = completedAccesses.map(item =>
    `<tr><td>${item.step}</td><td><b>P${item.page}</b></td><td>${item.result === 'Hit' ? 'Truy cập thành công (Hit)' : 'Lỗi trang (Fault)'}</td><td>${item.victim === null ? '—' : `P${item.victim}`}</td><td>Khung ${item.hand}</td></tr>`
  ).join('');
}

function renderScanLog(state) {
  if (!state) {
    $('scanLog').innerHTML = '<span class="hint">Các lần kiểm tra và đặt Reference Bit sẽ hiển thị tại đây.</span>';
    return;
  }

  const items = timeline.slice(0, cursor).filter(item => item.accessId === state.accessId);
  $('scanLog').innerHTML = items.map(item =>
    `<div class="scan-event ${item.action}">
      <b>Bước ${item.step}</b>
      <span>${item.scanText}</span>
      ${item.checkedFrame !== null && item.checkedFrame !== undefined ? `<small>Khung ${item.checkedFrame}: R ${item.beforeBit} → ${item.afterBit}</small>` : ''}
    </div>`
  ).join('');
}

function renderInitial() {
  const count = frameCount || Number($('frameCount').value) || 1;
  const state = {
    frames: Array(count).fill(null),
    bits: Array(count).fill(0),
    hand: 0,
    hits: 0,
    faults: 0,
    replacements: 0,
    step: 0,
    page: null,
    result: null,
    checkedFrame: null,
    action: 'initial'
  };
  $('currentPage').textContent = '—';
  $('stepBadge').textContent = 'Chờ khởi tạo';
  $('stepBadge').className = 'badge';
  $('explanation').textContent = 'Nhấn Bước tiếp để thực hiện lần truy cập đầu tiên hoặc Tiếp tục để chạy tự động.';
  renderRing(state);
  renderVirtualPages(state);
  renderPageTable(state);
  renderStats(state);
  renderHistory();
  renderScanLog(null);
  $('step').disabled = !timeline.length;
  $('play').disabled = !timeline.length;
}

function renderState() {
  if (cursor <= 0) {
    renderInitial();
    return;
  }
  const state = timeline[cursor - 1];
  $('currentPage').textContent = `P${state.page}`;
  $('stepBadge').textContent = state.result === 'Hit'
    ? 'Truy cập thành công (Hit)'
    : 'Lỗi trang (Fault)';
  $('stepBadge').className = 'badge ' + (state.result === 'Hit' ? 'hit' : 'fault');
  $('explanation').textContent = state.scanText;
  renderRing(state);
  renderVirtualPages(state);
  renderPageTable(state);
  renderStats(state);
  renderHistory();
  renderScanLog(state);
  if (cursor >= timeline.length) pause();
}

function currentState() {
  return cursor > 0 ? timeline[cursor - 1] : null;
}

function advanceMicroStep() {
  if (cursor >= timeline.length) {
    pause();
    return;
  }
  cursor++;
  renderState();
  if (cursor >= timeline.length && window.SimHistory) window.SimHistory.save();
}

function step() {
  if (!timeline.length || cursor >= timeline.length) return;
  const accessId = timeline[cursor].accessId;
  let end = cursor;
  while (end < timeline.length && timeline[end].accessId === accessId) end++;
  cursor = end;
  renderState();
  if (cursor >= timeline.length && window.SimHistory) window.SimHistory.save();
}

function play() {
  if (!timeline.length || cursor >= timeline.length) return;
  clearInterval(timer);
  timer = setInterval(advanceMicroStep, Number($('speed').value));
  $('pause').disabled = false;
  $('play').disabled = true;
  $('start').disabled = true;
  $('step').disabled = true;
}

function pause() {
  clearInterval(timer);
  timer = null;
  $('pause').disabled = true;
  $('play').disabled = !timeline.length || cursor >= timeline.length;
  $('start').disabled = false;
  $('step').disabled = !timeline.length || cursor >= timeline.length;
}

function generateRandomReference() {
  const count = Math.max(1, Number($('frameCount').value) || 3);
  const length = 10 + Math.floor(Math.random() * 6);
  const pageLimit = Math.max(5, count * 3);
  const refs = Array.from({ length }, () => Math.floor(Math.random() * pageLimit));
  $('reference').value = refs.join(', ');
  reset();
  say(`Đã tạo chuỗi ngẫu nhiên gồm ${length} trang.`, 'ok');
}

function reset() {
  pause();
  setConfigDisabled(false);
  frameCount = 0;
  timeline = [];
  cursor = 0;
  window.clockVirtualPages = null;
  $('start').disabled = false;
  $('play').disabled = true;
  $('step').disabled = true;
  $('pause').disabled = true;
  $('history').innerHTML = '';
  $('pageTable').innerHTML = '';
  say('');
  renderInitial();
}

$('start').onclick = start;
$('play').onclick = play;
$('step').onclick = step;
$('pause').onclick = pause;
$('reset').onclick = reset;
$('randomReference').onclick = generateRandomReference;
$('speed').onchange = () => { if (timer) play(); };
renderInitial();

/* ===== Lịch sử mô phỏng (Simulation History) ===== */
(function () {
  if (!window.SimHistory) return;

  function snapshotInput() {
    const parsed = parseInput();
    if (parsed.error) return { frameCount: frameCount || 0, reference: [] };
    return { frameCount: parsed.count, reference: parsed.refs };
  }

  function currentSummary() {
    return {
      total: $('total').textContent,
      hits: $('hits').textContent,
      faults: $('faults').textContent,
      replacements: $('replacements').textContent,
      hitRate: $('hitRate').textContent,
      faultRate: $('faultRate').textContent
    };
  }

  function setInteractive(enabled) {
    ['frameCount', 'reference', 'randomReference', 'speed', 'start', 'play', 'step', 'pause', 'reset'].forEach(id => {
      const el = $(id); if (el) el.disabled = !enabled;
    });
  }

  window.SimHistory.init({
    algorithm: 'Clock',
    getInput: snapshotInput,
    getSummary: currentSummary,
    describeInput(input) {
      return `${input.frameCount} khung trang · Chuỗi: ${(input.reference || []).join(', ')}`;
    },
    describeSummary(summary) {
      return `Tổng ${summary.total} · Hit ${summary.hits} · Fault ${summary.faults} · Thay thế ${summary.replacements} · Hit rate ${summary.hitRate} · Fault rate ${summary.faultRate}`;
    },
    restore(input, options) {
      $('frameCount').value = input.frameCount;
      $('reference').value = (input.reference || []).join(', ');
      reset();
      start();
      cursor = timeline.length;
      renderState();
      if (options && options.readOnly) pause();
    },
    setInteractive
  });
})();
