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

const rockies=require('./rockies')
const {localPoint,siteInfo}=require('./terrain')
test('map rejects invalid or out-of-area coordinates',()=>{
  for(const pair of [[NaN,-105.7],[40.3,NaN],[40.5,-105.5],[40.2,-105.4],[null,null]]){
    assert.equal(siteInfo(rockies,...pair,3),null)
  }
})
test('all four map corners interpolate the correct grid cells',()=>{
  for(const [lat,row] of [[40.45,0],[40.2,150]])for(const [lon,col] of [[-105.85,0],[-105.45,240]]){
    const site=siteInfo(rockies,lat,lon,3)
    assert.ok(Math.abs(site.ground-rockies.grid[row][col]/.3048)<.001)
  }
})
test('all local summits are mapped and lookup respects radius',()=>{
  assert.equal(rockies.peaks.length,88)
  for(const [,a,b] of rockies.peaks)assert.ok(localPoint(a,b))
  for(const [,a,b] of rockies.places){
    const lists=[1,3,5].map(r=>{
      const {peaks}=siteInfo(rockies,a,b,r)
      assert.ok(peaks.every((p,i)=>p.miles<=r && (!i||p.miles>=peaks[i-1].miles)))
      return peaks.length
    })
    assert.ok(lists[0]<=lists[1]&&lists[1]<=lists[2])
  }
})
test('Chasm Lake and Bear Lake show distinct nearby peaks',()=>{
  const names=site=>siteInfo(rockies,...rockies.places.find(p=>p[0]===site).slice(1),3).peaks.map(p=>p.name)
  assert.equal(names('Bear Lake')[0],'Glacier Knobs')
  assert.ok(names('Chasm Lake').includes('Longs Peak'))
})

const {stationInfo,drawStation}=require('./station')
test('computer source selector leaves readiness unchanged',()=>{
  const s=start()
  for(const [index,label] of ['Telescope A','Telescope B','Combined'].entries()){
    const info=stationInfo(s,readout(s),index,false)
    assert.equal(info.screenName,label)
    assert.equal(info.pair,'Combined view ready')
    assert.equal(info.valid,'5 / 5')
  }
})
test('missing B breaks one link and clears the combined view',()=>{
  const s=start()
  scenario(s,'loss')
  const info=stationInfo(s,readout(s),2,false)
  assert.equal(info.skew,'No pair')
  assert.equal(info.valid,'0 / 5')
  assert.equal(info.pair,'Combined view withheld')
  assert.equal(drawStation(s,false).match(/<animateMotion/g).length,1)
  assert.ok(!drawStation(s,true).includes('animateMotion'))
  scenario(s,'none')
  for(let i=0;i<5;i++) advance(s)
  assert.equal(stationInfo(s,readout(s),2,false).pair,'Combined view ready')
})

const {parsePair}=require('./terrain')
test('manual pairs support signed decimals and hemisphere notation',()=>{
  for(const input of ['40.32, -105.61','40.32 −105.61','40.32° N, 105.61° W','40.32n 105.61w']){
    assert.deepEqual(parsePair(input),[40.32,-105.61])
  }
  assert.deepEqual(parsePair('12.3 S, 85 E'),[-12.3,85])
  assert.deepEqual(parsePair('0,0'),[0,0])
})
test('valid coordinates do not require terrain coverage',()=>{
  assert.deepEqual(parsePair('-90, 180'),[-90,180])
  assert.equal(localPoint(...parsePair('-90, 180')),null)
})
test('malformed, contradictory and out-of-range entries are rejected',()=>{
  for(const input of ['','1,','91,1','1,181','1,2,3','40 W,105 N','-10 N,20 E','1e3,2','NaN,5','1,,2']){
    assert.equal(parsePair(input),null,input)
  }
})

const {examples}=require('./ranges')
test('raising the viewpoint can reveal another panel without changing image scale',()=>{
  const low=examples(1,320,1600),high=examples(1,500,1600)
  assert.equal(low.last,15)
  assert.equal(high.last,21)
  assert.equal(low.samples[6].pixels,high.samples[6].pixels)
})
test('focal length changes sampling but never reveals a hidden panel',()=>{
  const short=examples(0,320,400),long=examples(0,320,1600)
  assert.equal(short.last,6)
  assert.equal(short.samples[2].state,'Hidden')
  assert.equal(long.samples[2].state,'Hidden')
  assert.equal(short.samples[3].state,'Small')
  assert.equal(long.samples[3].state,'Visible')
})

const relief=require('./elevation')
test('Terrarium elevations include negative values and fractional meters',()=>{
  assert.equal(relief.decode(128,0,0),0)
  assert.equal(relief.decode(127,255,128),-.5)
  assert.equal(relief.decode(137,219,68),2523.265625)
})
test('terrain windows cover both sites and wrap across the date line',()=>{
  for(const [a,b] of [[40.31319,-105.64824],[0,180],[0,-180],[-80,155],[52.5,13.4]]){
    const {tiles}=relief.tileWindow(a,b)
    for(const {path} of tiles){
      const [z,x,y]=path.split('/').map(Number)
      assert.ok(x>=0 && x<2**z && y>=0 && y<2**z)
    }
    for(const x of [0,255])for(const y of [0,143]){
      assert.ok(tiles.some(t=>x>=t.dx&&x<t.dx+256&&y>=t.dy&&y<t.dy+256))
    }
  }
  for(const pair of [[90,0],[0,181],[NaN,12]])assert.equal(relief.tileWindow(...pair),null)
})
test('profile uses the center row and flags missing heights',()=>{
  const data=new Float32Array(256*144)
  data[72*256+128]=98
  const profile=relief.summary(data)
  assert.equal(profile.center,98)
  assert.equal(profile.high,98)
  assert.equal(profile.line[128],98)
  assert.equal(profile.line.length,256)
  data[0]=-32768
  assert.throws(()=>relief.summary(data))
})
test('isolated spikes do not flatten map contrast or modify the elevation samples',()=>{
  const grid=Float32Array.from({length:100},(_,i)=>i)
  grid[0]=-5000;grid[99]=6000
  const scale=relief.colorScale(grid)
  assert.equal(scale(0),0)
  assert.equal(scale(99),1)
  assert.ok(scale(75)-scale(25)>.45)
  assert.equal(grid[0],-5000)
})

const exampleSection=require('./section')
test('Colorado paths connect all distinct preset pairs in both directions',()=>{
  for(let a=0;a<9;a++)for(let b=0;b<9;b++){
    const route=exampleSection(a,b)
    if(a===b){assert.equal(route,null);continue}
    const reverse=exampleSection(b,a)
    assert.deepEqual(route.points,reverse.points.slice().reverse())
    assert.ok(route.points.every(Number.isFinite))
    assert.ok(route.miles>0 && route.bend>=0)
    assert.ok(route.clearAt>=0 && route.clearAt<=501)
  }
})
test('profile rejects custom sites and clears only on a suitable example',()=>{
  assert.equal(exampleSection(-1,2),null)
  assert.equal(exampleSection(1,9),null)
  assert.equal(exampleSection(1,2).clearAt,501)
  assert.ok(exampleSection(1,8).clearAt>0 && exampleSection(1,8).clearAt<320)
  assert.equal(exampleSection(8,1).clearAt,501)
})
