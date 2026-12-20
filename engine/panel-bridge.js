// TikLive panel bridge (pass 20) — lets panel.html manage a framed game.
// Loaded by tiklive.js boot ONLY when framed or ?panel=1, so standalone
// OBS sources are byte-identical in behaviour. Same-origin postMessage
// protocol v1; command whitelist; no mechanics/scoring/defaults change.
// See PANEL_DESIGN.md.
(function (global) {
  'use strict';
  if (global.__tlPanelBridge) return;
  global.__tlPanelBridge = true;

  function originOk(origin) {
    if (global.location.protocol === 'file:') return origin === 'null' || origin === '';
    return origin === global.location.origin;
  }
  function reply(origin, msg) {
    try { global.parent.postMessage(msg, origin === 'null' ? '*' : origin); } catch (e) { /* parent gone */ }
  }
  function send(event, payload) {
    // Restrict unsolicited network-page events to the same-origin parent,
    // even before the first command; file:// retains legacy local support.
    var target = knownOrigin || (global.location.protocol === 'file:' ? '*' : global.location.origin);
    reply(target, { tlPanel: 1, event: event, payload: payload });
  }
  var knownOrigin = null;

  function tl() { return global.TikLive || null; }
  function pub() { return global.__tiklive || null; }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return null; } }

  function status() {
    var t = tl(), p = pub(), out = { gameId: p ? p.gameId : null, version: t ? t.version : null };
    try { out.config = t ? t.config.get() : null; } catch (e) { out.config = null; }
    try { out.paused = t ? t.host.isPaused() : null; } catch (e) { out.paused = null; }
    try { out.muted = t.audio.isMuted(); } catch (e) { out.muted = null; }
    try { out.multiplier = t ? t.multiplier() : null; } catch (e) { out.multiplier = null; }
    try { out.tts = t && t.tts ? t.tts.isEnabled() : null; } catch (e) { out.tts = null; }
    try { out.connected = t ? t.isConnected() : null; } catch (e) { out.connected = null; }
    try { out.tally = t ? t.tally(5) : null; } catch (e) { out.tally = null; }
    try { out.gateStats = t ? t.gateStats() : null; } catch (e) { out.gateStats = null; }
    try { out.settings = t ? t.gameSettings() : {}; } catch (e) { out.settings = {}; }
    try { out.state = p ? clone(p.state()) : null; } catch (e) { out.state = null; }
    try {
      var fui = t && t.featuresUI;
      out.collection = fui && fui.pass16Probe ? fui.pass16Probe() : null;
      var safeEl = document.getElementById('tl-fu-safe');
      out.safe = safeEl ? !safeEl.hidden : null;
    } catch (e) { out.collection = null; out.safe = null; }
    try { out.eventCount = p && p.events ? p.events.length : 0; } catch (e) { out.eventCount = 0; }
    return out;
  }

  var COMMANDS = {
    ping: function () { return { gameId: pub() ? pub().gameId : null, version: tl() ? tl().version : null }; },
    status: function () { return status(); },
    inject: function (pl) {
      var p = pub(); if (!p) throw new Error('engine not ready');
      return p.inject(pl && pl.event);
    },
    hostTrigger: function (pl) {
      var t = tl(); if (!t) throw new Error('engine not ready');
      return t.host.trigger(pl && pl.type, (pl && pl.opts) || {});
    },
    configGet: function (pl) { return tl().config.get(pl && pl.key); },
    configSet: function (pl) {
      // pl.values: object merged into config; ttsEnabled handled by engine.
      return tl().config.set((pl && pl.values) || {});
    },
    preset: function (pl) {
      var c = tl().config, verb = pl && pl.verb, name = pl && pl.name;
      if (verb === 'list') return c.listPresets();
      if (verb === 'save') return c.savePreset(name);
      if (verb === 'load') return c.applyPreset(name);
      if (verb === 'delete') return c.deletePreset(name);
      throw new Error('unknown preset verb');
    },
    pause: function () { return tl().host.pause(); },
    resume: function () { return tl().host.resume(); },
    mute: function (pl) {
      var audio = tl().audio;
      audio.setMuted(!!pl.on);
      return audio.isMuted();
    },
    multiplier: function (pl) { return tl().host.multiplier(pl && pl.value); },
    tts: function (pl) {
      var on = !!(pl && pl.on);
      tl().config.set('ttsEnabled', on); // engine mirrors into ttsApi
      if (tl().tts) tl().tts.setEnabled(on);
      return on;
    },
    safe: function (pl) {
      var on = !!(pl && pl.on), fui = tl() && tl().featuresUI;
      if (fui && fui.showSafe) { fui.showSafe(on); return on; }
      return null; // features UI not up yet; panel retries after ready
    },
    reset: function () { var p = pub(); if (p) p.reset(); return true; },
    disconnect: function () { tl().disconnect(); return true; },
    reconnect: function () { tl().reconnect(); return true; }
  };

  global.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.tlPanel !== 1 || typeof d.cmd !== 'string') return;
    if (!originOk(e.origin) || e.source !== global.parent) return;
    knownOrigin = e.origin;
    var fn = Object.prototype.hasOwnProperty.call(COMMANDS, d.cmd) ? COMMANDS[d.cmd] : null;
    if (!fn) {
      reply(e.origin, { tlPanel: 1, id: d.id, ok: false, error: 'unknown command ' + d.cmd });
      return;
    }
    try {
      var result = fn(d.payload || {});
      reply(e.origin, { tlPanel: 1, id: d.id, ok: true, result: clone(result) });
    } catch (err) {
      reply(e.origin, { tlPanel: 1, id: d.id, ok: false, error: String(err && err.message || err) });
    }
  });

  function hook() {
    var t = tl();
    if (!t) { setTimeout(hook, 100); return; }
    t.on('*', function (ev) {
      send('gameEvent', {
        type: ev.type, text: ev.text || '', coins: ev.coins || 0,
        // Additive v1 fields. coins is the gameplay-scaled amount;
        // baseCoins is the amount reported before the multiplier.
        baseCoins: ev.type === 'gift' && Number.isFinite(ev.baseCoins) ? ev.baseCoins : null,
        multiplier: ev.type === 'gift' ? ev.multiplier || 1 : 1,
        eventSource: ev.eventSource === 'practice' || ev.eventSource === 'host'
          ? ev.eventSource : 'unverified',
        gameId: pub() ? pub().gameId : null,
        viewerId: ev.viewer && ev.viewer.id != null ? String(ev.viewer.id) : null,
        count: ev.count || 1, tier: ev.tier || null,
        giftName: ev.giftName || '', platform: ev.platform || 'tiktok',
        viewer: ev.viewer ? ev.viewer.name : '', at: ev.at || Date.now()
      });
    });
    try {
      t.config.onChange(function (cfg, key) { send('config', { key: key, config: cfg }); });
    } catch (e) { /* config events optional */ }
    // A second ready event would reapply the panel's defaults in the
    // middle of a preset load. Module games can register after boot.
    if (pub() && pub().gameId) {
      send('ready', status());
      return;
    }
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      if ((pub() && pub().gameId) || tries > 20) {
        clearInterval(iv);
        send('ready', status());
      }
    }, 250);
  }
  hook();
})(window);
