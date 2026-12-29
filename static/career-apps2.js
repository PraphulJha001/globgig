(function () {
  var G = window.GG_APPS;
  var P = function () { return window.GG_PLAN; };

  /* ----- 7. Tracker ----- */
  function appRow(a) {
    var r = el('div', 'item'); r.style.cursor = 'default';
    var top = el('div'); top.style.cssText = 'display:flex;justify-content:space-between;gap:8px;align-items:center';
    top.appendChild(el('span', 'it-title', a.title));
    var left = '', n = null;
    if (a.deadline && P()) { n = P().diffDays(P().todayStr(), a.deadline); left = n < 0 ? 'deadline passed' : (n === 0 ? 'due today' : n + ' days left'); }
    var chip = el('span', 'tag', left || 'no deadline');
    if (n !== null && n >= 0 && n <= 3) chip.style.background = '#e5484d66';
    top.appendChild(chip); r.appendChild(top);
    r.appendChild(el('div', 'it-sub', a.org || ''));
    var st = document.createElement('select');
    G.STAT.forEach(function (s) { var o = document.createElement('option'); o.value = s[0]; o.textContent = s[1]; st.appendChild(o); });
    st.value = a.status;
    var dl = document.createElement('input'); dl.type = 'date'; dl.value = a.deadline || '';
    var g = el('div', 'two'); g.style.marginTop = '8px';
    g.appendChild(labeled('Status', st)); g.appendChild(labeled('Deadline', dl)); r.appendChild(g);
    var note = document.createElement('input'); note.placeholder = 'Notes (contact, what is left)'; note.value = a.notes || ''; note.style.marginTop = '8px';
    r.appendChild(note);
    function update(fn) {
      var list = G.apps(), cur = null;
      list.forEach(function (x) { if (x.oppId === a.oppId) { fn(x); cur = x; } });
      G.saveApps(list); G.syncTasks(cur);
    }
    st.onchange = function () { update(function (x) { x.status = st.value; }); G.render(); };
    dl.onchange = function () { update(function (x) { x.deadline = dl.value; }); G.render(); };
    note.onchange = function () { update(function (x) { x.notes = note.value; }); };
    var row = el('div', 'row');
    row.appendChild(el('button', 'ghost', 'Open', function () { var o = G.opp(a.oppId); if (o) { G.hide(); openPanel(o); } }));
    row.appendChild(el('button', 'ghost', '🗑️ Remove', function () {
      var list = G.apps().filter(function (x) { return x.oppId !== a.oppId; });
      G.saveApps(list); G.syncTasks({ oppId: a.oppId, deadline: '', status: 'closed' }); G.render();
    }));
    r.appendChild(row);
    return r;
  }

  G.tabs.tracker = function (card) {
    var C = G.career();
    card.appendChild(el('h3', '', '7. Application tracker'));
    card.appendChild(el('div', 'small', 'Deadlines become tasks in your Planner (a reminder a week before and the due date). Moving an application to Applied clears them.'));
    var pool = G.pool(C), sel = G.optionList(pool, G.pick);
    var dl = document.createElement('input'); dl.type = 'date';
    var g = el('div', 'two'); g.appendChild(labeled('Add an opportunity', sel)); g.appendChild(labeled('Deadline (optional)', dl)); card.appendChild(g);
    var ar = el('div', 'row');
    ar.appendChild(el('button', '', '➕ Add to tracker', function () {
      var o = G.opp(+sel.value); if (o && G.addApp(o, dl.value)) G.render();
    }));
    card.appendChild(ar);
    var apps = G.apps();
    if (!apps.length) { card.appendChild(el('div', 'box', 'No applications yet. Add one above, or from the Apply tab.')); return; }
    G.STAT.forEach(function (s) {
      var list = apps.filter(function (a) { return a.status === s[0]; })
        .sort(function (a, b) { return String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')); });
      if (!list.length) return;
      card.appendChild(el('h3', '', s[1] + ' (' + list.length + ')'));
      list.forEach(function (a) { card.appendChild(appRow(a)); });
    });
  };

  /* ----- 8. Next steps ----- */
  function showOnGlobe(list) {
    picksMap = {};
    list.forEach(function (m) { picksMap[m.id] = m.reason; });
    data = list.map(function (o) { return Object.assign({}, o); });
    refreshPins();
    $('count').textContent = list.length + ' recommended next';
    if (data.length) globe.pointOfView({ lat: data[0].lat, lng: data[0].lng, altitude: 2.0 }, 1500);
  }
  function metric(label, value) {
    var b = el('div', 'box'); b.style.flex = '1 1 150px'; b.style.textAlign = 'center';
    b.appendChild(el('div', 'match', value)); b.appendChild(el('div', 'small', label)); return b;
  }
  G.tabs.next = function (card) {
    var C = G.career();
    if (G.needCareer(card, C, true)) return;
    card.appendChild(el('h3', '', '8. What should I do next?'));
    var learned = Object.keys(C.learned || {});
    var gaps = C.gap.skills.filter(function (s) { return s.status !== 'have'; }).length;
    var tasks = P() ? P().plan.tasks.filter(function (k) { return k.source === 'roadmap'; }) : [];
    var done = tasks.filter(function (k) { return k.done; }).length;
    var apps = G.apps();
    var applied = apps.filter(function (a) { return a.status === 'applied' || a.status === 'interview' || a.status === 'offer'; }).length;
    var m = el('div', 'row');
    m.appendChild(metric('skills learned of ' + gaps + ' gaps', learned.length + ' / ' + gaps));
    m.appendChild(metric('roadmap tasks done', done + ' / ' + tasks.length));
    m.appendChild(metric('applications sent', applied + ' of ' + apps.length));
    card.appendChild(m);
    card.appendChild(el('div', 'small', 'Mark skills as learned in Career Path (step 3), tick off roadmap tasks in the Planner, and update your applications. Sarvam uses all of it.'));
    var status = el('div', 'small', ''); status.style.minHeight = '16px';
    var b = el('button', 'big', '✨ What should I do next?');
    var row = el('div', 'row'); row.appendChild(b); card.appendChild(row); card.appendChild(status);
    var out = el('div'); card.appendChild(out);
    function showResult(j) {
      out.innerHTML = '';
      var up = j.readiness_now - j.readiness_before;
      out.appendChild(el('div', 'match', 'Readiness now: ' + j.readiness_now + '%  (' + (up >= 0 ? '+' : '') + up + ' since your first analysis)'));
      out.appendChild(el('div', 'small', 'Scored by: ' + j.readiness_source));
      if (j.headline) out.appendChild(el('div', 'box pick', j.headline));
      j.actions.forEach(function (a) {
        var it = el('div', 'item'); it.style.cursor = 'default';
        it.appendChild(el('div', 'it-title', '▶ ' + a.title)); if (a.why) it.appendChild(el('div', 'it-sub', a.why)); out.appendChild(it);
      });
      if (j.focus_skills.length) out.appendChild(el('div', 'it-sub', '🎯 Focus skills: ' + j.focus_skills.join(' · ')));
      if (j.opps.length) {
        out.appendChild(el('h3', '', 'Recommended for you now'));
        var gr = el('div', 'row'); gr.appendChild(el('button', '', '🌍 Show on the globe', function () { G.hide(); showOnGlobe(j.opps); })); out.appendChild(gr);
        j.opps.forEach(function (o) {
          var it = el('div', 'item');
          it.appendChild(el('div', 'it-title', o.title));
          it.appendChild(el('div', 'it-sub', o.type + ' · ' + o.organization + ' · ' + o.city + ', ' + o.country + (o.deadline ? ' · deadline ' + o.deadline : '')));
          it.appendChild(el('div', 'it-reason', o.reason));
          var r2 = el('div', 'row');
          r2.appendChild(el('button', 'ghost', 'Open', function (e) { e.stopPropagation(); G.hide(); showOnGlobe(j.opps); openPanel(o); }));
          r2.appendChild(el('button', '', '➕ Track', function (e) { e.stopPropagation(); G.addApp(o, o.deadline || ''); }));
          it.appendChild(r2); out.appendChild(it);
        });
      }
    }
    try { var saved = JSON.parse(localStorage.getItem('globgig_next') || 'null'); if (saved) showResult(saved); } catch (e) {}
    b.onclick = async function () {
      b.disabled = true; status.textContent = 'Sarvam is looking at your progress...';
      try {
        var j = await G.post('/career/next', {
          profile: C.profile, career: C.career, gap: C.gap, learned: learned, roadmap_done: done, roadmap_total: tasks.length,
          apps: apps.map(function (a) { return { oppId: a.oppId, title: a.title, status: a.status, deadline: a.deadline }; }),
          today: P() ? P().todayStr() : '', language: G.lang()
        });
        try { localStorage.setItem('globgig_next', JSON.stringify(j)); } catch (e) {}
        status.textContent = ''; showResult(j);
      } catch (e) { status.textContent = 'Could not do that: ' + e.message; }
      b.disabled = false; loadUsage();
    };
  };
})();