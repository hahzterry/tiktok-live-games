// One room survives scene changes. Every channel switch starts a fresh session.
export function channel(input) {
  let name = String(input || '').trim();
  if (/^https:\/\//i.test(name)) {
    try {
      const url = new URL(name);
      if (!/^(www\.|m\.)?tiktok\.com$/i.test(url.hostname)) return '';
      name = url.pathname.match(/^\/@([\w.]+)(?:\/live)?\/?$/)?.[1] || '';
    } catch { return ''; }
  }
  name = name.replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_][a-z0-9_.]{1,23}$/.test(name) && !name.endsWith('.') ? name : '';
}

const types = new Set(['join','like','comment','share','follow','gift']);
export function toGame(raw) {
  if (!types.has(raw?.type)) return;
  const name = String(raw.name || 'Guest').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,40) || 'Guest';
  const id = String(raw.user || name).slice(0,64);
  // Older games use plain objects keyed by display name.
  const safeName = Object.hasOwn(Object.prototype,name) ? '@'+name : name;
  let photoUrl = '';
  try {
    const url = new URL(raw.photo);
    if (url.protocol === 'https:' && !url.username && !url.password) photoUrl = url.href;
  } catch { /* initials */ }
  const gift = raw.type === 'gift';
  return {
    type:raw.type,viewer:{id,name:safeName,photoUrl,platform:'tiktok'},
    text:raw.type==='comment' ? String(raw.message || '').slice(0,240) : '',
    coins:gift ? Math.max(1,Math.min(1e8,Math.trunc(raw.coins)||1)) : 0,
    count:raw.type==='like' ? Math.max(1,Math.min(1e6,Math.trunc(raw.amount)||1)) : 1,
    giftId:gift ? String(raw.giftId || '') : '', giftName:gift ? String(raw.giftName || 'Gift').slice(0,60) : ''
  };
}

export class Session {
  constructor() {
    this.seen = new Set();
    this.poll = null;
    this.scores = new Map();
    this.top = null;
    this.totals = {comments:0,likes:0,gifts:0,coins:0,joins:0,shares:0,follows:0};
    this.pending = [];
    this.dropped = 0;
  }
  accept(raw) {
    if (!raw || this.seen.has(raw.id)) return;
    if (raw.id) {
      this.seen.add(raw.id);
      if (this.seen.size > 8192) this.seen.delete(this.seen.values().next().value);
    }
    const e = toGame(raw);
    if (!e) return;
    this.totals[e.type+'s'] += e.count;
    this.totals.coins += e.coins;
    const id = e.viewer.id;
    let score = this.scores.get(id);
    if (!score) {
      if (this.scores.size >= 20000) this.scores.delete(this.scores.keys().next().value);
      score = {name:e.viewer.name,points:0,likes:0,lastChat:0};
      this.scores.set(id,score);
    }
    // Chat and likes can reach the top without buying anything.
    if (e.type === 'like') {
      const n = score.likes + e.count;
      score.points += Math.floor(n/10);
      score.likes = n%10;
    } else if (e.type === 'comment' && Date.now()-score.lastChat >= 2000) {
      score.lastChat = Date.now();score.points+=2;
    } else if (e.type === 'share' || e.type === 'gift' || e.type === 'follow') score.points+=3;
    if (score.points && (!this.top || this.top.points < score.points)) this.top = score;
    if (e.type==='comment' && /^![12]$/.test(e.text.trim())) {
      if (this.poll && Date.now()<this.poll.end) this.poll.votes.set(id,Number(e.text.trim()[1])-1);
      return;
    }
    this.enqueue(e);
  }
  enqueue(e) {
    const list = this.pending;
    const last = list.at(-1);
    if(e.type==='like' && last?.type==='like' && e.viewer.id===last.viewer.id) {
      last.count+=e.count;
      return;
    }
    if (list.length >= 1200) {
      const index = list.findIndex(ev => ev.type !== 'gift');
      this.dropped++;
      if (index<0 && e.type!=='gift') return;
      list.splice(Math.max(0,index),1);
    }
    list.push(e);
  }
  vote(options, duration = 30000) {
    this.poll = {options,end:Date.now()+duration,votes:new Map()};
  }
  tally() {
    if (!this.poll) return null;
    const counts=[0,0];
    for (const choice of this.poll.votes.values()) counts[choice]++;
    return {options:this.poll.options,counts,end:this.poll.end};
  }
  finishVote() {
    const result=this.tally();
    this.poll=null;
    if (!result || result.counts[0]===result.counts[1]) return null;
    return result.options[Number(result.counts[1]>result.counts[0])];
  }
}
