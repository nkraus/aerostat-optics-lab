// Playback of precomputed examples only. Never accepts coordinate pairs or tiles.
function exampleSection(first,second){
  if(![first,second].every(v=>Number.isInteger(v)&&v>=0&&v<9)||first===second)return null
  const data=typeof module==='undefined'?crossings:require('./crossings')
  const reverse=first>second
  const [miles,bend,points,states]=data[[Math.min(first,second),Math.max(first,second)].join('-')]
  return {miles,bend,points:reverse?points.slice().reverse():points,clearAt:states[Number(reverse)]}
}
if(typeof module!=='undefined')module.exports=exampleSection
else {
  const get=id=>document.getElementById(id),svg=get('sectionChart')
  let scene,previous='',altitude=320
  function draw(){
    if(!scene || !svg.clientWidth)return
    const {miles,bend,points,clearAt}=scene
    const w=svg.clientWidth,left=54,right=w-14,bottom=236
    const step=w<550?3:5
    const min=Math.floor((Math.min(...points)-50)/100)*100
    const max=Math.ceil((Math.max(...points,points[0]+506)+50)/100)*100
    const interval=Math.ceil((max-min)/(step*50))*50
    const x=t=>left+(right-left)*t,y=v=>bottom-(bottom-16)*(v-min)/(step*interval)
    const label=(xx,yy,str,anchor='middle')=>`<text x="${xx}" y="${yy}" text-anchor="${anchor}">${str}</text>`
    const fmt=n=>n.toLocaleString('en-US')
    const A=points[0]+6,B=points.at(-1)+6
    const ray=h=>`M${left} ${y(A+h)} Q${x(.5)} ${y((A+h+B)/2-2*bend)} ${right} ${y(B)}`
    const profile=points.map((v,i)=>x(i/(points.length-1)).toFixed(2)+' '+y(v).toFixed(2)).join(' L')
    const ground='M'+profile+' V'+bottom+' H'+left+' Z'
    let grid=''
    for(let i=0;i<=step;i++){
      const v=min+i*interval
      grid+=`<path d="M${left} ${y(v)}H${right}" stroke="#314a58"/>`+label(left-7,y(v)+4,fmt(v),'end')
    }
    const clear=altitude>=clearAt
    const message=clear?'Clear in model':'Blocked by terrain'
    if(get('clearance').textContent!==message)get('clearance').textContent=message
    get('clearance').style.color=clear?'#73edd7':'#ffb091'
    get('sectionHeight').textContent=altitude+' ft'
    svg.setAttribute('viewBox','0 0 '+w+' 266')
    svg.setAttribute('aria-label',scene.name+' at '+altitude+' feet above the telescope. '+message)
    svg.innerHTML=`<defs><clipPath id="insideRidge"><path d="${ground}"/></clipPath></defs>
      ${grid}<path d="${ground}" fill="#304f5e"/><path d="M${profile}" stroke="#90b1bf" stroke-width="1.6" fill="none"/>
      <path d="${ray(0)}" stroke="#e5ebf4" stroke-width="1.8" stroke-dasharray="4 5" fill="none"/>
      <path d="M${left} ${y(A)}V${y(A+altitude)}" stroke="#73edd7" stroke-width="3"/>
      <path d="${ray(altitude)}" stroke="#73edd7" stroke-width="2.8" fill="none"/>
      <path d="${ray(altitude)}" clip-path="url(#insideRidge)" stroke="#ff9978" stroke-width="4" fill="none"/>
      <circle cx="${left}" cy="${y(A+altitude)}" r="5" fill="#73edd7"/>
      <circle cx="${right}" cy="${y(B)}" r="5" fill="#ffc26d"/>
      ${label(left,257,'A · 0 mi','start')}${w>330?label(x(.5),257,(miles/2).toFixed(2)+' mi'):''}${label(right,257,miles.toFixed(2)+' mi · B','end')}`
  }
  const controls=['fromSite','toSite'].map((id,i)=>{
    const select=get(id)
    select.add(new Option('Choose preset',''))
    rockies.places.forEach(([name],index)=>select.add(new Option(name,index)))
    select.onchange=()=>{if(select.value!=='')terrainPanel.place(i,+select.value)}
    return select
  })
  function change(indices){
    const key=indices.join(':')
    if(previous===key)return
    previous=key
    controls.forEach((sel,i)=>sel.value=indices[i]<0?'':indices[i])
    scene=exampleSection(...indices)
    get('sectionBody').hidden=!scene
    get('sectionNotice').hidden=!!scene
    if(!scene){
      svg.replaceChildren()
      get('sectionNotice').textContent=indices.includes(-1)?'Choose two Colorado presets for the combined profile. Custom points have separate local maps below.':'Choose two different presets to display a profile.'
      return
    }
    scene.name=indices.map(i=>rockies.places[i][0]).join(' → ')
    get('route').textContent=scene.name
    draw()
  }
  get('trial').onclick=()=>{terrainPanel.place(0,1);terrainPanel.place(1,8)}
  get('lift').oninput=e=>setHeight(+e.target.value)
  new ResizeObserver(draw).observe(svg)
  window.sectionView={change,update(s,paused){
    get('lift').disabled=s.stopped
    get('lift').value=s.target
    const h=Math.floor(s.heights[0])
    if(h!==altitude){altitude=h;draw()}
    const note=s.stopped?'Stopped. Reset in Console.':paused?'Paused. Resume in Console.':s.fault==='stall'?'Winch hold. Clear fault in Console.':h!==s.target?'Moving to '+s.target+' ft':''
    if(get('motion').textContent!==note)get('motion').textContent=note
  }}
}
