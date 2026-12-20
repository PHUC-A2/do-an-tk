const COLORS = ['#b45309', '#047857', '#7e22ce', '#be123c', '#0e7490', '#4d7c0f', '#c2410c', '#6d4c41'];
        const $ = id => document.getElementById(id);
        let processes = [], schedule = [], at = 0, timer = null;

        function escapeHtml(value) {
            return String(value).replace(/[&<>"']/g, char => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
            })[char]);
        }

        function say(message, kind = '') {
            $('msg').textContent = message;
            $('msg').className = 'note ' + kind;
        }

        function loadSample() {
            processes = [['P1', 0, 10], ['P2', 3, 4], ['P3', 5, 2], ['P4', 6, 1]];
            renderRows();
            reset();
            say('Đã nạp dữ liệu mẫu.', 'ok');
        }

        function renderRows() {
            $('rows').innerHTML = processes.map((process, index) =>
                `<tr>
                    <td><input class="pid" aria-label="Mã tiến trình ${index + 1}" data-i="${index}" data-k="0" value="${escapeHtml(process[0])}" maxlength="24"></td>
                    <td><input aria-label="Thời điểm đến của ${escapeHtml(process[0])}" data-i="${index}" data-k="1" type="number" min="0" step="1" value="${escapeHtml(process[1])}"></td>
                    <td><input aria-label="Thời gian xử lý của ${escapeHtml(process[0])}" data-i="${index}" data-k="2" type="number" min="1" step="1" value="${escapeHtml(process[2])}"></td>
                    <td><button class="remove" data-d="${index}" aria-label="Xóa ${escapeHtml(process[0])}">×</button></td>
                </tr>`).join('');
            document.querySelectorAll('#rows [data-k]').forEach(input => {
                input.addEventListener('change', () => {
                    const index = Number(input.dataset.i);
                    const key = Number(input.dataset.k);
                    processes[index][key] = key === 0 ? input.value.trim() : input.value === '' ? '' : Number(input.value);
                    renderRows();
                    reset();
                });
            });
            document.querySelectorAll('#rows [data-d]').forEach(button => {
                button.addEventListener('click', () => {
                    processes.splice(Number(button.dataset.d), 1);
                    renderRows();
                    reset();
                });
            });
        }

        function validate() {
            if (!processes.length) return 'Thêm ít nhất một tiến trình.';
            const ids = new Set();
            let totalBurst = 0, latestArrival = 0;
            for (const [index, process] of processes.entries()) {
                const id = String(process[0]).trim();
                if (!id) return `Mã của tiến trình thứ ${index + 1} không được để trống.`;
                const key = id.toLocaleLowerCase();
                if (ids.has(key)) return `Mã tiến trình "${id}" bị trùng. Mỗi tiến trình cần một mã riêng.`;
                ids.add(key);
                if (!Number.isSafeInteger(process[1]) || process[1] < 0) return `Thời điểm đến của ${id} phải là số nguyên không âm trong phạm vi mô phỏng.`;
                if (!Number.isSafeInteger(process[2]) || process[2] < 1) return `Thời gian xử lý của ${id} phải là số nguyên dương trong phạm vi mô phỏng.`;
                if (process[2] > Number.MAX_SAFE_INTEGER - totalBurst) return 'Tổng thời gian xử lý vượt giới hạn tính toán an toàn.';
                totalBurst += process[2];
                latestArrival = Math.max(latestArrival, process[1]);
            }
            if (totalBurst > Number.MAX_SAFE_INTEGER - latestArrival) return 'Thời gian mô phỏng vượt giới hạn tính toán an toàn.';
            return '';
        }

        function buildSchedule() {
            const jobs = processes.map((process, index) => ({
                id: String(process[0]).trim(),
                arrival: process[1],
                burst: process[2],
                remaining: process[2],
                index,
                completion: null
            })).sort((a, b) => a.arrival - b.arrival || a.index - b.index);
            const segments = [];
            let time = 0, next = 0, previous = null;

            while (jobs.some(job => job.remaining > 0)) {
                const arrivals = [];
                while (next < jobs.length && jobs[next].arrival <= time) arrivals.push(jobs[next++]);
                const ready = jobs.filter(job => job.arrival <= time && job.remaining > 0)
                    .sort((a, b) => a.remaining - b.remaining || a.arrival - b.arrival || a.index - b.index);

                if (!ready.length) {
                    const nextArrival = jobs[next].arrival;
                    segments.push({
                        id: 'IDLE',
                        idle: true,
                        kind: 'idle',
                        transition: 'idle',
                        start: time,
                        end: nextArrival,
                        decision: `Không có tiến trình sẵn sàng. Bộ xử lý nhàn rỗi đến khi tiến trình tiếp theo đến tại t = ${nextArrival} ms.`,
                        outcome: `Bộ xử lý nhàn rỗi từ ${time} đến ${nextArrival} ms.`,
                        note: `Không có tiến trình sẵn sàng. Bộ xử lý nhàn rỗi từ ${time} đến ${nextArrival} ms.`
                    });
                    time = nextArrival;
                    previous = null;
                    continue;
                }

                const selected = ready[0];
                const kind = !previous
                    ? 'dispatch'
                    : previous.id === selected.id
                        ? 'continue'
                        : previous.remaining > 0
                            ? 'preempt'
                            : 'dispatch';
                let decision;
                if (!previous) {
                    const arrivalText = arrivals.length
                        ? `${arrivals.map(job => `${job.id} đến tại t = ${time} ms (thời gian xử lý ${job.burst} ms)`).join(', ')}. `
                        : '';
                    decision = `${arrivalText}${selected.id} được bộ xử lý chọn vì có thời gian còn lại ngắn nhất (${selected.remaining} ms).`;
                } else if (previous.id === selected.id) {
                    const arrivalText = arrivals.map(job => {
                        if (job.remaining === selected.remaining) {
                            return `${job.id} đến tại ${time} ms với thời gian còn lại bằng ${selected.id} (${selected.remaining} ms); ${selected.id} được ưu tiên theo thứ tự đến.`;
                        }
                        return `${job.id} đến tại ${time} ms (còn ${job.remaining} ms), dài hơn thời gian còn lại của ${selected.id} (${selected.remaining} ms).`;
                    }).join(' ');
                    decision = `${arrivalText}${arrivalText ? ' ' : ''}${selected.id} tiếp tục thực thi.`;
                } else if (previous.remaining > 0) {
                    const arrivalsText = arrivals.map(job => `${job.id} đến tại ${time} ms (còn ${job.remaining} ms). `).join('');
                    const comparison = selected.remaining === previous.remaining
                        ? selected.arrival < previous.arrival || (selected.arrival === previous.arrival && selected.index < previous.index)
                            ? `Thời gian còn lại của ${selected.id} và ${previous.id} bằng nhau (${selected.remaining} ms); ${selected.id} được ưu tiên theo thứ tự đến/nhập.`
                            : `Thời gian còn lại của ${selected.id} và ${previous.id} bằng nhau (${selected.remaining} ms).`
                        : `Thời gian còn lại của ${selected.id} (${selected.remaining} ms) ngắn hơn của ${previous.id} (${previous.remaining} ms).`;
                    decision = `${arrivalsText}${comparison} ${previous.id} bị ngắt; bộ xử lý chuyển sang ${selected.id}.`;
                } else {
                    const completionText = `${previous.id} hoàn thành tại ${time} ms. `;
                    const arrivalText = arrivals.length
                        ? `${arrivals.map(job => `${job.id} đến tại ${time} ms (còn ${job.remaining} ms)`).join(', ')}; `
                        : '';
                    decision = `${completionText}${arrivalText}${selected.id} được chọn vì có thời gian còn lại ngắn nhất (${selected.remaining} ms).`;
                }

                const nextArrival = next < jobs.length ? jobs[next].arrival : Infinity;
                const duration = Math.min(selected.remaining, nextArrival - time);
                const start = time;
                time += duration;
                selected.remaining -= duration;
                if (selected.remaining === 0) selected.completion = time;
                const outcome = selected.remaining === 0
                    ? `${selected.id} hoàn thành tại ${time} ms.`
                    : `${selected.id} chạy đến sự kiện tiếp theo tại ${time} ms.`;
                segments.push({
                    id: selected.id,
                    idle: false,
                    kind,
                    transition: '',
                    start,
                    end: time,
                    remainingAfter: selected.remaining,
                    completed: selected.remaining === 0,
                    decision,
                    outcome,
                    note: `${decision} ${outcome}`
                });
                previous = selected;
            }

            segments.forEach((segment, index) => {
                if (segment.idle) return;
                const nextSegment = segments[index + 1];
                if (segment.completed) segment.transition = 'complete';
                else if (nextSegment && nextSegment.id !== segment.id) segment.transition = 'preempt';
                else segment.transition = 'reevaluate';
            });

            return { jobs, segments };
        }

        function start() {
            const error = validate();
            if (error) {
                say(error, 'error');
                return;
            }
            pause();
            const simulation = buildSchedule();
            schedule = simulation.segments.map(segment => ({ ...segment }));
            at = 0;
            render();
            $('play').disabled = $('step').disabled = false;
            say('Mô phỏng đã sẵn sàng.', 'ok');
        }

        function currentJobs() {
            return processes.map((process, index) => ({
                id: String(process[0]).trim(),
                arrival: Number(process[1]),
                burst: Number(process[2]),
                remaining: Number(process[2]),
                completion: null,
                index
            }));
        }

        function renderJobs() {
            const jobs = currentJobs();
            const executed = schedule.slice(0, at);
            for (const segment of executed) {
                if (segment.idle) continue;
                const job = jobs.find(item => item.id === segment.id);
                if (job) job.remaining -= segment.end - segment.start;
                if (job && job.remaining === 0) job.completion = segment.end;
            }
            const time = executed.length ? executed[executed.length - 1].end : 0;
            const upcoming = schedule[at] || null;
            const selectedId = upcoming && !upcoming.idle && upcoming.start === time ? upcoming.id : null;
            return { jobs, time, selectedId, upcoming, started: schedule.length > 0, executed };
        }

        function renderProcessState(jobs, time, selectedId, started) {
            $('processState').innerHTML = jobs.map(job => {
                let status, statusClass = '';
                if (job.completion !== null) {
                    status = 'Hoàn tất';
                    statusClass = 'process-state-finished';
                } else if (job.arrival > time) {
                    status = 'Chưa đến';
                    statusClass = 'state-not-arrived';
                } else if (job.id === selectedId) {
                    status = timer ? 'Đang chạy' : 'Được chọn';
                    statusClass = timer ? 'state-running' : 'state-selected';
                } else {
                    status = 'Sẵn sàng';
                    statusClass = 'state-ready';
                }
                if (!started && job.arrival <= time) status = 'Sẵn sàng';
                const remaining = job.completion !== null ? 0 : job.remaining;
                return `<tr><td><b>${escapeHtml(job.id)}</b></td><td>${job.arrival}</td><td>${job.burst}</td><td>${remaining} ms</td><td class="${statusClass}">${status}</td></tr>`;
            }).join('');
        }

        function renderQueue(jobs, selectedId, time, started, upcoming) {
            const queue = started
                ? jobs.filter(job => job.arrival <= time && job.remaining > 0 && job.id !== selectedId)
                    .sort((a, b) => a.remaining - b.remaining || a.arrival - b.arrival || a.index - b.index)
                : [];
            $('qc').textContent = queue.length;
            $('queue').innerHTML = queue.length
                ? queue.map((job, rank) =>
                    `<li class="priority-item${rank === 0 ? ' best' : ''}">
                        <span class="priority-rank">${rank + 1}</span>
                        <span class="priority-name"><i class="dot" style="background:${COLORS[job.index % COLORS.length]}"></i>${escapeHtml(job.id)}</span>
                        <strong class="priority-rt">Còn ${job.remaining} ms</strong>
                    </li>`
                ).join('')
                : `<li class="hint">${!started
                    ? 'Chưa khởi tạo mô phỏng.'
                    : upcoming && upcoming.idle
                        ? 'Không có tiến trình sẵn sàng; bộ xử lý đang chờ tiến trình đến.'
                        : 'Không có tiến trình nào đang chờ bộ xử lý.'}</li>`;
            $('legend').innerHTML = jobs.map(job =>
                `<span><i class="dot" style="background:${COLORS[job.index % COLORS.length]}"></i>${escapeHtml(job.id)}</span>`
            ).join('');
        }

        function renderGantt(executed, time) {
            const gantt = $('gantt'), times = $('times');
            $('timeCursor').style.setProperty('--cursor', executed.length ? '100%' : '0%');
            $('cursorLabel').textContent = `t = ${time}`;
            if (!executed.length) {
                gantt.className = 'gantt';
                gantt.innerHTML = '<span class="hint">Chưa có khoảng xử lý nào được thực thi.</span>';
                times.innerHTML = '';
                return;
            }
            const total = executed[executed.length - 1].end - executed[0].start;
            const compact = executed.length > 10;
            let offset = 0;
            gantt.className = `gantt${compact ? ' compact' : ''}`;
            gantt.innerHTML = executed.map((segment, index) => {
                const nextSegment = schedule[index + 1];
                const preempted = segment.transition === 'preempt';
                const jobIndex = processes.findIndex(process => String(process[0]).trim() === segment.id);
                const color = segment.idle ? '#76695a' : COLORS[jobIndex >= 0 ? jobIndex % COLORS.length : 0];
                const classes = ['slot'];
                if (segment.idle) classes.push('idle');
                if (segment.completed) classes.push('completed');
                if (preempted) classes.push('preempted');
                const transition = preempted ? '· bị ngắt' : segment.completed ? '· hoàn thành' : '';
                const mark = preempted ? '<span class="slot-mark">↯</span>' : '';
                const label = segment.idle ? 'Nhàn rỗi' : segment.id;
                return `<div class="${classes.join(' ')}" style="--d:${segment.end - segment.start};background:${color}" title="${escapeHtml(label)}: ${segment.start}–${segment.end} ms ${transition}${preempted && nextSegment ? ` → ${escapeHtml(nextSegment.id)}` : ''}">
                    <span class="name">${escapeHtml(label)}</span>${mark}<small>${segment.start}–${segment.end}</small>
                </div>`;
            }).join('');
            times.innerHTML = executed.map(segment => {
                const position = offset / total * 100;
                offset += segment.end - segment.start;
                return `<span style="left:${position}%">${segment.start}</span>`;
            }).join('') + `<span style="left:100%">${executed[executed.length - 1].end}</span>`;
            $('gnote').textContent = compact
                ? `${executed.length} khoảng đã thực thi; cuộn ngang để xem chi tiết.`
                : 'Vạch dọc đánh dấu thời điểm hiện tại.';
        }

        function renderLog(executed) {
            const labels = {
                preempt: 'Bị ngắt',
                complete: 'Hoàn thành',
                reevaluate: 'Xét lại',
                idle: 'Bộ xử lý nhàn rỗi'
            };
            $('log').innerHTML = executed.length
                ? executed.slice().reverse().map(segment => {
                    const kind = segment.idle ? 'idle' : segment.transition;
                    const label = labels[kind] || 'Chọn tiến trình';
                    return `<div class="event">
                        <div class="event-meta"><span class="event-kind ${kind}">${label}</span><b>${segment.start} → ${segment.end} ms</b></div>
                        <p class="event-copy">${escapeHtml(segment.note)}</p>
                    </div>`;
                }).join('')
                : '<span class="hint">Các quyết định chọn, tiếp tục hoặc ngắt tiến trình sẽ hiển thị tại đây.</span>';
        }

        function renderResults(final) {
            const simulation = final ? buildSchedule() : null;
            const jobs = simulation ? simulation.jobs.slice().sort((a, b) => a.index - b.index) : currentJobs();
            $('result').innerHTML = jobs.map(job => {
                const turnaround = final ? job.completion - job.arrival : '—';
                const waiting = final ? turnaround - job.burst : '—';
                return `<tr><td><b>${escapeHtml(job.id)}</b></td><td>${job.arrival}</td><td>${job.burst}</td><td>${final ? job.completion : '—'}</td><td>${turnaround}</td><td>${waiting}</td></tr>`;
            }).join('');
            if (!final) {
                ['awt', 'atat', 'util', 'through'].forEach(id => $(id).textContent = '—');
                return;
            }
            const count = jobs.length;
            const averageWaiting = jobs.reduce((sum, job) => sum + job.completion - job.arrival - job.burst, 0) / count;
            const averageTurnaround = jobs.reduce((sum, job) => sum + job.completion - job.arrival, 0) / count;
            const totalTime = simulation.segments[simulation.segments.length - 1].end;
            const busyTime = jobs.reduce((sum, job) => sum + job.burst, 0);
            $('awt').textContent = `${averageWaiting.toFixed(2)} ms`;
            $('atat').textContent = `${averageTurnaround.toFixed(2)} ms`;
            $('util').textContent = `${(100 * busyTime / totalTime).toFixed(1)}%`;
            $('through').textContent = `${(count / totalTime).toFixed(3)} tiến trình/mili giây`;
        }

        function render() {
            const state = renderJobs();
            const completed = state.jobs.filter(job => job.completion !== null).length;
            const { jobs, time, selectedId, upcoming, started, executed } = state;
            const finished = started && at >= schedule.length;
            $('clock').textContent = time;
            $('done').textContent = `${completed}/${processes.length}`;
            renderQueue(jobs, selectedId, time, started, upcoming);
            renderProcessState(jobs, time, selectedId, started);
            renderGantt(executed, time);
            renderLog(executed);
            renderResults(finished);
            requestAnimationFrame(syncTimelineHeight);

            if (!started) {
                $('phase').textContent = 'Chưa bắt đầu';
                $('cpuState').textContent = 'Chưa chạy';
                $('running').textContent = '—';
                $('cpuMeta').textContent = '—';
                $('cpuRemaining').textContent = '—';
                $('cpuProgress').style.width = '0%';
                $('cpuDetail').textContent = '—';
                $('decisionLabel').textContent = 'CHƯA CHẠY';
                $('decision').textContent = '—';
                return;
            }

            if (finished) {
                $('phase').textContent = `Hoàn tất tại t = ${time} ms · đã xử lý tất cả tiến trình.`;
                $('cpuState').textContent = 'Hoàn tất';
                $('running').textContent = '—';
                $('cpuMeta').textContent = 'Không còn tiến trình sẵn sàng.';
                $('cpuRemaining').textContent = '0 ms';
                $('cpuProgress').style.width = '0%';
                $('cpuDetail').textContent = `${completed} tiến trình đã hoàn thành.`;
                $('decisionLabel').textContent = 'MÔ PHỎNG HOÀN TẤT';
                $('decision').textContent = 'Bộ xử lý đã xử lý xong tất cả tiến trình theo SRTF.';
                return;
            }

            if (upcoming.idle) {
                $('phase').textContent = `Bộ xử lý nhàn rỗi tại t = ${time} ms; chờ tiến trình đến.`;
                $('cpuState').textContent = 'Nhàn rỗi';
                $('running').textContent = 'Nhàn rỗi';
                $('cpuMeta').textContent = `Không có tiến trình sẵn sàng tại t = ${time} ms.`;
                $('cpuRemaining').textContent = '—';
                $('cpuProgress').style.width = '0%';
                $('cpuDetail').textContent = `Khoảng bộ xử lý nhàn rỗi: ${upcoming.start}–${upcoming.end} ms.`;
                $('decisionLabel').textContent = 'BỘ XỬ LÝ NHÀN RỖI';
                $('decision').textContent = upcoming.decision;
                return;
            }

            const selected = jobs.find(job => job.id === selectedId);
            const interval = upcoming.end - upcoming.start;
            const percentRemaining = selected ? 100 * selected.remaining / selected.burst : 0;
            const stateLabel = timer ? 'Đang chạy' : 'Được chọn';
            $('phase').textContent = timer
                ? `Đang chạy ${selectedId} từ t = ${time} ms; sẽ đánh giá lại tại sự kiện tiếp theo.`
                : `Tại t = ${time} ms, SRTF chọn ${selectedId} cho khoảng thực thi kế tiếp.`;
            $('cpuState').textContent = stateLabel;
            $('running').textContent = selectedId;
            $('cpuMeta').textContent = `Quyết định tại t = ${time} ms · thời gian còn lại ngắn nhất`;
            $('cpuRemaining').textContent = `${selected ? selected.remaining : 0} ms`;
            $('cpuProgress').style.width = `${Math.max(0, Math.min(100, percentRemaining))}%`;
            $('cpuDetail').textContent = `Khoảng xử lý kế tiếp: ${upcoming.start}–${upcoming.end} ms (${interval} ms), sau đó xét lại SRTF.`;
            const labels = { dispatch: 'CHỌN TIẾN TRÌNH', continue: 'TIẾP TỤC', preempt: 'NGẮT TIẾN TRÌNH' };
            $('decisionLabel').textContent = labels[upcoming.kind] || 'SRTF';
            $('decision').textContent = upcoming.decision;
        }

        function syncTimelineHeight() {
            const timeline = $('timelineCard');
            const results = $('resultsCard');
            const log = $('log');
            if (!timeline || !results || !log) return;
            if (window.innerWidth <= 800) {
                timeline.style.height = '';
                log.style.height = '';
                return;
            }

            const cardStyle = getComputedStyle(timeline);
            const title = timeline.querySelector('.title');
            const titleStyle = getComputedStyle(title);
            const reserved = parseFloat(cardStyle.paddingTop) + parseFloat(cardStyle.paddingBottom)
                + title.offsetHeight + parseFloat(titleStyle.marginBottom);
            const cardHeight = results.offsetHeight;
            timeline.style.height = `${cardHeight}px`;
            log.style.height = `${Math.max(120, cardHeight - reserved)}px`;
        }

        function step() {
            if (at >= schedule.length) return;
            at++;
            render();
            if (at >= schedule.length) {
                pause();
                say('Mô phỏng đã hoàn thành.', 'ok');
                if (window.SimHistory) window.SimHistory.save();
            }
        }

        function play() {
            if (!schedule.length || at >= schedule.length) return;
            clearInterval(timer);
            timer = setInterval(step, Number($('speed').value));
            $('play').disabled = $('step').disabled = true;
            $('pause').disabled = false;
            render();
        }

        function pause() {
            const wasPlaying = timer !== null;
            clearInterval(timer);
            timer = null;
            $('pause').disabled = true;
            $('play').disabled = $('step').disabled = !schedule.length || at >= schedule.length;
            if (wasPlaying) {
                render();
                if (at < schedule.length) say(`Đã tạm dừng tại t = ${$('clock').textContent} ms.`);
            }
        }

        function reset() {
            pause();
            schedule = [];
            at = 0;
            $('play').disabled = $('step').disabled = true;
            $('pause').disabled = true;
            render();
            say('Đã đặt lại trạng thái mô phỏng.');
        }

        $('add').addEventListener('click', () => {
            let number = processes.length + 1;
            while (processes.some(process => process[0] === `P${number}`)) number++;
            processes.push([`P${number}`, 0, 1]);
            renderRows();
            reset();
        });
        $('sample').addEventListener('click', loadSample);
        $('start').addEventListener('click', start);
        $('step').addEventListener('click', step);
        $('play').addEventListener('click', play);
        $('pause').addEventListener('click', pause);
        $('reset').addEventListener('click', () => {
            reset();
            say('Đã đặt lại trạng thái mô phỏng.');
        });
        $('speed').addEventListener('change', () => {
            if (timer) play();
        });
        new ResizeObserver(syncTimelineHeight).observe($('resultsCard'));
        window.addEventListener('resize', syncTimelineHeight);
        loadSample();

        // ===== Lịch sử mô phỏng (Simulation History) =====
        (function () {
            if (!window.SimHistory) return;
            const controlIds = ['start', 'play', 'step', 'pause', 'reset', 'add', 'sample', 'speed'];

            function snapshotInput() {
                return {
                    processes: processes.map(process => [String(process[0]).trim(), Number(process[1]), Number(process[2])])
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
                controlIds.forEach(id => { const el = $(id); if (el) el.disabled = !enabled; });
                document.querySelectorAll('#rows input, #rows button.remove').forEach(el => { el.disabled = !enabled; });
            }

            window.SimHistory.init({
                algorithm: 'SRTF',
                getInput: snapshotInput,
                getSummary: currentSummary,
                describeInput(input) {
                    const list = (input.processes || []).map(p => `${p[0]}(${p[1]}, ${p[2]})`);
                    return `${(input.processes || []).length} tiến trình · ${list.join(' · ')}`;
                },
                describeSummary(summary) {
                    return `Chờ TB: ${summary.avgWaiting} · Quay vòng TB: ${summary.avgTurnaround} · CPU: ${summary.cpuUtilization} · Thông lượng: ${summary.throughput}`;
                },
                restore(input, options) {
                    processes = (input.processes || []).map(p => [p[0], Number(p[1]), Number(p[2])]);
                    renderRows();
                    reset();
                    start();
                    at = schedule.length;
                    render();
                    if (options && options.readOnly) pause();
                },
                setInteractive
            });
        })();
