// Fixed teaching scenes in apparent elevation feet, independent of the site catalog.
const scenes=[
  [0,-150,-120,0,65,-120,-40,-115,135,-220,-175,-280,60,-280,-350,30,-230,-200,-85,-290,-490,-55,-340,-390,-290],
  [0,-100,-60,-55,-70,-60,0,-90,-180,-140,180,-50,-80,-210,-190,100,-150,-230,-110,-200,-220,-30,-340,-370,-310]
]
function examples(scene,feet,focal){
  const profile=scenes[scene],eye=6+feet
  let skyline=-Infinity,last=0
  const samples=[]
  for(let mile=1;mile<profile.length;mile++){
    const z=profile[mile]
    if(mile%3===0){
      const pixels=focal*10/(mile*5280*.006)
      const clear=(z+10-eye)/mile>skyline
      const state=!clear?'Hidden':pixels<20?'Small':'Visible'
      if(state==='Visible')last=mile
      samples.push({mile,pixels,state})
    }
    skyline=Math.max(skyline,(z-eye)/mile)
  }
  return {samples,last}
}
if(typeof module!=='undefined')module.exports={examples}
else {
  const panel=document.getElementById('profiles')
  const plots=['A','B'].map((name,i)=>{
    const card=document.createElement('div')
    card.className='plot'
    card.innerHTML=`<div class="row"><h3>Telescope ${name}</h3><strong></strong></div>
      <label>Optics<select aria-label="Optics ${name}">
      <option value="400">400 mm · short refractor</option>
      <option value="800">800 mm · Newtonian</option>
      <option value="1600">1,600 mm · Cassegrain</option></select></label>
      <label>Illustrative terrain<select aria-label="Illustrative terrain ${name}"><option value="0">Near ridge</option><option value="1">Rolling hills</option></select></label>
      <svg viewBox="0 0 440 222" role="img"></svg>
      <p></p><details><summary>Inspect all eight test points</summary><table><thead><tr><th>Distance</th><th>Panel width</th><th>Result</th></tr></thead><tbody></tbody></table></details>`
    panel.append(card)
    const [lens,scene]=card.querySelectorAll('select'),svg=card.querySelector('svg')
    const tint=i?'#ffc26d':'#73edd7',id='tip'+i
    let previous='',height=320
    function draw(h){
      height=h
      const key=[lens.value,scene.value,height].join('/')
      if(key===previous)return
      previous=key
      const f=Number(lens.value),j=Number(scene.value),g=scenes[j]
      const {samples,last}=examples(j,h,f),base=examples(j,0,f).last
      const x=m=>24+m*16.25,y=z=>107-z*.155
      function ray(range,above,dash){
        if(!range)return ''
        return `<path d="M24 ${y(above+6)}L${x(range)} ${y(g[range]+10)}" fill="none" stroke="${dash?'#e6f2ff':tint}" stroke-width="${dash?1.8:3}" ${dash?'stroke-dasharray="5 5"':'marker-end="url(#'+id+')"'} />`
      }
      const marks=samples.map(({mile:m,state})=>{
        const cx=x(m),cy=y(g[m]+10)
        return `<path d="M${cx} ${cy}V188" stroke="#a1bccb" opacity=".28"/>
        <text x="${cx}" y="211" text-anchor="middle">${m}</text>
        <g transform="translate(${cx} 188)">${state==='Hidden'?'<path d="M-4 -4L4 4M4 -4L-4 4" stroke="#c9d3db" stroke-width="2"/>':
        '<circle r="5" stroke="'+tint+'" stroke-width="2" fill="'+(state==='Small'?'none':tint)+'"/>'}</g>`
      }).join('')
      svg.innerHTML=`<defs><marker id="${id}" viewBox="0 0 10 10" markerWidth="5" markerHeight="5" refX="9" refY="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${tint}"/></marker></defs>
      <path d="M24 184${g.map((z,m)=>'L'+x(m)+' '+y(z)).join('')}V184Z" fill="#43616a"/>
      <path d="M24 ${y(6)}V${y(h+6)}" stroke="${tint}" stroke-width="3"/>
      <circle cx="24" cy="${y(h+6)}" r="5" fill="${tint}"/>
      <text x="13" y="18">${Math.round(h)} ft</text><text x="425" y="18" text-anchor="end">Baseline ${base} mi</text>
      ${ray(base,0,true)}${ray(last,h,false)}${marks}<text x="14" y="211">mi</text>`
      const result=last+' mi · +'+(last-base)+' mi'
      card.querySelector('strong').textContent=result
      svg.setAttribute('aria-label','Farthest qualifying test point '+last+' miles. Ground baseline '+base+' miles.')
      card.querySelector('p').textContent='20 px cutoff ≈ '+(f*10/(5280*.006*20)).toFixed(1)+' mi · '+samples.filter(p=>p.state==='Visible').length+' of 8 points qualify'
      card.querySelector('tbody').innerHTML=samples.map(p=>`<tr><td>${p.mile} mi</td><td>${p.pixels.toFixed(1)} px</td><td>${p.state}</td></tr>`).join('')
    }
    lens.onchange=scene.onchange=()=>draw(height)
    function reset(){lens.value=i?'1600':'800';scene.value=String(i);draw(320)}
    reset()
    return {draw,reset}
  })
  window.rangeLab={update:hs=>plots.forEach((p,i)=>p.draw(hs[i])),reset:()=>plots.forEach(p=>p.reset())}
}
