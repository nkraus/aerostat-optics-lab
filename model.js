// Synthetic animation only. Each track is a pair of remaining animation frames.
// No sensor data, angular units, motor commands or optical geometry are used.
const tracks = [
  {name:'Mirror A', duration:[10,14]},
  {name:'Telescope A', duration:[7,10]},
  {name:'Mirror B', duration:[16,12]},
  {name:'Telescope B', duration:[9,13]}
]
const windowSize=5
function start() {
  return {target:320, heights:[320,320], tick:0, fault:'none', stopped:false,
    remaining:tracks.map(()=>[0,0]), streak:windowSize}
}
function disturb(s,i) {
  if(s.stopped || !Number.isInteger(i) || !tracks[i]) return
  s.remaining[i]=tracks[i].duration.slice()
  s.streak=0
}
function scenario(s,fault) {
  if(s.stopped) return
  s.fault=fault
  s.streak=0
  if(fault==='mirror') disturb(s,2)
  if(fault==='scope') disturb(s,1)
}
function requestHeight(s,h) {
  if (!Number.isFinite(h) || h<0 || h>500 || s.stopped) return false
  if(s.target!==h){
    s.target=h
    tracks.forEach((_,i)=>disturb(s,i))
  }
  return true
}
function readout(s) {
  const times=[s.tick*100,s.tick*100+(s.fault==='clock'?30:1)]
  const moving=s.heights.some(h=>h!==s.target)
  const locks=s.remaining.map((axes,i)=>!s.stopped && s.target>0 &&
    s.heights[Math.floor(i/2)]===s.target && axes.every(v=>v===0) &&
    !(s.fault==='mirror'&&i===2) && !(s.fault==='scope'&&i===1))
  const aligned=locks.every(Boolean)
  const block=s.stopped?'Stopped':s.fault==='stall'?'Winch hold':
    s.fault==='loss'?'Missing frame':Math.abs(times[1]-times[0])>5?'Clock mismatch':
    moving?'Changing height':s.target===0?'Parked':!aligned?'Aligning':''
  const ready=!block && s.streak===windowSize
  return {state:block||(ready?'Paired':'Checking frames'),times,locks,aligned,ready,block}
}
function advance(s) {
  if (s.stopped) return
  s.tick++
  if (s.fault==='stall') {s.streak=0;return}
  s.heights=s.heights.map((h,i)=>h+Math.sign(s.target-h)*Math.min(Math.abs(h-s.target),i?4.8:5))
  s.remaining.forEach((axes,i)=>{
    if(s.heights[Math.floor(i/2)]!==s.target) return
    if((i===2&&s.fault==='mirror')||(i===1&&s.fault==='scope')) return
    s.remaining[i]=axes.map(v=>Math.max(0,v-1))
  })
  s.streak=readout(s).block?0:Math.min(windowSize,s.streak+1)
}
if (typeof module!=='undefined') module.exports={start,requestHeight,advance,readout,disturb,scenario}
