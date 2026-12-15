(() => {
  const practice = new URLSearchParams(location.search).get('sim') === '1';
  let message = practice ? 'Practice mode' : 'Opening local connection…';
  function display(text) {
    message = text;
    document.querySelector('#connection').textContent = text;
    const note = document.querySelector('#room-status');
    if (note) note.textContent = text;
  }
  function showRoom(room) {
    display(room.status === 'Local' ? 'Disconnected' :
      [room.status, '@' + room.handle, room.error].filter(Boolean).join(' · '));
  }
  async function setRoom(handle) {
    if (practice) return display('Open the dashboard to connect a LIVE room.');
    try {
      const response = await fetch('/room', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({handle})});
      if (!response.ok) throw Error(await response.text() || 'Connection request failed');
      showRoom(await response.json());
    } catch (error) { display(error.message); }
  }
  document.addEventListener('submit', e => {
    if (e.target.id !== 'room-form') return;
    e.preventDefault();
    const input = document.querySelector('#room-handle');
    const handle = input.value.trim().replace(/^@/,'');
    if (!/^[\w.]{2,24}$/.test(handle)) return display('Enter a valid TikTok username.');
    setRoom(handle);
  });
  document.addEventListener('click', e => {
    if (e.target.id === 'room-stop') setRoom('');
  });
  window.addEventListener('load', () => display(message));
  if (practice) return display(message);
  const stream = new EventSource('/room/events');
  stream.addEventListener('room', e => showRoom(JSON.parse(e.data)));
  stream.addEventListener('interaction', e => TikLive.emit(JSON.parse(e.data)));
  stream.onerror = () => display('Reconnecting to the local game server…');
})();
