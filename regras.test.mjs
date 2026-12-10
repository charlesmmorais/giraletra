import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
test('sala, turno, trava, prorrogação, timeout, vitória e revanche',async(t)=>{
  const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'18391'}});
  t.after(()=>server.kill());
  await once(server.stdout,'data');
  async function api(action,fields={}) {
    const r=await fetch('http://localhost:18391/api',{method:'POST',body:JSON.stringify({action,...fields})});
    return r.json();
  }
  const a=await api('create',{name:'Ana'}), code=a.code;
  const b=await api('join',{code,name:'Bia'}), tokens=[a.credential,b.credential];
  const act=(action,s,fields={})=>api(action,{code,token:tokens[s.turn??0],stamp:s.deadline,...fields});
  const start=s=>api('start',{code,token:tokens[0],stamp:s.phase+s.round});
  let s=await start(b);
  assert.equal(s.phase,'playing');
  assert.ok((await act('letter',s,{token:tokens[1],letter:'A'})).error);
  s=await act('letter',s,{letter:'A'});
  assert.ok((await act('letter',s,{letter:'A'})).error);
  for(const c of s.letters.slice(1)) s=await act('letter',s,{letter:c});
  assert.equal(s.level,2);assert.equal(s.used,'');
  assert.ok((await act('letter',s,{letter:'AA'})).error);
  s=await act('letter',s,{letter:'AB'});
  s=await act('pass',s);
  assert.equal(s.phase,'between');
  const winner=s.winners[0];assert.equal(s.players[winner].score,2);
  s=await start(s);
  if(s.turn===winner)s=await act('letter',s,{letter:'C'});
  await new Promise(resolve=>setTimeout(resolve,10300));
  s=await api('state',{code});
  assert.equal(s.phase,'finished');assert.equal(s.players[winner].score,3);
  s=await start(s);assert.equal(s.round,1);assert.deepEqual(s.players.map(p=>p.score),[0,0]);
});
