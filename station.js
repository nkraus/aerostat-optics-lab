// Front elevation of the fictional lab. Pixel positions are illustrative.
function drawStation(s,paused){
  const colors=['#73edd7','#ffc26d']
  function channel(x,i){
    const y=203-s.heights[i]*.27, c=colors[i], sign=i?-1:1
    const connected=!s.stopped&&!(i&&s.fault==='loss')
    const lights=connected?c:'#f49584'
    const mirror=s.remaining[2*i][1], scope=s.remaining[2*i+1][1]
    const end=i?592:308
    const wire=`M${x+sign*16} 389 C${x+sign*76} 468 ${end-sign*40} 454 ${end} 364`
    return `<g transform="translate(${x} 0)">
      ${[-117,-60,97].map(dx=>`<path d="M${dx*.18} ${y+32} L${dx} 404" stroke="${c}" stroke-width="1.6" opacity=".85"/>
        <path d="M${dx-11} 410v-9h22v9z" fill="#122432" stroke="${c}"/><circle cx="${dx}" cy="399" r="7" fill="#203744" stroke="${c}" stroke-width="3"/>`).join('')}
      <g transform="translate(0 ${y})">
        <g transform="scale(${sign},1)">
        <path d="M42 -7L90 -40H106L94 0 105 38H90L44 9" fill="${c}"/>
        <path d="M-89 0C-85 -47 25 -42 96 0C28 43 -83 45 -89 0" fill="url(#hull)"/>
        <path d="M-89 0 Q-45 15 96 0 Q-35 30 -89 0" fill="${c}"/>
        <path d="M-8 -32Q-26 0 -8 31M40 -22Q30 0 40 22" fill="none" stroke="#587581" opacity=".5"/>
        <path d="M55 0L105 -6V4Z" fill="${c}"/></g>
        <text x="0" y="2" fill="#10232f" text-anchor="middle">${i?'B':'A'}</text>
        <path d="M-24 28L0 49 24 28" fill="none" stroke="#a5b9c8" stroke-width="3"/>
        <rect x="-22" y="45" width="44" height="9" transform="rotate(${sign*(-33+mirror*3)} 0 49)" rx="2" fill="url(#metal)" stroke="white"/>
      </g>
      <path d="M0 ${y+54}V302" stroke="${c}" stroke-width="3" opacity=".9" stroke-dasharray="5 8"/>
      <path d="M-28 422L-6 368H6L28 422M0 374V424" stroke="#b2c5cb" stroke-width="7" fill="none"/>
      <path d="M-27 342V369H27V342" stroke="#0b1b26" stroke-width="9" fill="none"/>
      <g transform="rotate(${scope*1.6*sign} 0 345)">
        <rect x="-20" y="308" width="40" height="54" rx="5" fill="url(#metal)"/>
        <rect x="-23" y="302" width="46" height="11" rx="2" fill="#112a39" stroke="${c}" stroke-width="2"/>
        <path d="M-20 321H20" stroke="${c}" stroke-width="6"/>
        <circle cy="345" r="9" fill="#1a3543" stroke="#52707f" stroke-width="3"/>
      </g>
      <rect x="-17" y="375" width="34" height="20" rx="5" fill="#0b1b26" stroke="${lights}" stroke-width="2"/>
      <circle cy="385" r="4" fill="${lights}"/>
      <text y="457" text-anchor="middle" fill="${c}">${i?'B':'A'} · ${Math.round(s.heights[i])} ft</text>
    </g>
    <path d="${wire}" stroke="#051520" stroke-width="8" fill="none"/>
    <path d="${wire}" stroke="${lights}" stroke-width="3" fill="none" ${connected?'':'stroke-dasharray="6 7"'}/>
    ${connected&&!paused?`<circle r="5" fill="white"><animateMotion dur="2s" repeatCount="indefinite" path="${wire}"/></circle>`:''}`
  }
  return `<defs>
    <linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#142e4a"/><stop offset=".62" stop-color="#577a90"/><stop offset="1" stop-color="#ffc397"/></linearGradient>
    <linearGradient id="hull" x2="0" y2="1"><stop stop-color="#fff9e9"/><stop offset=".5" stop-color="#e5e8e7"/><stop offset="1" stop-color="#667f91"/></linearGradient>
    <linearGradient id="metal"><stop stop-color="#658092"/><stop offset=".32" stop-color="#f4fbff"/><stop offset=".74" stop-color="#c0d0d9"/><stop offset="1" stop-color="#647a89"/></linearGradient>
    </defs>
    <rect width="900" height="480" fill="url(#dusk)"/>
    <circle cx="510" cy="124" r="46" fill="#ffd5a4" opacity=".85"/>
    <path fill="#496478" d="M0 280L126 220 182 241 296 166 338 201 402 145 423 161 452 132 563 223 648 170 820 264 900 190V480H0Z"/>
    <path fill="#a5b5be" d="M253 195L296 166 320 186 293 178 280 194 281 183ZM360 182L402 145 423 161 452 132 517 185 456 154 468 172 438 156 422 175 398 157Z"/>
    <path fill="#274758" d="M0 226L92 253 147 247 286 314 392 252 591 289 802 215 900 247V480H0Z"/>
    <path fill="#152f40" d="M0 296L205 363 369 340 550 295 646 319 810 294 900 272V480H0Z"/>
    <path fill="#0d202c" d="M0 397L233 385 476 403 702 381 900 399V480H0Z"/>
    <ellipse cx="450" cy="440" rx="160" ry="10" fill="#07151f"/>
    ${channel(166,0)}${channel(734,1)}
    <path d="M433 394V424L384 432V438H516V432L467 424V394" fill="url(#metal)"/>
    <rect x="304" y="204" width="292" height="193" rx="12" fill="#071520" stroke="#b6c7ce" stroke-width="4"/>
    <circle cx="450" cy="384" r="4" fill="${s.stopped?'#ef806c':'#73edd7'}"/>
    <path d="M370 447H530L550 464H350Z" fill="#547080" stroke="#afc6d1" stroke-width="2"/>
    <path d="M372 452H528M365 458H535" stroke="#182c38" stroke-width="4" stroke-dasharray="9 3"/>
  `
}

