(function () {
  var btn = document.createElement('button');
  btn.className = 'ghost'; btn.id = 'sgBtn'; btn.textContent = '➕ Suggest';
  $('topbar').insertBefore(btn, $('findBtn'));

  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;background:#0d1a17e6;display:none;align-items:center;justify-content:center;z-index:13;padding:16px';
  var card = document.createElement('div'); card.className = 'card';
  ov.appendChild(card); document.body.appendChild(ov);
  function show() { ov.style.display = 'flex'; }
  function hide() { ov.style.display = 'none'; }
  btn.onclick = function () { renderForm(); show(); };

  var ICON = { pass: '✅', warn: '⚠️', fail: '❌' };
  var BADGE = {
    verified: ['✅ AI-verified and published', '#1fa971'],
    pending: ['🕓 Sent for review', '#e6b450'],
    rejected: ['❌ Not accepted', '#e5484d'],
    approved: ['✅ Approved', '#1fa971']
  };

  function area() {
    var t = document.createElement('textarea'); t.rows = 4;
    t.style.cssText = 'width:100%;padding:9px 11px;border-radius:10px;background:#1f342d;color:#fff;border:1px solid #ffffff26;font-size:14px;font-family:inherit';
    return t;
  }

  function renderForm() {
    card.innerHTML = '';
    card.appendChild(el('h2', '', '➕ Suggest an opportunity'));
    card.appendChild(el('div', 'small', 'Share a course, workshop, internship or contest. Sarvam reads it and runs a trust check before it reaches the globe.'));
    var url = document.createElement('input'); url.placeholder = 'https://official-page-of-the-program';
    var txt = area(); txt.placeholder = 'Or paste the announcement text';
    var file = document.createElement('input'); file.type = 'file'; file.accept = '.png,.jpg,.jpeg,.pdf';
    card.appendChild(labeled('Official link (recommended)', url));
    card.appendChild(labeled('Announcement text (optional)', txt));
    card.appendChild(labeled('Poster or brochure, image or PDF (optional)', file));
    var msg = el('div', 'box hidden', '');
    card.appendChild(msg);
    var row = el('div', 'row');
    row.appendChild(el('button', 'ghost', 'Cancel', hide));
    row.appendChild(el('button', 'ghost', '🛡️ Admin review', openAdmin));
    var go = el('button', 'big', 'Check & submit');
    go.onclick = async function () {
      var hasFile = file.files && file.files[0];
      if (!url.value.trim() && !txt.value.trim() && !hasFile) { msg.classList.remove('hidden'); msg.textContent = 'Add a link, some text or a poster first.'; return; }
      go.disabled = true; go.textContent = 'Sarvam is checking... (up to a minute)';
      var fd = new FormData();
      fd.append('url', url.value.trim()); fd.append('text', txt.value.trim());
      if (hasFile) fd.append('file', file.files[0]);
      try {
        var r = await fetch('/submit', { method: 'POST', body: fd });
        var j = await r.json();
        if (!r.ok) throw new Error(j.detail || 'Request failed');
        renderResult(j);
      } catch (e) {
        go.disabled = false; go.textContent = 'Check & submit';
        msg.classList.remove('hidden'); msg.textContent = 'Could not check it: ' + e.message;
      }
      loadUsage();
    };
    row.appendChild(go);
    card.appendChild(row);
  }

  function saveLocal(j) {
    try {
      var list = JSON.parse(localStorage.getItem('globgig_subs') || '[]');
      list.push({ id: j.id, title: j.opportunity.title, status: j.status, score: j.score, ts: Date.now() });
      localStorage.setItem('globgig_subs', JSON.stringify(list));
    } catch (e) {}
  }

  function renderResult(j) {
    saveLocal(j);
    var b = BADGE[j.status] || [j.status, '#888'];
    card.innerHTML = '';
    card.appendChild(el('h2', '', 'Trust check result'));
    var chip = el('span', 'badge', b[0]); chip.style.background = b[1];
    card.appendChild(chip);
    card.appendChild(el('div', 'match', 'Trust score: ' + j.score + ' / 100'));
    card.appendChild(el('div', 'box', j.message));
    var o = j.opportunity;
    card.appendChild(el('div', 'box', o.title + ' · ' + o.organization + ' · ' + o.city + ', ' + o.country + ' · ' + o.type));
    j.checks.forEach(function (c) {
      var line = (ICON[c.status] || '•') + ' ' + c.label + (c.detail ? ' (' + c.detail + ')' : '');
      card.appendChild(el('div', 'it-sub', line));
    });
    card.appendChild(el('div', 'small', 'Checked with Sarvam Vision, Sarvam-105B, Sarvam Prism and EmbeddingGemma'));
    var row = el('div', 'row');
    row.appendChild(el('button', 'ghost', 'Suggest another', renderForm));
    if (j.status === 'verified') {
      row.appendChild(el('button', '', 'View on globe', async function () {
        hide();
        ALL = await (await fetch('/opportunities')).json();
        state = { field: null, branches: [], interests: [] };
        $('onboard').classList.add('hidden');
        await loadData();
        var it = ALL.filter(function (x) { return x.id === o.id; })[0];
        if (it) openPanel(it);
      }));
    } else {
      row.appendChild(el('button', '', 'Done', hide));
    }
    card.appendChild(row);
  }

  async function openAdmin() {
    var key = sessionStorage.getItem('globgig_admin') || window.prompt('Admin key');
    if (!key) return;
    try {
      var r = await fetch('/admin/submissions?key=' + encodeURIComponent(key));
      var j = await r.json();
      if (!r.ok) { sessionStorage.removeItem('globgig_admin'); throw new Error(j.detail || 'Request failed'); }
      sessionStorage.setItem('globgig_admin', key);
      card.innerHTML = '';
      card.appendChild(el('h2', '', '🛡️ Review queue'));
      if (!j.length) card.appendChild(el('div', 'box', 'Nothing waiting for review.'));
      j.forEach(function (s) {
        var o = s.opportunity;
        var box = el('div', 'item');
        box.appendChild(el('div', 'it-title', o.title + ' (' + s.score + '/100)'));
        box.appendChild(el('div', 'it-sub', o.organization + ' · ' + o.city + ', ' + o.country + ' · ' + (s.url || 'no link')));
        s.checks.forEach(function (c) { box.appendChild(el('div', 'it-sub', (ICON[c.status] || '•') + ' ' + c.label)); });
        var row = el('div', 'row');
        ['approve', 'reject'].forEach(function (act) {
          row.appendChild(el('button', act === 'approve' ? '' : 'ghost', act === 'approve' ? 'Approve' : 'Reject', async function () {
            var rr = await fetch('/admin/decide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key, id: s.id, action: act }) });
            var jj = await rr.json();
            if (!rr.ok) { toast(jj.detail || 'Failed'); return; }
            toast(act === 'approve' ? 'Approved and published' : 'Rejected');
            ALL = await (await fetch('/opportunities')).json();
            loadData();
            openAdmin();
          }));
        });
        box.appendChild(row);
        card.appendChild(box);
      });
      var back = el('div', 'row');
      back.appendChild(el('button', 'ghost', 'Back', renderForm));
      card.appendChild(back);
    } catch (e) { toast('Admin: ' + e.message); }
  }

  var _open = window.openPanel;
  window.openPanel = function (d) {
    _open(d);
    var box = $('sumBox');
    if (d.community && box) {
      box.insertAdjacentHTML('beforebegin', '<div class="box pick">🛡️ Community-suggested · AI trust score <b>' + esc(d.trust) + '/100</b></div>');
    }
  };
})();