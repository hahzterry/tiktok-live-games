(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const icon = name => `<svg aria-hidden="true"><use href="gallery/icons.svg#${name}"/></svg>`;
  const esc = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  const repo = 'https://github.com/instafire/tiktok-live-games';
  const games = window.TL_CATALOGUE;
  const featured = [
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
  const live = new Map(featured.map(f => [f.id,f]));
  const names = {120:'Mya’s Driving School',122:'Starlight Café'};
  const title = g => live.get(g.num)?.name || names[g.num] || g.title;
  const gameById = num => games.find(g => g.num === num);
  const order = [121,119,101,45,46,1,122,5,120,50,118,18,30,70,11,77,111];
  const rank = g => order.includes(g.num) ? order.indexOf(g.num) : order.length + g.num;
  const categories = [
    ['all','All games','layout-grid'],
    ['live','Special editions','radio'],
    ['battle','Battles','swords',['battle']],
    ['sport','Sports','trophy',['sport']],
    ['adventure','Adventure','compass',['treasure','nature','sea','space','spooky','fantasy']],
    ['simulation','Simulation','building-2',['city','town','food']],
    ['party','Party','party-popper',['stage','art','romance','arcade','holiday']]
  ];
  const genres = {battle:'Battle',treasure:'Treasure',sport:'Sports',art:'Creative',nature:'Nature',
    city:'City',sea:'Ocean',stage:'Show',food:'Food',arcade:'Arcade',holiday:'Holiday',space:'Space',
    romance:'Romance',spooky:'Spooky',fantasy:'Fantasy',town:'Town'};
  const tags = {111:'Aquarium',121:'Town simulator',119:'Tycoon',101:'Racing',45:'Treasure hunt',122:'Virtual host',120:'Driving'};
  const image = id => `gallery/covers/${id}.webp`;
  const storageKey = 'tiklive:panel:v1';
  function readSettings() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch { return {}; }
  }
  function readSaved() {
    const list = readSettings().favorites;
    return new Set(Array.isArray(list) ? list : []);
  }
  let saved = readSaved(), favoritesOnly = false, category = 'all', slide = 0, limit = 16;
  const norm = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g,'').trim();
  function carousel(index) {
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
  $('play').onclick = () => demo(gameById(featured[slide].id));
  $('help').onclick = () => rules(featured[slide]);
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
        <img src="${image(g.num)}" loading="lazy" alt="">
        ${isLive ? `<span class="ready" title="Also has a dedicated studio">${icon('radio')} Special edition</span>` : ''}
        <span class="playsign">${icon('play')}</span>
      </button>
      <button class="circle save" aria-pressed="${saved.has(g.slug)}" aria-label="Favorite ${name}">${icon('heart')}</button>
      <h3>${name}</h3><p>${tags[g.num] || genres[g.family] || 'Arcade'}<span>·</span>#${g.slug.slice(0,3)}</p>
    </article>`;
  }
  function showCount() {
    $('savedCount').hidden = !saved.size;
    $('savedCount').textContent = saved.size;
  }
  function render(append = false) {
    if (!append) limit = 16;
    showCount();
    const query = norm($('query').value);
    const family = categories.find(c => c[0] === category)[3];
    const list = games.filter(g => {
      if (favoritesOnly && !saved.has(g.slug)) return false;
      if (category === 'live' && !live.has(g.num)) return false;
      if (family && !family.includes(g.family)) return false;
      const searchable = norm(`${title(g)} ${g.title} ${g.family} ${tags[g.num] || ''} ${g.slug} #${g.num}`);
      return query.split(/\s+/).every(word => searchable.includes(word));
    });
    const sort = $('sort');
    const compare = {
      recommended:(a,b) => rank(a)-rank(b), title:(a,b) => title(a).localeCompare(title(b)),
      newest:(a,b) => b.num-a.num, number:(a,b) => a.num-b.num
    };
    list.sort(compare[sort.value]);
    $('sortName').textContent = sort.selectedOptions[0].text;
    $('heading').textContent = favoritesOnly ? 'Favorites' : 'Browse games';
    $('count').textContent = list.length;
    $('count').setAttribute('aria-label',list.length+' games');
    $('hero').hidden = favoritesOnly;
    $('favorites').setAttribute('aria-pressed',favoritesOnly);
    $('discover').setAttribute('aria-pressed',!favoritesOnly);
    for (const chip of $('filters').children) chip.setAttribute('aria-pressed',category === chip.dataset.key);
    const start = append ? $('grid').childElementCount : 0;
    if (!append) $('grid').replaceChildren();
    $('grid').insertAdjacentHTML('beforeend',list.slice(start,limit).map(card).join(''));
    $('more').hidden = list.length <= limit;
    $('empty').hidden = list.length !== 0;
    const noSaved = favoritesOnly && !saved.size;
    $('empty').querySelector('h3').textContent = noSaved ? 'No favorites yet' : 'No matching games';
    $('empty').querySelector('p').textContent = noSaved ? 'Tap a heart to save a game on this device.' : 'Try another title, game number or category.';
  }
  function view(onlySaved) {
    favoritesOnly = onlySaved;
    $('query').value = '';
    category = 'all';
    $('filters').scrollLeft = 0;
    render();
    window.scrollTo(0,0);
  }
  $('favorites').onclick = () => view(true);
  $('discover').onclick = $('reset').onclick = () => view(false);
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
    const g = gameById(Number(button.closest('article').dataset.id));
    if (button.classList.contains('cover')) return demo(g);
    if (saved.has(g.slug)) saved.delete(g.slug);
    else saved.add(g.slug);
    try { localStorage.setItem(storageKey, JSON.stringify({...readSettings(),favorites:[...saved]})); }
    catch { /* Keep in-memory favorites when storage is blocked. */ }
    button.setAttribute('aria-pressed',saved.has(g.slug));
    showCount();
    if (favoritesOnly) render();
  };
  function syncSaved() {
    const next = readSaved();
    if ([...next].join() === [...saved].join()) return;
    saved = next;
    render();
  }
  window.addEventListener('storage',e => { if (e.key === storageKey || e.key === null) syncSaved(); });
  window.addEventListener('pageshow',e => { if (e.persisted) syncSaved(); });
  const dialog = $('dialog');
  document.addEventListener('keydown',e => {
    if (e.key === '/' && !dialog.open && !e.ctrlKey && !e.metaKey && e.target.tagName !== 'INPUT') {
      e.preventDefault();
      $('query').focus();
    }
  });
  function modal(content, playing = false) {
    dialog.classList.toggle('demo',playing);
    $('content').innerHTML = content;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector('.close').focus({preventScroll:true});
  }
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('close',() => $('content').replaceChildren());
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
      <p>Try any game with simulated events here. The local studio connects all 122 games to one public TikTok LIVE at a time.</p>
      <ol>
        <li>Install <a href="https://nodejs.org/">Node.js</a> 22.13 or newer. <a href="${repo}/archive/refs/heads/main.zip">Download the project</a> and extract the entire folder.</li>
        <li>On Windows, double-click <strong>Start LIVE Studio.cmd</strong> in the main folder. On other platforms, follow the <a href="${repo}/tree/main/local/studio">terminal steps</a>.</li>
        <li><a href="http://127.0.0.1:8768/" target="_blank" rel="noopener">Open the studio ↗</a>, choose a game and copy the OBS URL. Use one 1080 × 1920 browser source for every game.</li>
        <li>Start your public LIVE. Enter the channel’s @username or LIVE link and select <strong>Connect</strong>.</li>
      </ol>
      <details><summary>Dedicated game studios</summary>
        ${editions.map(f => `<p class="note"><strong>${f.name}</strong><br>local/${f.folder}/${f.launcher}<br><a href="http://127.0.0.1:${f.port}/" target="_blank" rel="noopener">Open dedicated studio ↗</a></p>`).join('')}
      </details>
      <p class="note">Keep any optional voice credentials on your computer. This gallery never asks for keys.</p>
    </div>`);
  }
  $('setup').onclick = $('stream').onclick = () => setup();
  function demo(g) {
    const f = live.get(g.num), path = 'games/'+g.slug+'/';
    modal(`<iframe title="${esc(title(g))} game"></iframe>
      <div class="details">
        <div class="eyebrow">${icon('monitor-play')} Browser demo</div>
        <h2 id="dialogTitle">${esc(title(g))}</h2>
        <p>${f?.steps[0] || window.showGuide?.(g.num)?.cue || 'Try a comment or send a simulated event. Watch the game react in the preview.'}</p>
        <form>
          <label for="message">Test chat</label>
          <div class="row">
            <input type="text" id="message" maxlength="100" required autocomplete="off" value="${esc(f?.sample || window.showGuide?.(g.num)?.example || '')}" placeholder="Send a comment">
            <button type="submit" class="button primary" aria-label="Send comment" disabled>${icon('send')}</button>
          </div>
        </form>
        <div class="row">
          <button class="button event" data-event="like" disabled>${icon('thumbs-up')}100 likes</button>
          <button class="button event" data-event="gift" disabled>${icon('gift')}Gift</button>
          <button class="button event" data-event="share" disabled>${icon('share-2')}Share</button>
        </div>
        <div id="feedback" role="status">Starting game…</div>
        <a class="button" href="panel.html#${g.slug}">${icon('sliders-horizontal')} Open in control panel</a>
        <div class="row links"><a href="${path}">Game only ↗</a><a href="${path}?sim=1">Simulator ↗</a>
          ${f ? '<button class="outline" id="how">How to play</button>' : `<a href="${repo}/tree/main/${path}">Guide ↗</a>`}
        </div>
      </div>`,true);
    if (f) $('how').onclick = () => rules(f);
    const frame = dialog.querySelector('iframe'), input = $('message'), status = $('feedback');
    const form = dialog.querySelector('form');
    const seq = fetch(`tests/sequences/${g.slug}.json`).then(r => r.json()).catch(() => []);
    frame.onload = async () => {
      const api = frame.contentWindow.__tiklive;
      if (!api?.gameId) {status.textContent = 'Preview unavailable. Try the simulator link.';return;}
      const events = (await seq).map(e => e.event || e);
      if (!frame.isConnected) return;
      const example = events.find(e => e.type === 'comment' && e.text);
      if (!input.value) input.value = example?.text || 'Hi!';
      const sample = f ? [{type:'comment',viewer:{name:'Ava'},text:({111:'FISH',119:'mint',121:'In this town, cats wear hats'})[g.num]}] : events.slice(0,3);
      api.runSequence(sample,350);
      for (const button of dialog.querySelectorAll('form button,.event')) button.disabled = false;
      status.textContent = 'Simulated events only · No real gifts';
      let i = 0;
      const viewers = ['Maya','Luna','Kai','Eli','Ruby','Sam'];
      function send(type,extra,label) {
        const name = viewers[i++ % viewers.length];
        api.inject({type,viewer:{name},...extra});
        status.textContent = name + ' · ' + label;
      }
      form.onsubmit = e => {
        e.preventDefault();
        if (input.value.trim()) send('comment',{text:input.value.trim()},'Comment sent');
        input.select();
      };
      for (const button of dialog.querySelectorAll('.event')) button.onclick = () => {
        const type = button.dataset.event;
        send(type,type === 'like' ? {count:100} : type === 'gift' ? {coins:199} : {},button.textContent+' sent');
      };
    };
    frame.src = path+'?clean=1';
  }
  carousel(0);
  render();
  const requestedGame = gameById(Number(new URLSearchParams(location.search).get('play')));
  if (requestedGame) demo(requestedGame);
})();
