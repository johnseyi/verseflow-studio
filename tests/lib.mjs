// Isolated server + clean Chrome profile + injected audio. Never touches port 8731 or a real microphone.
import {spawn} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
export const sleep=ms=>new Promise(r=>setTimeout(r,ms))
export async function rig(port,{verifier=true,model,size=[1280,680],serverPath}={}){
 if([8731,8732,8733].includes(port))throw Error('Tests refuse the service and rehearsal ports.')
 const pl=serverPath||new URL('../server.pl',import.meta.url).pathname,B='http://127.0.0.1:'+port,DP=port+1000
 const data=mkdtempSync(tmpdir()+'/vf-d-'),profile=mkdtempSync(tmpdir()+'/vf-p-')
 const args=[pl,'--port',port];if(!verifier)args.push('--no-verifier');if(model)args.push('--model',model)
 const srv=spawn('perl',args,{stdio:'ignore',env:{...process.env,VERSEFLOW_DATA:data}})
 const ch=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port='+DP,'--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--mute-audio','--autoplay-policy=no-user-gesture-required',`--window-size=${size[0]},${size[1]}`,'about:blank'],{stdio:'ignore'})
 const urls=new Set(),errors=[]
 for(let i=0;;i++)try{await fetch(`http://127.0.0.1:${DP}/json/version`);if((await(await fetch(B+'/health')).json()).verifier!=='starting')break;throw 0}catch{if(i>120)throw Error('start failed');await sleep(150)}
 async function tab(path,before){
   const t=await (await fetch(`http://127.0.0.1:${DP}/json/new?about:blank`,{method:'PUT'})).json(),ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r)
   let id=0;const wait=new Map()
   ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){wait.get(m.id)?.(m);wait.delete(m.id)}
     if(m.method==='Network.requestWillBeSent')urls.add(m.params.request.url)
     if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text)
     if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(JSON.stringify(m.params.args.map(a=>a.value||a.description)))}
   const cmd=(method,params={})=>new Promise(r=>{wait.set(++id,r);ws.send(JSON.stringify({id,method,params}))})
   for(const x of ['Network','Runtime','Page'])await cmd(x+'.enable')
   await cmd('Emulation.setFocusEmulationEnabled',{enabled:true});await cmd('Emulation.setDeviceMetricsOverride',{width:size[0],height:size[1],deviceScaleFactor:1,mobile:false})
   if(before)await cmd('Page.addScriptToEvaluateOnNewDocument',{source:before})
   await cmd('Page.navigate',{url:path.startsWith('http')?path:B+path})
   const ev=async x=>{const r=(await cmd('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true,userGesture:true})).result;if(r?.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);return r?.result?.value}
   const until=async(x,ms=5000)=>{const end=Date.now()+ms;for(;;){const v=await ev(x).catch(()=>0);if(v)return v;if(Date.now()>end)return false;await sleep(50)}}
   const shot=async(f,clip)=>writeFileSync(f,Buffer.from((await cmd('Page.captureScreenshot',clip?{clip:{...clip,scale:1}}:{})).result.data,'base64'))
   const press=async(key,text)=>{const p={key,code:key.length===1?'Key'+key.toUpperCase():key,windowsVirtualKeyCode:({Enter:13,Escape:27,ArrowRight:39,ArrowLeft:37})[key]||key.toUpperCase().charCodeAt(0)};await cmd('Input.dispatchKeyEvent',{type:'keyDown',...p,...(key.length===1?{text:key}:{})});await cmd('Input.dispatchKeyEvent',{type:'keyUp',...p})}
   const size2=(w,h)=>cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false})
   return {ev,until,shot,press,cmd,resize:size2,close:()=>cmd('Page.close')}
 }
 const json=async(p,o)=>(await fetch(B+p,o)).json()
 return {B,port,tab,urls,errors,json,srv,state:()=>json('/monitor'),async done(){srv.kill();ch.kill();await sleep(700);for(const d of [data,profile])try{rmSync(d,{recursive:true,force:true})}catch{}}}
}
/** A pretend BlackHole input that plays exactly the samples it is given. */
export const fakeInput=`(()=>{
 localStorage.setItem('studio',JSON.stringify({...JSON.parse(localStorage.getItem('studio')||'{}'),device:localStorage.getItem('dev')||'test-feed'}));
 const md=navigator.mediaDevices;window.__gone=false;window.__opened=[];
 md.enumerateDevices=async()=>[...(window.__gone?[]:[{kind:'audioinput',deviceId:'test-feed',label:'BlackHole 2ch (test)'}]),{kind:'audioinput',deviceId:'builtin',label:'MacBook Air Microphone (Built-in)'}];
 md.getUserMedia=async c=>{const want=c.audio?.deviceId?.exact;window.__opened.push(want);if(want!=='test-feed'||window.__gone)throw new DOMException('gone','NotFoundError');
  const x=window.__ctx=new AudioContext({sampleRate:48000});await x.resume();const d=x.createMediaStreamDestination(),z=x.createConstantSource();z.offset.value=1e-5;z.connect(d);z.start();window.__dest=d;
  const t=window.__track=d.stream.getAudioTracks()[0];t.getSettings=()=>({deviceId:'test-feed',channelCount:2,sampleRate:48000,echoCancellation:false,noiseSuppression:false,autoGainControl:false});return d.stream};
 window.__play=async b=>{const raw=Uint8Array.from(atob(b),c=>c.charCodeAt(0)),buf=await __ctx.decodeAudioData(raw.buffer),n=window.__src=__ctx.createBufferSource();n.buffer=buf;n.connect(__dest);const at=__ctx.currentTime+.05;n.start(at);return {at:Date.now()+50+__ctx.baseLatency*1000,seconds:buf.duration}};
})()`
