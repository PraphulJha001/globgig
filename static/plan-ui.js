(function () {
  var P = window.GG_PLAN;
  var tab = 'today', review = null, lastPlan = null;
  var rec = null, chunks = [], stopT = null;
  var player = new Audio();
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAAB9AAACABAAZGF0YQAAAAA=';

  var btn = document.createElement('button');
  btn.className = 'ghost'; btn.id = 'planBtn';
  $('topbar').insertBefore(btn, $('findBtn'));
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;background:#0d1a17e6;display:none;align-items:center;justify-content:center;z-index:13;padding:16px';
  var card = el('div', 'card'); card.style.maxWidth = '760px';
  ov.appendChild(card); document.body.appendChild(ov);

  function refreshBadge() { var n = P.todayOpen().length; btn.textContent = '📅 Planner' + (n ? ' (' + n + ')' : ''); }
  P.onChange = refreshBadge; refreshBadge();
  btn.onclick = function () { render(); ov.style.display = 'flex'; };
  function close() { ov.style.display = 'none'; refreshBadge(); }
  function byDate(a, b) { return String(a.date || '9999').localeCompare(String(b.date || '9999')); }
  function langName() { return (profile && profile.language) || 'English'; }

  function render() {
    card.innerHTML = '';
    var head = el('div', 'lhead');
    head.appendChild(el('h2', '', '📅 Planner'));
    head.appendChild(el('button', 'ghost', '✕', close));
    card.appendChild(head);
    var tabs = el('div', 'tabs');
    [['today', 'Today'], ['exams', 'Exams'], ['courses', 'Course flow'], ['tasks', 'Tasks']].forEach(function (t) {
      tabs.appendChild(el('span', 'chip' + (tab === t[0] ? ' on' : ''), t[1], function () { tab = t[0]; review = null; render(); }));
    });
    card.appendChild(tabs);
    if (review) { renderReview(); return; }
    if (tab === 'today') renderToday();
    else if (tab === 'courses') renderCourses();
    else renderListTab(tab);
  }

  /* ---------- Today ---------- */
  function taskRow(k) {
    var r = el('div', 'item'); r.style.cursor = 'default'; r.style.display = 'flex'; r.style.gap = '8px'; r.style.alignItems = 'center';
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!k.done; cb.style.width = 'auto';
    cb.onchange = function () { P.toggle(k.id); render(); };
    r.appendChild(cb);
    var s = el('span', '', k.title + (k.time ? ' · ' + k.time : '') + (k.date ? ' · ' + k.date : ''));
    if (k.done) s.style.textDecoration = 'line-through';
    r.appendChild(s);
    return r;
  }
  function group(title, list) {
    card.appendChild(el('h3', '', title));
    if (!list.length) { card.appendChild(el('div', 'it-sub', 'Nothing here.')); return; }
    list.forEach(function (k) { card.appendChild(taskRow(k)); });
  }
  function renderToday() {
    var t = P.todayStr(), tasks = P.plan.tasks.slice().sort(byDate);
    card.appendChild(el('div', 'small', new Date().toDateString()));
    var w = P.clashes();
    if (w.length) {
      var b = el('div', 'box pick'); b.appendChild(el('b', '', '⚠️ Heads-up'));
      w.forEach(function (x) { b.appendChild(el('div', 'it-sub', '• ' + x)); });
      card.appendChild(b);
    }
    card.appendChild(el('h3', '', '📝 Exams in the next 14 days'));
    var ex = P.plan.exams.filter(function (e) { return e.date >= t && P.diffDays(t, e.date) <= 14; }).sort(byDate);
    if (!ex.length) card.appendChild(el('div', 'it-sub', 'None added yet. Use the Exams tab.'));
    ex.forEach(function (e) {
      var n = P.diffDays(t, e.date);
      card.appendChild(el('div', 'item', e.title + ' · ' + e.date + (e.time ? ' ' + e.time : '') + ' · ' + (n === 0 ? 'TODAY' : 'in ' + n + ' days')));
    });
    group('⏳ Overdue', tasks.filter(function (k) { return !k.done && k.date && k.date < t; }));
    group('✅ Today', tasks.filter(function (k) { return k.date === t; }));
    group('📆 Next 7 days', tasks.filter(function (k) { return !k.done && k.date > t && P.diffDays(t, k.date) <= 7; }));
    var row = el('div', 'row');
    row.appendChild(el('button', '', '✨ Plan my day', planDay));
    row.appendChild(el('button', 'ghost', '⬇️ Calendar file', downloadIcs));
    card.appendChild(row);
    if (lastPlan) {
      var pb = el('div', 'box pick'); pb.appendChild(el('div', '', lastPlan.text));
      (lastPlan.focus || []).forEach(function (f) { pb.appendChild(el('div', 'it-sub', '• ' + f)); });
      if (lastPlan.agent) pb.appendChild(el('button', 'ghost', '🔊 Hear it', function () { hearPlan(lastPlan); }));
      card.appendChild(pb);
    }
  }
  async function planDay() {
    player.src = SILENT; player.play().catch(function () {});
    lastPlan = { text: 'Thinking...' }; render();
    var agent = localStorage.getItem('globgig_agent') || 'aarav';
    try {
      var r = await fetch('/plan/today', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: agent, today: P.todayStr(), exams: P.examsForAgent(), tasks: P.tasksForAgent(), warnings: P.clashes(), profile: profile || {} }) });
      var j = await r.json();
      if (!r.ok) throw new Error(j.detail || 'Request failed');
      lastPlan = { text: j.summary, focus: j.focus || [], agent: agent };
    } catch (e) { lastPlan = { text: 'Could not plan: ' + e.message }; }
    render(); loadUsage();
  }
  async function hearPlan(p) {
    try { await window.GG_SPEAK(p.agent, p.text, langName(), null); } catch (e) { toast('Could not speak: ' + e.message); }
    loadUsage();
  }
  function downloadIcs() {
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GlobGig//EN'];
    var stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    function add(title, date, time, prefix) {
      if (!date) return;
      var d = date.replace(/-/g, '');
      L.push('BEGIN:VEVENT', 'UID:' + Math.random().toString(36).slice(2) + '@globgig', 'DTSTAMP:' + stamp,
        time ? 'DTSTART:' + d + 'T' + time.replace(':', '') + '00' : 'DTSTART;VALUE=DATE:' + d,
        'SUMMARY:' + (prefix + title).replace(/[,;\n]/g, ' '), 'END:VEVENT');
    }
    P.plan.exams.forEach(function (e) { add(e.title, e.date, e.time, 'EXAM: '); });
    P.plan.tasks.forEach(function (k) { if (!k.done) add(k.title, k.date, k.time, ''); });
    L.push('END:VCALENDAR');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([L.join('\r\n')], { type: 'text/calendar' }));
    a.download = 'globgig-plan.ics'; a.click();
  }

  /* ---------- Exams and tasks tabs ---------- */
  function listRow(kind, x) {
    var r = el('div', 'item'); r.style.cursor = 'default'; r.style.display = 'flex'; r.style.justifyContent = 'space-between'; r.style.gap = '8px';
    r.appendChild(el('span', '', (x.done ? '✅ ' : '') + x.title + ' · ' + (x.date || 'no date') + (x.time ? ' ' + x.time : '')));
    r.appendChild(el('button', 'ghost', '✕', function () { P.remove(kind, x.id); render(); }));
    return r;
  }
  function renderListTab(kind) {
    card.appendChild(el('div', 'small', kind === 'exams'
      ? 'Add your exams by typing, speaking (Sarvam Dictate), or uploading a timetable photo or PDF (Sarvam Vision).'
      : 'Add to-dos by typing, speaking or uploading a photo. Sarvam turns them into dated tasks.'));
    card.appendChild(addFlow(kind, {}));
    card.appendChild(el('h3', '', kind === 'exams' ? 'Your exams' : 'Your tasks'));
    var list = P.plan[kind].slice().sort(byDate);
    if (!list.length) card.appendChild(el('div', 'it-sub', 'Nothing yet.'));
    list.forEach(function (x) { card.appendChild(listRow(kind, x)); });
  }

  /* ---------- Course flow ---------- */
  function renderCourses() {
    card.appendChild(el('div', 'small', 'After you register for a course, add its schedule. GlobGig turns the steps into dated tasks, shows them on Today and warns about clashes with your exams.'));
    var pool = [];
    ALL.forEach(function (o) { if (space[o.id]) pool.push(o); });
    ALL.forEach(function (o) { if (!space[o.id]) pool.push(o); });
    if (!pool.length) { card.appendChild(el('div', 'box', 'No opportunities loaded yet.')); return; }
    var meta = { oppId: pool[0].id, title: pool[0].title, start: P.todayStr() };
    var sel = document.createElement('select');
    pool.forEach(function (o) { var op = document.createElement('option'); op.value = o.id; op.textContent = (space[o.id] ? '⭐ ' : '') + o.title; sel.appendChild(op); });
    sel.onchange = function () { var o = pool.filter(function (x) { return String(x.id) === sel.value; })[0]; meta.oppId = o.id; meta.title = o.title; };
    var sd = document.createElement('input'); sd.type = 'date'; sd.value = meta.start;
    sd.onchange = function () { meta.start = sd.value || P.todayStr(); };
    var g = el('div', 'two'); g.appendChild(labeled('Course or programme', sel)); g.appendChild(labeled('Start date', sd));
    card.appendChild(g);
    card.appendChild(addFlow('course', meta));
    var counts = {};
    P.plan.tasks.forEach(function (k) { if (k.oppId) counts[k.oppId] = (counts[k.oppId] || 0) + 1; });
    var ids = Object.keys(counts);
    if (ids.length) {
      card.appendChild(el('h3', '', 'Linked courses'));
      ids.forEach(function (id) {
        var o = ALL.filter(function (x) { return String(x.id) === String(id); })[0];
        card.appendChild(el('div', 'item', (o ? o.title : 'Course ' + id) + ' · ' + counts[id] + ' tasks'));
      });
    }
  }

  /* ---------- Add flow: text, Dictate, photo ---------- */
  function addFlow(kind, meta) {
    var box = el('div');
    var ta = document.createElement('textarea'); ta.rows = 3;
    ta.style.cssText = 'width:100%;padding:9px 11px;border-radius:10px;background:#1f342d;color:#fff;border:1px solid #ffffff26;font-size:14px;font-family:inherit;margin-top:10px';
    ta.placeholder = kind === 'exams' ? 'e.g. DSP exam on 12 January at 10am, Maths on 15 January'
      : kind === 'course' ? 'Paste the course schedule or syllabus, e.g. Week 1: Intro. Week 2: Regression...'
      : 'e.g. Finish chapter 3 tomorrow at 6pm, call mentor on Friday';
    box.appendChild(ta);
    var status = el('div', 'small', ''); status.style.minHeight = '16px';
    var row = el('div', 'row');
    var fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.png,.jpg,.jpeg,.pdf'; fi.style.display = 'none';

    async function go(url, fd, msg) {
      status.textContent = msg;
      try {
        var r = await fetch(url, { method: 'POST', body: fd });
        var j = await r.json();
        if (!r.ok) throw new Error(j.detail || 'Request failed');
        review = { kind: kind, items: j.items || [], meta: meta, note: (j.transcript ? 'Heard: "' + j.transcript + '". ' : '') + (j.via ? 'Read by: ' + j.via + '.' : '') };
        render();
      } catch (e) { status.textContent = 'Could not read that: ' + e.message; }
      loadUsage();
    }
    row.appendChild(el('button', '', '✨ Read text', function () {
      if (!ta.value.trim()) { status.textContent = 'Type or paste something first.'; return; }
      status.textContent = 'Sarvam is reading...';
      fetch('/plan/parse', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: ta.value, kind: kind, today: P.todayStr(), start: meta.start || '' }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok) throw new Error(x.j.detail || 'Request failed');
          review = { kind: kind, items: x.j.items || [], meta: meta, note: 'Read by: sarvam-105b.' }; render(); loadUsage();
        }).catch(function (e) { status.textContent = 'Could not read that: ' + e.message; });
    }));
    var mic = el('button', 'ghost', '🎙️ Dictate');
    mic.onclick = function () {
      recordClip(mic, '🎙️ Dictate', function (blob, type) {
        var fd = new FormData();
        fd.append('audio', blob, 'voice.' + (type.indexOf('mp4') >= 0 ? 'm4a' : 'webm'));
        fd.append('kind', kind === 'course' ? 'tasks' : kind); fd.append('today', P.todayStr()); fd.append('language', langName());
        go('/plan/dictate', fd, 'Sarvam Dictate is listening...');
      });
    };
    row.appendChild(mic);
    row.appendChild(el('button', 'ghost', '📷 Photo or PDF', function () { fi.click(); }));
    fi.onchange = function () {
      var f = fi.files && fi.files[0]; if (!f) return;
      var fd = new FormData(); fd.append('file', f); fd.append('kind', kind); fd.append('today', P.todayStr()); fd.append('start', meta.start || '');
      go('/plan/timetable', fd, 'Sarvam Vision is reading the file... (up to a minute)');
    };
    row.appendChild(fi);
    box.appendChild(row);
    box.appendChild(status);

    if (kind !== 'course') {
      var qt = document.createElement('input'); qt.placeholder = 'Quick add: title';
      var qd = document.createElement('input'); qd.type = 'date'; qd.value = P.todayStr();
      var g = el('div', 'two'); g.style.marginTop = '8px'; g.appendChild(qt); g.appendChild(qd);
      box.appendChild(g);
      box.appendChild(el('div', 'row', '')).appendChild(el('button', 'ghost', 'Add', function () {
        if (!qt.value.trim() || !qd.value) { status.textContent = 'Add a title and a date.'; return; }
        var it = { title: qt.value.trim(), date: qd.value, time: '' };
        if (kind === 'exams') P.addExams([it]); else P.addTasks([it], 'manual', null);
        render();
      }));
    }
    return box;
  }

  async function recordClip(b, label, onBlob) {
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast('This browser cannot record audio.'); return; }
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { toast('Please allow the microphone.'); return; }
    var mime = '';
    ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].forEach(function (m) { if (!mime && MediaRecorder.isTypeSupported(m)) mime = m; });
    chunks = [];
    rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      clearTimeout(stopT); stream.getTracks().forEach(function (t) { t.stop(); });
      b.textContent = label; b.style.background = '';
      var type = rec.mimeType || mime || 'audio/webm';
      onBlob(new Blob(chunks, { type: type }), type);
    };
    rec.start(); b.textContent = '⏹ Stop (max 25s)'; b.style.background = '#e5484d';
    stopT = setTimeout(function () { if (rec && rec.state === 'recording') rec.stop(); }, 25000);
  }

  /* ---------- Review ---------- */
  function renderReview() {
    var rv = review;
    card.appendChild(el('h3', '', 'Check what Sarvam found'));
    if (rv.note) card.appendChild(el('div', 'small', rv.note));
    var back = function () { review = null; render(); };
    if (!rv.items.length) {
      card.appendChild(el('div', 'box', 'Nothing found. Try again with clearer text or a sharper photo.'));
      var r0 = el('div', 'row'); r0.appendChild(el('button', 'ghost', 'Back', back)); card.appendChild(r0); return;
    }
    card.appendChild(el('div', 'small', 'Fix any title or date, untick what you do not want. Rows without a date start unticked.'));
    var rows = [];
    rv.items.forEach(function (it) {
      var r = el('div', 'item'); r.style.cursor = 'default'; r.style.display = 'grid';
      r.style.gridTemplateColumns = 'auto 1fr 150px 110px'; r.style.gap = '8px'; r.style.alignItems = 'center';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!it.date; cb.style.width = 'auto';
      var ti = document.createElement('input'); ti.value = it.title;
      var da = document.createElement('input'); da.type = 'date'; da.value = it.date || '';
      var tm = document.createElement('input'); tm.type = 'time'; tm.value = it.time || '';
      r.appendChild(cb); r.appendChild(ti); r.appendChild(da); r.appendChild(tm);
      card.appendChild(r); rows.push({ cb: cb, ti: ti, da: da, tm: tm });
    });
    var row = el('div', 'row');
    row.appendChild(el('button', 'ghost', 'Cancel', back));
    row.appendChild(el('button', 'big', 'Add selected', function () {
      var picked = rows.filter(function (x) { return x.cb.checked && x.ti.value.trim() && x.da.value; })
        .map(function (x) { return { title: x.ti.value.trim(), date: x.da.value, time: x.tm.value }; });
      if (!picked.length) { toast('Nothing selected, or the dates are missing.'); return; }
      if (rv.kind === 'exams') P.addExams(picked);
      else if (rv.kind === 'course') {
        var short = (rv.meta.title || 'Course').split(' ').slice(0, 3).join(' ');
        P.addTasks(picked.map(function (x) { return { title: '[' + short + '] ' + x.title, date: x.date, time: x.time }; }), 'course', rv.meta.oppId);
      } else P.addTasks(picked, 'manual', null);
      toast('Added ' + picked.length + ' item(s)');
      review = null; if (rv.kind === 'course') tab = 'today'; render();
    }));
    card.appendChild(row);
  }
})();