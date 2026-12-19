// Shared by the dashboard and the clean portrait output. Only the active
// renderer runs the game, so two tabs cannot advance two independent rounds.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const output=location.pathname==='/play';
  const stage=$('stage');
  const atManor=()=>scene?.slug==='046-midnight-manor';
  const atTown=()=>scene?.slug==='121-pebbleton';
  function townLine(msg){
    if(atTown()&&!studio.remote)stage.contentWindow?.postMessage({townHost:1,...msg},location.origin);
  }
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==stage.contentWindow||e.data?.town!==1||
       !atTown()||studio.remote||!room?.town?.on)return;
    send('townCue',e.data);
  });
  let narration,spoken,voiceGeneration=0;
  function silence(){
    voiceGeneration++;
    if(narration){narration.pause();narration.onended=narration.onerror=null;narration.removeAttribute('src');narration=null}
    if(spoken){window.speechSynthesis?.cancel();spoken=null}
  }
  function deliver(data){
    if(atManor()&&!studio.remote)stage.contentWindow?.postMessage({manorHost:1,...data},location.origin);
  }
  function hostLine(data){
    if(!atManor()||studio.remote)return;
    if(data.stop){silence();return}
    const w=stage.contentWindow, s=w.__tiklive?.state();
    if(!s||s.turn!==data.turn||s.phase!==data.phase||w.TikLive.host.isPaused()){
      if(data.audioId)send('manorDone',{audioId:data.audioId});
      return;
    }
    deliver({type:'line',turn:data.turn,text:data.text,perk:data.perk});
    if(!data.audioId)return;
    silence();
    const key=voiceGeneration;
    const finish=failed=>{if(key===voiceGeneration){silence();send('manorDone',{audioId:data.audioId,failed})}};
    if(w.TikLive.audio.isMuted())return finish(false);
    if(data.wave){
      narration=new Audio('data:audio/wav;base64,'+data.wave);
      narration.playbackRate=1.11;
      narration.onended=()=>finish(false);narration.onerror=()=>finish(true);
      narration.play().catch(()=>finish(true));
    }else if(window.speechSynthesis){
      spoken=new SpeechSynthesisUtterance(data.text);spoken.rate=1.12;
      spoken.onend=()=>finish(false);spoken.onerror=()=>finish(true);
      window.speechSynthesis.speak(spoken);
    }else finish(true);
  }
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==stage.contentWindow||e.data?.manor!==1||
       !atManor()||studio.remote||!room?.manor?.on)return;
    send('manorCue',e.data);
  });
  const games=window.TL_CATALOGUE;
  const game=slug=>games.find(g=>g.slug===slug);
  const title=slug=>game(slug)?.title.split(/ [·—] /)[0] || '';
  let socket,revision,initial,room,scene,busy=false,seq=0,refresh,receive;
  const send=(type,data)=>{
    if(socket?.readyState===1)socket.send(JSON.stringify({type,data,version:revision}));
  };
  const studio=window.gameStudio={
    send,remote:false,title,list,row,fit,tab,showLibrary,select,reset,playback,confirmAction,
    openOutput(open){
      if(room?.channel)confirmAction('Move this round to the output?','The game will restart. This panel stays in control.','Open output',open);
      else open();
    },
    init(first,incoming,select) {
      initial=first?.slug;
      receive=incoming;
      refresh=select;
      setup();
      connect();
    },
    sample(e) {
      if(!room?.ready || room.channel || socket?.readyState!==1) {
        $('simMsg').textContent='Use practice mode with an active game to test events.';
        return false;
      }
      send('sample',e);
      $('simMsg').textContent=(room.hold?'Queued':'Sent')+' · '+(e.viewer?.name||'Viewer')+' · '+(e.type==='comment'?e.text:e.type==='like'?e.count+' likes':e.type);
      return true;
    },
    activity(e){
      if(!e)return;
      $('activityDot').hidden=$('statusCol').classList.contains('on');
      const text=e.type==='comment'?e.text:e.type==='gift'?(e.giftName||'Gift')+' · '+e.coins+' coins':e.type==='like'?e.count+' likes':e.type;
      const box=$('onAirFeed'), li=document.createElement('li');
      const who=document.createElement('b');
      who.textContent=e.viewer;
      li.append(who,document.createTextNode('  '+text));
      box.prepend(li);
      while(box.children.length>6)box.lastElementChild.remove();
    }
  };
  function alertUser(text){
    $('feedback').hidden=!text;
    $('feedback').textContent=text;
  }
  function connect(){
    socket=new WebSocket('ws://'+location.host+(output?'/broadcast':'/control'));
    socket.onopen=()=>{
      alertUser('');
      if(!output)send('init',initial);
    };
    socket.onmessage=event=>{
      const packet=JSON.parse(event.data),{type,data}=packet;
      if(type==='busy'){busy=true;alertUser(data);if(!output)$('layout').inert=true;return}
      if(type==='error'){alertUser(data);return}
      if(type==='scene'){
        silence();
        if(!output && scene && scene.channelId!==data.channelId){
          $('btnClearLog').click();
          $('stateInfo').textContent='';
          $('line').value='';
        }
        revision=packet.version;
        studio.remote=data.remote;
        scene=data;
        const query=new URLSearchParams({panel:'1',clean:'1',studioRoom:data.room});
        if(output&&atManor())query.set('broadcast','1');
        scene.url=data.remote?'about:blank':'/games/'+data.slug+'/?'+query;
        if(output){stage.src=scene.url;return}
        $('monitor').hidden=!data.remote;
        $('stageScale').hidden=data.remote;
        $('monitorArt').src='/gallery/covers/'+game(data.slug).num+'.webp';
        $('monitorTitle').textContent=title(data.slug);
        $('onAirFeed').replaceChildren();
        $('manageCol').scrollTop=0;
        $('settingsMsg').textContent='';
        $('caseDemo').querySelector('span').textContent='Start mystery';
        $('caseDemo').dataset.active='false';
        $('simMsg').textContent='';
        $('caseTools').hidden=!atTown();
        $('newsTools').hidden=!atTown();
        $('vaultDemo').hidden=!atManor();
        $('pauseFlag').hidden=true;
        const guide=window.showGuide?.(game(data.slug).num);
        const cue=guide?.cue || 'Send a comment or try the game controls.';
        $('roundHelp').replaceChildren();
        for(const part of cue.split(/(\b[A-Z]{2,}\b)/g)){
          if(/^[A-Z]{2,}$/.test(part)){
            const tag=document.createElement('strong');tag.textContent=part;
            $('roundHelp').append(tag);
          }else $('roundHelp').append(part);
        }
        $('line').placeholder=atTown()?'Send a rule or vote':guide?.example || 'Comment';
        $('line').title=atTown()?'In this town, pizza falls like rain':guide?.example||'Comment';
        $('line').value='';
        $('sharkSettings').hidden=game(data.slug).num!==111;
        $('manorSettings').hidden=!atManor();
        $('townSettings').hidden=!atTown();
        $('simText').value=window.showGuide?.(game(data.slug).num)?.example || 'Hi!';
        alertUser('');
        refresh(scene);
        if($('familySel').value==='all'&&$('sortSel').value==='num'&&!$('q').value)$('gameList').scrollTop=0;
      }
      if(revision!==packet.version)return;
      if(type==='townLine')townLine(data);
      if(type==='state'){
        room=data;
        if(atTown()&&room.ready)townLine({type:'enabled',data:{on:room.town?.on&&room.town.ready,steady:room.town?.steady}});
        if(atManor()&&room.ready){
          if(!room.manor?.on)silence();
          deliver({type:'enabled',on:!!room.manor?.on});
        }
        if(!output)render();
        if(!studio.remote)showPoll();
      }
      if(type==='manorDemo'&&!room?.channel)deliver({type:'demo'});
      if(type==='narration')hostLine(data);
      if(type==='reply' && !output)receive(data);
      if(type==='cmd' && output)stage.contentWindow.postMessage(data,location.origin);
      if(type==='events' && !studio.remote) {
        const api=stage.contentWindow?.__tiklive;
        if(!api?.gameId || api.gameId!==scene.slug)return;
        for(const e of data) {
          if(e.type==='gift' && scene.slug.startsWith('111-'))e.raid=room.shark && e.coins>=room.threshold;
          api.inject(e);
        }
      }
    };
    socket.onclose=()=>{
      townLine({type:'enabled',data:{on:false}});
      silence();deliver({type:'enabled',on:false});
      if(busy)return;
      if(!output){$('roomStatus').textContent='Offline';$('roomStatus').dataset.state='Offline';$('routing').textContent='Offline'}
      alertUser('Studio disconnected. Retrying…');
      setTimeout(connect,1600);
    };
  }
  function showPoll(){
    const doc=stage.contentDocument;
    if(!doc?.getElementById('stage'))return;
    let card=doc.getElementById('studioVote');
    if(!room?.vote){card?.remove();return}
    const {options,counts,end}=room.vote;
    if(!card){
      card=doc.createElement('div');
      card.id='studioVote';
      card.style.cssText='position:absolute;z-index:998;top:275px;left:68px;right:90px;background:#0c1027f5;color:white;border:3px solid #51ffe7;box-shadow:0 14px 44px #02051799;border-radius:28px;padding:22px 32px;font:900 36px system-ui;pointer-events:none';
      doc.getElementById('stage').appendChild(card);
    }
    const label='PICK THE NEXT GAME   ·   '+Math.max(0,Math.ceil((end-Date.now())/1000))+'s';
    const caption=[label,...options.map((s,i)=>'!'+(i+1)+'    '+title(s)+'   ·   '+counts[i])];
    if(card.dataset.label===caption.join())return;
    card.dataset.label=caption.join();
    card.replaceChildren();
    caption.forEach((text,i)=>{
      const line=doc.createElement('div');
      line.style.cssText=`color:${i?'#fff':'#52f3dd'};font-size:${i?36:30}px;margin:7px 0`;
      line.textContent=text;
      card.appendChild(line);
    });
  }
  setInterval(()=>{if(!studio.remote && room?.vote)showPoll();if(!output && room?.vote)voteText()},400);
  if(output){
    window.addEventListener('message',event=>{
      if(event.origin!==location.origin || event.source!==stage.contentWindow || event.data?.tlPanel!==1)return;
      const d=event.data;
      if(d.event==='ready') {
        if(d.payload.gameId!==scene?.slug)return;
        if(scene.config){
          stage.contentWindow.TikLive.config.set(scene.config.values);
          stage.contentWindow.TikLive.featuresUI?.showSafe?.(scene.config.safe);
        }
        send('ready',d);
        showPoll();
      }else if(d.id || d.event==='gameEvent')send('reply',d);
    });
    connect();
    return;
  }

  // The dashboard and the output share one connection protocol. All controls
  // below live in the dashboard, including when OBS owns the iframe.
  const paths={
    pause:'M7 5v14M17 5v14', reset:'M4 5v14M19 5 8 12l11 7z',
    copy:'M9 9h11v12H9zM15 6V3H4v12h2',volume:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',
    muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
    restart:'M21 4v6h-6M3 20v-6h6M3.4 9a9 9 0 0 1 17.2 0M20.6 15a9 9 0 0 1-17.2 0',panel:'M3 4h18v16H3zM9 4v16',
    expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',timer:'M12 7v5l3 2M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0',
    users:'M9 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8M2 20v-2q0-3 4-3h6q4 0 4 3v2M16 4q6 4 0 8m2 3q4 0 4 5',
    at:'M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0m0-4v6c0 4 5 3 5-2a9 9 0 1 0-5 8',
    moon:'M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11ZM17 2v6m-3-3h6',
    chat:'M3 5q0-2 2-2h14q2 0 2 2v11q0 2-2 2H9l-6 3z',
    gear:'M9 3h6l.8 2.3 2.3 1.4 2.3-.2 2 4-1.7 1.5v1.4l1.2 1.8-2.4 4-2.3-.5-1.8.9L15 22H9l-.7-2.4-2-1-2.3.4-2.3-4 1.5-2v-2l-1.4-1.6L4 5.6l2.4.5L8 5z M15.4 12.3a3.4 3.4 0 1 0-6.8 0 3.4 3.4 0 0 0 6.8 0',
    camera:'M3 6h12v12H3zM15 10l6-4v12l-6-4',history:'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
    activity:'M2 12h5l3-9 4 18 3-9h5',heart:'M12 21S2 15 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 7-10 13-10 13Z'
  };
  function icon(name,size=18){
    const shape=paths[name]?`<path d="${paths[name]}"/>`:`<use href="/gallery/icons.svg#${name}"/>`;
    return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
  }
  function label(id,symbol,text='',hint=''){
    const el=$(id);
    el.innerHTML=icon(symbol)+(text?' <span>'+text+'</span>':'');
    if(hint){el.title=hint;el.setAttribute('aria-label',hint)}
  }
  const mobile=matchMedia('(max-width: 960px)');
  function tab(name){
    if(!mobile.matches&&name==='games')name='manage';
    document.querySelectorAll('#tabs [data-tab]').forEach(btn=>{
      const on=btn.dataset.tab===name;
      btn.classList.toggle('on',on);
      btn.setAttribute('aria-pressed',String(on));
      $(btn.dataset.tab+'Col').classList.toggle('on',on);
    });
    if(name==='status')$('activityDot').hidden=true;
  }
  function showLibrary(){
    if(mobile.matches)tab('games');
    else document.body.classList.remove('compact');
  }
  function list(items,current){
    if(!$('libraryTotal'))return;
    const family=$('familySel').value, base=['all','favorites','recent'].includes(family);
    const sort=$('sortSel').value;
    $('libraryTotal').textContent=items.length;
    $('emptyState').querySelector('p').textContent=family==='favorites'&&!$('q').value
      ?'Select the star beside a game to save it here.':'No games match these filters.';
    $('filters').classList.toggle('active',!base||sort!=='num');
    $('familyName').hidden=base;
    $('familyName').querySelector('span').textContent=family;
    $('sortSel').disabled=family==='recent';
    document.querySelectorAll('[data-list]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.list===family)));
    // Keep the running game visible at the top of the unfiltered shelf.
    if(current&&family==='all'&&sort==='num'&&!$('q').value){
      const idx=items.indexOf(current);
      if(idx>0)items.unshift(...items.splice(idx,1));
    }
  }
  function row(el,g){
    el.title=g.title;
    el.querySelector('.star').innerHTML=icon('star',16);
    el.querySelector('.gt span').textContent=g.family+'   ·   #'+String(g.num).padStart(3,'0');
    if(el.classList.contains('current'))el.querySelector('.gt b').insertAdjacentHTML('beforeend','<i class="equalizer" aria-label="Selected"></i>');
  }
  function fit(mode){
    label('btnStageFit','fit',mode==='fit'?'Fit':'100%',mode==='fit'?'Show at original size':'Fit preview to stage');
  }
  function playback(st){
    if(st.gameId!==scene?.slug)return;
    const paused=!!st.paused, muted=!!st.muted;
    if($('btnPause').dataset.paused!==String(paused)){
      label('btnPause',paused?'play':'pause',paused?'Resume':'Pause');
      $('btnPause').dataset.paused=String(paused);
      $('pauseFlag').hidden=!paused;
    }
    if($('btnMute').getAttribute('aria-pressed')!==String(muted)){
      label('btnMute',muted?'muted':'volume','',muted?'Unmute game audio':'Mute game audio');
      $('btnMute').setAttribute('aria-pressed',String(muted));
    }
    $('btnMute').disabled=st.muted==null;
    if(atTown()){
      const s=st.state||{},g=s.market,next=s.marketQueued,cool=s.marketCooldown;
      $('marketStatus').textContent=g?`${g.game==='CUPS'?'Star Shuffle':'Cake Club'} · ${g.players} playing · ${g.remaining}s`:
        next?`${next} queued`:cool?`Next game in ${cool}s`:'Start a chat game';
      for(const button of $('marketTools').querySelectorAll('button'))button.disabled=!room?.ready||!!(g||next||cool);
      $('marketPicks').hidden=!!room?.channel||!g;
      if(g&&!room?.channel)Array.from($('marketPicks').children).forEach((b,i)=>{
        b.textContent=(g.game==='CUPS'?['RED','BLUE','GREEN']:['BERRY','STIR','CHOCO'])[i];
        b.disabled=!['pick','mix'].includes(g.stage);
      });
    }
    if(atTown()&&!room?.channel){
      const c=st.state?.mystery,queued=st.state?.caseQueued;
      const btn=$('caseDemo');
      btn.dataset.active=String(!!(c||queued));
      btn.disabled=!room?.ready||!!(c||queued);
      btn.querySelector('span').textContent=c?(c.closed?'Case solved':c.voters+' votes · '+c.remaining+'s'):queued?'Case queued':'Start mystery';
      const paper=st.state?.gazette,waiting=st.state?.paperQueued,cool=st.state?.paperCooldown;
      const fact=$('factDemo');
      fact.disabled=!room?.ready||!!(paper||waiting||cool);
      fact.dataset.active=String(!!(paper||waiting||cool));
      fact.textContent=paper?(paper.result|| (paper.paused?'Post paused':`Post · ${paper.remaining}s`)):
        waiting?'Post queued':cool?`Post in ${cool}s`:'Town Post';
      for(const button of $('newsTools').querySelectorAll('[data-vote]')){
        button.disabled=!room?.ready||!paper||!!(paper.result||paper.paused);
        button.textContent=button.dataset.vote+(paper?' '+paper[button.dataset.vote.toLowerCase()]:'');
      }
    }
  }
  function confirmAction(heading,info,ok,action){
    const dialog=$('confirmAction'),version=revision;
    $('confirmTitle').textContent=heading;
    $('confirmInfo').textContent=info;
    $('confirmButton').textContent=ok;
    dialog.returnValue='';
    dialog.onclose=()=>{if(dialog.returnValue==='ok'&&revision===version)action()};
    dialog.showModal();
  }
  function select(g){
    if(!scene)return;
    const change=()=>send('select',g.slug);
    if(!room?.channel&&!room?.output)change();
    else confirmAction(g.slug===scene.slug?'Reload this game?':'Switch to '+title(g.slug)+'?',
      'This ends the current round and starts a new one in the broadcast. Game voices will turn off.',
      g.slug===scene.slug?'Reload':'Switch game',change);
  }
  function reset(action){
    confirmAction('Reset this game?','This clears the current round and can clear saved progress for this game.','Reset game',action);
  }
  function groups(parent,headings){
    let body;
    for(const node of Array.from(parent.children)){
      if(node.nodeName==='H3'||(node.nodeName==='H2'&&body)){
        const section=document.createElement('details'),heading=document.createElement('summary');
        heading.textContent=headings.shift()||node.textContent;
        heading.insertAdjacentHTML('beforeend',icon('chevron-down',16));
        body=document.createElement('div');
        node.replaceWith(section);
        section.append(heading,body);
      }else if(body)body.append(node);
    }
  }
  function setup(){
    document.body.classList.add('studio');
    // A fixed header keeps the channel and output controls in reach on every tab.
    const brand=document.querySelector('.brand');
    brand.innerHTML=`<i>${icon('gamepad-2',25)}</i>LIVE Games <span>Studio</span>`;
    brand.title='Open game gallery';
    brand.target='_blank';brand.rel='noopener';
    brand.insertAdjacentHTML('afterend',`
      <form id="channelBar">
        <span id="roomStatus">Starting…</span>
        <label>${icon('at',16)}<input id="channel" maxlength="160" required placeholder="TikTok name or LIVE link" aria-label="Public TikTok channel" autocomplete="off"></label>
        <button class="btn" id="connect">Connect</button>
        <button class="btn" type="button" id="disconnect" hidden>Disconnect</button>
      </form>`);
    $('topbar').insertAdjacentHTML('afterend',`<p id="feedback" role="status" hidden></p>
      <dialog id="confirmAction" aria-labelledby="confirmTitle" aria-describedby="confirmInfo"><form method="dialog">
        <h2 id="confirmTitle"></h2><p id="confirmInfo"></p>
        <div class="row"><button class="btn" value="cancel" autofocus>Cancel</button>
        <button class="btn btn-accent" id="confirmButton" value="ok"></button></div>
      </form></dialog>`);
    document.querySelector('.top-actions').append($('btnObsCopy'),$('btnObsOpen'),$('btnHelp'));
    label('btnObsOpen','external-link','Open output','Open broadcast output in a new window. This restarts the round.');
    label('btnObsCopy','copy','Copy OBS URL','Copy OBS browser source URL');
    label('btnHelp','circle-help','','Keyboard shortcuts (?)');
    $('btnObsOpen').setAttribute('aria-label','Open output');
    $('btnObsCopy').setAttribute('aria-label','Copy OBS URL');
    $('btnObsSimCopy').hidden=true;
    for(const id of ['linkSim','linkSafe','linkHost','f-sim'])$(id).closest('label').hidden=true;
    $('f-sim').disabled=true;
    $('gamesCol').insertAdjacentHTML('afterbegin',`<div class="libraryHeading">
      <h2>Game library <span id="libraryTotal"></span></h2>
      <button class="plain" id="collapse" title="Collapse library" aria-label="Collapse library">${icon('panel')}</button></div>`);
    const search=$('q').parentElement,filters=$('familySel').parentElement;
    search.insertAdjacentHTML('afterbegin',icon('search',17));
    $('q').placeholder='Search games';
    search.insertAdjacentHTML('beforeend','<kbd>/</kbd>');
    search.insertAdjacentHTML('afterend',`<div class="shelf">
      <button data-list="all">All</button><button data-list="favorites">Favorites</button><button data-list="recent">Recent</button>
      <button class="plain" id="filters" title="Filter and sort" aria-label="Filter and sort" aria-expanded="false">${icon('sliders-horizontal',16)}</button>
    </div><button id="familyName" hidden title="Clear genre"><span></span>${icon('x',14)}</button>`);
    filters.hidden=true;filters.id='filterTray';
    $('filters').onclick=()=>{
      filters.hidden=!filters.hidden;
      $('filters').setAttribute('aria-expanded',String(!filters.hidden));
    };
    for(const btn of document.querySelectorAll('[data-list]')){
      btn.onclick=()=>{
        $('familySel').value=btn.dataset.list;
        $('familySel').dispatchEvent(new Event('change'));
        $('gameList').scrollTop=0;
      };
    }
    $('familyName').onclick=()=>document.querySelector('[data-list=all]').click();
    $('q').addEventListener('input',()=>{$('gameList').scrollTop=0});
    $('count').setAttribute('aria-live','polite');
    $('collapse').onclick=()=>{document.body.classList.add('compact');$('openLibrary').focus()};
    $('stageBar').insertAdjacentHTML('afterbegin',`<button class="plain" id="openLibrary" title="Show library" aria-label="Show library">${icon('panel')}</button>`);
    $('openLibrary').onclick=()=>{showLibrary();$('q').focus()};
    $('stageBar').append($('nowPlaying'),$('btnFav'),$('btnShuffle'),$('btnPrev'),$('btnNext'));
    label('btnPrev','chevron-left');label('btnNext','chevron-right');label('btnFav','star');label('btnShuffle','shuffle');
    $('stageWrap').insertAdjacentHTML('beforeend',`
      <div id="pauseFlag" hidden>${icon('pause',14)} Events paused</div>
      <div id="monitor" hidden>
        <img id="monitorArt" alt=""><span>OUTPUT ACTIVE</span>
        <h2 id="monitorTitle"></h2>
        <p>The game is running in your broadcast window.</p>
        <ol id="onAirFeed"></ol>
        <p>Close the output to return play to this panel.</p>
      </div>`);
    $('stageActions').insertAdjacentHTML('beforeend',`
      <span id="routing" role="status">Loading…</span>
      <button class="btn" id="btnMute" disabled title="Game audio">${icon('volume')}</button>`);
    $('stageActions').append($('btnPause'),$('btnReload'),$('btnReset'),$('btnStageFit'),$('btnFull'));
    label('btnReload','restart','','Reload game');
    label('btnReset','reset','Reset','Reset game');
    label('btnPause','pause','Pause');
    label('btnFull','expand','','Fullscreen (F)');
    $('btnMute').onclick=async()=>{
      const btn=$('btnMute');btn.disabled=true;
      try{
        await window.__tlPanel.bridge('mute',{on:btn.getAttribute('aria-pressed')!=='true'});
        playback(await window.__tlPanel.bridge('status'));
      }catch{alertUser('Audio control unavailable. Try again when the game is ready.')}
      finally{btn.disabled=false}
    };
    const toast=$('copyMsg');let timer;
    new MutationObserver(()=>{
      clearTimeout(timer);
      if($('copyFallback').hidden&&toast.textContent)timer=setTimeout(()=>toast.textContent='',3000);
    }).observe(toast,{childList:true});
    const settings=document.createElement('section');
    settings.className='col tabpane';settings.id='settingsCol';settings.setAttribute('aria-label','Settings');
    $('layout').append(settings);
    settings.append(...$('manageCol').children);
    const speech=$('f-tts').closest('label');
    speech.childNodes[1].textContent='Browser voice';
    speech.title='Uses the browser voice for game tips and callouts.';
    settings.querySelector('h2').textContent='Apply settings to';
    groups(settings,['Gift values and names','Round and goals','Cooldowns in seconds','Moderation and display','Presets','More practice events']);
    settings.append($('settingsMsg'));
    settings.querySelector('details:last-of-type').classList.add('practice');
    const status=$('statusCol');
    const diagnostics=document.createElement('details');
    diagnostics.innerHTML='<summary>Game diagnostics'+icon('chevron-down',16)+'</summary>';
    const extra=document.createElement('div');
    while(status.firstElementChild!==$('stateInfo'))extra.append(status.firstElementChild);
    extra.append($('stateInfo'),$('statusStrip'),$('bridgeState'));
    diagnostics.append(extra);status.append(diagnostics);
    status.querySelector('h3').textContent='Event log';
    status.querySelector('h3').insertAdjacentHTML('beforebegin',`<h2>Session activity</h2>
      <dl id="breakdown">${['Joins','Follows','Shares','Gift coins'].map(name=>'<div><dt>'+name+'</dt><dd>0</dd></div>').join('')}</dl>`);
    $('tabs').insertAdjacentHTML('beforeend','<button class="tab" data-tab="settings">Settings</button>');
    const names={games:['layout-grid','Library'],manage:['sliders-horizontal','Controls'],status:['activity','Activity'],settings:['gear','Settings']};
    for(const btn of $('tabs').children){
      const [symbol,text]=names[btn.dataset.tab];
      btn.innerHTML=icon(symbol,16)+text;
      btn.setAttribute('aria-controls',btn.dataset.tab+'Col');
      if(btn.dataset.tab==='status')btn.insertAdjacentHTML('beforeend','<i id="activityDot" hidden></i>');
      if(btn.dataset.tab==='settings')btn.onclick=()=>tab('settings');
    }
    mobile.addEventListener('change',()=>{
      if(!mobile.matches&&$('gamesCol').classList.contains('on'))tab('manage');
      if(mobile.matches)document.body.classList.remove('compact');
    });
    tab('manage');
    $('manageCol').innerHTML=`<section id="director">
      <div class="studio-title"><h2>Session</h2>
        <button class="plain" type="button" id="hold" aria-pressed="false" title="Queue incoming events until you release them">${icon('pause',14)}<span>Hold events</span></button>
      </div>
      <div id="numbers">
        ${[['users','Players'],['heart','Likes'],['chat','Chat'],['gift','Gifts']].map(([i,name])=>`<div>${icon(i,17)}<b>0</b><span>${name}</span></div>`).join('')}
      </div>
      <div id="leader" hidden></div>
      <div class="tip">
        <h2>How to play</h2><p id="roundHelp"></p>
        <div id="sharkSettings" hidden><label><input type="checkbox" id="shark"> Shark King</label>
        <input type="number" id="threshold" min="1" max="1000000" aria-label="Shark King minimum coins"> coins</div>
      </div>
      <div id="voiceSlot"></div>
      <div id="townSettings" hidden>
        <button type="button" class="voiceToggle" id="cast" aria-pressed="false" aria-label="Enable both AI voices">
          <i>${icon('audio-lines',21)}</i><span><b>AI voices</b><small>Two hosts &amp; three chat voices</small></span><em></em>
        </button>
        <p id="castStatus" role="status"></p>
        <label class="voiceRate">Voice speed
          <input id="voiceRate" type="range" min="1" max="1.6" step=".05" value="1.30">
          <output id="rateLabel" for="voiceRate">1.30×</output>
        </label>
        <div id="voiceQueue" hidden></div>
        <label class="cameraOption">${icon('camera',18)}Fixed camera <input type="checkbox" id="steady"></label>
        <small>Try “Pip: hello”, “Mochi: who is mayor?” or “Bolt: beep boop”. Filtered rules and questions can go to OpenRouter. AssemblyAI reads short names and lines using API credits.</small>
        <p id="marketStatus">Start a chat game</p>
        <div id="marketTools"><button class="btn" data-market="CUPS">Star Shuffle</button><button class="btn" data-market="BAKE">Cake Club</button></div>
        <div id="marketPicks" hidden><button class="btn"></button><button class="btn"></button><button class="btn"></button></div>
      </div>
      <div id="manorSettings" hidden>
        <button type="button" class="voiceToggle" id="talk" aria-pressed="false" aria-label="Enable AI host">
          <i>${icon('audio-lines',21)}</i><span><b>AI host</b><small>Nell the night watch</small></span><em></em>
        </button>
        <p id="hostState" role="status"></p>
        <small>OpenRouter uses filtered chat. AssemblyAI reads lines and short names. Uses API credits.</small>
      </div>
      <form id="try" class="practice">
        <div class="studio-title"><h2>Test events</h2><button type="button" id="sample" class="plain">${icon('play',14)}Run demo</button></div>
        <div class="practiceLine">
          <input id="guest" placeholder="Viewer" aria-label="Practice viewer" maxlength="24">
          <input id="line" maxlength="180" placeholder="Comment" aria-label="Practice comment" required>
          <button type="submit" class="btn btn-accent" aria-label="Send comment" title="Send comment">${icon('send',17)}</button>
        </div>
        <div class="practiceButtons">
          <button type="button" id="likes" class="btn">${icon('heart',16)}100 likes</button>
          <button type="button" id="gift" class="btn">${icon('gift',16)}Gift</button>
          <button type="button" id="joinTest" class="btn">${icon('user-round',16)}Join</button>
        </div>
        <div id="caseTools" hidden>
          <button type="button" class="btn" id="caseDemo" title="Practice a mystery">${icon('moon',17)}<span>Start mystery</span></button>
          <div role="group" aria-label="Send a practice vote">
            ${[1,2,3].map(n=>`<button type="button" class="btn" data-guess="${n}" aria-label="Pick ${n}">${n}</button>`).join('')}
          </div>
        </div>
        <div id="newsTools" hidden role="group" aria-label="Practice a town newspaper vote">
          <button type="button" class="btn" id="factDemo" title="Start a newspaper vote with FACT">Town Post</button>
          <button type="button" class="btn" data-vote="Keep" disabled>Keep</button>
          <button type="button" class="btn" data-vote="Scrap" disabled>Scrap</button>
        </div>
        <button type="button" class="btn" id="vaultDemo" hidden title="Starts the bonus challenge and resets this practice night">${icon('sparkles',17)}Practice treasure vault</button>
      </form>
      <div id="voting">
        <h2>Vote on the next game</h2>
        <div class="ballot"><span>!1</span><select id="firstPick" aria-label="First game"></select></div>
        <div class="ballot"><span>!2</span><select id="secondPick" aria-label="Second game"></select></div>
        <button class="btn" id="startVote">Start 30s vote</button>
        <p id="voteText">The winner plays next. A tie keeps this game.</p>
      </div>
      <details id="guide"><summary>OBS setup ${icon('chevron-down',16)}</summary>
        <p>Copy the OBS URL and paste it into a 1080 × 1920 browser source with audio enabled. Start the output before connecting to TikTok. Opening or closing it starts a new round.</p>
      </details>
    </section>`;
    $('try').append($('simMsg'));
    $('btnResetGlobal').textContent='Restore global defaults';
    $('joinTest').onclick=()=>studio.sample({type:'join',viewer:viewer()});
    $('voiceSlot').append(speech);
    $('stageBar').insertAdjacentHTML('beforeend','<span id="mode"></span>');

    for (const id of ['firstPick','secondPick'])for(const g of games)$(id).add(new Option(g.slug.slice(0,3)+'  '+title(g.slug),g.slug));
    $('firstPick').value='111-aquarium';$('secondPick').value='121-pebbleton';
    $('vaultDemo').onclick=()=>send('manorDemo');
    $('talk').onclick=()=>send('manorToggle',!room?.manor?.on);
    $('cast').onclick=()=>send('townToggle',!room?.town?.on);
    $('voiceRate').oninput=()=>{
      const speed=$('voiceRate').valueAsNumber;
      $('rateLabel').textContent=speed.toFixed(2)+'×';
      send('townSpeed',speed);
    };
    $('caseDemo').onclick=()=>send('townDemo');
    $('steady').onchange=()=>send('townCamera',$('steady').checked);
    $('channelBar').onsubmit=e=>{e.preventDefault();send('connect',$('channel').value)};
    $('disconnect').onclick=()=>send('disconnect');
    $('hold').onclick=()=>send('hold',!room?.hold);
    $('shark').onchange=$('threshold').onchange=()=>send('shark',{enabled:$('shark').checked,threshold:Number($('threshold').value)});
    $('startVote').onclick=()=>{
      if(room?.vote)return send('cancelVote');
      if($('firstPick').value===$('secondPick').value){$('voteText').textContent='Pick two different games.';return}
      send('vote',[$('firstPick').value,$('secondPick').value]);
    };
    const viewer=()=>({name:$('guest').value.trim() || ['Kai','Mia','Luna','Sam','Amir'][seq++%5]});
    for(const button of $('marketTools').children)button.onclick=()=>send('townMarket',button.dataset.market);
    for(const button of $('marketPicks').children)button.onclick=()=>studio.sample({type:'comment',viewer:viewer(),text:button.textContent});
    for(const button of $('newsTools').querySelectorAll('button')){
      button.onclick=()=>studio.sample({type:'comment',viewer:viewer(),text:button.dataset.vote?.toUpperCase()||'FACT'});
    }
    for(const button of $('caseTools').querySelectorAll('[data-guess]')){
      button.onclick=()=>studio.sample({type:'comment',viewer:viewer(),text:button.dataset.guess});
    }
    $('try').onsubmit=e=>{e.preventDefault();studio.sample({type:'comment',text:$('line').value,viewer:viewer()});$('line').select()};
    $('likes').onclick=()=>studio.sample({type:'like',count:100,viewer:viewer()});
    $('gift').onclick=()=>studio.sample({type:'gift',coins:199,giftName:'Practice',viewer:viewer()});
    $('sample').onclick=async()=>{
      const token=revision;
      $('sample').disabled=true;
      try{
        const events=await fetch('/tests/sequences/'+scene.slug+'.json').then(r=>r.json());
        for(const item of events.slice(0,12)){
          if(token!==revision || room?.channel)break;
          studio.sample(item.event||item);
          await new Promise(resolve=>setTimeout(resolve,600));
        }
      }finally{$('sample').disabled=false}
    };
  }
  function voteText() {
    const poll=room.vote;
    if(!poll)return;
    $('voteText').textContent=`!1   ${poll.counts[0]}   ·   !2   ${poll.counts[1]}   ·   ${Math.max(0,Math.ceil((poll.end-Date.now())/1000))}s left`;
  }
  function render() {
    const live=!!room.channel;
    if(atTown()&&room.town){
      const c=room.town;
      $('cast').setAttribute('aria-label',c.on?'Stop AI voices':'Enable both AI voices');
      $('cast').setAttribute('aria-pressed',String(c.on));
      $('cast').disabled=!room.ready;$('steady').checked=c.steady;
      if(document.activeElement!==$('voiceRate')){
        const speed=c.speed??1.3;
        $('voiceRate').value=speed;
        $('rateLabel').textContent=speed.toFixed(2)+'×';
      }
      $('voiceQueue').hidden=!c.on;
      $('voiceQueue').textContent=`${c.waiting||0} waiting  ·  ${c.buffered||0} ready  ·  ${c.played} played`;
      $('caseTools').hidden=live;
      $('newsTools').hidden=live;
      $('factDemo').disabled=!room.ready||$('factDemo').dataset.active==='true';
      for(const button of $('caseTools').querySelectorAll('button'))button.disabled=!room.ready||button.dataset.active==='true';
      $('castStatus').textContent=!c.on?'':!c.ready?'Connecting voices…':
        c.blocked?'Audio blocked. Click “Enable live audio” in '+(room.output?'the broadcast window.':'the game preview.'):c.muted?'Muted in game':c.paused?'Paused':
        c.error||[c.router,c.role,c.voice,c.playing?'Speaking':'Ready'].filter(Boolean).join(' · ');
      $('voiceSlot').hidden=true;
    }else if(atManor()&&room.manor){
      const m=room.manor;
      $('talk').setAttribute('aria-label',m.on?'Stop AI host':'Enable AI host');
      $('talk').setAttribute('aria-pressed',String(m.on));
      $('talk').disabled=!room.ready;
      $('vaultDemo').disabled=!room.ready;
      $('vaultDemo').hidden=live;
      $('hostState').textContent=m.blocked?'Allow audio in the output browser, then restart the host.':
        m.on?'OpenRouter · '+m.router+' / Voice · '+m.voice+(m.playing?' · Speaking':''):'';
      $('voiceSlot').hidden=m.on;
    }else $('voiceSlot').hidden=false;
    document.body.classList.toggle('connected',live);
    $('connect').textContent=live?'Switch channel':'Connect';
    $('disconnect').hidden=!live;
    $('hold').querySelector('span').textContent=room.hold?'Release '+room.queued:'Hold events';
    $('hold').setAttribute('aria-pressed',String(room.hold));
    $('hold').classList.toggle('on',room.hold);
    $('roomStatus').textContent=live?'@'+room.channel+' · '+room.status:'Practice';
    $('roomStatus').dataset.state=room.status;
    $('mode').textContent=room.output?'Output active':'Preview';
    $('mode').classList.toggle('remote',room.output);
    $('routing').textContent=room.lost?room.lost+' skipped':room.queued?room.queued+' waiting':room.hold?'On hold':room.ready?'Game ready':'Loading…';
    $('routing').classList.toggle('warning',!!(room.lost||room.hold||!room.ready));
    if(room.error)alertUser(room.error);else if(room.status==='Live')alertUser('');
    [room.people,room.stats.likes,room.stats.comments,room.stats.gifts].forEach((v,i)=>{
      const el=$('numbers').children[i].querySelector('b');
      const n=v.toLocaleString('en',{notation:v>=10000?'compact':'standard'});
      if(el.textContent!==n){el.textContent=n;el.title=v.toLocaleString()}
    });
    $('leader').hidden=!room.leader;
    ['joins','follows','shares','coins'].forEach((k,i)=>{
      const el=$('breakdown').children[i].lastElementChild;
      const value=room.stats[k].toLocaleString();
      if(el.textContent!==value)el.textContent=value;
    });
    $('leader').textContent='★  '+room.leader+'   ·   '+room.points.toLocaleString()+' points';
    $('leader').title='10 likes = 1 point. Chat = 2 points every 2 seconds. Gifts, shares and follows = 3 points.';
    $('shark').checked=room.shark;
    if(document.activeElement!==$('threshold'))$('threshold').value=room.threshold;
    document.querySelectorAll('.sim').forEach(b=>b.disabled=live);
    $('firstPick').disabled=$('secondPick').disabled=!!room.vote;
    $('startVote').textContent=room.vote?'Cancel vote':'Start 30s vote';
    if(room.vote) {
      [$('firstPick').value,$('secondPick').value]=room.vote.options;
      voteText();
    }else $('voteText').textContent=room.notice||'The winner plays next. A tie keeps this game.';
    $('btnFull').disabled=room.output;
    $('btnStageFit').disabled=room.output;
    $('btnObsOpen').disabled=room.output;
  }
})();
