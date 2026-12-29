(function () {
  var AK = 'globgig_apps', KK = 'globgig_kits';
  var G = { tabs: {}, tab: 'apply', pick: null };
  window.GG_APPS = G;
  G.STAT = [['planned', '📌 Planned'], ['preparing', '✍️ Preparing'], ['applied', '📨 Applied'], ['interview', '🎤 Interview'], ['offer', '🎉 Offer'], ['closed', '🚫 Closed']];

  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  G.career = function () { return jget('globgig_career', null); };
  G.apps = function () { return jget(AK, []); };
  G.saveApps = function (a) { jset(AK, a); G.badge(); };
  G.kits = function () { return jget(KK, {}); };
  G.saveKit = function (id, kit) { var k = G.kits(); k[id] = kit; jset(KK, k); };
  G.lang = function () { return (window.profile && profile.language) || 'English'; };
  G.opp = function (id) { return ALL.filter(function (x) { return x.id === id; })[0]; };
  G.agent = function () { return localStorage.getItem('globgig_agent') || 'aarav'; };
  G.post = async function (url, body) {
    var r = await fetch(url, body instanceof FormData ? { method: 'POST', body: body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    var j = await r.json();
    if (!r.ok) throw new Error(j.detail || 'Request failed');
    return j;
  };
  G.pool = function (C) {
    var out = [], seen = {}, star = {};
    function add(o) { if (o && !seen[o.id]) { seen[o.id] = 1; out.push(o); } }
    ((C && C.matches) || []).forEach(function (m) { star[m.id] = 1; add(G.opp(m.id)); });
    G.apps().forEach(function (a) { add(G.opp(a.oppId)); });
    ALL.forEach(add);
    out.star = star;
    return out;
  };
  G.optionList = function (pool, selected) {
    var sel = document.createElement('select');
    pool.forEach(function (o) {
      var op = document.createElement('option'); op.value = o.id;
      op.textContent = (pool.star[o.id] ? '⭐ ' : '') + o.title; sel.appendChild(op);
    });
    if (selected && pool.some(function (o) { return o.id === selected; })) sel.value = selected;
    return sel;
  };

  /* ----- tracker helpers used by both files ----- */
  G.syncTasks = function (app) {
    var P = window.GG_PLAN; if (!P || !app) return;
    P.plan.tasks.filter(function (k) { return k.source === 'application' && k.oppId === app.oppId; })
      .forEach(function (k) { P.remove('tasks', k.id); });
    if (!app.deadline || app.status === 'closed' || app.status === 'offer' || app.status === 'applied' || app.status === 'interview') return;
    var t = P.todayStr(), items = [];
    if (app.deadline >= t) {
      items.push({ title: 'Submit application: ' + app.title, date: app.deadline, time: '' });
      var prep = P.addDays(app.deadline, -7);
      if (prep >= t && app.status === 'planned') items.push({ title: 'Start preparing: ' + app.title, date: prep, time: '' });
    }
    if (items.length) P.addTasks(items, 'application', app.oppId);
  };
  G.addApp = function (opp, deadline) {
    var list = G.apps();
    if (list.filter(function (x) { return x.oppId === opp.id; }).length) { toast('Already in your tracker'); return false; }
    var app = { oppId: opp.id, title: opp.title, org: opp.organization, status: 'planned', deadline: deadline || opp.deadline || '', notes: '', added: Date.now() };
    list.push(app); G.saveApps(list); G.syncTasks(app);
    toast('Added to your tracker' + (app.deadline ? ' and your Planner' : ''));
    return true;
  };

  /* ----- recording (Saaras) ----- */
  var rec = null, chunks = [], stopT = null;
  G.record = async function (b, label, cb) {
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast('This browser cannot record audio.'); return; }
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { toast('Please allow the microphone.'); return; }
    var mime = '';
    ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].forEach(function (m) { if (!mime && MediaRecorder.isTypeSupported(m)) mime = m; });
    chunks = [];
    rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      clearTimeout(stopT); stream.getTracks().forEach(function (t) { t.stop(); });
      b.textContent = label; b.style.background = '';
      var type = rec.mimeType || mime || 'audio/webm';
      cb(new Blob(chunks, { type: type }), type);
    };
    rec.start(); b.textContent = '⏹ Stop (max 25s)'; b.style.background = '#e5484d';
    stopT = setTimeout(function () { if (rec && rec.state === 'recording') rec.stop(); }, 25000);
  };

  /* ----- shell ----- */
  var btn = document.createElement('button');
  btn.className = 'ghost'; btn.id = 'appsBtn';
  $('topbar').insertBefore(btn, $('findBtn'));
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;background:#0d1a17e6;display:none;align-items:center;justify-content:center;z-index:13;padding:16px';
  var card = el('div', 'card'); card.style.maxWidth = '860px';
  ov.appendChild(card); document.body.appendChild(ov);
  G.hide = function () { ov.style.display = 'none'; G.badge(); };
  G.badge = function () {
    var n = G.apps().filter(function (a) { return ['planned', 'preparing', 'applied', 'interview'].indexOf(a.status) >= 0; }).length;
    btn.textContent = '🗂️ Applications' + (n ? ' (' + n + ')' : '');
  };
  G.render = function () {
    card.innerHTML = '';
    var head = el('div', 'lhead');
    head.appendChild(el('h2', '', '🗂️ Applications'));
    head.appendChild(el('button', 'ghost', '✕', G.hide));
    card.appendChild(head);
    var tabs = el('div', 'tabs');
    [['apply', '6. Apply'], ['tracker', '7. Tracker'], ['next', '8. Next steps']].forEach(function (t) {
      tabs.appendChild(el('span', 'chip' + (G.tab === t[0] ? ' on' : ''), t[1], function () { G.tab = t[0]; G.render(); }));
    });
    card.appendChild(tabs);
    var f = G.tabs[G.tab];
    if (f) f(card); else card.appendChild(el('div', 'box', 'This tab is still loading. Refresh the page.'));
  };
  G.open = function (tab) { if (tab) G.tab = tab; G.render(); ov.style.display = 'flex'; };
  btn.onclick = function () { G.open(); };
  G.badge();

  G.needCareer = function (card, C, needGap) {
    if (C && C.profile && C.career && (!needGap || C.gap)) return false;
    card.appendChild(el('div', 'box', needGap ? 'Finish steps 1 to 3 in Career Path first (resume, career, skill gap).' : 'Upload your resume and pick a career in Career Path first.'));
    var r = el('div', 'row');
    r.appendChild(el('button', '', 'Open Career Path', function () { G.hide(); var b = $('careerBtn'); if (b) b.click(); }));
    card.appendChild(r);
    return true;
  };

  /* ----- 6. Apply ----- */
  function renderKit(out, kit, opp) {
    out.appendChild(el('h3', '', '✉️ Cover note'));
    out.appendChild(el('div', 'box', kit.cover_note));
    var cr = el('div', 'row');
    cr.appendChild(el('button', 'ghost', '📋 Copy', function () {
      try { navigator.clipboard.writeText(kit.cover_note); toast('Copied'); } catch (e) { toast('Select the text and copy it'); }
    }));
    out.appendChild(cr);
    if (kit.resume_tweaks.length) {
      out.appendChild(el('h3', '', '📄 Resume edits for this opportunity'));
      kit.resume_tweaks.forEach(function (t) { out.appendChild(el('div', 'it-sub', '• ' + t)); });
    }
    out.appendChild(el('h3', '', '✅ Checklist'));
    kit.checklist.forEach(function (t) {
      var lab = el('label', 'it-sub'); lab.style.display = 'block';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.style.width = 'auto'; cb.style.marginRight = '6px';
      lab.appendChild(cb); lab.appendChild(document.createTextNode(t)); out.appendChild(lab);
    });
    if (kit.note) out.appendChild(el('div', 'small', 'ℹ️ ' + kit.note));
    out.appendChild(el('h3', '', '📌 Track it'));
    var dl = document.createElement('input'); dl.type = 'date'; dl.value = opp.deadline || '';
    var row = el('div', 'two'); row.appendChild(labeled('Deadline (from the official page)', dl)); out.appendChild(row);
    var tr = el('div', 'row');
    tr.appendChild(el('button', '', '➕ Add to my tracker', function () { G.addApp(opp, dl.value); }));
    tr.appendChild(el('button', 'ghost', '🔗 Open official page', function () { window.open(opp.url, '_blank'); }));
    out.appendChild(tr);
    out.appendChild(el('h3', '', '🎤 Interview practice'));
    kit.interview.forEach(function (q) { out.appendChild(practice(q)); });
  }

  function practice(q) {
    var box = el('div', 'item'); box.style.cursor = 'default';
    box.appendChild(el('div', 'it-title', q.q));
    if (q.tip) box.appendChild(el('div', 'it-sub', '💡 ' + q.tip));
    var ta = document.createElement('textarea'); ta.rows = 3; ta.placeholder = 'Type your answer, or use the mic';
    ta.style.cssText = 'width:100%;padding:9px 11px;border-radius:10px;background:#1f342d;color:#fff;border:1px solid #ffffff26;font-size:14px;font-family:inherit;margin-top:8px';
    box.appendChild(ta);
    var out = el('div', 'box hidden'); 
    var row = el('div', 'row');
    row.appendChild(el('button', 'ghost', '🔊 Hear question', function () { if (window.GG_SPEAK) GG_SPEAK(G.agent(), q.q, 'English', null).catch(function () {}); }));
    var mic = el('button', 'ghost', '🎙️ Answer by voice');
    mic.onclick = function () {
      G.record(mic, '🎙️ Answer by voice', async function (blob, type) {
        var fd = new FormData(); fd.append('audio', blob, 'voice.' + (type.indexOf('mp4') >= 0 ? 'm4a' : 'webm'));
        try { var j = await G.post('/agent/transcribe', fd); ta.value = (ta.value ? ta.value + ' ' : '') + (j.transcript || ''); }
        catch (e) { toast('Voice failed: ' + e.message); }
        loadUsage();
      });
    };
    row.appendChild(mic);
    row.appendChild(el('button', '', '✨ Get feedback', async function () {
      var C = G.career() || {};
      out.classList.remove('hidden'); out.textContent = 'Sarvam is reading your answer...';
      try {
        var j = await G.post('/career/feedback', { profile: C.profile || {}, career: C.career || '', question: q.q, answer: ta.value, language: G.lang() });
        out.innerHTML = '';
        out.appendChild(el('b', '', 'Score: ' + j.score + ' / 10'));
        j.strengths.forEach(function (s) { out.appendChild(el('div', 'it-sub', '👍 ' + s)); });
        j.improve.forEach(function (s) { out.appendChild(el('div', 'it-sub', '🔧 ' + s)); });
        if (j.outline) out.appendChild(el('div', 'it-sub', '🧭 ' + j.outline));
      } catch (e) { out.textContent = 'Could not get feedback: ' + e.message; }
      loadUsage();
    }));
    box.appendChild(row); box.appendChild(out);
    return box;
  }

  G.tabs.apply = function (card) {
    var C = G.career();
    if (G.needCareer(card, C, false)) return;
    card.appendChild(el('h3', '', '6. Prepare an application for ' + C.career));
    card.appendChild(el('div', 'small', 'Sarvam writes the draft using only what is on your resume. Always check the official page for the exact requirements.'));
    var pool = G.pool(C), sel = G.optionList(pool, G.pick);
    card.appendChild(labeled('Opportunity (⭐ = matched to your career)', sel));
    var status = el('div', 'small', ''); status.style.minHeight = '16px';
    var b = el('button', 'big', '✨ Prepare my application kit');
    var row = el('div', 'row'); row.appendChild(b); card.appendChild(row); card.appendChild(status);
    var out = el('div'); card.appendChild(out);
    function showKit() {
      out.innerHTML = '';
      var id = +sel.value, kit = G.kits()[id];
      if (kit) renderKit(out, kit, G.opp(id));
    }
    sel.onchange = function () { G.pick = +sel.value; showKit(); };
    b.onclick = async function () {
      var id = +sel.value; G.pick = id; b.disabled = true; status.textContent = 'Sarvam is preparing your kit...';
      try { G.saveKit(id, await G.post('/career/apply-kit', { profile: C.profile, career: C.career, opp_id: id, language: G.lang() })); status.textContent = ''; showKit(); }
      catch (e) { status.textContent = 'Could not prepare it: ' + e.message; }
      b.disabled = false; loadUsage();
    };
    showKit();
  };
})();