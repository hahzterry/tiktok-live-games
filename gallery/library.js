/* LiveMini.games gallery V4.1 — compatible with existing index.html,
   library.css, catalogue.js and TikLive browser practice APIs. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const icon = name => `<svg aria-hidden="true"><use href="gallery/icons.svg#${name}"/></svg>`;
  const esc = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  const repo = 'https://github.com/hahzterry/tiktok-live-games';
  // Catalogue is generated; never hard-code its size or duplicate its data.
  const games = (Array.isArray(window.TL_CATALOGUE) ? window.TL_CATALOGUE : [])
    .filter(g => g && Number.isInteger(g.num) && g.num > 0 &&
      typeof g.slug === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(g.slug) &&
      typeof g.title === 'string' && typeof g.family === 'string');
  const featuredDefinitions = [
    {
      id:111, name:'Reef Rush', folder:'reef', launcher:'Start Reef Rush.cmd', port:8766,
      text:'Turn your chat into a living aquarium. Grow your fish, trigger feeding frenzies, and survive the Shark King.',
      steps:[
        'Send a comment to add your fish. Try COLOR rainbow for a sparkling trail.',
        'Every 100 room likes drops food. A fifth wave starts a Gold Buffet. Type BITE while it lasts.',
        'Three players can start a disco with DANCE. In the local studio, a big gift can summon the Shark King and clear the tank.'
      ],
      sample:'COLOR rainbow'
    },
    {
      id:121, name:'Pebbleton', folder:'pebbleton', launcher:'Start Pebbleton.cmd', port:8767,
      text:'Write a town law and face Officer Stamps. Will you win a citizen pass or end up behind bars?',
      steps:[
        'Comment a rule such as “In this town, everyone gets pizza.” Watch the officer stamp an entry pass or hand down a verdict.',
        'Vote DUCK or CAT to elect the next mascot. Send likes to fill the officer’s coffee cup.',
        'Type ENCORE to extend an approved law. Three APPEAL votes can win a second hearing.'
      ],
      sample:'In this town, everyone gets pizza'
    },
    {
      id:119, name:"Mya’s Ice Cream Cart", folder:'cart', launcher:'Start Game.cmd', port:8765,
      text:'Build a tiny ice cream cart into a dessert empire. Sell scoops, chain shares, and unlock new shops.',
      steps:[
        'Comment a flavor like mango, mint or chocolate to order a scoop. The featured flavor sells double.',
        'Share to sell a scoop. Quick consecutive shares start a combo and unlock bonus scoops.',
        'Send likes to refill the freezer. Keep selling to upgrade Mya’s cart.'
      ],
      sample:'mango'
    }
  ];
  const featured = featuredDefinitions.filter(f => games.some(g => g.num === f.id));
  const live = new Map(featured.map(f => [f.id,f]));
  const names = {120:'Mya’s Driving School',122:'Starlight Café'};
  const title = g => live.get(g.num)?.name || names[g.num] || g.title;
  const gameById = num => games.find(g => g.num === num);
  const order = [121,119,101,45,46,1,122,5,120,50,118,18,30,70,11,77,111];
  const rank = g => order.includes(g.num) ? order.indexOf(g.num) : order.length + g.num;
  const categories = [
    ['all','All games','layout-grid'],
    ['live','Special editions','radio'],
    ['recent','Recently played','gamepad-2'],
    ['battle','Battles','swords',['battle']],
    ['sport','Sports','trophy',['sport']],
    ['adventure','Adventure','compass',['treasure','nature','sea','space','spooky','fantasy']],
    ['simulation','Simulation','building-2',['city','town','food']],
    ['party','Party','party-popper',['stage','art','romance','arcade','holiday']]
  ];
  const genres = {battle:'Battle',treasure:'Treasure',sport:'Sports',art:'Creative',nature:'Nature',
    city:'City',sea:'Ocean',stage:'Show',food:'Food',arcade:'Arcade',holiday:'Holiday',space:'Space',
    romance:'Romance',spooky:'Spooky',fantasy:'Fantasy',town:'Town'};
  const tags = {111:'Aquarium',121:'Town simulator',119:'Tycoon',101:'Racing',45:'Treasure hunt',122:'Virtual host',120:'Driving',123:'Collectible cards'};
  const image = id => `gallery/covers/${id}.webp`;
  const storageKey = 'tiklive:panel:v1'; // compatibility with Creator Studio
  const recentKey = 'livemini:gallery:recent:v1';
  const gameSlugs = new Set(games.map(g => g.slug));
  const track = (event, g, extra = {}) => {
    // These are gallery interaction events, not verified live analytics.
    // Avoid passing simulated viewer names, chat, credentials or revenue.
    try {
      window.dataLayer = window.dataLayer || [];
      if (typeof window.dataLayer.push === 'function') {
        window.dataLayer.push({event, platform:'livemini_games',
          ...(g ? {game_id:g.num, game_slug:g.slug, game_name:title(g)} : {}), ...extra});
      }
    } catch { /* tracking must never interrupt gameplay */ }
  };
  function readSettings() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch { return {}; }
  }
  function readSaved() {
    const list = readSettings().favorites;
    return new Set(Array.isArray(list) ? list.filter(x => typeof x === 'string') : []);
  }
  function readRecent() {
    try {
      const list = JSON.parse(localStorage.getItem(recentKey) || '[]');
      return Array.isArray(list) ? [...new Set(list.filter(x => gameSlugs.has(x)))].slice(0,24) : [];
    } catch { return []; }
  }
  let recent = readRecent(), saved = readSaved(), favoritesOnly = false, category = 'all', slide = 0, limit = 16;
  let storageWritable = true;
  function remember(g) {
    recent = [g.slug, ...recent.filter(x => x !== g.slug)].slice(0,24);
    try { localStorage.setItem(recentKey, JSON.stringify(recent)); } catch { /* in-memory fallback */ }
  }
  const norm = text => String(text ?? '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f’']/g,'').replace(/[-_]/g,' ').trim();
  const guideFor = g => {
    if (g.num === 123) return {example:'BOLT',cue:'Type BOLT, ORBIT or WAVE to pick a crew. Gifts do not change votes.'};
    try { return typeof window.showGuide === 'function' ? (window.showGuide(g.num) || {}) : {}; }
    catch { return {}; }
  };
  function carousel(index) {
    if (!featured.length) return;
    slide = (index + featured.length) % featured.length;
    const f = featured[slide];
    $('banner').classList.toggle('other',slide !== 0);
    $('banner').style.setProperty('--art',`url("${new URL(image(f.id),document.baseURI).href}")`);
    $('title').textContent = f.name;
    $('title').classList.toggle('long', f.name.length > 14);
    $('summary').textContent = f.text;
    Array.from($('dots').children).forEach((button,i) => button.setAttribute('aria-pressed',i === slide));
  }
  $('dots').innerHTML = featured.map(f => `<button aria-label="Show ${esc(f.name)}"></button>`).join('');
  Array.from($('dots').children).forEach((button,i) => button.onclick = () => carousel(i));
  $('next').onclick = () => carousel(slide + 1);
  $('previous').onclick = () => carousel(slide - 1);
  $('play').onclick = () => { if (featured[slide]) demo(gameById(featured[slide].id)); };
  $('help').onclick = () => { if (featured[slide]) rules(featured[slide]); };
  $('filters').innerHTML = categories.map(([key,label,symbol]) =>
    `<button data-key="${key}" class="chip">${icon(symbol)}${label}</button>`).join('');
  for (const chip of $('filters').children) chip.onclick = () => {
    category = chip.dataset.key;
    render();
  };

  function card(g) {
    const name = esc(title(g)), isLive = live.has(g.num);
    return `<article class="card" data-id="${g.num}">
      <button class="cover" aria-label="Play ${name} demo">
        <img src="${image(g.num)}" loading="lazy" decoding="async" alt="">
        ${isLive ? `<span class="ready" title="Also has a dedicated studio">${icon('radio')} Special edition</span>` : ''}
        <span class="playsign">${icon('play')}</span>
      </button>
      <button class="circle save" aria-pressed="${saved.has(g.slug)}" aria-label="Favorite ${name}">${icon('heart')}</button>
      <h3>${name}</h3><p>${esc(tags[g.num] || genres[g.family] || 'Arcade')}<span>·</span>#${String(g.num).padStart(3,'0')}</p>
    </article>`;
  }
  function showCount() {
    const count = [...saved].filter(slug => gameSlugs.has(slug)).length;
    $('savedCount').hidden = !count;
    $('savedCount').textContent = count;
  }
  function render(append = false) {
    if (!append) limit = 16;
    showCount();
    const query = norm($('query').value);
    const family = categories.find(c => c[0] === category)?.[3];
    const terms = query.split(/\s+/).filter(Boolean);
    const list = games.filter(g => {
      if (favoritesOnly && !saved.has(g.slug)) return false;
      if (category === 'live' && !live.has(g.num)) return false;
      if (category === 'recent' && !recent.includes(g.slug)) return false;
      if (family && !family.includes(g.family)) return false;
      const searchable = norm(`${title(g)} ${g.title} ${g.family} ${genres[g.family] || ''} ${tags[g.num] || ''} ${g.slug} #${g.num} ${String(g.num).padStart(3,'0')}`);
      return terms.every(word => searchable.includes(word));
    });
    const sort = $('sort');
    const compare = {
      recommended:(a,b) => rank(a)-rank(b), title:(a,b) => title(a).localeCompare(title(b)),
      newest:(a,b) => b.num-a.num, number:(a,b) => a.num-b.num
    };
    list.sort(category === 'recent' && sort.value === 'recommended'
      ? (a,b) => recent.indexOf(a.slug) - recent.indexOf(b.slug)
      : Object.prototype.hasOwnProperty.call(compare, sort.value) ? compare[sort.value] : compare.recommended);
    $('sortName').textContent = sort.selectedOptions[0]?.text || 'Recommended';
    $('heading').textContent = favoritesOnly ? 'Favorites' :
      category === 'recent' ? 'Recently played' : 'Explore games';
    $('count').textContent = list.length;
    $('count').setAttribute('aria-label',list.length+' games');
    $('hero').hidden = favoritesOnly || !featured.length;
    $('favorites').setAttribute('aria-pressed',favoritesOnly);
    $('discover').setAttribute('aria-pressed',!favoritesOnly);
    for (const chip of $('filters').children) chip.setAttribute('aria-pressed',category === chip.dataset.key);
    const start = append ? $('grid').childElementCount : 0;
    if (!append) $('grid').replaceChildren();
    $('grid').insertAdjacentHTML('beforeend',list.slice(start,limit).map(card).join(''));
    $('more').hidden = list.length <= limit;
    $('empty').hidden = list.length !== 0;
    const noSaved = favoritesOnly && !games.some(g => saved.has(g.slug));
    const noRecent = category === 'recent' && !recent.length;
    $('empty').querySelector('h3').textContent = !games.length ? 'Game library unavailable' :
      noSaved ? 'No favorites yet' : noRecent ? 'No recent games yet' : 'No matching games';
    $('empty').querySelector('p').textContent = !games.length ? 'Reload this page or check that catalogue.js is deployed.' :
      noSaved ? 'Tap a heart to save a game on this device.' :
      noRecent ? 'Open a playable demo and it will appear here.' : 'Try another title, game number or category.';
  }
  function view(onlySaved) {
    favoritesOnly = onlySaved;
    $('query').value = '';
    category = 'all';
    $('filters').scrollLeft = 0;
    render();
    // The marketing hero now sits above the library. Keep the chosen view visible.
    ($('library') || $('grid')).scrollIntoView({block:'start',behavior:'auto'});
  }
  $('favorites').onclick = () => view(true);
  $('discover').onclick = () => view(false);
  $('reset').onclick = () => {
    if (favoritesOnly && games.some(g => saved.has(g.slug))) view(true);
    else view(false);
  };
  $('sort').onchange = $('query').oninput = () => render();
  $('more').onclick = () => {
    const next = $('grid').childElementCount;
    limit += 24;
    render(true);
    $('grid').children[next]?.querySelector('button').focus({preventScroll:true});
  };
  $('grid').onclick = event => {
    const button = event.target.closest('button') || event.target.closest('article')?.querySelector('.cover');
    if (!button) return;
    const article = button.closest('article');
    const g = article && gameById(Number(article.dataset.id));
    if (!g) return;
    if (button.classList.contains('cover')) return demo(g);
    if (!button.classList.contains('save')) return;
    // Refresh from shared storage before toggling so another Studio tab's
    // recent changes are not overwritten. Keep local state if storage fails.
    if (storageWritable) { saved = readSaved(); }
    if (saved.has(g.slug)) saved.delete(g.slug);
    else saved.add(g.slug);
    try { localStorage.setItem(storageKey, JSON.stringify({...readSettings(),favorites:[...saved]})); }
    catch { storageWritable = false; }
    track('lm_gallery_favorite_toggle',g,{favorite:saved.has(g.slug)});
    button.setAttribute('aria-pressed',saved.has(g.slug));
    showCount();
    if (favoritesOnly) render();
  };
  function syncSaved() {
    if (!storageWritable) return;
    const next = readSaved();
    if ([...next].join() === [...saved].join()) return;
    saved = next;
    render();
  }
  window.addEventListener('storage',e => {
    if (e.key === storageKey || e.key === null) syncSaved();
    if (e.key === recentKey || e.key === null) {
      recent = readRecent();
      if (category === 'recent') render();
    }
  });
  window.addEventListener('pageshow',e => {
    if (e.persisted) { syncSaved(); recent = readRecent(); if (category === 'recent') render(); }
  });
  const dialog = $('dialog');
  document.addEventListener('keydown',e => {
    if (e.key === '/' && !dialog.open && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') && !e.target?.isContentEditable) {
      e.preventDefault();
      $('query').focus();
    }
  });
  let generation = 0, activeCleanup = null, lastFocus = null;
  function stopPreview() {
    generation++;
    if (activeCleanup) { activeCleanup(); activeCleanup = null; }
  }
  function modal(content, playing = false) {
    stopPreview();
    if (!dialog.open) lastFocus = document.activeElement;
    dialog.classList.toggle('demo',playing);
    $('content').innerHTML = content;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector('.close').focus({preventScroll:true});
    return generation;
  }
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('close',() => {
    if (dialog.open) return; // A newer modal may already have opened.
    stopPreview();
    $('content').replaceChildren();
    const target = lastFocus;
    lastFocus = null;
    if (target?.isConnected && typeof target.focus === 'function') target.focus({preventScroll:true});
    if (category === 'recent') render();
  });
  dialog.addEventListener('click',e => { if (e.target === dialog) dialog.close(); });

  function rules(f) {
    modal(`<div class="details">
      <div class="eyebrow">${icon('gamepad-2')} How to play</div>
      <h2 id="dialogTitle">${f.name}</h2>
      <ol>${f.steps.map(s => `<li>${s}</li>`).join('')}</ol>
      <button id="try" class="button primary">${icon('play')} Play demo</button>
      <button id="connect" class="button">${icon('radio')} Set up for LIVE</button>
    </div>`);
    $('try').onclick = () => demo(gameById(f.id));
    $('connect').onclick = () => setup(f);
  }
  function setup(selected) {
    const editions = selected ? [selected] : featured;
    modal(`<div class="details">
      <div class="eyebrow">${icon('radio')} Setup guide</div>
      <h2 id="dialogTitle">Stream ${selected?.name || 'on TikTok LIVE'}</h2>
      <p>Practice with simulated comments, likes and gifts here. The separate local studio is designed to connect supported games to one public TikTok LIVE at a time.</p>
      <ol>
        <li>Install <a href="https://nodejs.org/">Node.js</a> 22.13 or newer. <a href="${repo}/archive/refs/heads/main.zip">Download the project</a> and extract the entire folder.</li>
        <li>On Windows, double-click <strong>Start LIVE Studio.cmd</strong> in the main folder. On other platforms, follow the <a href="${repo}/tree/main/local/studio">terminal steps</a>.</li>
        <li><a href="http://127.0.0.1:8768/" target="_blank" rel="noopener">Open the studio ↗</a>, choose a game and copy the OBS URL. Use one 1080 × 1920 browser source for every game.</li>
        <li>Start your public LIVE. Enter the channel’s @username or LIVE link and select <strong>Connect</strong>.</li>
      </ol>
      <details><summary>Dedicated game studios</summary>
        ${editions.map(f => `<p class="note"><strong>${f.name}</strong><br>local/${f.folder}/${f.launcher}<br><a href="http://127.0.0.1:${f.port}/" target="_blank" rel="noopener">Open dedicated studio ↗</a></p>`).join('')}
      </details>
      <a class="button primary" href="panel.html">${icon('sliders-horizontal')} Open Creator Studio</a>
      <p class="note">The web studio is for game controls and practice. Real audience events require a compatible connector running separately. Keep optional voice credentials on your own computer.</p>
    </div>`);
  }
  $('setup').onclick = $('stream').onclick = () => setup();
  function demo(g) {
    if (!g) return;
    const f = live.get(g.num), guide = guideFor(g), path = 'games/'+g.slug+'/';
    const shareUrl = new URL(location.href);
    shareUrl.search = '';
    shareUrl.hash = '';
    shareUrl.searchParams.set('play', String(g.num));
    const token = modal(`<iframe title="${esc(title(g))} practice preview" allow="autoplay"></iframe>
      <div class="details">
        <div class="eyebrow">${icon('monitor-play')} LiveMini Practice Mode</div>
        <h2 id="dialogTitle">${esc(title(g))}</h2>
        <p>${esc(f?.steps[0] || guide.cue || 'Try chat, likes or a simulated gift and see the game react.')}</p>
        <form>
          <label for="message">Test chat</label>
          <div class="row">
            <input type="text" id="message" maxlength="100" required autocomplete="off" value="${esc(f?.sample || guide.example || '')}" placeholder="Send a test comment">
            <button type="submit" class="button primary" aria-label="Send test comment" disabled>${icon('send')}</button>
          </div>
        </form>
        <div class="row">
          <button class="button event" data-event="like" disabled>${icon('thumbs-up')}100 likes</button>
          <button class="button event" data-event="gift" disabled>${icon('gift')}Test gift</button>
          <button class="button event" data-event="share" disabled>${icon('share-2')}Share event</button>
        </div>
        <div id="feedback" role="status">Loading game…</div>
        <div id="lmRetry" hidden><button id="lmRetryButton" class="button">Retry preview</button></div>
        <a class="button primary" id="lmStudio" href="panel.html#${esc(g.slug)}">${icon('sliders-horizontal')} Open Creator Studio</a>
        <div class="row links">
          ${g.num === 123 ? '<a href="collectibles/">Physical card shop ↗</a>' : ''}
          <a href="${path}">Game only ↗</a><a href="${path}?sim=1">Simulator ↗</a>
          ${f ? '<button class="outline" id="how">How to play</button>' : `<a href="${repo}/tree/main/${path}">Guide ↗</a>`}
          <button class="outline" id="lmCopyGame" type="button">Copy game link</button>
        </div>
        <input id="lmShareUrl" readonly hidden aria-label="Shareable game link">
        <p id="lmShareFeedback" class="note" role="status"></p>
      </div>`,true);
    track('lm_gallery_preview_open',g);
    if (f) $('how').onclick = () => rules(f);
    $('lmRetryButton').onclick = () => demo(g);
    $('lmStudio').onclick = () => track('lm_gallery_studio_click',g);
    const frame = dialog.querySelector('iframe'), input = $('message'), status = $('feedback');
    const form = dialog.querySelector('form'), retry = $('lmRetry');
    const isCurrent = () => generation === token && dialog.open && frame.isConnected;
    const controls = () => dialog.querySelectorAll('form button,.event');
    $('lmCopyGame').onclick = async () => {
      const result = $('lmShareFeedback'), field = $('lmShareUrl');
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(shareUrl.href);
        if (!isCurrent()) return;
        result.textContent = 'Game link copied.';
        field.hidden = true;
        track('lm_gallery_game_link_copied',g);
      } catch {
        if (!isCurrent()) return;
        field.hidden = false; field.value = shareUrl.href;
        field.focus(); field.select();
        result.textContent = 'Select and copy this game link.';
      }
    };
    const abort = new AbortController();
    let poll = null, loadTimeout = null, seqTimeout = null, started = false;
    activeCleanup = () => {
      clearTimeout(poll); clearTimeout(loadTimeout); clearTimeout(seqTimeout);
      abort.abort(); frame.onload = null;
    };
    const fail = () => {
      if (!isCurrent()) return;
      clearTimeout(poll); clearTimeout(loadTimeout); clearTimeout(seqTimeout);
      abort.abort();
      for (const button of controls()) button.disabled = true;
      retry.hidden = false;
      status.textContent = 'Preview unavailable. Retry or open the simulator directly.';
      track('lm_gallery_preview_unavailable',g);
    };
    loadTimeout = setTimeout(fail, 12000);
    // A missing or malformed optional sequence must not disable the preview.
    const seq = Promise.race([
      fetch(`tests/sequences/${g.slug}.json`,{signal:abort.signal})
        .then(r => r.ok ? r.json() : [])
        .then(items => Array.isArray(items) ? items.slice(0,80) : [])
        .catch(() => []),
      new Promise(resolve => { seqTimeout = setTimeout(() => resolve([]),3000); })
    ]);
    async function ready(api) {
      if (started || !isCurrent()) return;
      started = true; clearTimeout(loadTimeout); clearTimeout(poll);
      retry.hidden = true; remember(g);
      const items = await seq;
      clearTimeout(seqTimeout);
      if (!isCurrent()) return;
      const events = items.map(e => e?.event || e).filter(e => e && typeof e.type === 'string');
      const example = events.find(e => e.type === 'comment' && e.text);
      if (!input.value) input.value = String(example?.text || 'Hi!');
      const sample = f
        ? [{type:'comment',viewer:{name:'Ava'},text:({111:'FISH',119:'mint',121:'In this town, cats wear hats'})[g.num] || input.value}]
        : events.slice(0,3);
      if (typeof api.runSequence === 'function' && sample.length) {
        try { api.runSequence(sample,350); } catch { /* direct interactions still work */ }
      }
      for (const button of controls()) button.disabled = false;
      status.textContent = 'Practice ready · Simulated events only. No real gifts.';
      track('lm_gallery_preview_ready',g);
      let i = 0;
      const viewers = ['Maya','Luna','Kai','Eli','Ruby','Sam'];
      function send(type,extra,label) {
        if (!isCurrent()) return;
        const name = viewers[i++ % viewers.length];
        try {
          const accepted = api.inject({type,viewer:{name},...extra});
          status.textContent = accepted === false
            ? 'Test event held or suppressed by the game.'
            : name + ' · ' + label + ' (practice)';
          track('lm_gallery_practice_interaction',g,{interaction_type:type,simulation:true,accepted:typeof accepted === 'boolean' ? accepted : null});
        } catch { status.textContent = 'Test event failed. Try reloading the preview.'; }
      }
      form.onsubmit = e => {
        e.preventDefault();
        if (input.value.trim()) send('comment',{text:input.value.trim()},'Test comment sent');
        input.select();
      };
      for (const button of dialog.querySelectorAll('.event')) button.onclick = () => {
        const type = button.dataset.event;
        send(type,type === 'like' ? {count:100} : type === 'gift' ? {coins:199} : {},button.textContent+' sent');
      };
    }
    // Several games register asynchronously after iframe onload. Poll only
    // this active preview, and stop after the timeout or on dismissal.
    function probe() {
      if (!isCurrent() || started || !retry.hidden) return;
      let api;
      try { api = frame.contentWindow?.__tiklive; } catch { fail(); return; }
      if (api?.gameId && typeof api.inject === 'function') { ready(api); return; }
      poll = setTimeout(probe,150);
    }
    frame.onload = () => { clearTimeout(poll); probe(); };
    frame.src = path+'?clean=1';
  }
  carousel(0);
  render();
  const requestedGame = gameById(Number(new URLSearchParams(location.search).get('play')));
  if (requestedGame) demo(requestedGame);
})();
