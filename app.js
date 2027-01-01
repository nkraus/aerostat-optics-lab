const el=id=>document.getElementById(id)
const screens=['feedA','feedB','monitor'].map(id=>el(id).getContext('2d'))
const presets=[...document.querySelectorAll('[data-h]')]
let s=start(), paused=false, events=[], previous='', priorLocks=''
const cards=tracks.map(({name},i)=>{
  const card=document.createElement('article')
  card.innerHTML=`<div class="row"><strong>${name}</strong><b></b></div>
    <label>Pan <progress max="100" value="0"></progress></label>
    <label>Tilt <progress max="100" value="0"></progress></label>
    <button>Disturb ${name.toLowerCase()}</button>`
  el('tracks').append(card)
  const button=card.querySelector('button')
  button.onclick=()=>{disturb(s,i);record(name+' disturbed');render()}
  return {button,bars:card.querySelectorAll('progress'),label:card.querySelector('b')}
})
function showTracks(r){
  cards.forEach(({button,bars,label},i)=>{
    const held=(s.fault==='mirror'&&i===2)||(s.fault==='scope'&&i===1)
    label.textContent=s.stopped?'Off':r.state==='Parked'?'Parked':held?'Fault':
      r.locks[i]?'Locked':paused||s.fault==='stall'?'Held':'Settling'
    label.style.color=r.locks[i]?'#83edd5':'#ffc26d'
    bars.forEach((bar,j)=>bar.value=s.stopped||r.state==='Parked'?0:
      100*(1-s.remaining[i][j]/tracks[i].duration[j]))
    button.disabled=s.stopped||paused||held||!s.target
  })
  el('streak').textContent=r.locks.filter(Boolean).length+'/4 LOCKED · '+(r.block?0:s.streak)+'/'+windowSize+' PAIRS'
}
let source=2, sceneKey=''
const sourceButtons=[...document.querySelectorAll('[data-feed]')]
const views=[...document.querySelectorAll('[data-view]')]
views.forEach(tab=>tab.onclick=()=>{
  if(tab.dataset.view!=='events'){
    el(tab.dataset.view==='terrain'?'tabTerrain':'consoleTerrain').append(el('actual'))
  }
  for(const other of views){
    el(other.dataset.view).hidden=tab!==other
    other.setAttribute('aria-pressed',String(tab===other))
  }
})
sourceButtons.forEach(button=>button.onclick=()=>{
  source=Number(button.dataset.feed)
  render()
})
el('drop').onclick=()=>{
  setFault(s.fault==='loss'?'none':'loss')
}
function monitor(r){
  const ctx=screens[2], info=stationInfo(s,r,source,paused)
  if(source!==2)ctx.drawImage(screens[source].canvas,0,0)
  else if(r.ready){
    ctx.drawImage(screens[0].canvas,0,0)
    ctx.globalAlpha=.5
    ctx.drawImage(screens[1].canvas,0,0)
    ctx.globalAlpha=1
  }else blank(ctx,r.state)
  for(const btn of sourceButtons)btn.setAttribute('aria-pressed',String(+btn.dataset.feed===source))
  for(const [key,value] of Object.entries(info)){
    if(el(key).textContent!==value)el(key).textContent=value
  }
  el('drop').disabled=s.stopped||paused
  el('drop').textContent=s.fault==='loss'?'Restore feed B':'Test feed loss'
  el('pair').style.color=r.ready?'#83edd5':'#ffc26d'
}
function chart(c,i){
  c.save()
  c.fillStyle='#dce5df'
  c.fillRect(0,0,400,230)
  c.filter='blur('+(+el('blur').value*(.65+.5*Math.sin(.27*s.tick+3*i)))+'px)'
  const [mirror,scope]=s.remaining.slice(2*i,2*i+2)
  c.translate(3*mirror[0]-2*scope[0],2*scope[1]-mirror[1])
  c.fillStyle='#102a37'
  for(let j=0;j<48;j++){
    c.beginPath()
    c.moveTo(118,115)
    c.arc(118,115,92,j*Math.PI/24,(j+.5)*Math.PI/24)
    c.fill()
  }
  for(let j=0;j<4;j++){
    let width=8/(1<<j)
    for(let x=240;x<370;x+=width*2)c.fillRect(x,28+j*46,width,34)
  }
  c.restore()
}
function blank(c,label){
  c.fillStyle='#0b1f28'
  c.fillRect(0,0,400,230)
  c.fillStyle='#bdd5da'
  c.font='18px monospace'
  c.textAlign='center'
  c.fillText(label,200,121)
}
function record(message){
  events.push([s.tick,message,...s.heights.map(h=>h.toFixed(1)),s.target,s.fault,...readout(s).locks.map(Number),s.streak])
  el('log').textContent=events.slice(-100).reverse().map(e=>'#'+e[0]+'   '+e[1]+'   ·   '+e[2]+' / '+e[3]+' ft').join('\n')
}
function render(){
  const r=readout(s), missing=s.fault==='loss'
  showTracks(r)
  terrainPanel.update(s.heights)
  window.sectionView.update(s,paused)
  window.rangeLab.update(s.heights)
  const label=paused?'Paused · '+r.state:r.state
  el('status').textContent=label
  el('status').style.color=r.ready?'#83edd5':'#ffc26d'
  const flags=r.locks.map(Number).join('')
  if(label!==previous) record(label)
  else if(flags!==priorLocks) record('Mount lock changed')
  previous=label
  priorLocks=flags
  el('ft').textContent=s.target+' ft'
  el('amt').textContent=el('blur').value+' / 8'
  const still=paused||matchMedia('(prefers-reduced-motion: reduce)').matches
  const key=JSON.stringify([s.heights,s.remaining,s.stopped,s.fault,still])
  if(key!==sceneKey){
    el('sky').innerHTML=drawStation(s,still)
    sceneKey=key
  }
  s.heights.forEach((h,i)=>{
    const direction=s.stopped||paused||s.fault==='stall'||h===s.target?'hold':h<s.target?'out':'in'
    el(i?'b':'a').textContent=(i?'B':'A')+' · '+h.toFixed(1)+' ft · 3 reels '+direction
    if(s.stopped||(i&&missing))blank(screens[i],'No frame')
    else chart(screens[i],i)
    el(i?'tb':'ta').textContent=s.stopped||(i&&missing)?'—':r.times[i]+' ms'
  })
  monitor(r)
  el('pause').textContent=paused?'Resume':'Pause'
  for(const c of [...presets,...['height','pause','stop','fault','blur'].map(el)])c.disabled=s.stopped
}
function setHeight(h){
  if(requestHeight(s,h)){el('height').value=h;record('Height requested');render()}
}
el('height').oninput=e=>setHeight(+e.target.value)
presets.forEach(b=>b.onclick=()=>setHeight(+b.dataset.h))
function setFault(value){
  el('fault').value=value
  scenario(s,value)
  record('Scenario changed')
  render()
}
el('fault').onchange=e=>setFault(e.target.value)
el('blur').oninput=render
el('pause').onclick=()=>{paused=!paused;render()}
el('stop').onclick=()=>{s.stopped=true;s.streak=0;paused=false;render()}
el('reset').onclick=()=>{
  terrainPanel.reset()
  window.rangeLab.reset()
  s=start();source=2;paused=false;previous='';events=[]
  el('height').value=320;el('fault').value='none';el('blur').value=3;render()
}
el('save').onclick=()=>{
  const csv=['tick,event,height_a_ft,height_b_ft,requested_ft,fault,mirror_a,scope_a,mirror_b,scope_b,pair_streak',...events.map(e=>e.join(','))].join('\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
  a.download='simulation-events.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
render()
setInterval(()=>{if(!paused&&!s.stopped){advance(s);render()}},100)
