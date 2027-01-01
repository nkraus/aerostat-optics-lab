// Small, north-up windows of public Terrarium tiles. No connection to the optics model.
const elevationView=(()=>{
  const W=256,H=144,mid=H/2*W+W/2
  function tileWindow(lat,lon){
    if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85||Math.abs(lon)>180)return null
    const phi=lat*Math.PI/180
    const z=Math.round(11+Math.log2(Math.cos(phi))),count=2**z
    const left=Math.round(count*256*(lon+180)/360)-W/2
    const top=Math.round(count*128*(1-Math.asinh(Math.tan(phi))/Math.PI))-H/2
    const tiles=[]
    for(let y=Math.floor(top/256);y<=Math.floor((top+H-1)/256);y++){
      if(y<0||y>=count)return null
      for(let x=Math.floor(left/256);x<=Math.floor((left+W-1)/256);x++){
        tiles.push({path:z+'/'+((x+count)%count)+'/'+y,dx:x*256-left,dy:y*256-top})
      }
    }
    return {tiles,step:40075017*Math.cos(phi)/(count*256)}
  }
  function decode(r,g,b){return r*256+g+b/256-32768}
  function summary(grid){
    let low=Infinity,high=-Infinity
    for(const v of grid){
      if(!Number.isFinite(v)||v< -12000||v>10000)throw Error('Missing elevation')
      low=Math.min(low,v);high=Math.max(high,v)
    }
    return {low,high,center:grid[mid],line:grid.slice(mid-W/2,mid+W/2)}
  }
  const cache=new Map()
  function tile(path){
    if(cache.has(path))return cache.get(path)
    const job=new Promise((resolve,reject)=>{
      const image=new Image()
      image.crossOrigin='anonymous'
      image.referrerPolicy='no-referrer'
      const timer=setTimeout(()=>reject(Error('Tile timeout')),12000)
      image.onload=()=>{clearTimeout(timer);resolve(image)}
      image.onerror=()=>{clearTimeout(timer);reject(Error('Tile unavailable'))}
      image.src='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+path+'.png'
    })
    cache.set(path,job)
    job.catch(()=>{if(cache.get(path)===job)cache.delete(path)})
    if(cache.size>32)cache.delete(cache.keys().next().value)
    return job
  }
  async function remote(view){
    const layer=document.createElement('canvas')
    layer.width=W;layer.height=H
    const ctx=layer.getContext('2d')
    const images=await Promise.all(view.tiles.map(t=>tile(t.path)))
    images.forEach((image,i)=>ctx.drawImage(image,view.tiles[i].dx,view.tiles[i].dy))
    const data=ctx.getImageData(0,0,W,H).data
    const grid=new Float32Array(W*H)
    for(let i=0;i<grid.length;i++){
      if(!data[4*i+3])throw Error('No data')
      grid[i]=decode(data[4*i],data[4*i+1],data[4*i+2])
    }
    summary(grid)
    return {grid,step:view.step,source:'Mapzen'}
  }
  function local(lat,lon){
    const p=localPoint(lat,lon)
    if(!p)return null
    const width=Math.min(1,p.x*2,(1-p.x)*2,p.y*2.8,(1-p.y)*2.8)
    if(width<.06)return null
    const step=width*33986/W,grid=new Float32Array(W*H)
    for(let k=0;k<grid.length;k++){
      const x=Math.round((p.x+(k%W-W/2)*step/33986)*240)
      const y=Math.round((p.y+(Math.floor(k/W)-H/2)*step/27760)*150)
      grid[k]=rockies.grid[y][x]
    }
    return {grid,step,source:'Offline Colorado grid'}
  }
  function colorScale(grid){
    const sorted=grid.slice().sort()
    const trim=Math.floor(sorted.length*.01)
    const start=sorted[trim],end=sorted[sorted.length-1-trim]
    return value=>Math.max(0,Math.min(1,(value-start)/Math.max(1,end-start)))
  }
  function paint(box,{grid,step,source},color){
    const {low,high,center,line}=summary(grid)
    const ctx=box.querySelector('canvas').getContext('2d')
    const img=ctx.createImageData(W,H)
    const scale=colorScale(grid)
    const ramp=[[19,56,77],[43,103,111],[116,146,120],[199,173,133],[242,239,223]]
    for(let i=0;i<grid.length;i++){
      const x=i%W,y=Math.floor(i/W)
      const dx=(grid[x<W-1?i+1:i]-grid[x?i-1:i])/(2*step)
      const dy=(grid[y<H-1?i+W:i]-grid[y?i-W:i])/(2*step)
      const light=.53+.76*(.63+.7*dx+.72*dy)/Math.hypot(1,dx,dy)
      const pos=scale(grid[i])*4
      const n=Math.min(3,Math.floor(pos)),t=pos-n
      for(let c=0;c<3;c++)img.data[i*4+c]=(ramp[n][c]*(1-t)+ramp[n+1][c]*t)*Math.max(.32,light)
      img.data[i*4+3]=255
    }
    ctx.putImageData(img,0,0)
    const feet=m=>Math.round(m/.3048).toLocaleString('en-US')+' ft'
    const y=v=>96-76*(v-low)/Math.max(high-low,1)
    const d=Array.from(line,(v,i)=>(i?'L':'M')+i*2+' '+y(v).toFixed(1)).join('')
    const span=(W*step/1609.344).toFixed(1)
    box.querySelector('svg').innerHTML=`<path d="${d}L510 99H0Z" fill="${color}" opacity=".14"/>
      <path d="${d}" stroke="${color}" stroke-width="2.4" fill="none"/>
      <path d="M256 0V100" stroke="white" stroke-dasharray="4 4"/>
      <circle cx="256" cy="${y(center)}" r="5" fill="${color}" stroke="#10212b"/>
      <g fill="#dfedf0" font-family="system-ui" font-size="16"><text x="6" y="119">West</text>
      <text x="256" y="119" text-anchor="middle">${span} mi across</text>
      <text x="505" y="119" text-anchor="end">East</text></g>`
    box.querySelector('.range').textContent='Map low '+feet(low)+' · High '+feet(high)
    box.querySelector('.elevation').textContent='Ground ≈ '+feet(center)
    box.querySelector('.source').textContent=source+' · ≈ '+Math.round(step)+' m per pixel'
    box.querySelector('.result').hidden=false
    return center/.3048
  }
  function makePanel(id){
    const box=document.createElement('div')
    box.className='location'
    box.innerHTML=`<div class="row"><h3>Site ${id}</h3><b class="elevation"></b></div>
      <div class="position"></div><div class="source" role="status"></div>
      <button hidden>Retry site ${id}</button>
      <div class="result" hidden><div class="viewport"><canvas width="256" height="144" aria-label="Local terrain at site ${id}"></canvas><span>↑ N</span></div>
      <div class="range"></div><svg viewBox="0 0 512 128" role="img" aria-label="Elevation across the center of site ${id}"></svg></div>`
    document.getElementById('locations').append(box)
    const button=box.querySelector('button'),status=box.querySelector('.source')
    let key='',version=0,timer
    function select(lat,lon,done,force=false){
      const next=[lat,lon].join()
      if(next===key&&!force)return
      key=next
      const current=++version
      clearTimeout(timer)
      done(null)
      button.hidden=true
      box.querySelector('.result').hidden=true
      box.querySelector('.elevation').textContent=''
      const valid=Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180
      box.querySelector('.position').textContent=valid?lat.toFixed(5)+', '+lon.toFixed(5):''
      const view=tileWindow(lat,lon)
      if(!view){status.textContent=valid?'Outside tile coverage near the poles.':'Enter a valid coordinate pair.';return}
      status.textContent='Loading elevation…'
      button.onclick=()=>select(lat,lon,done,true)
      timer=setTimeout(async()=>{
        let data
        try{data=await remote(view)}
        catch{data=local(lat,lon)}
        if(current!==version)return
        button.hidden=data?.source==='Mapzen'
        if(!data){status.textContent='Elevation unavailable. Check the connection and retry.';return}
        done(paint(box,data,id==='A'?'#73edd7':'#ffc26d'))
      },450)
    }
    return select
  }
  return {makePanel,decode,tileWindow,summary,colorScale}
})()
if(typeof module!=='undefined')module.exports=elevationView
