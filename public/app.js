'use strict'
const $ = id => document.getElementById(id)
function emblem() {
  const hex = r => Array.from({length:6},(_,i)=>{
    const a=i*Math.PI/3
    return [r*Math.sin(a),-r*Math.cos(a)]
  }).join(' ')
  let svg=''
  const line=(r,w=1,dash='')=>svg+='<polygon points="'+hex(r)+'" fill="none" stroke="currentColor" stroke-width="'+w+'" stroke-dasharray="'+(dash||'none')+'"/>'
  line(157,1.6)
  line(152)
  for(let i=0;i<5;i++){
    const r=146*Math.pow(.746,i)
    svg+='<g transform="rotate('+i*8+')"><polygon points="'+hex(r)+'"/>'
    for(let j=0;j<6;j++){
      svg+='<g transform="rotate('+(30+j*60)+') scale('+r/100+')" fill="white">'
      for(let k=0;k<4;k++){
        const x=-47+k*24
        svg+='<path d="M'+x+' -81h22L'+(x+22)*.86+' -70H'+x*.86+'Z"/>'
      }
      for(let k=0;k<16;k++)svg+='<rect x="'+(-47+k*6)+'" y="-85" width="3" height="2.5"/><rect x="'+(-37.6+k*4.8)+'" y="-68.5" width="2.4" height="2"/>'
      svg+='</g>'
    }
    svg+='<polygon fill="white" points="'+hex(r*.754)+'"/></g>'
  }
  line(30,1.4)
  $('mark').innerHTML=svg+'<path d="M-8 -14L15 0 -8 14Z"/>'
}
emblem()
const size=96*54, limit=128*1024*1024
let pixels, timer, request, source, generation=0
const ctx=document.querySelector('canvas').getContext('2d')
const notice=s=>$('status').textContent=s
// Each frame starts its own chain, so its location is independent of the film.
function shuffle(bytes,inverse=false){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  let prev=0
  for(let i=0;i<bytes.length;i+=4){
    if(i%size===0)prev=0x42414245
    const x=view.getUint32(i)
    const y=inverse ? Math.imul(x-1013904223,4276115653)^prev :
      Math.imul(x^prev,1664525)+1013904223
    view.setUint32(i,y)
    prev=inverse?x:y
  }
  return bytes
}
function checksum(bytes){
  let n=2166136261
  for(const b of bytes)n=Math.imul(n^b,16777619)
  return (n>>>0).toString(16).padStart(8,'0')
}
function locationOf(raw){
  const bytes=shuffle(raw.slice())
  let s=''
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return 'V1.'+checksum(bytes)+'.'+btoa(s)
}
function readLocation(value){
  const [version,check,code,...rest]=value.trim().split('.')
  if(version!=='V1'||!code||rest.length||code.length%(size*4/3)||code.length>240*size*4/3)throw Error()
  const bytes=Uint8Array.from(atob(code),c=>c.charCodeAt(0))
  if(bytes.length%size||checksum(bytes)!==check||!bytes.length)throw Error()
  return shuffle(bytes,true)
}
function download(content,name){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([content],{type:'application/octet-stream'}))
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function pause(){
  clearInterval(timer)
  timer=null
  $('play').textContent='Play'
}
function show(id){
  pause()
  for(const s of document.querySelectorAll('section'))s.hidden=s.id!==id
  document.body.className=id
  for(const a of document.querySelectorAll('nav a'))a.classList.toggle('active',a.hash===location.hash)
  notice('')
}
function draw(i){
  $('seek').value=i
  $('count').textContent=(i+1)+' / '+pixels.length/size
  const img=ctx.createImageData(96,54)
  for(let j=0;j<size;j++){
    img.data.fill(pixels[i*size+j],4*j,4*j+3)
    img.data[4*j+3]=255
  }
  ctx.putImageData(img,0,0)
}
function openFilm(raw){
  pixels=raw
  show('film')
  const n=parseInt(checksum(shuffle(raw.slice())),16)
  $('place').textContent='Wall '+(1+Math.floor(n/160)%4)+' · Shelf '+(1+Math.floor(n/32)%5)+' · Book '+(1+n%32)
  $('seek').max=raw.length/size-1
  $('play').disabled=raw.length===size
  $('original').hidden=!source
  draw(0)
  if(raw.length>size)$('play').click()
}
$('play').onclick=()=>{
  if(timer)return pause()
  $('play').textContent='Pause'
  timer=setInterval(()=>draw((Number($('seek').value)+1)%(pixels.length/size)),125)
}
$('seek').oninput=e=>{pause();draw(+e.target.value)}
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(locationOf(pixels));notice('Location copied.')}
  catch{notice('Clipboard unavailable. Use Save location instead.')}
}
$('save').onclick=()=>download(locationOf(pixels),'film.babel')
$('frame').onclick=()=>{
  pause()
  const i=+$('seek').value
  download(locationOf(pixels.subarray(i*size,(i+1)*size)),'frame-'+(i+1)+'.babel')
}
$('lookup').onsubmit=e=>{
  e.preventDefault()
  try{openFilm(readLocation($('address').value))}
  catch{notice('This location is incomplete or invalid.')}
}
// Exact addresses preserve every byte, including container metadata and audio.
$('exact').onclick=$('original').onclick=async()=>{
  const file=source
  const bytes=new Uint8Array(await file.arrayBuffer())
  const ext=/\.(mp4|mov|webm|avi|mkv|m4v)$/i.exec(file.name)?.[1].toLowerCase()||'bin'
  const header='BEX1'+ext.padEnd(4,' ')+checksum(bytes)
  for(let i=0;i<bytes.length;i++)bytes[i]=(bytes[i]*13+37)&255
  download(new Blob([header,bytes]),'original.babel')
}
$('load').onchange=async e=>{
  const file=e.target.files[0], token=generation
  e.target.value=''
  if(!file)return
  try{
    if(file.size>limit+16)throw Error()
    const header=await file.slice(0,16).text()
    if(token!==generation)return
    if(header.startsWith('BEX1')){
      const ext=header.slice(4,8).trim()
      if(!/^(mp4|mov|webm|avi|mkv|m4v|bin)$/.test(ext))throw Error()
      const b=new Uint8Array(await file.slice(16).arrayBuffer())
      for(let i=0;i<b.length;i++)b[i]=((b[i]-37)*197)&255
      if(checksum(b)!==header.slice(8))throw Error()
      if(token===generation)download(b,'restored.'+ext)
    }else{
      if(file.size>1660000)throw Error()
      const raw=readLocation(await file.text())
      if(token===generation)openFilm(raw)
    }
  }catch{notice('Invalid or damaged address file.')}
}
$('upload').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  request?.abort()
  const token=++generation
  source=null
  $('exact').hidden=true
  $('filename').textContent=file.name
  if(file.size>limit||!file.size)return notice('Choose a nonempty video up to 128 MiB.')
  source=file
  $('exact').hidden=false
  request=new AbortController()
  notice('Locating frames…')
  try{
    const raw=await sampleFilm(file,request.signal,(i,n)=>{
      if(token===generation)notice('Locating frame '+i+' of '+n+'…')
    })
    if(token===generation)openFilm(raw)
  }catch{if(token===generation)notice('Your browser could not decode this video. Try an H.264 MP4 or WebM, or save the exact file address.')}
}
function route(){
  generation++
  request?.abort()
  source=pixels=null
  $('exact').hidden=true
  $('filename').textContent=$('address').value=''
  const id=location.hash.slice(1)
  if(id==='random')return openFilm(crypto.getRandomValues(new Uint8Array(size*8)))
  show(['search','browse','about'].includes(id)?id:'home')
}
window.onhashchange=route
for(const a of document.querySelectorAll('nav a'))a.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  if(location.hash!==a.hash)history.pushState(null,'',a.hash)
  route()
}
route()
