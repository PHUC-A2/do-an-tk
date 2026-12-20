const C = ['#175cd3', '#0f8a62', '#7f56d9', '#d06b14', '#087ea4', '#c11574']; let P = [], E = [], S = [], at = 0, timer; const $ = x => document.getElementById(x);
        function say(x, c = '') { $('msg').textContent = x; $('msg').className = 'note ' + c } function sample() { P = [['P1', 0, 10], ['P2', 1, 5], ['P3', 2, 8], ['P4', 3, 4]]; $('q').value = 2; rows(); reset(); say('Đã nạp dữ liệu mẫu.', 'ok') }
        function rows() { $('rows').innerHTML = P.map((p, i) => '<tr><td><b>' + p[0] + '</b></td><td><input data-i="' + i + '" data-k="1" type="number" min="0" value="' + p[1] + '"></td><td><input data-i="' + i + '" data-k="2" type="number" min="1" value="' + p[2] + '"></td><td><button class="remove" data-d="' + i + '">×</button></td></tr>').join(''); document.querySelectorAll('[data-k]').forEach(x => x.oninput = () => { P[x.dataset.i][x.dataset.k] = +x.value; reset() }); document.querySelectorAll('[data-d]').forEach(x => x.onclick = () => { P.splice(x.dataset.d, 1); rows(); reset() }) }
        function valid() { let q = +$('q').value; if (!P.length) return 'Thêm ít nhất một tiến trình.'; if (!Number.isInteger(q) || q < 1) return 'Time Quantum phải là số nguyên dương.'; for (let p of P) if (!Number.isInteger(p[1]) || p[1] < 0 || !Number.isInteger(p[2]) || p[2] < 1) return 'Thời điểm đến phải ≥ 0 và thời gian xử lý phải là số nguyên dương.'; return '' }
        function start() { let er = valid(); if (er) return say(er, 'error'); pause(); let q = +$('q').value, ps = P.map((p, i) => ({ id: p[0], a: p[1], b: p[2], i, r: p[2], ct: null, first: null })).sort((a, b) => a.a - b.a || a.i - b.i), t = 0, k = 0, r = [], o = []; while (k < ps.length || r.length) { while (k < ps.length && ps[k].a <= t) r.push(ps[k++]); if (!r.length) { let n = ps[k].a; if (n > t) o.push({ id: 'IDLE', s: t, e: n, type: 'idle' }); t = n; continue } let p = r.shift(), s = t, d = Math.min(q, p.r); if (p.first === null) p.first = s; t += d; p.r -= d; while (k < ps.length && ps[k].a <= t) r.push(ps[k++]); let done = !p.r; if (done) p.ct = t; else r.push(p); o.push({ id: p.id, s, e: t, type: done ? 'done' : 'quantum' }) } E = o; S = ps; at = 0; render(); $('play').disabled = $('step').disabled = false; say('Đã tạo lịch RR ' + E.length + ' lượt. Dùng Bước tiếp hoặc Tiếp tục.', 'ok') }
        function after(n) { let q = [], k = 0, rem = Object.fromEntries(S.map(p => [p.id, p.b])), a = [...S].sort((x, y) => x.a - y.a || x.i), t = 0; for (let j = 0; j < n; j++) { let e = E[j]; while (k < a.length && a[k].a <= e.s) q.push(a[k++]); if (e.id === 'IDLE') { t = e.e; continue } let p = a.find(x => x.id === e.id); q = q.filter(x => x.id !== p.id); rem[p.id] -= e.e - e.s; while (k < a.length && a[k].a <= e.e) q.push(a[k++]); if (rem[p.id]) q.push(p); t = e.e } while (k < a.length && a[k].a <= t) q.push(a[k++]); return q }
        function processState(v) { let source = S.length ? S : P.map((p, i) => ({ id: p[0], a: p[1], b: p[2], i })), remaining = Object.fromEntries(source.map(p => [p.id, p.b])); v.forEach(e => { if (e.id !== 'IDLE') remaining[e.id] -= e.e - e.s }); $('processState').innerHTML = source.slice().sort((a, b) => a.i - b.i).map(p => '<tr><td><b>' + p.id + '</b></td><td>' + p.a + '</td><td>' + (remaining[p.id] <= 0 ? '<span class="process-state-finished">Hoàn tất</span>' : remaining[p.id] + ' ms') + '</td></tr>').join('') }
        function render() { let v = E.slice(0, at), last = v.at(-1), t = last?.e || 0, done = S.filter(p => p.ct !== null && p.ct <= t), q = after(at); $('clock').textContent = t + ' ms'; $('running').textContent = last ? (last.id === 'IDLE' ? 'Idle' : last.id) : '—'; $('done').textContent = done.length + '/' + P.length; $('qc').textContent = q.length; $('queue').innerHTML = q.length ? q.map(p => '<i style="background:' + C[p.i % C.length] + '">' + p.id + '</i>').join('') : '<span class="hint">Hàng đợi đang trống.</span>'; $('legend').innerHTML = P.map((p, i) => '<span><i class="dot" style="background:' + C[i % C.length] + '"></i>' + p[0] + '</span>').join(''); processState(v); gantt(v); $('log').innerHTML = v.length ? v.slice().reverse().map(e => '<div class="event"><b>' + e.s + ' → ' + e.e + ' ms</b><span>' + (e.id === 'IDLE' ? 'CPU nhàn rỗi, chờ tiến trình mới.' : 'CPU thực thi <b>' + e.id + '</b> ' + (e.e - e.s) + ' ms — ' + (e.type === 'done' ? 'hoàn thành.' : 'hết quantum, quay lại Ready Queue.')) + '</span></div>').join('') : '<span class="hint">Các sự kiện sẽ hiển thị tại đây.</span>'; result(at === E.length && E.length); requestAnimationFrame(syncTimelineHeight) }
        function gantt(v) { let g = $('gantt'), z = $('times'); if (!v.length) { g.className = 'gantt'; g.innerHTML = '<span class="hint">Chưa có khoảng xử lý nào được thực thi.</span>'; z.innerHTML = ''; return } let all = v.at(-1).e - v[0].s, off = 0, compact = v.length > 10; g.className = 'gantt ' + (compact ? 'compact' : ''); g.innerHTML = v.map(e => '<div class="slot" style="--d:' + (e.e - e.s) + ';background:' + (e.id === 'IDLE' ? '#64748b' : C[S.find(p => p.id === e.id).i % C.length]) + '" title="' + e.id + ': ' + e.s + '–' + e.e + ' ms"><span class="name">' + e.id + '</span><small>' + e.s + '–' + e.e + '</small></div>').join(''); z.innerHTML = v.map(e => { let x = off / all * 100; off += e.e - e.s; return '<span style="left:' + x + '%">' + e.s + '</span>' }).join('') + '<span style="left:100%">' + v.at(-1).e + '</span>'; $('gnote').textContent = compact ? 'Đang thu gọn để hiển thị toàn bộ ' + v.length + ' khoảng thời gian.' : 'Mỗi khối là một lượt cấp CPU.' }
        function result(final) { $('result').innerHTML = S.map(p => { let tat = final ? p.ct - p.a : '—', wt = final ? tat - p.b : '—'; return '<tr><td><b>' + p.id + '</b></td><td>' + p.a + '</td><td>' + p.b + '</td><td>' + (final ? p.ct : '—') + '</td><td>' + tat + '</td><td>' + wt + '</td></tr>' }).join(''); if (!final) return ['awt', 'atat', 'util', 'through'].forEach(x => $(x).textContent = '—'); let n = S.length, aw = S.reduce((x, p) => x + p.ct - p.a - p.b, 0) / n, aa = S.reduce((x, p) => x + p.ct - p.a, 0) / n, total = E.at(-1).e, busy = E.filter(e => e.id !== 'IDLE').reduce((x, e) => x + e.e - e.s, 0); $('awt').textContent = aw.toFixed(2) + ' ms'; $('atat').textContent = aa.toFixed(2) + ' ms'; $('util').textContent = (100 * busy / total).toFixed(1) + '%'; $('through').textContent = (n / total).toFixed(3) + ' tiến trình/mili giây' }
        function syncTimelineHeight() { const timeline = $('timelineCard'), results = $('resultsCard'), log = $('log'); if (!timeline || !results || !log) return; if (window.innerWidth <= 800) { timeline.style.height = ''; log.style.height = ''; return } const cardStyle = getComputedStyle(timeline), title = timeline.querySelector('.title'), titleStyle = getComputedStyle(title), reserved = parseFloat(cardStyle.paddingTop) + parseFloat(cardStyle.paddingBottom) + title.offsetHeight + parseFloat(titleStyle.marginBottom), logHeight = Math.max(120, results.offsetHeight - reserved); timeline.style.height = results.offsetHeight + 'px'; log.style.height = logHeight + 'px' }
        function step() { if (at < E.length) { at++; render(); if (at >= E.length) { pause(); if (window.SimHistory) window.SimHistory.save() } } } function play() { if (at >= E.length) return; clearInterval(timer); timer = setInterval(step, +$('speed').value); $('play').disabled = $('step').disabled = true; $('pause').disabled = false } function pause() { clearInterval(timer); timer = null; $('pause').disabled = true; $('play').disabled = $('step').disabled = !E.length || at >= E.length } function reset() { pause(); E = []; S = []; at = 0; render(); $('done').textContent = '0/' + P.length; $('legend').innerHTML = ''; $('gnote').textContent = 'Mỗi khối là một lượt cấp CPU.' }
        new ResizeObserver(syncTimelineHeight).observe($('resultsCard'));
        window.addEventListener('resize', syncTimelineHeight);
        $('add').onclick = () => { let n = P.length + 1; while (P.some(x => x[0] === 'P' + n)) n++; P.push(['P' + n, 0, 1]); rows(); reset() }; $('sample').onclick = sample; $('start').onclick = start; $('step').onclick = step; $('play').onclick = play; $('pause').onclick = pause; $('reset').onclick = () => { reset(); say('Đã đặt lại trạng thái mô phỏng.') }; $('q').oninput = reset; $('speed').onchange = () => { if (timer) play() }; sample();

        // ===== Lịch sử mô phỏng (Simulation History) =====
        (function () {
            if (!window.SimHistory) return;

            function snapshotInput() {
                return {
                    quantum: Number($('q').value),
                    processes: P.map(process => [process[0], Number(process[1]), Number(process[2])])
                };
            }

            function currentSummary() {
                return {
                    avgWaiting: $('awt').textContent,
                    avgTurnaround: $('atat').textContent,
                    cpuUtilization: $('util').textContent,
                    throughput: $('through').textContent
                };
            }

            function setInteractive(enabled) {
                ['start', 'play', 'step', 'pause', 'reset', 'add', 'sample', 'q', 'speed'].forEach(id => {
                    const el = $(id); if (el) el.disabled = !enabled;
                });
                document.querySelectorAll('[data-k], [data-d]').forEach(el => { el.disabled = !enabled; });
            }

            window.SimHistory.init({
                algorithm: 'RR',
                getInput: snapshotInput,
                getSummary: currentSummary,
                describeInput(input) {
                    const list = (input.processes || []).map(p => `${p[0]}(${p[1]}, ${p[2]})`);
                    return `Quantum ${input.quantum} ms · ${(input.processes || []).length} tiến trình · ${list.join(' · ')}`;
                },
                describeSummary(summary) {
                    return `Chờ TB: ${summary.avgWaiting} · Quay vòng TB: ${summary.avgTurnaround} · CPU: ${summary.cpuUtilization} · Thông lượng: ${summary.throughput}`;
                },
                restore(input, options) {
                    P = (input.processes || []).map(p => [p[0], Number(p[1]), Number(p[2])]);
                    $('q').value = input.quantum;
                    rows();
                    reset();
                    start();
                    at = E.length;
                    render();
                    if (options && options.readOnly) pause();
                },
                setInteractive
            });
        })();
