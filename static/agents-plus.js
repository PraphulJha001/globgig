(function () {
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAAB9AAACABAAZGF0YQAAAAA=';

  var css = [
    '.ggm.peekT{z-index:6}',
    '.ggm.peekT .ggbob svg{transform:rotate(180deg)}',
    '.ggm.peekT.ggflip .ggbob svg{transform:rotate(180deg) scaleX(-1)}',
    '.ggm.peekT .ggbub{bottom:auto;top:calc(100% + 4px)}',
    '#gglaunch{position:fixed;right:16px;bottom:58px;width:64px;height:80px;border-radius:18px;background:#14241ff2;border:2px solid #e6b450;z-index:21;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 8px 24px #000a;transition:right .25s,transform .15s}',
    '#gglaunch:hover{transform:translateY(-3px)}',
    '#gglaunch .gglsvg svg{width:44px;height:52px}',
    '#gglaunch span{font-size:11px;font-weight:700;color:#e6b450}',
    '#gglaunch::after{content:"";position:absolute;inset:-6px;border-radius:22px;border:2px solid #e6b450;opacity:0;animation:gglring 2.6s infinite;pointer-events:none}',
    '@keyframes gglring{0%{opacity:.7;transform:scale(1)}100%{opacity:0;transform:scale(1.25)}}',
    '#ggchat{transition:right .25s}',
    '@media (min-width:1000px){body.panelopen #ggchat,body.panelopen #gglaunch{right:436px}}'
  ].join('');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  /* ---------- Voices: American (browser) or Sarvam Bulbul ---------- */
  var PROF = {
    aarav: { pitch: 1.0, rate: 1.0, names: ['Aaron', 'Alex', 'Evan', 'Tom', 'Reed', 'Fred'] },
    meera: { pitch: 1.05, rate: 1.0, names: ['Samantha', 'Ava', 'Allison', 'Nicky', 'Susan', 'Victoria', 'Zoe'] },
    phobia: { pitch: 1.9, rate: 1.15, toon: true, names: ['Junior', 'Bubbles', 'Trinoids', 'Zarvox', 'Fred', 'Albert'] }
  };
  function usVoices() {
    var all = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    return all.filter(function (v) { return String(v.lang).replace('_', '-').toLowerCase() === 'en-us'; });
  }
  function pickVoice(agent) {
    var list = usVoices(), p = PROF[agent] || PROF.aarav;
    for (var i = 0; i < p.names.length; i++) {
      for (var j = 0; j < list.length; j++) { if (list[j].name.indexOf(p.names[i]) === 0) return list[j]; }
    }
    return list[0] || null;
  }

  var A = new Audio();
  function prime() {
    try { A.src = SILENT; A.play().catch(function () {}); if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) {}
  }
  document.addEventListener('pointerdown', prime, { once: true });

  function stopAll() {
    try { if (window.speechSynthesis) speechSynthesis.cancel(); A.pause(); } catch (e) {}
  }

  function speakBrowser(agent, text, onend) {
    var p = PROF[agent] || PROF.aarav;
    var u = new SpeechSynthesisUtterance(text);
    var v = pickVoice(agent);
    if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'en-US'; }
    u.pitch = p.pitch; u.rate = p.rate;
    u.onend = u.onerror = function () { if (onend) onend(); };
    speechSynthesis.speak(u);
  }

  async function speakSarvam(agent, text, language, onend) {
    var r = await fetch('/agent/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent: agent, text: text, language: language }) });
    var j = await r.json();
    if (!r.ok) throw new Error(j.detail || 'Request failed');
    var toon = !!(PROF[agent] || {}).toon;
    var rate = toon ? 1.3 : 1.0;
    A.defaultPlaybackRate = rate;
    A.src = 'data:' + j.mime + ';base64,' + j.audio_b64;
    A.playbackRate = rate;
    A.preservesPitch = !toon; A.webkitPreservesPitch = !toon; A.mozPreservesPitch = !toon;
    A.onended = function () { if (onend) onend(); };
    await A.play();
  }

  window.GG_SPEAK = async function (agent, text, language, onend) {
    var accent = localStorage.getItem('globgig_accent') || 'us';
    stopAll();
    if (language === 'English' && accent === 'us' && window.speechSynthesis) {
      speakBrowser(agent, text, onend);
      return;
    }
    await speakSarvam(agent, text, language, onend);
  };

  /* ---------- Accent toggle in the chat header ---------- */
  var acc = document.createElement('button');
  acc.className = 'ghost'; acc.id = 'ggaccent';
  function setAcc() {
    var a = localStorage.getItem('globgig_accent') || 'us';
    acc.textContent = a === 'us' ? '🇺🇸' : '🇮🇳';
    acc.title = a === 'us' ? 'American voice for English. Click for Sarvam Bulbul (Indian accent).' : 'Sarvam Bulbul voice. Click for the American voice.';
  }
  acc.onclick = function () {
    var a = localStorage.getItem('globgig_accent') || 'us';
    localStorage.setItem('globgig_accent', a === 'us' ? 'in' : 'us');
    setAcc(); prime();
    toast(a === 'us' ? 'Voice: Sarvam Bulbul (Indian accent)' : 'Voice: American for English. Indian languages still use Sarvam Bulbul.');
  };
  var vb = $('ggvoice');
  if (vb && vb.parentNode) vb.parentNode.insertBefore(acc, vb);
  setAcc();

  /* ---------- Always-on launcher on the right ---------- */
  var L = document.createElement('div');
  L.id = 'gglaunch'; L.title = 'Ask your guide';
  function fillL() {
    var k = localStorage.getItem('globgig_agent') || 'aarav';
    L.innerHTML = '<div class="gglsvg">' + ((window.GG_ART || {})[k] || '') + '</div><span>Ask</span>';
    L._k = k;
  }
  fillL(); document.body.appendChild(L);
  L.onclick = function () { var m = document.querySelector('.ggm'); if (m) m.click(); };
  setInterval(function () { var k = localStorage.getItem('globgig_agent') || 'aarav'; if (k !== L._k) fillL(); }, 1000);

  var chat = $('ggchat');
  function syncLauncher() {
    var open = !chat.classList.contains('hidden');
    L.style.display = open ? 'none' : 'flex';
    if (open) { var m = document.querySelector('.ggm'); if (m) m.classList.remove('peekT'); }
  }
  new MutationObserver(syncLauncher).observe(chat, { attributes: true, attributeFilter: ['class'] });
  syncLauncher();

  var panel = $('panel');
  function syncPanel() { document.body.classList.toggle('panelopen', !panel.classList.contains('hidden')); }
  new MutationObserver(syncPanel).observe(panel, { attributes: true, attributeFilter: ['class'] });
  syncPanel();

  /* ---------- Peeking guide pops out when you hover ---------- */
  document.addEventListener('mouseover', function (e) {
    var m = e.target.closest ? e.target.closest('.ggm') : null;
    if (!m || m._popping) return;
    var t = parseFloat(m.style.top), H = window.innerHeight;
    if (t < 0 || t > H - 100) {
      m._popping = true;
      var wasTop = t < 0;
      m.classList.remove('peekT');
      m.style.transition = 'top .5s ease-out';
      m.style.top = (wasTop ? 70 : H - 170) + 'px';
      setTimeout(function () { m.style.transition = ''; m._popping = false; }, 800);
    }
  });
})();