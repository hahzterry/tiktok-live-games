
/* ========================================================
   LIVEMINI.GAMES — CREATOR ANALYTICS V4
   Local session analytics and performance reporting
   Compatible with the existing TikLive panel bridge
======================================================== */

(function () {
  'use strict';

  const VERSION = '4.0.0';
  const STORAGE = 'livemini:analytics:v4';

  const $ = id => document.getElementById(id);

  const number = value =>
    Number(value || 0).toLocaleString('en-US');

  function numeric(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n)
      ? Math.max(0, n)
      : fallback;
  }

  function createId() {
    if (window.crypto?.randomUUID) {
      return crypto.randomUUID();
    }

    return 'lm-' + Date.now() + '-' +
      Math.random().toString(36).slice(2);
  }

  function newSession() {
    return {
      id: createId(),
      version: VERSION,
      startedAt: Date.now(),
      endedAt: null,
      creator: '',
      campaign: '',
      mode: 'practice',
      games: {},
      viewers: {},
      events: 0,
      gifts: 0,
      coins: 0,
      comments: 0,
      likes: 0,
      joins: 0,
      follows: 0,
      shares: 0,
      practiceRequests: 0,
      practiceEvents: 0,
      unverifiedEvents: 0
    };
  }

  let session = newSession();

  function restore() {
    try {
      const raw = localStorage.getItem(STORAGE);

      if (!raw) return;

      const saved = JSON.parse(raw);

      if (
        saved &&
        saved.id &&
        Number.isFinite(saved.startedAt)
      ) {
        session = {
          ...newSession(),
          ...saved,
          viewers: saved.viewers || {},
          games: saved.games || {}
        };
      }
    } catch (error) {
      console.warn('[LiveMini] Restore failed', error);
    }
  }

  function persist() {
    try {
      localStorage.setItem(
        STORAGE,
        JSON.stringify(session)
      );
    } catch (error) {
      console.warn('[LiveMini] Storage unavailable', error);
    }
  }

  restore();

  /* ======================================================
     EVENT NORMALIZATION
  ====================================================== */

  function normalize(detail) {
    const raw = detail?.event || detail || {};

    const viewer =
      typeof raw.viewer === 'object' && raw.viewer
        ? raw.viewer
        : {};

    const name = String(
      viewer.name ||
      viewer.nickname ||
      raw.username ||
      raw.uniqueId ||
      (
        typeof raw.viewer === 'string'
          ? raw.viewer
          : ''
      ) ||
      'Anonymous'
    ).slice(0, 100);

    const viewerId = String(
      viewer.id ||
      viewer.userId ||
      viewer.uniqueId ||
      raw.userId ||
      raw.uniqueId ||
      name.toLowerCase()
    ).slice(0, 150);

    return {
      type: String(raw.type || 'unknown'),
      viewerId,
      name,
      coins: numeric(raw.coins),
      count: numeric(raw.count, 1),
      giftName: String(raw.giftName || ''),
      game: String(detail?.game || 'unknown'),
      gameTitle: String(
        detail?.gameTitle ||
        detail?.game ||
        'Unknown game'
      ),
      timestamp: Date.now()
    };
  }

  /* ======================================================
     SESSION TRACKING
  ====================================================== */

  function track(detail) {
    if (session.endedAt) return;

    const event = normalize(detail);

    /*
      The existing bridge does not guarantee authenticated
      event provenance.

      Practice events remain separate.
      Other events are counted as unverified activity,
      never as verified TikTok revenue.
    */

    if (session.mode === 'practice') {
      session.practiceEvents++;
      scheduleUpdate();
      return;
    }

    session.unverifiedEvents++;
    session.events++;

    const viewerKey = 'viewer:' + event.viewerId;
    const gameKey = 'game:' + event.game;

    if (!Object.hasOwn(session.viewers, viewerKey)) {
      session.viewers[viewerKey] = {
        name: event.name,
        gifts: 0,
        coins: 0,
        comments: 0,
        likes: 0,
        events: 0,
        firstSeen: Date.now(),
        lastSeen: Date.now()
      };
    }

    if (!Object.hasOwn(session.games, gameKey)) {
      session.games[gameKey] = {
        slug: event.game,
        title: event.gameTitle,
        events: 0,
        gifts: 0,
        coins: 0,
        comments: 0,
        likes: 0
      };
    }

    const viewer = session.viewers[viewerKey];
    const game = session.games[gameKey];

    viewer.events++;
    viewer.lastSeen = Date.now();

    game.events++;

    switch (event.type) {

      case 'gift':
        session.gifts++;
        session.coins += event.coins;

        viewer.gifts++;
        viewer.coins += event.coins;

        game.gifts++;
        game.coins += event.coins;
        break;

      case 'comment':
        session.comments++;
        viewer.comments++;
        game.comments++;
        break;

      case 'like':
        session.likes += event.count;
        viewer.likes += event.count;
        game.likes += event.count;
        break;

      case 'join':
        session.joins++;
        break;

      case 'follow':
        session.follows++;
        break;

      case 'share':
        session.shares++;
        break;
    }

    scheduleUpdate();
  }

  window.addEventListener(
    'livemini:game-event',
    event => track(event.detail)
  );

  window.addEventListener(
    'livemini:practice-event',
    () => {
      if (session.endedAt) return;

      session.practiceRequests++;
      scheduleUpdate();
    }
  );

  /* ======================================================
     PERFORMANCE CALCULATIONS
  ====================================================== */

  function duration() {
    return Math.max(
      0,
      Math.floor(
        (
          (session.endedAt || Date.now()) -
          session.startedAt
        ) / 1000
      )
    );
  }

  function formatDuration(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(
      (seconds % 3600) / 60
    );
    const secs = seconds % 60;

    return [hours, minutes, secs]
      .map(n => String(n).padStart(2, '0'))
      .join(':');
  }

  function leaderboard() {
    return Object.values(session.viewers)
      .sort((a, b) =>
        b.coins - a.coins ||
        b.events - a.events
      );
  }

  function topGames() {
    return Object.values(session.games)
      .sort((a, b) =>
        b.coins - a.coins ||
        b.events - a.events
      );
  }

  function summary() {
    const minutes = duration() / 60;

    return {
      sessionId: session.id,
      creator: session.creator,
      campaign: session.campaign,
      mode: session.mode,
      startedAt: new Date(
        session.startedAt
      ).toISOString(),

      endedAt: session.endedAt
        ? new Date(session.endedAt).toISOString()
        : null,

      durationSeconds: duration(),
      observedViewers:
        Object.keys(session.viewers).length,

      gamesPlayed:
        Object.keys(session.games).length,

      events: session.events,
      gifts: session.gifts,
      reportedCoins: session.coins,
      comments: session.comments,
      likes: session.likes,
      follows: session.follows,
      shares: session.shares,
      joins: session.joins,

      practiceRequests: session.practiceRequests,
      practiceEvents: session.practiceEvents,
      unverifiedEvents: session.unverifiedEvents,

      eventsPerMinute: minutes > 0
        ? Number(
            (session.events / minutes).toFixed(2)
          )
        : 0,

      verifiedRevenue: null,
      verifiedShopSales: null,

      verification:
        'Local bridge activity; not independently verified'
    };
  }

  /* ======================================================
     DASHBOARD UI
  ====================================================== */

  function mount() {
    const parent = $('statusCol');

    if (!parent || $('lmAnalytics')) return;

    const dashboard = document.createElement('section');

    dashboard.id = 'lmAnalytics';

    dashboard.innerHTML = `
      <div class="lm-analytics-header">
        <span class="lm-section-kicker">
          LIVEMINI INTELLIGENCE
        </span>

        <h2>Creator Analytics</h2>

        <p class="lm-analytics-description">
          Measure your game session and export
          performance reports.
        </p>
      </div>

      <div id="lmSessionState"
           class="lm-session-state">
        Practice session
      </div>

      <label class="field">
        Creator username
        <input id="lmCreator"
               placeholder="@username"
               maxlength="80">
      </label>

      <label class="field">
        Brand or campaign
        <input id="lmCampaign"
               placeholder="Campaign name"
               maxlength="120">
      </label>

      <div class="lm-analytics-grid">

        <div class="lm-metric">
          <span>Gift events</span>
          <strong id="lmGifts">0</strong>
        </div>

        <div class="lm-metric">
          <span>Reported coins</span>
          <strong id="lmCoins">0</strong>
        </div>

        <div class="lm-metric">
          <span>Observed viewers</span>
          <strong id="lmViewers">0</strong>
        </div>

        <div class="lm-metric">
          <span>Duration</span>
          <strong id="lmDuration">00:00:00</strong>
        </div>

        <div class="lm-metric">
          <span>Comments</span>
          <strong id="lmComments">0</strong>
        </div>

        <div class="lm-metric">
          <span>Likes</span>
          <strong id="lmLikes">0</strong>
        </div>

        <div class="lm-metric">
          <span>Follows</span>
          <strong id="lmFollows">0</strong>
        </div>

        <div class="lm-metric">
          <span>Shares</span>
          <strong id="lmShares">0</strong>
        </div>

        <div class="lm-metric">
          <span>Practice requests</span>
          <strong id="lmPractice">0</strong>
        </div>

        <div class="lm-metric">
          <span>Games with activity</span>
          <strong id="lmGames">0</strong>
        </div>

      </div>

      <h3>Audience leaderboard</h3>
      <div id="lmLeaderboard"></div>

      <h3>Top performing games</h3>
      <div id="lmTopGames"></div>

      <div class="lm-report-actions">

        <button id="lmNewPractice" class="btn">
          New practice
        </button>

        <button id="lmNewLive"
                class="btn btn-accent">
          New monitored session
        </button>

        <button id="lmEnd" class="btn">
          End session
        </button>

        <button id="lmExportCSV" class="btn">
          Export CSV
        </button>

        <button id="lmExportJSON" class="btn">
          Export JSON report
        </button>

      </div>

      <p class="lm-report-notice">
        Local, unverified bridge analytics.
        Reported coins are not cash revenue.
        Simulated activity may appear in monitored
        sessions until event provenance is integrated.
      </p>
    `;

    parent.prepend(dashboard);

    $('lmCreator').value = session.creator;
    $('lmCampaign').value = session.campaign;

    $('lmCreator').addEventListener(
      'change',
      event => {
        session.creator = event.target.value.trim();
        persist();
      }
    );

    $('lmCampaign').addEventListener(
      'change',
      event => {
        session.campaign = event.target.value.trim();
        persist();
      }
    );

    $('lmNewPractice').addEventListener(
      'click',
      () => startSession('practice')
    );

    $('lmNewLive').addEventListener(
      'click',
      () => startSession('monitored')
    );

    $('lmEnd').addEventListener(
      'click',
      endSession
    );

    $('lmExportCSV').addEventListener(
      'click',
      exportCSV
    );

    $('lmExportJSON').addEventListener(
      'click',
      exportJSON
    );

    render();
  }

  function setText(id, value) {
    const el = $(id);

    if (el) el.textContent = value;
  }

  function render() {
    if (!$('lmAnalytics')) return;

    setText('lmGifts', number(session.gifts));
    setText('lmCoins', number(session.coins));

    setText(
      'lmViewers',
      number(Object.keys(session.viewers).length)
    );

    setText(
      'lmDuration',
      formatDuration(duration())
    );

    setText('lmComments', number(session.comments));
    setText('lmLikes', number(session.likes));
    setText('lmFollows', number(session.follows));
    setText('lmShares', number(session.shares));

    setText(
      'lmPractice',
      number(session.practiceRequests)
    );

    setText(
      'lmGames',
      number(Object.keys(session.games).length)
    );

    setText(
      'lmSessionState',
      session.endedAt
        ? 'Session completed'
        : session.mode === 'practice'
          ? 'Practice session'
          : 'Monitoring unverified activity'
    );

    $('lmEnd').disabled = !!session.endedAt;

    renderLeaderboard();
    renderGames();
  }

  function rankingRow(rank, name, value, max) {
    const row = document.createElement('div');
    row.className = 'lm-ranking';

    const position = document.createElement('span');
    position.className = 'lm-rank-number';
    position.textContent =
      String(rank).padStart(2, '0');

    const content = document.createElement('div');
    content.className = 'lm-rank-content';

    const line = document.createElement('div');
    line.className = 'lm-rank-line';

    const title = document.createElement('strong');
    title.textContent = name;

    const score = document.createElement('span');
    score.textContent = number(value) + ' coins';

    line.append(title, score);

    const track = document.createElement('div');
    track.className = 'lm-rank-track';

    const fill = document.createElement('div');
    fill.className = 'lm-rank-fill';

    fill.style.width = (
      max > 0
        ? Math.min(100, value / max * 100)
        : 0
    ) + '%';

    track.appendChild(fill);
    content.append(line, track);
    row.append(position, content);

    return row;
  }

  function renderLeaderboard() {
    const box = $('lmLeaderboard');
    const list = leaderboard().slice(0, 10);

    box.replaceChildren();

    if (!list.length) {
      const empty = document.createElement('p');
      empty.className = 'muted small';
      empty.textContent = 'No monitored viewers yet.';
      box.appendChild(empty);
      return;
    }

    const max = list[0].coins || 1;

    list.forEach((viewer, index) => {
      box.appendChild(
        rankingRow(
          index + 1,
          viewer.name,
          viewer.coins,
          max
        )
      );
    });
  }

  function renderGames() {
    const box = $('lmTopGames');
    const list = topGames().slice(0, 5);

    box.replaceChildren();

    if (!list.length) {
      const empty = document.createElement('p');
      empty.className = 'muted small';
      empty.textContent = 'No monitored game activity.';
      box.appendChild(empty);
      return;
    }

    const max = list[0].coins || 1;

    list.forEach((game, index) => {
      box.appendChild(
        rankingRow(
          index + 1,
          game.title,
          game.coins,
          max
        )
      );
    });
  }

  /* ======================================================
     SESSION MANAGEMENT
  ====================================================== */

  function startSession(mode) {
    if (
      !session.endedAt &&
      (
        session.events > 0 ||
        session.practiceRequests > 0 ||
        session.practiceEvents > 0
      )
    ) {
      const proceed = window.confirm(
        'Start a new session? Export your current ' +
        'report first if you want to keep it.'
      );

      if (!proceed) return;
    }

    const creator = $('lmCreator')?.value || '';
    const campaign = $('lmCampaign')?.value || '';

    session = newSession();
    session.mode = mode;
    session.creator = creator.trim();
    session.campaign = campaign.trim();

    persist();
    render();
  }

  function endSession() {
    if (session.endedAt) return;

    session.endedAt = Date.now();

    persist();
    render();
  }

  /* ======================================================
     REPORT EXPORT
  ====================================================== */

  function download(content, filename, mime) {
    const blob = new Blob(
      [content],
      { type: mime }
    );

    const url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = filename;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function csvCell(value) {
    let text = String(value ?? '');

    // Prevent spreadsheet formula injection.
    if (/^[\s]*[=+\-@]/.test(text)) {
      text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
  }

  function exportCSV() {
    const rows = [
      ['LiveMini.games Session Report'],
      ['Session ID', session.id],
      ['Creator', session.creator],
      ['Campaign', session.campaign],
      ['Mode', session.mode],
      ['Verification', 'Unverified bridge activity'],
      ['Duration', formatDuration(duration())],
      ['Gift events', session.gifts],
      ['Reported coins', session.coins],
      ['Comments', session.comments],
      ['Likes', session.likes],
      ['Practice requests', session.practiceRequests],
      [],
      [
        'Rank',
        'Viewer',
        'Gift events',
        'Reported coins',
        'Comments',
        'Likes',
        'Events'
      ]
    ];

    leaderboard().forEach((viewer, index) => {
      rows.push([
        index + 1,
        viewer.name,
        viewer.gifts,
        viewer.coins,
        viewer.comments,
        viewer.likes,
        viewer.events
      ]);
    });

    rows.push([]);
    rows.push([
      'Game',
      'Events',
      'Gift events',
      'Reported coins',
      'Comments',
      'Likes'
    ]);

    topGames().forEach(game => {
      rows.push([
        game.title,
        game.events,
        game.gifts,
        game.coins,
        game.comments,
        game.likes
      ]);
    });

    const csv = rows
      .map(row => row.map(csvCell).join(','))
      .join('\r\n');

    download(
      '\uFEFF' + csv,
      'livemini-report-' + session.id + '.csv',
      'text/csv;charset=utf-8'
    );
  }

  function exportJSON() {
    const report = {
      platform: 'LiveMini.games',
      version: VERSION,
      generatedAt: new Date().toISOString(),
      summary: summary(),
      audienceLeaderboard: leaderboard(),
      gamePerformance: topGames()
    };

    download(
      JSON.stringify(report, null, 2),
      'livemini-report-' + session.id + '.json',
      'application/json'
    );
  }

  /* ======================================================
     PERFORMANCE OPTIMIZATION
  ====================================================== */

  let updateTimer = null;

  function scheduleUpdate() {
    if (updateTimer) return;

    updateTimer = setTimeout(() => {
      updateTimer = null;
      persist();
      render();
    }, 750);
  }

  setInterval(() => {
    setText(
      'lmDuration',
      formatDuration(duration())
    );
  }, 1000);

  window.addEventListener('pagehide', persist);

  /* ======================================================
     PUBLIC ANALYTICS API
  ====================================================== */

  window.LiveMiniAnalytics = Object.freeze({
    version: VERSION,
    summary,
    leaderboard: () =>
      JSON.parse(JSON.stringify(leaderboard())),
    games: () =>
      JSON.parse(JSON.stringify(topGames())),
    exportCSV,
    exportJSON
  });

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      mount
    );
  } else {
    mount();
  }

  console.info(
    '[LiveMini.games] Analytics V' +
    VERSION + ' initialized'
  );

})();
