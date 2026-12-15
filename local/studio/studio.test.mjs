import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {RoomConnection,normalize} from '../connector.mjs';
import {channel,Session,toGame} from './session.mjs';

test('channel picker takes a handle or a public TikTok LIVE link',()=>{
  for (const input of [' @Game.Host ','game.host','https://www.tiktok.com/@Game.Host/live?source=copy']) assert.equal(channel(input),'game.host');
  for(const input of ['https://example.org/@x/live','../','@','!@foo','foo bar','https://www.tiktok.com.evil.org/@test/live'])assert.equal(channel(input),'');
});
test('one active connector, late events from an old connection are discarded',async()=>{
  const sources=[],received=[];
  class Fake extends EventEmitter {
    constructor(){super();sources.push(this)}
    async connect(){}
    async disconnect(){}
  }
  const live=new RoomConnection(Fake,e=>received.push(e),()=>{});
  live.start('one');await Promise.resolve();
  live.start('two');await Promise.resolve();
  sources[0].emit('chat',{user:{uniqueId:'x'},comment:'old'});
  sources[1].emit('chat',{user:{uniqueId:'y'},comment:'new'});
  assert.equal(received.length,1);
  assert.equal(received[0].message,'new');
  live.stop();
  sources[1].emit('chat',{comment:'late'});
  assert.equal(received.length,1);
});
test('v3 avatars and completed streaks, duplicate message IDs',()=>{
  const s=new Session();
  const gift={user:{id:98,displayId:'Ava',avatarThumb:{urlList:['https://example.org/a.png']}},
    common:{msgId:'12345'},giftDetails:{giftType:1,diamondCount:8},repeatCount:5};
  assert.equal(normalize('gift',gift,'room'),undefined);
  const raw=normalize('gift',{...gift,repeatEnd:true},'room');
  s.accept(raw);s.accept(raw);
  assert.equal(s.totals.coins,40);
  assert.equal(s.totals.gifts,1);
  assert.equal(s.pending[0].viewer.photoUrl,'https://example.org/a.png');
  assert.equal(s.pending[0].viewer.id,'98');
});
test('poll changes votes, filters poll commands, ties stay put',()=>{
  const s=new Session();
  const vote=(name,message)=>s.accept({name,type:'comment',message});
  s.vote(['one','two']);vote('a','!1');vote('a','!1');vote('b','!2');
  assert.deepEqual(s.tally().counts,[1,1]);assert.equal(s.finishVote(),null);
  s.vote(['one','two']);vote('a','!1');vote('a','!2');vote('b','!2');
  assert.equal(s.finishVote(),'two');
  assert.equal(s.pending.length,0);
  vote('a','ordinary chat');assert.equal(s.pending[0].text,'ordinary chat');
});
test('held events coalesce consecutive likes and protect gifts when full',()=>{
  const s=new Session();
  s.accept({type:'gift',name:'Mia',coins:250});
  s.accept({type:'like',name:'Indigo',amount:10});
  s.accept({type:'like',name:'Indigo',amount:90});
  assert.equal(s.pending.length,2);
  assert.equal(s.pending[1].count,100);
  assert.equal(s.top.name,'Indigo');
  for(let i=0;i<1300;i++)s.accept({type:'join',name:'G'+i});
  assert.equal(s.pending.length,1200);
  assert.equal(s.pending[0].coins,250);
  assert.equal(s.dropped,102);
  assert.equal(toGame({type:'comment',name:'constructor'}).viewer.name,'@constructor');
  assert.equal(toGame({type:'join',photo:'file:///private'}).viewer.photoUrl,'');
});
