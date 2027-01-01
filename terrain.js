// The map and the lookup share a single local, north-up grid.
function localPoint(lat,lon) {
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||
     lat<40.2||lat>40.45||lon< -105.85||lon> -105.45) return null
  return {x:Math.min(1,(lon+105.85)/.4),y:Math.min(1,(40.45-lat)/.25)}
}
function siteInfo(data,lat,lon,radius){
  const point=localPoint(lat,lon)
  if(!point)return null
  const x=point.x*240,y=point.y*150
  const i=Math.min(239,Math.floor(x)),j=Math.min(149,Math.floor(y))
  const sample=row=>row[i]+(row[i+1]-row[i])*(x-i)
  const ground=(sample(data.grid[j])*(1-y+j)+sample(data.grid[j+1])*(y-j))/.3048
  // Map dimensions in miles near the center of this small Colorado region.
  const peaks=data.peaks.map(([name,a,b,feet])=>{
    const p=localPoint(a,b)
    const miles=Math.hypot((point.x-p.x)*21.12,(point.y-p.y)*17.25)
    return {...p,name,feet,miles}
  }).filter(p=>p.miles<=radius).sort((a,b)=>a.miles-b.miles)
  return {...point,ground,peaks}
}
if(typeof module!=='undefined') module.exports={localPoint,siteInfo}
