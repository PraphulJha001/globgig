(function () {
  var KEY = 'globgig_plan';
  var G = {};
  function fmt(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function load() {
    try { var p = JSON.parse(localStorage.getItem(KEY) || 'null'); if (p && p.exams && p.tasks) return p; } catch (e) {}
    return { exams: [], tasks: [] };
  }
  G.plan = load();
  G.onChange = function () {};
  function save() { try { localStorage.setItem(KEY, JSON.stringify(G.plan)); } catch (e) {} G.onChange(); }
  function uid() { return Math.random().toString(36).slice(2, 9); }

  G.todayStr = function () { return fmt(new Date()); };
  G.addDays = function (s, n) { var d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return fmt(d); };
  G.diffDays = function (a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); };

  G.addExams = function (items) {
    items.forEach(function (it) { G.plan.exams.push({ id: uid(), title: it.title, date: it.date, time: it.time || '' }); });
    save();
  };
  G.addTasks = function (items, source, oppId) {
    items.forEach(function (it) {
      G.plan.tasks.push({ id: uid(), title: it.title, date: it.date || '', time: it.time || '', done: false, source: source || 'manual', oppId: oppId || null });
    });
    save();
  };
  G.toggle = function (id) {
    G.plan.tasks.forEach(function (k) { if (k.id === id) k.done = !k.done; });
    save();
  };
  G.remove = function (kind, id) {
    G.plan[kind] = G.plan[kind].filter(function (x) { return x.id !== id; });
    save();
  };
  G.todayOpen = function () {
    var t = G.todayStr();
    return G.plan.tasks.filter(function (k) { return !k.done && k.date === t; });
  };

  G.clashes = function () {
    var out = [], t = G.todayStr();
    G.plan.exams.forEach(function (e) {
      if (!e.date || e.date < t) return;
      G.plan.tasks.forEach(function (k) {
        if (k.done || !k.date) return;
        var diff = G.diffDays(k.date, e.date);
        if (diff === 0) out.push('Task "' + k.title + '" is on the same day as your ' + e.title + ' exam (' + e.date + ')');
        else if (diff === 1) out.push('Task "' + k.title + '" is the day before your ' + e.title + ' exam (' + e.date + ')');
      });
      try {
        (window.ALL || ALL).forEach(function (o) {
          if (!space[o.id] || !o.deadline) return;
          var diff = Math.abs(G.diffDays(o.deadline, e.date));
          if (diff <= 3) out.push('Deadline of "' + o.title + '" (' + o.deadline + ') is within ' + diff + ' day(s) of your ' + e.title + ' exam (' + e.date + ')');
        });
      } catch (err) {}
    });
    return out.slice(0, 8);
  };

  G.examsForAgent = function () {
    var t = G.todayStr();
    return G.plan.exams.filter(function (e) { return e.date >= t && G.diffDays(t, e.date) <= 30; })
      .map(function (e) { return { title: e.title, date: e.date, time: e.time }; });
  };
  G.tasksForAgent = function () {
    var t = G.todayStr();
    return G.plan.tasks.filter(function (k) { return !k.done && k.date && G.diffDays(t, k.date) <= 7; })
      .map(function (k) { return { title: k.title, date: k.date, time: k.time }; });
  };
  window.GG_PLAN = G;
})();