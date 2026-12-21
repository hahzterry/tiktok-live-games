import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const handlers={},nodes=new Map();let game,timer,now=0;
const ctx={window:{},document:{getElementById(id){if(!nodes.has(id))nodes.set(id,{textContent:'',dataset:{},classList:{add(){},remove(){}},offsetWidth:100});return nodes.get(id);}},
 TikLive:{on(type,fn){handlers[type]=fn;},registerGame(id,obj){assert.equal(id,'123-card-league');game=obj;},roundSeconds(){return 30;}},
 Date:{now:()=>now},setInterval(fn){timer=fn;}};
vm.runInNewContext(fs.readFileSync(new URL('../games/123-card-league/game.js',import.meta.url),'utf8'),ctx);
const emit=(name,text)=>handlers.comment({viewer:{name},text});
emit('Ava','BOLT');emit('Ava','ORBIT');emit('Mika','WAVE');emit('Jules','ORBIT');
assert.equal(game.getState().total,3);assert.equal(game.getState().votes.BOLT,1);assert.equal(game.getState().votes.WAVE,1);
assert.equal(handlers.gift,undefined);assert.equal(nodes.get('card-name').textContent,'Jules');
now=31000;timer();assert.equal(game.getState().round,2);assert.equal(game.getState().players,0);
emit('Ava','ORBIT');assert.equal(game.getState().total,4);assert.equal(game.getState().votes.ORBIT,1);
game.reset();assert.equal(game.getState().total,0);assert.equal(game.getState().round,1);
assert.equal(ctx.window.__tikliveDemoSequence.length,3);
console.log('PASS original game logic: duplicate prevention, free-only votes, round reset, demo sequence');
