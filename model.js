// A discrete classroom animation. All units, tolerances and rates are illustrative.
function start() {
  return {target:320, heights:[320,320], tick:0, fault:'none', stopped:false, wait:0}
}
function requestHeight(s, h) {
  if (!Number.isFinite(h) || h<0 || h>500 || s.stopped) return false
  s.target=h
  s.wait=6
  return true
}
function advance(s) {
  if (s.stopped) return
  s.tick++
  if (s.fault==='stall') return
  s.heights=s.heights.map((h,i)=>h+Math.sign(s.target-h)*Math.min(Math.abs(h-s.target),i?4.8:5))
  if (s.heights.every(h=>h===s.target)) s.wait=Math.max(0,s.wait-1)
}
function readout(s) {
  const times=[s.tick*100,s.tick*100+(s.fault==='clock'?30:1)]
  const moving=s.heights.some(h=>h!==s.target)
  const aligned=!moving && !s.wait && s.fault!=='mirror'
  const state=s.stopped?'Stopped':s.fault==='stall'?'Winch hold':
    s.fault==='loss'?'Missing frame':Math.abs(times[1]-times[0])>5?'Clock mismatch':
    moving?'Changing height':!aligned?'Aligning':s.target===0?'Parked':'Paired'
  return {state,times,aligned,ready:state==='Paired'}
}
if (typeof module!=='undefined') module.exports={start,requestHeight,advance,readout}
