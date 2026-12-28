(function () {
  var ART = window.GG_ART || {};
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAAB9AAACABAAZGF0YQAAAAA=';
  var KEY = 'globgig_agent';
  var AG = {
    aarav: { name: 'Aarav', role: 'Friendly senior', blurb: 'Upbeat and quick. Finds internships, contests and shortcuts for you.',
      greet: 'Hey! I am Aarav. Ask me to find something for you.',
      tips: ['Want me to find a robotics internship?', 'Contests look great on a CV. Shall I show some?', 'Tap me and ask anything!'] },
    meera: { name: 'Meera', role: 'Calm mentor', blurb: 'Organised and encouraging. Great at plans, schedules and deadlines.',
      greet: 'Hello, I am Meera. Shall we plan your next steps?',
      tips: ['Tell me what you are interested in and I will shortlist options.', 'A small plan beats a big worry.', 'Tap me whenever you need help.'] },
    phobia: { name: 'Phobia the Scholar', role: 'Scholar mascot', blurb: 'Playful and curious. Study tips, fun facts and hidden gems.',
      greet: 'Hoo! Phobia the Scholar here. What shall we learn today?',
      tips: ['Hoo! Did you know owls turn their heads about 270 degrees?', 'Study tip: teach it to someone else.', 'Ask me for hidden gems!'] }
  };

  var css = [
    '.ggm{position:fixed;width:96px;height:118px;z-index:6;cursor:pointer;transition:left 6s ease-in-out,top 6s ease-in-out}',
    '.ggm svg{width:96px;height:112px;filter:drop-shadow(0 6px 8px #0008)}',
    '.ggbob{animation:ggbob 3s ease-in-out infinite}',
    '.ggm.talk .ggbob{animation-duration:.5s}',
    '@keyframes ggbob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}',
    '.ggflip .ggbob svg{transform:scaleX(-1)}',
    '.ggbub{position:absolute;bottom:100%;left:50%;transform:translateX(-50%);width:170px;background:#fbf3e0;color:#2b2417;border-radius:12px;padding:8px 10px;font-size:12px;line-height:1.35;box-shadow:0 6px 18px #0008;margin-bottom:6px;pointer-events:none}',
    '.ggblink{animation:ggblink 4.5s infinite;transform-box:fill-box;transform-origin:center}',
    '@keyframes ggblink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}',
    '.ggwave{animation:ggwave 1.8s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}',
    '@keyframes ggwave{0%,100%{transform:rotate(0)}50%{transform:rotate(-14deg)}}',
    '#ggpick{position:fixed;inset:0;background:#0d1a17f2;display:flex;align-items:center;justify-content:center;z-index:14;padding:16px;overflow:auto}',
    '.ggrow{display:flex;gap:14px;flex-wrap:wrap;margin-top:16px;justify-content:center}',
    '.ggcard{flex:1 1 200px;max-width:240px;background:#ffffff0f;border:2px solid transparent;border-radius:16px;padding:14px;text-align:center}',
    '.ggcard:hover,.ggcard.sel{border-color:#e6b450}',
    '.ggart svg{width:120px;height:140px}',
    '#ggchat{position:fixed;right:16px;bottom:52px;width:min(380px,calc(100vw - 24px));height:min(520px,70vh);background:#14241ff7;border:1px solid #ffffff2e;border-radius:16px;z-index:20;display:flex;flex-direction:column;box-shadow:0 14px 40px #000a}',
    '.gghead{display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid #ffffff1f}',
    '.gghead button{padding:6px 9px}',
    '.ggmini svg{width:36px;height:42px}',
    '.ggsp{flex:1}',
    '#ggmsgs{flex:1;overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px}',
    '.ggmsg{max-width:88%;padding:8px 11px;border-radius:12px;font-size:14px;line-height:1.45;white-space:pre-wrap}',
    '.ggmsg.user{align-self:flex-end;background:#e6b450;color:#1b1400}',
    '.ggmsg.bot{align-self:flex-start;background:#ffffff14}',
    '.ggspk{cursor:pointer;margin-left:8px;opacity:.7}',
    '#ggchips{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 6px}',
    '.ggin{display:flex;gap:6px;padding:10px 12px;border-top:1px solid #ffffff1f}',
    '.ggin input{flex:1;min-width:0}',
    '@media (max-width:700px){#ggchat.open ~ .ggm{display:none}}'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var cur = localStorage.getItem(KEY) || 'aarav';
  if (!AG[cur]) cur = 'aarav';
  var hist = [], voiceOn = false, roam = true, hover = false, chatOpen = false;
  var mascot = null, wtimer = null, tipTimer = null, bubTimer = null;
  var player = new Audio();
  function prime() { try { player.src = SILENT; player.play().catch(function () {}); } catch (e) {} }

  /* ---------- Picker ---------- */
  var pick = document.createElement('div'); pick.id = 'ggpick'; pick.style.display = 'none';
  document.body.appendChild(pick);
  function showPicker() {
    pick.innerHTML = '';
    var card = el('div', 'card'); card.style.maxWidth = '860px';
    card.appendChild(el('h2', '', 'Choose your guide'));
    card.appendChild(el('div', 'small', 'Your guide roams the globe, answers questions and finds opportunities that fit you. You can switch any time.'));
    var row = el('div', 'ggrow');
    Object.keys(AG).forEach(function (k) {
      var c = el('div', 'ggcard' + (k === cur ? ' sel' : ''));
      c.innerHTML = '<div class="ggart">' + ART[k] + '</div><b>' + AG[k].name + '</b><div class="small">' + AG[k].role + '</div><div style="font-size:13px;margin:8px 0">' + AG[k].blurb + '</div>';
      c.appendChild(el('button', '', k === cur ? 'Continue with ' + AG[k].name.split(' ')[0] : 'Choose', function () { choose(k); }));
      row.appendChild(c);
    });
    card.appendChild(row);
    pick.appendChild(card);
    pick.style.display = 'flex';
  }
  function choose(k) {
    cur = k; localStorage.setItem(KEY, k); prime();
    pick.style.display = 'none';
    buildMascot(); fillHeader();
    say(AG[cur].greet, 6000);
  }

  /* ---------- Mascot ---------- */
  function buildMascot() {
    if (mascot) mascot.remove();
    mascot = el('div', 'ggm');
    mascot.innerHTML = '<div class="ggbub hidden" id="ggbub"></div><div class="ggbob">' + ART[cur] + '</div>';
    document.body.appendChild(mascot);
    mascot.style.left = Math.max(10, window.innerWidth - 150) + 'px';
    mascot.style.top = Math.max(100, window.innerHeight - 200) + 'px';
    mascot.onclick = toggleChat;
    mascot.onmouseenter = function () { hover = true; };
    mascot.onmouseleave = function () { hover = false; };
    clearTimeout(wtimer); wtimer = setTimeout(wander, 2500);
    clearInterval(tipTimer);
    tipTimer = setInterval(function () {
      if (!chatOpen) { var t = AG[cur].tips; say(t[Math.floor(Math.random() * t.length)], 5000); }
    }, 30000);
  }
  function wander() {
    clearTimeout(wtimer);
    if (!roam || chatOpen || hover || !mascot) { wtimer = setTimeout(wander, 3000); return; }
    var W = window.innerWidth, H = window.innerHeight;
    var cx = parseFloat(mascot.style.left) || 0;
    var x, y;
    if (Math.random() < 0.4) {
      var top = Math.random() < 0.5;
      x = 40 + Math.random() * Math.max(50, W - 200);
      y = top ? -62 : H - 66;
      mascot.classList.toggle('peekT', top);
      mascot.classList.toggle('ggflip', x < cx);
      mascot.style.left = x + 'px'; mascot.style.top = y + 'px';
      setTimeout(function () { if (!chatOpen && !hover) say(top ? 'Psst! Up here!' : 'Peekaboo!', 2500); }, 6500);
      wtimer = setTimeout(wander, 10000 + Math.random() * 3000);
      return;
    }
    mascot.classList.remove('peekT');
    x = 20 + Math.random() * Math.max(50, W - 160);
    y = 100 + Math.random() * Math.max(50, H - 300);
    mascot.classList.toggle('ggflip', x < cx);
    mascot.style.left = x + 'px'; mascot.style.top = y + 'px';
    wtimer = setTimeout(wander, 7000 + Math.random() * 4000);
  }
  function say(msg, ms) {
    var b = $('ggbub'); if (!b) return;
    b.textContent = msg; b.classList.remove('hidden');
    clearTimeout(bubTimer); bubTimer = setTimeout(function () { b.classList.add('hidden'); }, ms || 4000);
  }
  function talk(on) { if (mascot) mascot.classList.toggle('talk', !!on); }

  /* ---------- Chat window ---------- */
  var chat = document.createElement('div'); chat.id = 'ggchat'; chat.className = 'hidden';
  chat.innerHTML =
    '<div class="gghead"><div class="ggmini" id="ggmini"></div><div><b id="ggname"></b><div class="small" id="ggrole"></div></div><span class="ggsp"></span>' +
    '<button class="ghost" id="ggvoice">🔇 Voice off</button><button class="ghost" id="ggswitch" title="Switch guide">🔄</button><button class="ghost" id="ggclose">✕</button></div>' +
    '<div id="ggmsgs"></div><div id="ggchips"></div>' +
    '<div class="ggin"><button class="ghost" id="ggmic">🎤</button><input id="ggtext" placeholder="Ask me anything..."><button id="ggsend">Send</button></div>';
  document.body.appendChild(chat);
  var msgs = $('ggmsgs');

  function fillHeader() {
    $('ggmini').innerHTML = ART[cur]; $('ggname').textContent = AG[cur].name; $('ggrole').textContent = AG[cur].role;
  }
  function toggleChat() {
    chatOpen = !chatOpen;
    chat.classList.toggle('hidden', !chatOpen); chat.classList.toggle('open', chatOpen);
    if (chatOpen) {
      if (!msgs.children.length) { addMsg('bot', AG[cur].greet); setChips(['What should I do today?', 'Suggest something for me', 'Show me contests']); }
      mascot.style.left = Math.max(10, window.innerWidth - 16 - 380 - 110) + 'px';
      mascot.style.top = Math.max(100, window.innerHeight - 52 - 150) + 'px';
      $('ggtext').focus();
    }
  }
  function setChips(list) {
    var box = $('ggchips'); box.innerHTML = '';
    list.forEach(function (t) { box.appendChild(el('span', 'chip', t, function () { send(t); })); });
  }
  function addMsg(role, text, speakable) {
    var d = el('div', 'ggmsg ' + role); d.textContent = text;
    if (speakable) d.appendChild(el('span', 'ggspk', '🔊', function () { speak(text); }));
    msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight;
    return d;
  }
  $('ggclose').onclick = toggleChat;
  $('ggswitch').onclick = showPicker;
  $('ggvoice').onclick = function () { voiceOn = !voiceOn; prime(); this.textContent = voiceOn ? '🔊 Voice on' : '🔇 Voice off'; };
  $('ggsend').onclick = function () { send(); };
  $('ggtext').onkeydown = function (e) { if (e.key === 'Enter') send(); };

  async function speak(text) {
    var lang = (profile && profile.language) || 'English';
    talk(true);
    try {
      await window.GG_SPEAK(cur, text, lang, function () { talk(false); });
    } catch (e) { talk(false); toast('Could not speak: ' + e.message); }
    loadUsage();
  }

  function showPicks(list) {
    picksMap = {};
    data = list.map(function (o) { return Object.assign({}, o); });
    refreshPins();
    $('count').textContent = data.length + ' picks from ' + AG[cur].name;
    globe.pointOfView({ lat: data[0].lat, lng: data[0].lng, altitude: 2.0 }, 1500);
    setChips(['Show everything again', 'Tell me more about the first one']);
  }

  async function send(text) {
    text = (text || $('ggtext').value).trim();
    if (!text) return;
    if (text === 'Show everything again') {
      if (profile) applyProfile(); else { state = { field: null, branches: [], interests: [] }; loadData(); }
      setChips(['Suggest something for me', 'Show me contests']); return;
    }
    $('ggtext').value = ''; prime();
    addMsg('user', text);
    var wait = addMsg('bot', 'Thinking...');
    talk(true);
    try {
      var r = await fetch('/agent/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: cur, message: text, history: hist.slice(-6), profile: profile || {}, exams: (window.GG_PLAN ? GG_PLAN.examsForAgent() : []), tasks: (window.GG_PLAN ? GG_PLAN.tasksForAgent() : []) }) });
      var j = await r.json();
      if (!r.ok) throw new Error(j.detail || 'Request failed');
      wait.remove();
      addMsg('bot', j.reply, true);
      hist.push({ role: 'user', content: text }, { role: 'assistant', content: j.reply });
      if (j.show && j.show.length) showPicks(j.show);
      talk(false);
      if (voiceOn) speak(j.reply);
    } catch (e) { talk(false); wait.textContent = 'Sorry, something went wrong: ' + e.message; }
    loadUsage();
  }

  /* ---------- Mic (Saaras) ---------- */
  var rec = null, chunks = [], stopT = null;
  $('ggmic').onclick = async function () {
    var mic = this; prime();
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
    rec.onstop = async function () {
      clearTimeout(stopT); stream.getTracks().forEach(function (t) { t.stop(); });
      mic.textContent = '🎤'; mic.style.background = '';
      var type = rec.mimeType || mime || 'audio/webm';
      var fd = new FormData();
      fd.append('audio', new Blob(chunks, { type: type }), 'voice.' + (type.indexOf('mp4') >= 0 ? 'm4a' : 'webm'));
      try {
        var r = await fetch('/agent/transcribe', { method: 'POST', body: fd });
        var j = await r.json();
        if (!r.ok) throw new Error(j.detail || 'Request failed');
        if (j.transcript) send(j.transcript); else toast("I couldn't hear anything. Try again.");
      } catch (e) { toast('Voice failed: ' + e.message); }
      loadUsage();
    };
    rec.start(); mic.textContent = '⏹'; mic.style.background = '#e5484d';
    stopT = setTimeout(function () { if (rec && rec.state === 'recording') rec.stop(); }, 12000);
  };

  /* ---------- Topbar button and start ---------- */
  var gb = document.createElement('button');
  gb.className = 'ghost'; gb.textContent = '🧑‍🎓 Guide';
  $('topbar').insertBefore(gb, $('findBtn'));
  gb.onclick = showPicker;

  fillHeader(); buildMascot(); showPicker();
})();