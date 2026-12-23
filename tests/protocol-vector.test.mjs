import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {acceptTransfer,inspectTransfer} from '../modules/transfer.mjs';

test('An independent issuer registers one reply, while wrong-target, wrong-ticket and repeated receipts fail',()=>{
  // Fixed synthetic vector. No real actor, connector, credential or installation ID.
  const a='12345678-9876', b='789abcde-5432', id='01a00000-0000-7000-8000-000000000001';
  const now=parseInt('01a000000000',16)+1000;
  const state={transfer:{installation:a+'-4000-8000-000000000000',offers:[{id,to:b}],history:[]}};
  const reply=['PGX1','R','PG-251',b,a,id].join('.');
  assert.equal(Buffer.byteLength(reply,'utf8'),78);
  const inputs=[reply.replace(a,'12345678-9877'),reply.slice(0,-1)+'2',reply,reply];
  const results=inputs.map(code=>{
    const checked=inspectTransfer(state,code,now);
    if(checked.error)return checked.error;
    const result=acceptTransfer(state,code,code,{},now);
    assert.ok(result.patch);Object.assign(state,result.patch);
    return 'received';
  });
  assert.deepEqual(results,['target','unknown','received','duplicate']);
  assert.equal(state.transfer.history.length,1);
  assert.equal(inspectTransfer(state,reply,now+86400000).error,'time');
});

test('UTF-8 receipt material matches the cross-platform vector',()=>{
  const bytes=Buffer.from(JSON.stringify(['demo-A','req-01',7,11,12,'msg-01',14,'answer-01',16]),'utf8');
  assert.equal(bytes.length,54);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'40841d030dd7d482620086190b5560d8418509c3da5d7faf8a2b2b9eb8e519dc');
});
