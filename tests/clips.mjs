// Builds the synthetic evaluation set with macOS voices. node tests/clips.mjs outDir
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const run=promisify(execFile),out=process.argv[2];mkdirSync(out,{recursive:true})
const E=['Samantha','Daniel','Karen','Rishi','Aman','Moira','Daniel','Rishi']
// Luganda-like sentences read by a non-English voice. A stand-in only: this is NOT a test of real Luganda.
const X=['Yokaana essuula ey’okusatu, olunyiriri olw’ekkumi n’omukaaga','Kubanga Katonda bwe yayagala ensi bw’ati','Mukama ye musumba wange, seetaagenga','Twebaze Mukama olw’ekigambo kye kino']
const yes=[['John chapter three verse sixteen','John 3:16'],['Turn with me to Romans chapter eight verse twenty eight','Romans 8:28'],['First Corinthians thirteen verse four','1 Corinthians 13:4'],['First John one nine','1 John 1:9'],['Psalm one hundred nineteen verse one hundred and five','Psalms 119:105'],['John three sixteen','John 3:16'],['Let us read Philippians chapter four verse thirteen','Philippians 4:13'],['The book of Isaiah chapter forty verse thirty one','Isaiah 40:31'],['Jeremiah chapter twenty nine verse eleven','Jeremiah 29:11'],['Second Timothy chapter one verse seven','2 Timothy 1:7'],['Hebrews chapter eleven verse one','Hebrews 11:1'],['Matthew chapter six verse thirty three','Matthew 6:33'],['Psalm twenty three verse four','Psalms 23:4'],['Proverbs chapter three verse five','Proverbs 3:5'],['Genesis chapter one verse one','Genesis 1:1'],['Ephesians chapter two verse eight','Ephesians 2:8'],['Acts chapter two verse thirty eight','Acts 2:38'],['Galatians five twenty two','Galatians 5:22'],['Revelation chapter three verse twenty','Revelation 3:20'],['James chapter one verse five','James 1:5'],['Joshua chapter one verse nine','Joshua 1:9'],['Second Chronicles chapter seven verse fourteen','2 Chronicles 7:14'],['Habakkuk chapter two verse four','Habakkuk 2:4'],['First Peter chapter five verse seven','1 Peter 5:7'],['Luke chapter six verse thirty eight','Luke 6:38'],['Colossians chapter three verse twenty three','Colossians 3:23']]
const no=['John three sixty','Hezekiah chapter four verse two','Romans chapter eight','John chapter, verse sixteen','The Lord is my shepherd, I shall not want','Yea though I walk through the valley of the shadow of death','Good morning church, we are so happy to see you today','We met John at three in the afternoon with sixteen people','Mark and Ruth will serve tea after the service','There are twenty eight chairs in the first row and sixteen in the third','He gave us verse after verse of that song','The acts of the apostles is a wonderful book','Our numbers this week were three hundred and five','Job number three starts at eight thirty','For God so loved the world that he gave his only son','James is turning one on the ninth of May','Let us all stand and pray together now','The second chapter of his life began in nineteen eighty','Second Hesitations chapter one verse one','Peter ran five kilometres in twenty two minutes','Psalm two hundred verse nine']
const clips=[];yes.forEach(([t,k],i)=>clips.push({id:'p'+i,want:k,parts:[[E[i%E.length],t]]}))
;[0,1,3,6,12,15].forEach((n,i)=>clips.push({id:'m'+i,want:yes[n][1],mixed:true,parts:[[E[i],yes[n][0]],['x',X[i%4]],[E[i],yes[n][0]]]}))
no.forEach((t,i)=>clips.push({id:'n'+i,want:null,parts:[[E[i%E.length],t]]}))
X.forEach((t,i)=>clips.push({id:'x'+i,want:null,parts:[['x',t]]}))
clips.push({id:'overlap',want:null,overlap:true,parts:[['Samantha','John chapter three verse sixteen'],['Daniel','Romans chapter eight verse twenty eight']]},{id:'noise',want:null,synth:'anoisesrc=d=6:c=pink:a=0.25'},{id:'claps',want:null,synth:'anoisesrc=d=6:c=white:a=0.6,tremolo=f=9:d=0.95'},{id:'music',want:null,synth:'sine=f=262:d=6[a];sine=f=330:d=6[b];sine=f=392:d=6[c];[a][b][c]amix=3,tremolo=f=2.2:d=0.6'},{id:'silence',want:null,synth:'anullsrc=r=48000:cl=mono:d=6'})
const voices=(await run('say',['-v','?'])).stdout,other=voices.match(/^(Alice|Luca|Paulina|Mónica|Joana)\b/m)?.[1]||'Samantha'
const have=v=>v==='x'?other:new RegExp('^'+v+'\\b','m').test(voices)?v:'Samantha'
const pcm=async f=>{const b=readFileSync(f);let p=12;while(b.toString('latin1',p,p+4)!=='data')p+=8+b.readUInt32LE(p+4);return new Int16Array(b.buffer.slice(b.byteOffset+p+8,b.byteOffset+p+8+b.readUInt32LE(p+4)))}
const save=(f,a)=>{const h=Buffer.alloc(44);h.write('RIFF');h.writeUInt32LE(36+a.length*2,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(48000,24);h.writeUInt32LE(96000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(a.length*2,40);writeFileSync(f,Buffer.concat([h,Buffer.from(a.buffer,a.byteOffset,a.length*2)]))}
const trim=a=>{let s=0,e=a.length-1;while(s<e&&Math.abs(a[s])<250)s++;while(e>s&&Math.abs(a[e])<250)e--;return a.slice(s,e)}
async function make(c){
 const f=`${out}/${c.id}.wav`
 if(c.synth){await run('ffmpeg',['-v','error','-y','-filter_complex',c.synth,'-ar','48000','-ac','1',f]);const a=await pcm(f);save(f,a);c.refEnd=0;c.seconds=a.length/48000;return}
 const bits=[]
 for(const [i,[v,t]] of c.parts.entries()){const w=`${out}/${c.id}-${i}.tmp.wav`;await run('say',['-v',have(v),'-o',w,'--data-format=LEI16@48000','--file-format=WAVE',t]);bits.push(trim(await pcm(w)))}
 const lead=9600,gap=c.overlap?0:7200;let a
 if(c.overlap){a=new Int16Array(lead+Math.max(...bits.map(b=>b.length)));for(const b of bits)for(let i=0;i<b.length;i++)a[lead+i]=Math.max(-32767,Math.min(32767,a[lead+i]+b[i]*.7))}
 else{a=new Int16Array(lead+bits.reduce((n,b)=>n+b.length+gap,0));let p=lead;for(const b of bits){a.set(b,p);p+=b.length+gap}}
 save(f,a);c.refEnd=(lead+bits[0].length)/48000;c.seconds=a.length/48000
}
const q=[...clips];await Promise.all(Array.from({length:6},async()=>{while(q.length)await make(q.shift())}))
writeFileSync(out+'/clips.json',JSON.stringify(clips,null,1));console.log(clips.filter(c=>c.want).length,'citations,',clips.filter(c=>!c.want).length,'negatives; interpreter stand-in voice:',other)
