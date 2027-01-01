const el=id=>document.getElementById(id)
const screens=Array.from(document.querySelectorAll('canvas'),c=>c.getContext('2d'))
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
function rig(x,h,i){
  const y=230-h*.35, color=i?'#ffc26d':'#73edd7'
  const lines=[-86,-28,86].map(dx=>`
    <path d="M${x} ${y+14}L${x+dx} 281" stroke="${color}" opacity=".75"/>
    <rect x="${x+dx-6}" y="277" width="12" height="9" fill="${color}"/>`).join('')
  return lines+`<g transform="translate(${x} ${y})">
    <path d="M30 0L52 -16V16Z" fill="${color}"/><ellipse rx="42" ry="16" fill="${color}"/>
    <text y="5" fill="#092432" text-anchor="middle">${i?'B':'A'}</text>
    <path d="M0 16V26" stroke="white"/>
    <path d="M-10 26H10" transform="rotate(${-36+s.remaining[2*i][1]*3} 0 26)" stroke="white" stroke-width="4"/>
    </g><path d="M${x} 271V${y+26}" stroke="white" stroke-dasharray="3 5"/>
    <path d="M${x-10} 282l10 -12 10 12" fill="none" stroke="white" stroke-width="3"/>
    <rect x="${x-6}" y="262" width="12" height="14" transform="rotate(${s.remaining[2*i+1][1]*3} ${x} 270)" fill="white"/>`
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
  el('log').textContent=events.slice(-5).reverse().map(e=>'#'+e[0]+'   '+e[1]+'   ·   '+e[2]+' / '+e[3]+' ft').join('\n')
}
function render(){
  const r=readout(s), missing=s.fault==='loss'
  showTracks(r)
  terrainPanel.update(s.heights)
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
  el('sky').innerHTML=[0,100,200,300,400,500].map(h=>
    `<path d="M50 ${230-h*.35}H586" stroke="#46707a" stroke-dasharray="3 6"/><text x="9" y="${235-h*.35}" fill="#c4d9dd">${h}</text>`).join('')+
    '<path fill="#102932" d="M0 274L62 248 115 272 285 262 380 276 550 253 600 263V310H0Z"/>'+
    rig(175,s.heights[0],0)+rig(445,s.heights[1],1)
  el('delta').textContent='GAP '+Math.abs(s.heights[0]-s.heights[1]).toFixed(1)+' FT'
  s.heights.forEach((h,i)=>{
    const direction=s.stopped||paused||s.fault==='stall'||h===s.target?'hold':h<s.target?'out':'in'
    el(i?'b':'a').textContent=(i?'B':'A')+' · '+h.toFixed(1)+' ft · 3 reels '+direction
    if(s.stopped||(i&&missing))blank(screens[i],'No frame')
    else chart(screens[i],i)
    el(i?'tb':'ta').textContent=s.stopped||(i&&missing)?'—':r.times[i]+' ms'
  })
  el('lock').textContent=s.stopped?'Simulation stopped. Reset to restart.':s.fault==='stall'?'Both platforms held after a simulated stall.':
    r.state==='Parked'?'Both platforms parked.':r.aligned?'Virtual mirrors and telescope gimbals aligned.':'Waiting for both virtual optical paths to settle.'
  el('skew').textContent=missing||s.stopped?'NO PAIR':'TIME OFFSET '+(r.times[1]-r.times[0])+' MS'
  const output=screens[2]
  if(r.ready){
    output.drawImage(screens[0].canvas,0,0)
    output.globalAlpha=.5
    output.drawImage(screens[1].canvas,0,0)
    output.globalAlpha=1
  }else blank(output,r.state)
  el('pair').textContent=r.ready?'50 / 50 blend':'Output withheld'
  el('pause').textContent=paused?'Resume':'Pause'
  for(const c of [...presets,...['height','pause','stop','fault','blur'].map(el)])c.disabled=s.stopped
}
function setHeight(h){
  if(requestHeight(s,h)){el('height').value=h;record('Height requested');render()}
}
el('height').oninput=e=>setHeight(+e.target.value)
presets.forEach(b=>b.onclick=()=>setHeight(+b.dataset.h))
el('fault').onchange=e=>{scenario(s,e.target.value);record('Scenario changed');render()}
el('blur').oninput=render
el('pause').onclick=()=>{paused=!paused;render()}
el('stop').onclick=()=>{s.stopped=true;s.streak=0;paused=false;render()}
el('reset').onclick=()=>{
  terrainPanel.reset()
  s=start();paused=false;previous='';events=[]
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
