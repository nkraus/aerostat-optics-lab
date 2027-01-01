const test=require('node:test')
const assert=require('node:assert/strict')
const {start,requestHeight,advance,readout}=require('./model')
test('reject invalid heights without changing target',()=>{
  const s=start()
  for(const h of [-1,501,NaN,Infinity,null,'320'])assert.equal(requestHeight(s,h),false)
  assert.equal(s.target,320)
})
test('transition, settle and park',()=>{
  const s=start()
  for(const h of [500,0,53,320]){
    requestHeight(s,h)
    assert.ok(!readout(s).ready)
    for(let i=0;i<120;i++){
      advance(s)
      assert.ok(s.heights.every(v=>v>=0&&v<=500))
      if(readout(s).ready)assert.deepEqual(s.heights,[h,h])
    }
    assert.deepEqual(s.heights,[h,h])
    assert.equal(readout(s).ready,h>0)
  }
})
for(const fault of ['mirror','stall','clock','loss'])test('block output for '+fault,()=>{
  const s=start()
  assert.ok(readout(s).ready)
  s.fault=fault;advance(s)
  assert.ok(!readout(s).ready)
})
test('stop freezes a transition',()=>{
  const s=start();requestHeight(s,500);advance(s);s.stopped=true
  const before=JSON.stringify(s)
  advance(s);assert.ok(!requestHeight(s,0));assert.equal(JSON.stringify(s),before)
  assert.ok(!readout(s).ready)
})

const {disturb,scenario}=require('./model')
for (const i of [0,1,2,3]) test('independent virtual gimbal '+i+' and reacquisition',()=>{
  const s=start()
  disturb(s,i)
  assert.equal(readout(s).ready,false)
  assert.equal(readout(s).locks.filter(Boolean).length,3)
  assert.equal(readout(s).locks[i],false)
  while(!readout(s).aligned && s.tick<50) advance(s)
  assert.ok(readout(s).aligned)
  assert.equal(readout(s).ready,false)
  for(let k=0;k<5;k++) advance(s)
  assert.ok(readout(s).ready)
})
test('a persistent fault prevents recovery and clearing it requires fresh pairs',()=>{
  for(const f of ['clock','loss','mirror','scope','stall']){
    const s=start()
    scenario(s,f)
    for(let k=0;k<35;k++)advance(s)
    assert.ok(!readout(s).ready)
    scenario(s,'none')
    assert.ok(!readout(s).ready)
    for(let k=0;k<40;k++)advance(s)
    assert.ok(readout(s).ready)
  }
})
test('reversal discards earlier synchronization',()=>{
  const s=start()
  requestHeight(s,500)
  for(let k=0;k<20;k++)advance(s)
  requestHeight(s,100)
  for(let k=0;k<110;k++){
    const r=readout(s)
    if(r.ready)assert.deepEqual(s.heights,[100,100])
    advance(s)
  }
  assert.ok(readout(s).ready)
})