function stationInfo(s,r,source,paused){
  const missing=s.fault==='loss'
  const hints={
    'Stopped':'Reset to restart the simulation.',
    'Parked':'Select a height to lift the virtual mirrors.',
    'Changing height':'Both platforms must reach the selected height before pairing.',
    'Checking frames':'The computer needs five consecutive valid pairs.',
    'Clock mismatch':'The timestamps differ by more than 5 ms. Choose Normal operation to restore timing.',
    'Missing frame':'B has stopped sending frames. Inspect telescope A or restore feed B.',
    'Winch hold':'Both platforms are holding. Choose Normal operation to release them.',
    'Aligning':s.fault==='mirror'||s.fault==='scope'?'A mount has lost alignment. Choose Normal operation to clear the fault.':'Waiting for all four mounts to settle.',
    'Paired':source===2?'The computer averages matching test frames from A and B.':'Viewing one synthetic feed. Select Combined to see the average.'
  }
  return {
    screenName:['Telescope A','Telescope B','Combined'][source],
    lock:(paused?'Paused. ':'')+hints[r.state],
    delta:Math.abs(s.heights[0]-s.heights[1]).toFixed(1)+' ft',
    skew:missing||s.stopped?'No pair':(r.times[1]-r.times[0])+' ms',
    locks:r.locks.filter(Boolean).length+' / 4',
    valid:(r.block?0:s.streak)+' / 5',
    pair:r.ready?'Combined view ready':'Combined view withheld'
  }
}
if(typeof module!=='undefined') module.exports={stationInfo,drawStation}
