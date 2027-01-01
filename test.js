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
