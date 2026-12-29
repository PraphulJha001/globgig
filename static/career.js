(function () {
  var KEY = 'globgig_career';
  var CAREERS = ['Software Engineer', 'Data Scientist', 'Machine Learning Engineer', 'Data Analyst', 'Embedded Systems Engineer',
    'VLSI / Chip Design Engineer', 'Robotics Engineer', 'IoT Engineer', 'Cybersecurity Analyst', 'Mechanical Design Engineer',
    'Aerospace Engineer', 'Civil / Structural Engineer', 'Biotech Researcher', 'Product Manager', 'Business Analyst',
    'UX / UI Designer', 'Management Consultant', 'Policy Analyst', 'Academic Researcher', 'Startup Founder'];

  function load() {
    try { var c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c) { c.learned = c.learned || {}; return c; } } catch (e) {}
    return { profile: null, career: '', gap: null, roadmap: null, matches: null, learned: {}, step: 1 };
  }
  var C = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} }
  function lang() { return (window.profile && profile.language) || 'English'; }
  async function post(url, body, isForm) {
    var r = await fetch(url, isForm ? { method: 'POST', body: body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    var j = await r.json();
    if (!r.ok) throw new Error(j.detail || 'Request failed');
    return j;
  }

  var btn = document.createElement('button');
  btn.className = 'ghost'; btn.id = 'careerBtn'; btn.textContent = '🎯 Career Path';
  $('topbar').insertBefore(btn, $('findBtn'));
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;background:#0d1a17e6;display:none;align-items:center;justify-content:center;z-index:13;padding:16px';
  var card = el('div', 'card'); card.style.maxWidth = '820px';
  ov.appendChild(card); document.body.appendChild(ov);
  function open() { render(); ov.style.display = 'flex'; }
  function close() { ov.style.display = 'none'; }
  btn.onclick = open;

  function isDone(n) { return [null, !!C.profile, !!C.career, !!C.gap, !!C.roadmap, !!C.matches][n]; }
  function render() {
    card.innerHTML = '';
    var head = el('div', 'lhead');
    head.appendChild(el('h2', '', '🎯 Career Path'));
    head.appendChild(el('button', 'ghost', '✕', close));
    card.appendChild(head);
    var tabs = el('div', 'tabs');
    [['1', 'Resume'], ['2', 'Career'], ['3', 'Skill gap'], ['4', 'Roadmap'], ['5', 'Matches']].forEach(function (s) {
      tabs.appendChild(el('span', 'chip' + (String(C.step) === s[0] ? ' on' : ''), (isDone(+s[0]) ? '✓ ' : '') + s[0] + '. ' + s[1],
        function () { C.step = +s[0]; save(); render(); }));
    });
    card.appendChild(tabs);
    var f = [null, stepResume, stepCareer, stepGap, stepRoadmap, stepMatches][C.step] || stepResume;
    f();
  }

  function need(msg, step) {
    card.appendChild(el('div', 'box', msg));
    var r = el('div', 'row'); r.appendChild(el('button', '', 'Go to step ' + step, function () { C.step = step; save(); render(); }));
    card.appendChild(r);
  }
  function runner(b, status, msg, fn) {
    b.onclick = async function () {
      b.disabled = true; status.textContent = msg;
      try { await fn(); } catch (e) { status.textContent = 'Could not do that: ' + e.message; b.disabled = false; return; }
      loadUsage(); render();
    };
  }

  /* ---------- 1. Resume ---------- */
  function stepResume() {
    card.appendChild(el('h3', '', '1. Upload your resume'));
    card.appendChild(el('div', 'small', 'Sarvam Vision reads it and Sarvam-105B turns it into a skills profile. Contact details are not kept. Only the structured summary is saved, in this browser.'));
    if (C.profile) renderProfile();
    var fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.pdf,.png,.jpg,.jpeg';
    var ta = document.createElement('textarea'); ta.rows = 3;
    ta.style.cssText = 'width:100%;padding:9px 11px;border-radius:10px;background:#1f342d;color:#fff;border:1px solid #ffffff26;font-size:14px;font-family:inherit';
    ta.placeholder = 'Or paste your resume text here';
    card.appendChild(labeled(C.profile ? 'Replace with a new resume (PDF or image)' : 'Resume (PDF or image)', fi));
    card.appendChild(labeled('Or paste the text', ta));
    var status = el('div', 'small', ''); status.style.minHeight = '16px';
    var b = el('button', 'big', C.profile ? 'Read the new resume' : '✨ Read my resume');
    var row = el('div', 'row'); row.appendChild(b); card.appendChild(row); card.appendChild(status);
    runner(b, status, 'Sarvam is reading your resume... (up to a minute for PDFs)', async function () {
      var f = fi.files && fi.files[0];
      if (!f && !ta.value.trim()) throw new Error('Choose a file or paste your resume text.');
      var fd = new FormData(); if (f) fd.append('file', f); fd.append('text', ta.value.trim());
      var j = await post('/career/resume', fd, true);
      C.profile = j.profile; C.gap = null; C.roadmap = null; C.matches = null; C.learned = {}; C.step = 2; save();
    });
  }
  function renderProfile() {
    var p = C.profile;
    var box = el('div', 'box pick');
    box.appendChild(el('b', '', 'What Sarvam found'));
    box.appendChild(el('div', '', p.summary || ''));
    var chips = el('div', 'row');
    (p.skills || []).forEach(function (s, i) {
      chips.appendChild(el('span', 'chip on', s + ' ✕', function () { p.skills.splice(i, 1); save(); render(); }));
    });
    box.appendChild(chips);
    var add = document.createElement('input'); add.placeholder = 'Add a skill and press Enter'; add.style.marginTop = '8px';
    add.onkeydown = function (e) { if (e.key === 'Enter' && add.value.trim()) { p.skills.push(add.value.trim()); save(); render(); } };
    box.appendChild(add);
    (p.education || []).forEach(function (e) { box.appendChild(el('div', 'it-sub', '🎓 ' + [e.degree, e.institution, e.year].filter(Boolean).join(' · '))); });
    (p.projects || []).forEach(function (x) { box.appendChild(el('div', 'it-sub', '🛠️ ' + x.title + (x.summary ? ': ' + x.summary : ''))); });
    (p.experience || []).forEach(function (x) { box.appendChild(el('div', 'it-sub', '💼 ' + [x.role, x.org].filter(Boolean).join(' at '))); });
    var row = el('div', 'row');
    row.appendChild(el('button', 'ghost', 'Fill my GlobGig profile from this', function () {
      var s = p.suggested || {}, old = window.profile || {};
      window.profile = Object.assign({ name: '', country: '', city: '', college: '', language: 'English', looking_for: [] }, old, {
        field: s.field || old.field || null, branches: s.branches || [], interests: s.interests || [], year: s.year || old.year || ''
      });
      lsSet('globgig_profile', profile); updateProfileBtn(); applyProfile();
      toast('Profile updated from your resume');
    }));
    row.appendChild(el('button', '', 'Next: pick a career', function () { C.step = 2; save(); render(); }));
    box.appendChild(row);
    card.appendChild(box);
  }

  /* ---------- 2. Career ---------- */
  function stepCareer() {
    card.appendChild(el('h3', '', '2. What career do you want?'));
    var wrap = el('div', 'row');
    CAREERS.forEach(function (x) {
      wrap.appendChild(el('span', 'chip' + (C.career === x ? ' on' : ''), x, function () {
        if (C.career !== x) { C.gap = null; C.roadmap = null; C.matches = null; }
        C.career = x; save(); render();
      }));
    });
    card.appendChild(wrap);
    var custom = document.createElement('input'); custom.placeholder = 'Or type your own, for example Quantum Computing Researcher';
    custom.style.marginTop = '12px'; custom.value = CAREERS.indexOf(C.career) < 0 ? C.career : '';
    card.appendChild(custom);
    var row = el('div', 'row');
    row.appendChild(el('button', 'ghost', 'Use my own', function () {
      if (!custom.value.trim()) return;
      C.career = custom.value.trim(); C.gap = null; C.roadmap = null; C.matches = null; save(); render();
    }));
    row.appendChild(el('button', 'big', C.career ? 'Next: analyse my skills for ' + C.career : 'Pick a career first', function () {
      if (!C.career) { toast('Pick a career first'); return; }
      C.step = 3; save(); render();
    }));
    card.appendChild(row);
  }

  /* ---------- 3. Skill gap ---------- */
  var ICON = { have: '✅', partial: '🟡', missing: '❌' };
  function stepGap() {
    if (!C.profile) { need('Upload your resume first.', 1); return; }
    if (!C.career) { need('Pick a career first.', 2); return; }
    card.appendChild(el('h3', '', '3. Skill-gap analysis for ' + C.career));
    card.appendChild(el('div', 'small', 'An AI estimate based on your resume and general knowledge of the role. Use it as a guide, not a verdict.'));
    var status = el('div', 'small', ''); status.style.minHeight = '16px';
    var b = el('button', 'big', C.gap ? 'Re-analyse' : '✨ Analyse my skills');
    var row = el('div', 'row'); row.appendChild(b); card.appendChild(row); card.appendChild(status);
    runner(b, status, 'Sarvam is comparing your resume with the role...', async function () {
      C.gap = await post('/career/gap', { profile: C.profile, career: C.career, language: lang() });
      C.roadmap = null; C.matches = null; C.learned = {}; save();
    });
    if (C.gap) renderGap();
  }
  function renderGap() {
    var g = C.gap, r = Math.max(0, Math.min(100, g.readiness || 0));
    var col = r >= 70 ? '#1fa971' : (r >= 40 ? '#e6b450' : '#e5484d');
    card.appendChild(el('div', 'match', 'Readiness: ' + r + '%'));
    var bar = el('div'); bar.style.cssText = 'height:12px;border-radius:99px;background:#ffffff1f;overflow:hidden';
    var fill = el('div'); fill.style.cssText = 'height:100%;width:' + r + '%;background:' + col; bar.appendChild(fill);
    card.appendChild(bar);
    card.appendChild(el('div', 'small', 'Scored by: ' + (g.readiness_source || 'sarvam-105b')));
    card.appendChild(el('div', 'box', g.summary || ''));
    if ((g.strengths || []).length) card.appendChild(el('div', 'it-sub', '💪 Strengths: ' + g.strengths.join(' · ')));
    var order = { missing: 0, partial: 1, have: 2 }, imp = { core: 0, important: 1, nice: 2 };
    g.skills.slice().sort(function (a, b) { return order[a.status] - order[b.status] || imp[a.importance] - imp[b.importance]; }).forEach(function (s) {
      var row = el('div', 'item'); row.style.cursor = 'default';
      var learned = !!C.learned[s.name];
      row.appendChild(el('div', 'it-title', (learned ? '🎓' : ICON[s.status]) + ' ' + s.name + '  (' + s.importance + ')'));
      if (s.why) row.appendChild(el('div', 'it-sub', s.why));
      if (s.evidence) row.appendChild(el('div', 'it-sub', '📄 Resume: ' + s.evidence));
      if (s.status !== 'have') {
        var lab = el('label', 'small'); lab.style.display = 'block'; lab.style.marginTop = '4px';
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = learned; cb.style.width = 'auto'; cb.style.marginRight = '6px';
        cb.onchange = function () { if (cb.checked) C.learned[s.name] = true; else delete C.learned[s.name]; save(); render(); };
        lab.appendChild(cb); lab.appendChild(document.createTextNode('I have learned this'));
        row.appendChild(lab);
      }
      card.appendChild(row);
    });
    var nx = el('div', 'row'); nx.appendChild(el('button', 'big', 'Next: build my roadmap', function () { C.step = 4; save(); render(); }));
    card.appendChild(nx);
  }

  /* ---------- 4. Roadmap ---------- */
  function stepRoadmap() {
    if (!C.gap) { need('Run the skill-gap analysis first.', 3); return; }
    card.appendChild(el('h3', '', '4. Your six-month roadmap'));
    var sd = document.createElement('input'); sd.type = 'date'; sd.value = (window.GG_PLAN ? GG_PLAN.todayStr() : new Date().toISOString().slice(0, 10));
    var hw = document.createElement('select');
    ['4', '6', '8', '10'].forEach(function (h) { var o = document.createElement('option'); o.value = h; o.textContent = h + ' hours a week'; if (h === '6') o.selected = true; hw.appendChild(o); });
    var g = el('div', 'two'); g.appendChild(labeled('Start date', sd)); g.appendChild(labeled('Time you can give', hw)); card.appendChild(g);
    var status = el('div', 'small', ''); status.style.minHeight = '16px';
    var b = el('button', 'big', C.roadmap ? 'Rebuild' : '✨ Build my 6-month roadmap');
    var row = el('div', 'row'); row.appendChild(b); card.appendChild(row); card.appendChild(status);
    runner(b, status, 'Sarvam is planning your six months... (up to a minute)', async function () {
      C.roadmap = await post('/career/roadmap', { profile: C.profile, career: C.career, gap: C.gap, start: sd.value, language: lang(), hours_per_week: +hw.value });
      C.roadmap.added = false; save();
    });
    if (C.roadmap) renderRoadmap();
  }
  function renderRoadmap() {
    var P = window.GG_PLAN, rm = C.roadmap;
    var add = el('button', rm.added ? 'ghost' : '', rm.added ? '✅ Added to your Planner' : '📅 Add all tasks to my Planner', function () {
      if (!P) { toast('The Planner is not installed yet.'); return; }
      if (rm.added) return;
      var items = [];
      rm.months.forEach(function (m) { m.weeks.forEach(function (w) { items.push({ title: '[Roadmap M' + m.month + '] ' + w.task, date: w.date, time: '' }); }); });
      P.addTasks(items, 'roadmap', null); rm.added = true; save();
      toast('Added ' + items.length + ' tasks to your Planner'); render();
    });
    var r0 = el('div', 'row'); r0.appendChild(add); card.appendChild(r0);
    rm.months.forEach(function (m) {
      var box = el('div', 'box');
      box.appendChild(el('b', '', 'Month ' + m.month + ': ' + m.theme));
      m.weeks.forEach(function (w) {
        var line = el('div', 'it-sub', 'W' + w.week + ' · ' + w.date + ' · ' + w.task + (w.skill ? ' (' + w.skill + ', ' + w.hours + 'h)' : ''));
        var o = w.opp_id ? ALL.filter(function (x) { return x.id === w.opp_id; })[0] : null;
        if (o) {
          var lk = el('span', 'ggspk', ' 🔗 ' + o.title, function () { close(); openPanel(o); });
          lk.style.textDecoration = 'underline'; lk.style.opacity = '1'; line.appendChild(lk);
        }
        box.appendChild(line);
      });
      if (m.project) box.appendChild(el('div', 'it-sub', '🛠️ Project: ' + m.project));
      if (m.milestone) box.appendChild(el('div', 'it-sub', '🏁 Milestone: ' + m.milestone));
      card.appendChild(box);
    });
    var nx = el('div', 'row'); nx.appendChild(el('button', 'big', 'Next: find matching opportunities', function () { C.step = 5; save(); render(); }));
    card.appendChild(nx);
  }

  /* ---------- 5. Matches ---------- */
  function showOnGlobe(list) {
    picksMap = {};
    list.forEach(function (m) { picksMap[m.id] = m.reason; });
    data = list.map(function (o) { return Object.assign({}, o); });
    refreshPins();
    $('count').textContent = list.length + ' picks for ' + C.career;
    if (data.length) globe.pointOfView({ lat: data[0].lat, lng: data[0].lng, altitude: 2.0 }, 1500);
  }
  function stepMatches() {
    if (!C.gap) { need('Run the skill-gap analysis first.', 3); return; }
    card.appendChild(el('h3', '', '5. Opportunities that move you toward ' + C.career));
    var status = el('div', 'small', ''); status.style.minHeight = '16px';
    var b = el('button', 'big', C.matches ? 'Find again' : '✨ Find matching opportunities');
    var row = el('div', 'row'); row.appendChild(b); card.appendChild(row); card.appendChild(status);
    runner(b, status, 'Sarvam is searching the globe for you...', async function () {
      var j = await post('/career/matches', { profile: C.profile, career: C.career, gap: C.gap, language: lang() });
      C.matches = j.matches; save();
    });
    if (C.matches && C.matches.length) {
      var all = el('div', 'row');
      all.appendChild(el('button', '', '🌍 Show all on the globe', function () { close(); showOnGlobe(C.matches); }));
      all.appendChild(el('button', 'ghost', '📝 Next: prepare applications', function () { close(); if (window.GG_APPS) GG_APPS.open('apply'); }));
      card.appendChild(all);
      C.matches.forEach(function (m) {
        var item = el('div', 'item');
        item.appendChild(el('div', 'it-title', (m.fit === 'strong' ? '⭐ ' : '') + m.title));
        item.appendChild(el('div', 'it-sub', m.type + ' · ' + m.organization + ' · ' + m.city + ', ' + m.country + (m.deadline ? ' · deadline ' + m.deadline : '')));
        item.appendChild(el('div', 'it-reason', m.reason + (m.closes_gap ? ' (builds: ' + m.closes_gap + ')' : '')));
        item.onclick = function () { close(); showOnGlobe(C.matches); openPanel(m); };
        card.appendChild(item);
      });
    }
  }

  /* ---------- First-visit nudge ---------- */
  if (!localStorage.getItem('globgig_career_seen') && !C.profile) {
    var nb = document.createElement('div');
    nb.style.cssText = 'position:fixed;top:66px;left:50%;transform:translateX(-50%);z-index:12;background:#e6b450;color:#1b1400;padding:10px 14px;border-radius:12px;font-weight:600;display:flex;gap:10px;align-items:center;box-shadow:0 8px 24px #0009';
    nb.appendChild(document.createTextNode('👋 First time here? Upload your resume for a personal career path.'));
    var go = el('button', '', 'Start', function () { localStorage.setItem('globgig_career_seen', '1'); nb.remove(); open(); });
    go.style.background = '#1b1400'; go.style.color = '#e6b450';
    var no = el('button', 'ghost', '✕', function () { localStorage.setItem('globgig_career_seen', '1'); nb.remove(); });
    no.style.color = '#1b1400';
    nb.appendChild(go); nb.appendChild(no); document.body.appendChild(nb);
  }
})();