import {createRoot} from 'react-dom/client'
import {memo,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from 'react'
import {Toaster} from 'sonner'
import {Slider} from '@base-ui/react/slider'
import {Toggle} from '@base-ui/react/toggle'
import {ToggleGroup} from '@base-ui/react/toggle-group'
import {Tabs} from '@base-ui/react/tabs'
import {Bookmark,ChevronLeft,Search,X} from 'lucide-react'
import {show,follow,themes,layouts} from '../web/slide.js'
import {WHY} from '../web/desk.js'
import {clean} from '../web/engine.js'
import * as C from './core.js'
import './studio.css'
// Do not use Tailwind's "block" class here: slide.css owns that name. Write [display:block].
export {debug} from './core.js'

const {S,desk}=C
const useStudio=()=>useSyncExternalStore(C.subscribe,C.snapshot)
const cx=(...x)=>x.filter(Boolean).join(' ')
const I=p=>({size:15,strokeWidth:1.6,'aria-hidden':true,...p})

/** Draws with the same code as the OBS output, so preview and screen always match. */
function Stage({id,slide,green}){
 const ref=useRef(null),sign=JSON.stringify(slide)
 useEffect(()=>follow(ref.current),[])
 useLayoutEffect(()=>show(ref.current,slide,green),[sign,green])
 return <div id={id} ref={ref} className="stage"/>
}
const Heading=({children})=><h2 className="text-[13px] font-semibold whitespace-nowrap">{children}</h2>
// The words carry the state. Colour is added only when something needs attention.
const tone={ok:'text-ink',warn:'text-warn',bad:'text-live font-semibold','':'text-dim'}
const State=({id,cls='',children})=><em id={id} className={cx('text-[12.5px] font-normal not-italic',tone[cls])}>{children}</em>

// ---- Connection status, shared by the top bar and the Connections panel
const roles={obs:'OBS URL',test:'Test output',local:'Local tab'}
function status(){
 const v=S.server.verifier.status,o=S.server.viewers.find(x=>x.role==='obs')||S.server.viewers[0]
 return {o,
  rec:!S.online?['bad','Server offline']:desk.held?['warn','On hold']:v==='ready'?!S.prefs.luganda?['ok','Two recognizers']:S.server.luganda==='ready'?['ok','Two, plus Luganda']:['warn',S.server.luganda==='starting'?'Luganda starting…':'Luganda not running']:['warn',v==='starting'?'Starting…':v==='off'?'One recognizer':'Second one failed'],
  out:!S.online?['bad','Server offline']:!o?['','No output open']:o.role!=='obs'?['warn',roles[o.role]+' only']:!o.current?['warn','OBS URL behind']:!o.visible?['warn','OBS URL hidden']:['ok','OBS URL open'],
  main:S.confirmed?['ok','Seen by operator']:['','Unverified']}
}
const Chip=({id,name,value:[cls,text]})=><button id={id} data-open="connections" onClick={()=>C.toggleDrawer('connections')} className="chip flex min-w-0 items-baseline gap-1.5 rounded-md px-2 py-1 text-[12px] hover:bg-key">
   <small className="text-[12px] whitespace-nowrap text-dim max-[1240px]:sr-only">{name}</small><b className={cx('truncate font-medium',tone[cls])}>{text}</b></button>
function Header(){
 useStudio();const s=status(),light=S.ui==='light'
 return <header className="relative z-30 flex h-11 flex-none items-center gap-4 bg-pane px-4">
   <div className="flex items-center gap-2 text-[14px] font-semibold tracking-[-.01em]"><svg viewBox="4 5 32 29" className="h-[17px] fill-current" aria-hidden="true"><path d="M6 13q6 0 12.8 4.5v14Q13 27 6 27zm28 0q-6 0-12.8 4.5v14Q27 27 34 27z"/><path d="M20 7v6m-5-4v3m10-3v3" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.2"/></svg>VerseFlow</div>
   {S.instance&&S.instance.instance!=='service'&&<b id="instance" className="text-[12px] font-medium whitespace-nowrap text-warn">Rehearsal, port {S.instance.port}</b>}
   <span className="flex-1"/>
   <div className="flex min-w-0 gap-1" aria-label="Connection summary">
     <Chip id="cAudio" name="Audio" value={[S.input.cls,S.input.words]}/><Chip id="cRec" name="Recognition" value={s.rec}/>
     <Chip id="cOut" name="Output" value={s.out}/><Chip id="cMain" name="Main OBS" value={s.main}/></div>
   <span className="flex-1"/>
   <div className="flex"><button className="bare-btn" data-open="record" onClick={()=>C.toggleDrawer('record')}>Service log</button><button className="bare-btn" data-open="connections" onClick={()=>C.toggleDrawer('connections')}>Connections</button>
     <button className="bare-btn" data-open="settings" onClick={()=>C.toggleDrawer('settings')}>Settings</button>
     <button className="bare-btn" aria-label={light?'Use the dark desk':'Use the light desk'} onClick={()=>C.setUi(light?'dark':'light')}>{light?'Dark':'Light'}</button></div>
 </header>
}

// ---- Find
const Results=memo(function Results({keys,range,q,tab,version,staged,saved,book}){
 const [count,setCount]=useState(50)
 if(!keys.length)return <p className="px-2 py-3 text-dim">{q?`Nothing found in ${version}. Try another reference, word or version.`:tab==='saved'?'Use the bookmark beside a verse to save it.':'Verses you send will appear here.'}</p>
 return <>{keys.slice(0,count).map(k=>{const on=saved.includes(k);return <div key={k} className="item flex items-center rounded-md pl-2" data-key={k} data-on={staged===k}>
   <button className="entry min-w-0 flex-1 py-[7px] text-left" title={book.rows[k]} onClick={()=>C.select(k,range)}><strong className="[display:block] text-[13px] font-semibold">{k}</strong><span className="[display:block] truncate text-[12px] text-dim">{book.rows[k]}</span></button>
   <button className="keep bare-btn px-2" data-saved={on} aria-label={(on?'Unsave ':'Save ')+k} onClick={()=>C.toggleSave(k)}><Bookmark {...I()} fill={on?'currentColor':'none'}/></button></div>})}
   {count<keys.length&&<button className="btn m-2" onClick={()=>setCount(count+50)}>Show more</button>}</>
})
function Library(){
 useStudio();const q=useRef(null),version=useRef(null),box=useRef(null),r=S.results
 // Plain listeners: the field keeps its own text, so repainting can never disturb typing.
 useEffect(()=>{const a=q.current,b=version.current,change=()=>C.switchTo(b.value,S.staged.key);a.addEventListener('input',C.typed);b.addEventListener('change',change);return()=>{a.removeEventListener('input',C.typed);b.removeEventListener('change',change)}},[])
 useLayoutEffect(()=>{box.current.scrollTop=0},[r.id])
 return <section className="library flex min-h-0 flex-col bg-pane max-[1080px]:min-h-80" aria-label="Find a verse">
   <div className="flex flex-none gap-2 px-4 pt-3 pb-2.5">
     <label className="field flex flex-1 items-center gap-1.5 focus-within:outline-2 focus-within:outline-ink"><Search {...I({size:14})} className="flex-none text-dim"/><input id="query" ref={q} onKeyDown={C.queryKey} autoComplete="off" spellCheck="false" aria-label="Search scripture" placeholder="Verse or words" className="h-full w-full min-w-0 bg-transparent outline-none placeholder:text-dim"/>
       <button id="reset" hidden={!r.q} aria-label="Reset search" className="text-dim hover:text-ink" onClick={C.resetSearch}><X {...I({size:14})}/></button></label>
     <select id="version" ref={version} aria-label="Bible version" disabled={S.loading} className="field w-[88px] flex-none font-medium"><option>KJV</option><option>BSB</option><option>WEB</option><option value="LUG">Luganda</option><option value="NLT">{S.has.NLT?'NLT':'NLT +'}</option><option value="MSG">{S.has.MSG?'MSG':'MSG +'}</option></select>
   </div>
   <Tabs.Root value={S.tab} onValueChange={C.setTab} className="flex-none px-4 pb-2"><Tabs.List data-arrows className="flex gap-3.5">
     {[['search','Verses'],['saved','Saved'],['history','History']].map(([v,t])=><Tabs.Tab key={v} value={v} data-tab={v} className="h-6 text-[13px] text-dim hover:text-ink data-[active]:font-semibold data-[active]:text-ink">{t}</Tabs.Tab>)}<span className="flex-1"/><button data-open="browse" onClick={()=>C.toggleDrawer('browse')} className="link text-[13px] whitespace-nowrap">All books</button></Tabs.List></Tabs.Root>
   <span id="label" className={cx('px-4 pb-1 text-[12px] text-dim',!r.q&&'sr-only')}>{r.title}</span>
   <div id="results" ref={box} className="slim min-h-0 flex-1 overflow-y-auto px-2 pb-2">
     {S.failed?<p className="p-2 text-dim">Start the local server and refresh this page.</p>:!S.book?<p className="p-2 text-dim">Loading local scriptures…</p>:
     <Results key={r.id} keys={r.keys} range={r.range} q={r.q} tab={S.tab} version={S.version} staged={S.staged.key} saved={C.list('saved')} book={S.book}/>}</div>
 </section>
}

// ---- Preview and screen
function Monitors(){
 useStudio();const t=S.staged,live=S.server.slide,slide=C.stagedSlide(),same=C.onScreenNow(),saved=C.list('saved').includes(t.key),n=t.list.indexOf(t.key)
 const bits=[n>=0&&`Verse ${n+1} of ${t.list.length}`,t.pages.length>1&&`Part ${t.page+1} of ${t.pages.length}`].filter(Boolean),reason=S.server.reason
 return <section className="grid flex-none grid-cols-[minmax(0,2.15fr)_minmax(0,1fr)] gap-5" aria-label="Preview and screen">
   <div className="min-w-0">
     <div className="mb-1.5 flex h-5 items-center justify-between"><Heading>Preview</Heading><span id="stageState" className="text-[12px] text-dim">{same?'On screen now':'Not sent yet'}</span></div>
     <div id="frame" className="frame check"><Stage id="stage" slide={slide} green={S.server.key}/></div>
     <div className="mt-2 flex h-7 items-center gap-3"><strong id="reference" className="text-[17px] font-semibold tracking-[-.015em] whitespace-nowrap">{t.key||'—'}</strong>
       <span id="position" hidden={!bits.length} className="truncate text-[12px] text-dim">{bits.join(', ')}</span>
       <span id="missing" hidden={!t.missing} className="truncate text-[12px] text-warn">{t.missing?`Not in ${S.version}. Choose another translation.`:''}</span><span className="flex-1"/>
       <button id="save" disabled={t.missing} className="bare-btn -mr-2" aria-label={saved?'Remove bookmark':'Save verse'} onClick={()=>C.toggleSave(t.key)}>{saved?'Saved':'Save'}</button></div>
   </div>
   <div className="min-w-0">
     <div className="mb-1.5 flex h-5 items-center"><h2 className={cx('text-[13px] font-semibold whitespace-nowrap',live&&'text-live')}>On screen</h2></div>
     <div id="sentFrame" className={cx('frame check outline-2 outline-offset-0',live?'outline-live':'outline-transparent')}><Stage id="sentStage" slide={live} green={S.server.key}/></div>
     <strong id="sentRef" className="mt-2.5 [display:block] text-[14px] font-semibold">{live?live.ref+', '+live.version+(live.version2?' and '+live.version2:''):'Screen is blank'}</strong>
     <span id="sentInfo" className="[display:block] text-[12px] text-dim">{live?(live.pages>1?`Part ${live.page} of ${live.pages}. `:'')+(reason==='manual'?'Sent by you':reason.startsWith('auto')?'Sent by Auto-live':reason==='restore'?'Restored':'Confirmed by you'):'The church sees no verse.'}</span>
   </div>
 </section>
}
const Group=({label,value,options,onChange,...rest})=><ToggleGroup aria-label={label} data-arrows className="seg" value={[value]} onValueChange={v=>v[0]&&onChange(v[0])} {...rest}>{options.map(([v,t,full])=><Toggle key={v} value={v} aria-label={full} title={full}>{t}</Toggle>)}</ToggleGroup>
const Range=({label,id,value,min,max,step,onChange})=><Slider.Root value={value} min={min} max={max} step={step} onValueChange={onChange} className="flex items-center gap-2 text-[12px] text-dim">
   <span>{label}</span><Slider.Control className="ml-1 flex h-6 w-16 items-center"><Slider.Track className="h-[3px] w-full rounded-full bg-[var(--track)]"><Slider.Indicator className="rounded-full bg-ink"/><Slider.Thumb id={id} aria-label={label} className="h-4 w-2 rounded-[3px] bg-solid shadow-[0_1px_2px_#0007]"/></Slider.Track></Slider.Control></Slider.Root>
function Style(){
 useStudio();const l=S.look
 return <section className="look flex-none" aria-label="Slide style">
   <div className="mb-2.5 flex items-center gap-3"><Heading>Style</Heading><span className="truncate text-[12px] text-dim">Shows when you next send</span><span className="flex-1"/><Group id="layouts" label="Layout" value={l.layout} options={Object.entries(layouts)} onChange={v=>C.setLook('layout',v)}/></div>
   <div id="themes" className="themes" role="group" aria-label="Background">{Object.entries(themes).map(([k,t])=>{const on=l.theme===k;return <button key={k} aria-pressed={on} onClick={()=>k==='custom'&&!l.bg?C.openDrawer('settings'):C.setLook('theme',k)} className="min-w-0 text-left">
     <span className={cx('relative [display:block] h-10 overflow-hidden outline-ink [@media(min-height:780px)]:h-[52px] [@media(min-height:880px)]:h-[60px]',on?'outline-2 outline-offset-2':'',k==='clear'&&'check',k==='custom'&&!l.bg&&'bg-key')}>{k!=='clear'&&(k!=='custom'||l.bg)&&<i className={'plate '+k} style={k==='custom'?{background:`url(/bg-${l.bg}.jpg) center/cover`}:undefined}/>}</span>
     <span className={cx('mt-1.5 [display:block] truncate text-[11px] leading-[14px]',on?'text-ink':'text-dim')}>{t}</span></button>})}</div>
   <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2"><Group label="Font" value={l.font} options={[['serif','Serif'],['sans','Sans']]} onChange={v=>C.setLook('font',v)}/><Group label="Alignment" value={l.align} options={[['left','Left'],['center','Center']]} onChange={v=>C.setLook('align',v)}/><Group label="Text size" value={l.size} options={[['s','S','Small'],['m','M','Medium'],['l','L','Large']]} onChange={v=>C.setLook('size',v)}/>
     <span className="flex-1"/><Range id="overlay" label="Darken" value={l.overlay} min={0} max={80} step={5} onChange={v=>C.setLook('overlay',v)}/><Range id="margin" label="Margin" value={l.margin} min={5} max={8} step={1} onChange={v=>C.setLook('margin',v)}/></div>
 </section>
}

// ---- Voice
function Listening(){
 useStudio();const p=S.phase,on=p!=='off'
 return <div className="flex-none px-4 pt-3 pb-3">
   <div className="flex h-7 items-center justify-between"><Heading>Listening</Heading><button id="listen" className="btn" onClick={()=>on?C.stop():C.start()}>{p==='on'?'Stop':p==='loading'?'Cancel':'Start listening'}</button></div>
   <div id="meter" role="img" aria-label="Input level" className="ladder relative mt-2.5 mb-1.5 h-[14px] overflow-hidden bg-well"><div className="absolute inset-0 bg-[var(--track)] opacity-50"/><div id="rms" className="absolute inset-0 origin-left [transform:scaleX(0)] bg-ink"/><div id="peak" className="absolute inset-y-0 left-0 w-[3px] bg-warn"/></div>
   <div className="flex justify-between gap-2 text-[12px] text-dim tabular-nums"><span id="level" className="whitespace-nowrap"/><span id="device" className="truncate">{p==='on'?C.audio.info.label:''}</span></div>
   <p id="heard" title={S.heard} className={cx('my-2 flex h-9 flex-col justify-end overflow-hidden leading-[18px]',(p==='on'||desk.pinned)&&'[@media(max-height:740px)]:h-[18px]')}>{S.heard}</p>
   <div className="seg" role="group" aria-label="Voice mode"><button id="assisted" className={cx('flex-1',!desk.armed&&'active')} aria-pressed={!desk.armed} title="You press Send for every verse" onClick={()=>C.setAuto(false)}>Assisted</button><button id="auto" className={cx('flex-1',desk.armed&&'active')} aria-pressed={desk.armed} title="Sends only complete references that both recognizers agree on" onClick={()=>C.setAuto(true)}>Auto-live</button></div>
 </div>
}
function Candidate({m,top}){
 const w=desk.why(m),ok=w==='ready',name=m.key+(m.end?'-'+m.end:''),text=m.keys.length?S.book.rows[m.keys[0]]:`This reference is not in ${S.version}.`,look=()=>C.select(m.keys[0]||m.key,m.end?m.keys:null)
 return <article className={cx('cand',top?'top':'mt-3 border-t border-line pt-2.5')} data-key={m.key}>
   <div className="flex items-start gap-1"><strong className={cx('min-w-0 flex-1 font-semibold',top?'text-[22px] leading-[26px] tracking-[-.02em] [@media(max-height:740px)]:text-[19px] [@media(max-height:740px)]:leading-[23px]':'text-[14px] leading-7')}>{name}</strong>
     <button className="bare-btn -mr-1.5 px-1.5" aria-label={'Dismiss '+m.key} onClick={()=>desk.dismiss(m.id)}><X {...I()}/></button></div>
   {top&&<p className="mt-1 line-clamp-3 font-scripture text-[14.5px] leading-[20px] [@media(max-height:740px)]:line-clamp-2">{text}</p>}
   <div className={cx('my-1.5 text-[12px]',ok?'text-dim':'text-warn')}>{WHY[w]}</div>
   <div className="flex gap-2"><button className="btn min-h-8" aria-label={'Preview '+name} onClick={look}>Preview</button><button className={cx('btn send min-h-8 flex-1',top&&'btn-main')} aria-label={'Send '+name} disabled={!m.keys.length||!S.mine} onClick={()=>C.sendCandidate(m.id)}>{top?<>Send<span className="keycap">S</span></>:'Send this instead'}</button></div>
 </article>
}
function Heard(){
 useStudio();const p=desk.pinned,n=desk.next,x=S.partial
 return <><div className="mx-4 flex h-9 flex-none items-center justify-between gap-3 border-t border-line"><Heading>Heard</Heading><span id="holding" hidden={!S.holdLeft} className="truncate text-[12px] text-dim tabular-nums">Keeping {desk.live}, {S.holdLeft} s</span></div>
   <div id="candidates" className="flex-none px-4" aria-live="polite">{p&&<Candidate key={p.id} m={p} top/>}{n&&<Candidate key={n.id} m={n}/>}
     {!p&&<p className="text-dim">{x?<>Hearing <b className="font-semibold text-ink">{x.book+(x.chapter?' '+x.chapter:'')+(x.verse?':'+x.verse:' …')}</b></>:S.phase==='on'?(desk.held?'Voice is on hold.':'References appear here as they are spoken.'):'Start listening to hear references.'}</p>}</div>
   <div className="mx-4 mt-4 flex h-8 flex-none items-center justify-between border-t border-line"><Heading>Suggested verses</Heading><button id="clearSuggest" hidden={!S.suggested.length} className="link text-[12px]" onClick={C.clearSuggestions}>Dismiss</button></div>
   <div id="suggestions" className="slim min-h-0 flex-1 overflow-y-auto px-2 pb-2">{!S.suggested.length&&<p className="px-2 text-dim">Verses that match what was said appear here. You choose whether to send one.</p>}
     {S.suggested.map(s=><div key={s.key} className="item rounded-md px-2" data-key={s.key} data-on={S.staged.key===s.key}><button className="entry w-full py-1.5 text-left" onClick={()=>C.select(s.key)}><span className="flex items-baseline justify-between gap-2"><strong className="font-semibold">{s.key}</strong><small className="text-[11px] whitespace-nowrap text-dim">{s.lug?'Luganda words':s.near?'Similar meaning':'Same words'}</small></span><span className="line-clamp-2 text-[12px] text-dim">{(S.book.rows[s.key]||'').split(/(\s+)/).map((w,i)=>s.words.includes(clean(w))?<mark key={i}>{w}</mark>:w)}</span></button></div>)}</div></>
}

// ---- Control bar
function Footer(){
 useStudio();const s=C.stagedSlide(),prev=S.server.previous,big='btn min-h-9 px-4 max-[1180px]:px-3'
 return <footer className="relative z-30 grid h-[60px] flex-none grid-cols-[1fr_auto_1fr] items-center gap-3 bg-pane px-4 max-[1080px]:sticky max-[1080px]:bottom-0">
   <div className="flex gap-px"><button id="back" className={big+' rounded-r-none'} title="Previous verse, left arrow" onClick={()=>C.step(-1)}>Previous</button><button id="next" className={big+' rounded-l-none'} title="Next verse, right arrow" onClick={()=>C.step(1)}>Next</button></div>
   <div className="flex gap-2"><button id="restore" className={big} disabled={!prev||!S.mine} title={prev?`Send ${prev.ref} ${prev.version} again`:''} onClick={C.restore}>Restore previous</button>
     <button id="go" className={big+' btn-main w-60 max-[1180px]:w-48'} disabled={!s||S.loading||!S.mine||!S.online} onClick={C.go}>Send preview<span className="keycap">Return</span></button></div>
   <div className="flex justify-end gap-2"><button id="hold" className={cx(big,desk.held&&'text-warn')} disabled={S.phase!=='on'} aria-pressed={desk.held} onClick={C.toggleHold}><span>{desk.held?'Resume voice':'Hold voice'}</span><span className="keycap">H</span></button>
     <button id="clear" className={cx(big,'font-semibold',S.server.slide&&'btn-live')} onClick={C.clearScreen}>Clear screen<span className="keycap">Esc</span></button></div>
 </footer>
}

// ---- Panels
function Drawer({id,title,children}){
 const panel=useRef(null),open=S.drawer===id
 useEffect(()=>{if(open)panel.current.focus({preventScroll:true})},[open])
 return <aside id={id} ref={panel} tabIndex={-1} hidden={!open} aria-label={title} className="drawer slim outline-none fixed top-11 right-0 bottom-[60px] z-20 w-[min(440px,94vw)] overflow-y-auto bg-pane px-6 py-4 shadow-[-12px_0_40px_#0005]">
   <div className="flex items-center justify-between"><h2 className="text-[20px] font-semibold tracking-[-.02em]">{title}</h2><button className="bare-btn close -mr-2" aria-label="Close" onClick={C.closeDrawer}><X {...I()}/></button></div>{children}</aside>
}
const Row=({name,id,children})=><><dt className="text-dim">{name}</dt><dd id={id} className="break-words">{children}</dd></>
const Help=({id,children})=>children?<p id={id} className="mb-3 text-warn">{children}</p>:null
const Sub=({children})=><h3 className="mt-6 mb-2 text-[13px] font-semibold">{children}</h3>
const steps=[['Main OBS: send the mixed sound','On the audio source that carries the full mix, add the filter “DistroAV NDI Output (Audio Only)”, or “Dedicated NDI output” in older versions. Set its NDI name to VF-Audio-In, then quit and reopen OBS if the name does not appear on this Mac. Never do that while live. Do not change stream volume.'],
['This Mac: receive it','In a separate OBS rehearsal scene add an NDI Source and choose VF-Audio-In.'],
['This Mac: pass it to VerseFlow','In OBS Settings › Audio set the monitoring device to BlackHole 2ch. In Edit › Advanced Audio Properties set only this source to Monitor Only (mute output). Never make BlackHole the Mac’s sound output.'],
['VerseFlow: choose BlackHole 2ch','Select it above and run the signal check while someone speaks. Mute only the test send for a moment and watch the meter drop.'],
['This Mac: show the scripture','Add a Browser Source with the address above, 1920 × 1080, custom frame rate 30, with “Local file” and “Shutdown source when not visible” both off.'],
['This Mac: send only the scripture','On that Browser Source alone add the filter “DistroAV NDI Output” with the NDI name VF-Scripture-Out-Rehearsal. Never send the Mac’s program.'],
['Main OBS: place it above the camera','Add an NDI Source for that name and turn off “Enable audio”. Check a full slide, a lower third and a cleared screen over the camera. If edges look dark, tick “Fix alpha blending”.'],
['Listen to the stream','Confirm the preacher and interpreter are both still heard, with no echo. Then press “I can see it on main OBS”.']]
function Connections(){
 useStudio();const s=status(),o=s.o,on=S.phase==='on',i=C.audio.info,url=location.origin+'/output?role=obs',live=S.server.slide,[copied,setCopied]=useState(false),field=useRef(null)
 const known=S.devices.some(d=>d.id===S.prefs.device),named=S.devices.length>0
 const copy=async()=>{try{await navigator.clipboard.writeText(url);setCopied(true);setTimeout(()=>setCopied(false),2000)}catch{field.current.select()}}
 const card='mt-4 border-t border-line pt-4',dl='mb-3 grid grid-cols-[86px_1fr] gap-x-2 gap-y-1 text-[13px]'
 return <Drawer id="connections" title="Connections">
   <section className={card}><h3 className="mb-2.5 flex items-baseline justify-between text-[15px] font-semibold">Audio in <State id="inStatus" cls={S.input.cls}>{S.input.words}</State></h3>
     <dl className={dl}><Row name="Source" id="inName">{on?`${i.label} (${i.rate/1000} kHz, ${i.channels||1} channel${i.channels>1?'s':''})`:S.devices.find(d=>d.id===S.prefs.device)?.label||'None chosen'}</Row><dt className="text-dim">Last sound</dt><dd id="inLast"/><dt className="text-dim">Signal</dt><dd id="inLevel"/></dl>
     <label className="label mb-2.5">Audio input<select id="inputs" className="field mt-1 text-[13px]" disabled={S.phase!=='off'} value={known?S.prefs.device:''} onChange={e=>C.setDevice(e.target.value)}><option value="">{S.prefs.device&&named&&!known?'Previous input is not connected':named?'Choose an input…':'Allow access to see inputs'}</option>{S.devices.map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
     <label id="channelField" hidden={!S.stereo} className="label mb-2.5">Channel (these two channels carry different sound)<select id="channel" className="field mt-1" onChange={e=>C.setChannel(e.target.value)}><option value="mix">Both, mixed</option><option value="left">Left only</option><option value="right">Right only</option></select></label>
     <Help id="inHelp">{S.permitMsg||S.inHelp}</Help>
     <div className="flex flex-wrap gap-2"><button id="permit" hidden={named} className="btn" onClick={C.permit}>Allow microphone access</button><button id="check" className="btn" disabled={S.checking} onClick={C.signalCheck}>10-second signal check</button></div>
     <p id="checkOut" role="status" hidden={!S.checkOut} className="mt-3 text-ink">{S.checkOut}</p>
     <p className="mt-2.5 text-xs text-dim">Chrome calls every input a “microphone”, including BlackHole. Allow it when asked. Sound is processed on this Mac and never saved. The signal check never sends anything to the screen.</p></section>
   <section className={card}><h3 className="mb-2.5 flex items-baseline justify-between text-[15px] font-semibold">Scripture out <State id="outStatus" cls={s.out[0]}>{s.out[1]}</State></h3>
     <dl className={dl}><Row name="Source" id="outName">{o?S.server.viewers.map(x=>roles[x.role]+(x.obs?' in OBS':'')).join(', '):'Nothing is reading the output'}</Row><Row name="Last drawn" id="outLast">{o?(o.current?(live?live.ref:'Blank screen'):'An older slide')+(o.renderedAt?', '+new Date(o.renderedAt).toLocaleTimeString():''):'—'}</Row><Row name="Main OBS" id="ndiState">{S.confirmed?'Seen by you. Check again after any reconnection.':'Unverified. Only someone looking at main OBS can confirm this.'}</Row></dl>
     <label className="label mb-2.5">OBS Browser Source address<span className="mt-1 flex gap-2"><input id="url" ref={field} readOnly value={url} className="field text-[13px]"/><button id="copy" className="btn min-h-[30px]" onClick={copy}>{copied?'Copied':'Copy'}</button></span></label>
     <Help id="outHelp">{!o?'Add the address above to a Browser Source in OBS on this Mac.':o.role!=='obs'?'Only a browser tab is reading the output. OBS is not.':!o.visible?'OBS has the page open but the source is hidden.':''}</Help>
     <div className="flex flex-wrap gap-2"><a id="openTest" className="btn" href="/output?role=test" target="verseflow-test">Open test output</a><button id="confirmNdi" className="btn" disabled={!S.server.viewers.some(v=>v.role==='obs')} onClick={C.confirmMain}>{S.confirmed?'Mark as unverified':'I can see it on main OBS'}</button></div>
     <label className="mt-3 flex items-start gap-3 text-[12.5px]"><input id="key" type="checkbox" className="switch" checked={!!S.server.key} disabled={!S.mine} onChange={e=>C.setKey(e.target.checked)}/>Solid green background (only if transparency is lost on the way to main OBS)</label></section>
   <section className={card}><h3 className="mb-1 text-[15px] font-semibold">Rehearsal checklist</h3><ol id="steps">{steps.map(([t,d])=><li key={t} className="border-t border-line py-2.5 first:border-0"><label className="flex items-start gap-3 text-[12.5px]"><input type="checkbox" className="mt-0.5 size-4 flex-none accent-[var(--solid)]"/><span><b className="[display:block]">{t}</b><span className="text-dim">{d}</span></span></label></li>)}</ol></section>
 </Drawer>
}
function SettingsPanel(){
 useStudio();const file=useRef(null),alias=useRef(null),book=useRef(null)
 useEffect(()=>{const f=file.current,add=()=>C.addBackground(f.files[0]);f.addEventListener('change',add);return()=>f.removeEventListener('change',add)},[])
 return <Drawer id="settings" title="Settings">
   <Sub>Voice</Sub><label className="label">Keep each sent verse on screen for<select id="holdMs" className="field mt-1" value={S.prefs.holdMs||6000} onChange={e=>C.setHoldMs(+e.target.value)}>{[3,6,10,15].map(n=><option key={n} value={n*1000}>{n} seconds</option>)}</select></label>
   <p className="mt-1.5 text-xs text-dim">During this time a different reference waits for you. It is never sent by the timer.</p>
   <label className="mt-3 flex items-start gap-3 text-[13px]"><input id="ptt" type="checkbox" className="switch" checked={!!S.prefs.ptt} onChange={e=>C.setPtt(e.target.checked)}/>Push to listen: voice is on hold unless you keep the L key pressed</label>
   <label className="mt-3 flex items-start gap-3 text-[13px]"><input id="luganda" type="checkbox" className="switch" checked={!!S.prefs.luganda} disabled={S.server.luganda==='missing'||!S.mine} onChange={e=>C.setLuganda(e.target.checked)}/><span>Listen for Luganda too<span className="mt-0.5 [display:block] text-xs text-dim">{S.server.luganda==='missing'?'The Luganda model is not installed on this Mac.':'On trial. Slower than English, and it only suggests verses. Switch it off if the Mac feels slow.'}</span></span></label>
   <Sub>Bible translations</Sub><p className="mb-2.5 text-[13px] text-dim">KJV, King James Version<br/>BSB, Berean Standard Bible<br/>WEB, World English Bible Updated<br/>Luganda, Biblica Open Luganda Contemporary Bible</p>
   <label className="label mb-3">Second language under the verse<select id="second" className="field mt-1" value={S.second.code} onChange={e=>C.setSecond(e.target.value)}><option value="">None</option><option value="LUG">Luganda</option><option value="KJV">English, KJV</option><option value="BSB">English, BSB</option><option value="WEB">English, WEB</option></select><span className="mt-1.5 [display:block] text-xs">Full screen layout only. Lower third and Text only show the main translation.</span></label><button className="btn" data-open="import" onClick={()=>C.openDrawer('import')}>Add NLT or The Message</button>
   <Sub>Your own background</Sub><p className="mb-2 text-[13px] text-dim">JPEG, PNG or WebP up to 15 MB. It is resized to 1920 × 1080 and darkened so white text stays readable.</p><input id="bgFile" ref={file} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Background image" className="field"/><p id="bgMsg" role="status" className="my-2 text-[12.5px] text-dim">{S.bgMsg}</p><button id="bgReset" className="btn" onClick={C.resetBackground}>Back to Summit</button>
   <Sub>Voice shortcuts</Sub><p className="mb-2 text-[13px] text-dim">If a book is regularly misheard, enter the words you see and choose the book. Shortcuts apply only before “chapter”.</p>
   <div className="flex gap-2"><input id="alias" ref={alias} className="field" placeholder="Words heard" aria-label="Words heard" onInput={e=>e.target.setCustomValidity('')}/><select id="aliasBook" ref={book} className="field" aria-label="Book for shortcut">{S.books.map(b=><option key={b}>{b}</option>)}</select><button id="setAlias" className="btn min-h-[30px]" onClick={()=>C.addAlias(alias.current,book.current.value)}>Add</button></div>
   <div id="aliasList" className="mt-2 flex flex-wrap gap-2">{Object.entries(S.prefs.aliases||{}).map(([p,b])=><button key={p} className="btn text-xs" aria-label={`Remove shortcut ${p}`} onClick={()=>C.removeAlias(p)}>{p}: {b}<X {...I({size:13})}/></button>)}</div>
   <Sub>Keys</Sub><dl className="grid grid-cols-[72px_1fr] items-center gap-y-1.5 text-[13px]">{[['Enter','Send the preview'],['S','Send the top heard reference'],['H','Hold or resume voice'],['Esc','Clear the screen and turn Auto-live off'],['/','Search'],['← →','Previous and next verse']].map(([k,t])=><div key={k} className="contents"><dt className="font-medium">{k}</dt><dd>{t}</dd></div>)}</dl>
 </Drawer>
}
const longDay=d=>new Date(d+'T12:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})
function Record(){
 useStudio();const r=S.record,[start,setStart]=useState(''),[copied,setCopied]=useState(false),lines=C.recordLines(r.rows,start)
 const copy=async()=>{try{await navigator.clipboard.writeText(lines.map(l=>l.time+' '+l.ref).join('\n'));setCopied(true);setTimeout(()=>setCopied(false),2000)}catch{C.toast('Copying was blocked. Select the list and copy it.')}}
 return <Drawer id="record" title="Service log"><p className="mt-1 mb-4 text-[13px] text-dim">Every verse that was sent, kept on this Mac only.</p>
   {!r.days.length?<p id="recordList">Nothing has been sent yet.</p>:<>
   <div className="grid grid-cols-2 gap-3"><label className="label">Day<select id="recordDay" className="field mt-1" value={r.day||''} onChange={e=>C.openRecord(e.target.value)}>{[...r.days].reverse().map(d=><option key={d} value={d}>{longDay(d)}</option>)}</select></label>
     <label className="label">Stream started at<input id="recordStart" type="time" className="field mt-1" value={start} onChange={e=>setStart(e.target.value)}/></label></div>
   <p className="mt-1.5 text-xs text-dim">Enter the start time to get times you can paste into a YouTube description.</p>
   <ol id="recordList" className="mt-4 select-text">{lines.map((l,i)=><li key={l.at+'-'+i} className="flex items-baseline gap-4 border-t border-line py-2"><span className="w-14 flex-none text-dim tabular-nums">{l.time}</span><b className="flex-1 font-semibold">{l.ref}</b><span className="text-[12px] text-dim">{l.version}{l.how==='auto'?', Auto-live':''}</span></li>)}</ol>
   {lines.length?<button id="recordCopy" className="btn btn-main mt-4" onClick={copy}>{copied?'Copied':'Copy list'}</button>:<p className="mt-3 text-dim">No verses after that time.</p>}</>}</Drawer>
}
function Import(){
 useStudio()
 return <Drawer id="import" title="Add scripture text"><p className="my-3 text-[13px] text-dim">Use only text you have permission to store and display. It stays in this browser profile.</p>
   <label className="label">Translation<select id="edition" className="field mt-1"><option value="NLT">NLT, New Living Translation</option><option value="MSG">MSG, The Message</option></select></label>
   <Sub>Add a passage</Sub><input id="customRef" aria-label="Reference" placeholder="John 3:16 or John 3:16-18" className="field"/><textarea id="passage" rows="5" aria-label="Passage text" placeholder="Paste the authorized passage here…" className="field mt-2"/>
   <Sub>Or import a file</Sub><input id="file" type="file" accept=".json,.txt,.tsv" aria-label="Scripture file" className="field"/><p className="mt-2 text-xs text-dim">JSON with reference keys and text values, or one reference and its text per line separated by a tab.</p>
   <p id="importMsg" role="status" className="my-3 text-[13px] text-warn">{S.importMsg}</p><button id="install" className="btn btn-main" onClick={C.install}>Save and use translation</button></Drawer>
}
function Browse(){
 useStudio();const [pick,setPick]=useState(null),open=S.drawer==='browse'
 useEffect(()=>{if(open)setPick(null)},[open])
 const chapters=open&&S.book?[...S.book.chapters]:[],bookOf=k=>k.slice(0,k.lastIndexOf(' ')),have=new Set(chapters.map(([k])=>bookOf(k))),here=S.staged.key.replace(/ \d+:.*$/,'')
 const split=S.books.indexOf('Matthew'),groups=[['Old Testament',S.books.slice(0,split)],['New Testament',S.books.slice(split)]]
 return <Drawer id="browse" title={pick||'Browse Bible'}>{pick?<><button className="btn mt-3" onClick={()=>setPick(null)}><ChevronLeft {...I()}/>All books</button><Sub>Choose a chapter</Sub><div id="chapters" className="grid grid-cols-7 gap-1.5">{chapters.filter(([k])=>bookOf(k)===pick).map(([k,keys])=><button key={k} className="btn min-h-10 px-0" aria-label={k} onClick={()=>C.openChapter(k,keys[0])}>{k.split(' ').at(-1)}</button>)}</div></>
   :groups.map(([t,names])=><div key={t}><Sub>{t}</Sub><div className="-mx-2 grid grid-cols-3 gap-x-1">{names.filter(b=>have.has(b)).map(b=><button key={b} className={cx('min-h-7 truncate rounded-md px-2 text-left hover:bg-key',b===here&&'bg-pick font-semibold')} onClick={()=>setPick(b)}>{b}</button>)}</div></div>)}</Drawer>
}

function App(){
 useStudio();useEffect(()=>{C.init()},[])
 return <div className="flex h-full flex-col">
   <Header/>
   <div id="takeover" role="status" hidden={S.mine||!S.server.controller} className="flex flex-none items-center justify-center gap-4 bg-warn px-4 py-1.5 font-semibold text-well"><span>Another studio tab is in control. This tab can only clear the screen.</span><button id="take" className="btn" onClick={C.takeOver}>Take control here</button></div>
   <main className="grid min-h-0 flex-1 grid-cols-[minmax(262px,.76fr)_minmax(0,2fr)_minmax(284px,.8fr)] gap-px border-y border-well max-[1080px]:grid-cols-2">
     <Library/>
     <div className="c slim flex min-h-0 min-w-0 flex-col gap-5 overflow-y-auto px-5 py-3 [@media(max-height:740px)]:gap-3 [@media(max-height:740px)]:py-2 max-[1080px]:order-first max-[1080px]:col-span-2"><Monitors/><Style/></div>
     <section className="b flex min-h-0 flex-col overflow-hidden bg-pane" aria-label="Voice"><Listening/><Heard/></section>
   </main>
   <Footer/><Connections/><SettingsPanel/><Import/><Browse/><Record/>
   <Toaster theme={S.ui} position="bottom-center" offset={76} duration={3600} toastOptions={{style:{background:'var(--solid)',color:'var(--onsolid)',border:0,borderRadius:8,font:'500 13px -apple-system,BlinkMacSystemFont,sans-serif'}}}/>
 </div>
}
createRoot(document.getElementById('root')).render(<App/>)
