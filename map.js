const terrainPanel=(()=>{
  const byId=id=>document.getElementById(id)
  const map=byId('relief'), layer=byId('markers'), radius=byId('radius')
  const groups=['A','B'].map((id,index)=>{
    const box=document.createElement('div')
    box.className='site'
    box.innerHTML=`<label>Site ${id}<select aria-label="Location ${id}"><option value="">Custom point</option></select></label>
      <div class="coords">
      <label>Latitude<input aria-label="Latitude ${id}" required min="40.2" max="40.45" step="any" type="number"></label>
      <label>Longitude<input aria-label="Longitude ${id}" required min="-105.85" max="-105.45" step="any" type="number"></label></div>
      <div class="ground"></div><div class="alt"></div>
      <div class="count" aria-live="polite"></div><ol></ol>`
    byId('sites').append(box)
    const select=box.querySelector('select'),[lat,lon]=box.querySelectorAll('input')
    rockies.places.forEach(([name])=>select.add(new Option(name,name)))
    function set(a,b,name=''){
      lat.value=a;lon.value=b;select.value=name
    }
    select.onchange=()=>{
      const place=rockies.places.find(p=>p[0]===select.value)
      if(place)set(place[1],place[2],place[0])
      else lat.focus()
      refresh()
    }
    lat.oninput=lon.oninput=()=>{select.value='';refresh()}
    return {box,lat,lon,select,set,id,index,alt:box.querySelector('.alt')}
  })
  let heights=[320,320]
  const feet=v=>Math.round(v).toLocaleString('en-US')+' ft'
  function update(values){
    heights=values.slice()
    groups.forEach(g=>{
      const text=g.info?'Platform ≈ '+feet(g.info.ground+heights[g.index])+' above sea level':''
      if(g.alt.textContent!==text)g.alt.textContent=text
    })
  }
  function mark(p,cls,text,title){
    const node=document.createElement('span')
    node.style.left=p.x*100+'%';node.style.top=p.y*100+'%'
    node.className=cls;node.textContent=text;node.title=title
    layer.append(node)
  }
  function refresh(){
    layer.replaceChildren()
    const near=new Set()
    groups.forEach(g=>{
      const info=g.info=siteInfo(rockies,g.lat.valueAsNumber,g.lon.valueAsNumber,+radius.value)
      const list=g.box.querySelector('ol'),count=g.box.querySelector('.count')
      list.replaceChildren()
      g.box.querySelector('.ground').textContent=info?'Ground ≈ '+feet(info.ground):''
      if(!info){count.textContent='Enter coordinates inside the map bounds.';return}
      const peaks=info.peaks
      count.textContent=peaks.length+' nearby '+(peaks.length===1?'summit':'summits')+(peaks.length>3?' · nearest 3':'')
      for(const p of peaks)near.add(p.name)
      for(const p of peaks.slice(0,3)){
        const item=document.createElement('li')
        const label=document.createElement('span'),value=document.createElement('span')
        label.textContent=p.name;value.textContent=p.miles.toFixed(1)+' mi · '+feet(p.feet)
        item.append(label,value);list.append(item)
      }
    })
    for(const [name,a,b,h] of rockies.peaks){
      const active=near.has(name)
      mark(localPoint(a,b),active?'near':'other',active?'▲':'·',name+' · '+feet(h))
    }
    const [a,b]=groups.map(g=>g.info)
    if(a&&b&&Math.hypot(a.x-b.x,a.y-b.y)<.05)mark(a,'pin both','AB','Nearby sites')
    else for(const g of groups)if(g.info)mark(g.info,'pin pin'+g.id,g.id,'Site '+g.id)
    update(heights)
  }
  map.onclick=e=>{
    const rect=map.getBoundingClientRect()
    const x=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width))
    const y=Math.min(1,Math.max(0,(e.clientY-rect.top)/rect.height))
    groups[+byId('activeSite').value].set((40.45-.25*y).toFixed(5),(-105.85+.4*x).toFixed(5))
    refresh()
  }
  radius.onchange=refresh
  function reset(){
    radius.value='3';byId('activeSite').value='0'
    groups.forEach(g=>{
      const [name,a,b]=rockies.places.find(p=>p[0]===(g.index?'Chasm Lake':'Bear Lake'))
      g.set(a,b,name)
    })
    refresh()
  }
  reset()
  return {update,reset}
})()
