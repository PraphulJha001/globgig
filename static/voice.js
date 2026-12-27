(function () {
  var SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAAB9AAACABAAZGF0YQAAAAA=';
  var ALIAS = { usa: 'united states', us: 'united states', america: 'united states', uk: 'united kingdom', britain: 'united kingdom', england: 'united kingdom', uae: 'united arab emirates' };
  function normC(c) { c = String(c || '').toLowerCase().trim(); return ALIAS[c] || c; }

  function say(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(say._t); say._t = setTimeout(function () { t.classList.add('hidden'); }, ms || 4500);
  }

  /* ---------- Voice search (Saaras + Sarvam-105B) ---------- */
  var mic = document.createElement('button');
  mic.className = 'ghost'; mic.id = 'micBtn'; mic.textContent = '🎤 Voice search';
  $('topbar').insertBefore(mic, $('findBtn'));
  var rec = null, chunks = [], stopTimer = null;

  function pickMime() {
    if (window.MediaRecorder && MediaRecorder.isTypeSupported) {
      var list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      for (var i = 0; i < list.length; i++) { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; }
    }
    return '';
  }

  function resetMic() { mic.textContent = '🎤 Voice search'; mic.style.background = ''; mic.style.color = ''; }

  mic.onclick = async function () {
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { say('This browser cannot record audio.'); return; }
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { say('Please allow the microphone to use voice search.'); return; }
    var mime = pickMime();
    chunks = [];
    rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async function () {
      clearTimeout(stopTimer);
      stream.getTracks().forEach(function (t) { t.stop(); });
      resetMic();
      var type = rec.mimeType || mime || 'audio/webm';
      await sendVoice(new Blob(chunks, { type: type }), type);
    };
    rec.start();
    mic.textContent = '⏹ Listening... tap to stop';
    mic.style.background = '#e5484d'; mic.style.color = '#fff';
    say('Speak now, for example: "I study electronics, show me robotics internships in Germany"', 6000);
    stopTimer = setTimeout(function () { if (rec && rec.state === 'recording') rec.stop(); }, 12000);
  };

  async function sendVoice(blob, type) {
    say('Sarvam is listening...', 20000);
    var fd = new FormData();
    var ext = type.indexOf('webm') >= 0 ? 'webm' : (type.indexOf('mp4') >= 0 ? 'm4a' : 'wav');
    fd.append('audio', blob, 'voice.' + ext);
    try {
      var r = await fetch('/voice/search', { method: 'POST', body: fd });
      var j = await r.json();
      if (!r.ok) throw new Error(j.detail || 'Request failed');
      if (!j.transcript) { say("I couldn't hear anything. Please try again."); return; }
      var f = j.filters || {};
      state = { field: f.field || null, branches: f.branches || [], interests: f.interests || [] };
      picksMap = {};
      $('onboard').classList.add('hidden');
      await loadData();
      var list = data;
      if (f.types && f.types.length) list = list.filter(function (o) { return f.types.indexOf(o.type) >= 0; });
      if (f.country) { var c = normC(f.country); list = list.filter(function (o) { return normC(o.country) === c; }); }
      var note = '';
      if (list.length) {
        if (list.length !== data.length) { data = list; refreshPins(); $('count').textContent = data.length + ' opportunities'; }
      } else { note = ' (no exact match, showing broader results)'; }
      say('🎤 You said: "' + j.transcript + '"' + (f.reply ? ' → ' + f.reply : '') + note, 8000);
    } catch (e) { say('Voice search failed: ' + e.message, 6000); }
    loadUsage();
  }

  /* ---------- Listen aloud (Bulbul) ---------- */
  var _open = window.openPanel;
  window.openPanel = function (d) {
    _open(d);
    var tr = $('trBtn');
    if (!tr) return;
    var b = document.createElement('button');
    b.className = 'ghost'; b.textContent = '🔊 Listen';
    tr.parentElement.appendChild(b);
    var audio = null;
    b.onclick = async function () {
      if (audio && !audio.paused) { audio.pause(); b.textContent = '🔊 Listen'; return; }
      audio = audio || new Audio();
      audio.src = SILENT;
      audio.play().catch(function () {});
      var out = $('trOut');
      var txt = out ? out.textContent : '';
      var translated = out && !out.classList.contains('hidden') && txt && !/^(Translating|Could not)/.test(txt);
      var text = translated ? txt : (d.title + '. ' + d.summary);
      var language = translated ? $('lang').value : 'English';
      b.textContent = '⏳ Sarvam is speaking...';
      try {
        var r = await fetch('/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, language: language }) });
        var j = await r.json();
        if (!r.ok) throw new Error(j.detail || 'Request failed');
        audio.src = 'data:' + j.mime + ';base64,' + j.audio_b64;
        audio.onended = function () { b.textContent = '🔊 Listen'; };
        await audio.play();
        b.textContent = '⏹ Stop';
      } catch (e) { b.textContent = '🔊 Listen'; say('Could not speak: ' + e.message, 6000); }
      loadUsage();
    };
  };
})();