const terrainPanel=(()=>{
  const byId=id=>document.getElementById(id)
  const map=byId('relief'), layer=byId('markers'), radius=byId('radius')
  const groups=['A','B'].map((id,index)=>{
    const load=elevationView.makePanel(id)
    const box=document.createElement('div')
    box.className='site'
    box.innerHTML=`<label>Site ${id}<select aria-label="Location ${id}"><option value="">Custom point</option></select></label>
      <div class="coords">
      <label>Latitude<input aria-label="Latitude ${id}" required min="-90" max="90" step="any" type="number"></label>
      <label>Longitude<input aria-label="Longitude ${id}" required min="-180" max="180" step="any" type="number"></label></div>
      <div class="ground"></div><div class="alt"></div>
      <div class="count" aria-live="polite"></div><ol></ol>`
    byId('sites').append(box)
    const select=box.querySelector('select'),[lat,lon]=box.querySelectorAll('input')
    rockies.places.forEach(([name])=>select.add(new Option(name,name)))
    const form=document.createElement('form')
    form.innerHTML=`<label for="pair${id}">Site ${id} · Latitude, longitude</label>
      <div><input id="pair${id}" type="text" placeholder="40.31319, -105.64824" autocomplete="off" spellcheck="false" aria-describedby="note${id}">
      <button type="submit">Apply ${id}</button></div>
      <div id="note${id}" role="status"></div>`
    byId('entries').append(form)
    const input=form.querySelector('input'),note=byId('note'+id)
    function sync(){
      input.value=lat.value+', '+lon.value
      input.removeAttribute('aria-invalid')
      const pair=parsePair(input.value)
      note.textContent=!pair?'Enter a valid pair.':localPoint(...pair)?
        'Applied · '+(select.value||'Custom point')+' · Colorado catalog':
        'Applied · Outside the Colorado summit catalog.'
    }
    input.oninput=()=>{
      input.removeAttribute('aria-invalid')
      note.textContent='Pending · Press Enter or Apply '+id
    }
    form.onsubmit=e=>{
      e.preventDefault()
      const pair=parsePair(input.value)
      if(!pair){
        input.setAttribute('aria-invalid','true')
        note.textContent='Not applied. Use latitude −90 to 90, then longitude −180 to 180.'
        input.focus()
        return
      }
      set(...pair)
      refresh()
    }
    function set(a,b,name=''){
      lat.value=a;lon.value=b;select.value=name;sync()
    }
    select.onchange=()=>{
      const place=rockies.places.find(p=>p[0]===select.value)
      if(place)set(place[1],place[2],place[0])
      else {lat.focus();sync()}
      refresh()
    }
    lat.oninput=lon.oninput=()=>{select.value='';sync();refresh()}
    return {load,box,lat,lon,select,set,id,index,alt:box.querySelector('.alt')}
  })
  let heights=[320,320]
  const feet=v=>Math.round(v).toLocaleString('en-US')+' ft'
  function update(values){
    heights=values.slice()
    groups.forEach(g=>{
      const text=g.feet!=null?'Platform ≈ '+feet(g.feet+heights[g.index])+' above sea level':''
      if(g.alt.textContent!==text)g.alt.textContent=text
    })
  }
  function mark(p,cls,text,title){
    const node=document.createElement('span')
    node.style.left=p.x*100+'%';node.style.top=p.y*100+'%'
    node.className=cls;node.textContent=text;node.title=title
    layer.append(node)
  }
  function latValid(g){return g.lat.validity.valid && g.lon.validity.valid}
  function refresh(){
    window.sectionView.change(groups.map(g=>rockies.places.findIndex(([,a,b])=>
      a===g.lat.valueAsNumber && b===g.lon.valueAsNumber)))
    layer.replaceChildren()
    const near=new Set()
    groups.forEach(g=>{
      const info=g.info=siteInfo(rockies,g.lat.valueAsNumber,g.lon.valueAsNumber,+radius.value)
      g.load(g.lat.valueAsNumber,g.lon.valueAsNumber,value=>{
        g.feet=value
        g.box.querySelector('.ground').textContent=value==null?'':'Ground ≈ '+feet(value)
        update(heights)
      })
      const list=g.box.querySelector('ol'),count=g.box.querySelector('.count')
      list.replaceChildren()
      if(!info){count.textContent=latValid(g)?'Outside the Colorado summit catalog.':'Check latitude (−90 to 90) and longitude (−180 to 180).';return}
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
  function place(site,index){
    const [name,lat,lon]=rockies.places[index]
    groups[site].set(lat,lon,name)
    refresh()
  }
  return {update,reset,place}
})()
