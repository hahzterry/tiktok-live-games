/* Starlight Café voice — AssemblyAI streaming STT (host mic) + TTS (Gigi),
   with a $0 mock/sim path as the default.
   SECURITY: no API key ever lives in this page. AssemblyAI browser auth is
   a short-lived temp token minted by YOUR backend:
     POST https://token.assemblyai.com/v1/token  (Authorization: <key>,
     body {expires_in_seconds:600, product:'stt'|'tts'}) -> {token}
   Point the game at that backend with ?voiceToken=https://your-host/token
   or localStorage 'starlight:tokenEndpoint'. The endpoint must return
   JSON {token} (optionally {sttToken, ttsToken}). Without it, everything
   runs in mock mode: simulated transcripts + Web Speech TTS. No paid call
   is made until a token endpoint is configured AND voice/mic is toggled on.
   Pricing (Dec 2026, verify before enabling): streaming STT $0.30/hr of
   session-open time, TTS $15/1M chars; $50 free credit, no card. */
(function () {
  'use strict';
  var params = new URLSearchParams(location.search);
  var cfg = {
    tokenEndpoint: params.get('voiceToken') ||
      (function () { try { return localStorage.getItem('starlight:tokenEndpoint') || ''; } catch (e) { return ''; } })(),
    ttsVoice: params.get('voiceId') || 'kyla',
    sttModel: 'assemblyai-stt-3-7-realtime-agent'
  };
  var listeners = { transcript: [], status: [] };
  function emit(kind, data) { listeners[kind].forEach(function (f) { try { f(data); } catch (e) { /* noop */ } }); }
  function status(s) { emit('status', s); }

  function fetchToken(product) {
    if (!cfg.tokenEndpoint) return Promise.reject(new Error('no token endpoint'));
    var sep = cfg.tokenEndpoint.indexOf('?') >= 0 ? '&' : '?';
    return fetch(cfg.tokenEndpoint + sep + 'product=' + product)
      .then(function (r) { if (!r.ok) throw new Error('token endpoint ' + r.status); return r.json(); })
      .then(function (j) {
        var tok = product === 'tts' ? (j.ttsToken || j.token) : (j.sttToken || j.token);
        if (!tok) throw new Error('token endpoint returned no token');
        return tok;
      });
  }

  // ---------------------------------------------------------- STT (mic)
  var stt = { ws: null, stream: null, ctx: null, node: null, live: false };
  function startMic() {
    if (stt.live) return Promise.resolve('live');
    if (!cfg.tokenEndpoint) { status('mock'); return Promise.resolve('mock'); }
    return fetchToken('stt').then(function (token) {
      return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        .then(function (stream) {
          stt.stream = stream;
          var url = 'wss://streaming.assemblyai.com/v3/ws?sample_rate=16000&speech_model=' +
            encodeURIComponent(cfg.sttModel) + '&token=' + encodeURIComponent(token);
          var ws = new WebSocket(url); stt.ws = ws; ws.binaryType = 'arraybuffer';
          ws.onmessage = function (m) {
            try {
              var j = JSON.parse(m.data);
              if (j.type === 'Turn' && j.transcript) {
                emit('transcript', { text: j.transcript, final: !!j.end_of_turn, source: 'assemblyai' });
              }
            } catch (e) { /* ignore non-JSON frames */ }
          };
          ws.onclose = function () { stopMic(); status('stt-closed'); };
          ws.onerror = function () { status('stt-error'); };
          var AC = window.AudioContext || window.webkitAudioContext;
          stt.ctx = new AC();
          var src = stt.ctx.createMediaStreamSource(stream);
          // ScriptProcessor: deprecated but universal; 4096 @ ctx rate -> resample to 16k PCM16
          stt.node = stt.ctx.createScriptProcessor(4096, 1, 1);
          stt.node.onaudioprocess = function (e) {
            if (ws.readyState !== 1) return;
            var input = e.inputBuffer.getChannelData(0);
            var ratio = stt.ctx.sampleRate / 16000;
            var out = new Int16Array(Math.floor(input.length / ratio));
            for (var i = 0; i < out.length; i++) {
              var s = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)]));
              out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
            }
            ws.send(out.buffer);
          };
          src.connect(stt.node); stt.node.connect(stt.ctx.destination);
          stt.live = true; status('stt-live');
          return 'live';
        });
    }).catch(function (e) { status('stt-failed:' + e.message); stopMic(); return 'mock'; });
  }
  function stopMic() {
    try { if (stt.ws && stt.ws.readyState === 1) stt.ws.send(JSON.stringify({ type: 'Terminate' })); } catch (e) { /* noop */ }
    try { if (stt.ws) stt.ws.close(); } catch (e) { /* noop */ }
    try { if (stt.node) stt.node.disconnect(); } catch (e) { /* noop */ }
    try { if (stt.ctx) stt.ctx.close(); } catch (e) { /* noop */ }
    if (stt.stream) stt.stream.getTracks().forEach(function (t) { t.stop(); });
    stt = { ws: null, stream: null, ctx: null, node: null, live: false };
  }

  // ---------------------------------------------------------- TTS (Gigi)
  var ttsCtx = null, ttsNextAt = 0;
  function playPcm24k(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var samples = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
    if (!ttsCtx) ttsCtx = new (window.AudioContext || window.webkitAudioContext)();
    var buf = ttsCtx.createBuffer(1, samples.length, 24000);
    var ch = buf.getChannelData(0);
    for (var j = 0; j < samples.length; j++) ch[j] = samples[j] / 32768;
    var src = ttsCtx.createBufferSource(); src.buffer = buf; src.connect(ttsCtx.destination);
    var at = Math.max(ttsCtx.currentTime, ttsNextAt);
    src.start(at); ttsNextAt = at + buf.duration;
    return buf.duration * 1000;
  }
  // Returns a promise of spoken ms, or null to fall back to Web Speech.
  function speakAssembly(text) {
    if (!cfg.tokenEndpoint) return Promise.resolve(null);
    return fetchToken('tts').then(function (token) {
      return new Promise(function (resolve) {
        var ws = new WebSocket('wss://tts.us.assemblyai.com/v1/ws?voice_id=' +
          encodeURIComponent(cfg.ttsVoice) + '&token=' + encodeURIComponent(token));
        var totalMs = 0, settled = false;
        var timer = setTimeout(function () { finish(null); }, 6000);
        function finish(v) {
          if (settled) return; settled = true; clearTimeout(timer);
          try { ws.send(JSON.stringify({ type: 'Terminate' })); ws.close(); } catch (e) { /* noop */ }
          resolve(v);
        }
        ws.onmessage = function (m) {
          try {
            var j = JSON.parse(m.data);
            if (j.type === 'Begin') {
              ws.send(JSON.stringify({ type: 'Generate', text: text }));
              ws.send(JSON.stringify({ type: 'Flush' }));
            } else if (j.type === 'Audio' && j.audio) totalMs += playPcm24k(j.audio);
            else if (j.type === 'FlushDone') finish(totalMs || null);
            else if (j.type === 'Error') finish(null);
          } catch (e) { /* ignore */ }
        };
        ws.onerror = function () { finish(null); };
      });
    }).catch(function () { return null; });
  }

  // ---------------------------------------------------------- mock path
  var MOCK_HOST_LINES = [
    'Gigi, sing something sparkly for the café!',
    'Chat, tap the screen and fill that star meter!',
    'Who wants a fortune from Professor Hoot?',
    'Mochi, one rainbow latte for our VIP!',
    'Bolt, drop the beat — dance party incoming!'
  ];
  var mockIdx = 0;
  function mockTranscript() {
    var text = MOCK_HOST_LINES[mockIdx++ % MOCK_HOST_LINES.length];
    emit('transcript', { text: text, final: true, source: 'mock' });
    return text;
  }

  window.StarVoice = {
    config: cfg,
    on: function (kind, fn) { if (listeners[kind]) listeners[kind].push(fn); },
    hasBackend: function () { return !!cfg.tokenEndpoint; },
    setTokenEndpoint: function (url) {
      cfg.tokenEndpoint = url || '';
      try { localStorage.setItem('starlight:tokenEndpoint', cfg.tokenEndpoint); } catch (e) { /* noop */ }
    },
    startMic: startMic, stopMic: stopMic,
    micLive: function () { return stt.live; },
    speak: speakAssembly,
    mockTranscript: mockTranscript
  };
})();
