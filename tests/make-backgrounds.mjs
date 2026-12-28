import {writeFileSync} from 'node:fs'
let q=7;const rnd=()=>(q=(q*16807)%2147483647)/2147483647
const ridge=(y,amp,step,seed)=>{q=seed;let p=`M0 1080V${y}`,pts=[];for(let x=0;x<=1920+step;x+=step)pts.push([x,y+(rnd()-.5)*amp*2]);p=`M0 1080L${pts[0][0]} ${pts[0][1].toFixed(0)}`;for(let i=1;i<pts.length;i++){const [x,yy]=pts[i],[a,b]=pts[i-1],m=(a+x)/2;p+=`C${m} ${b.toFixed(0)} ${m} ${yy.toFixed(0)} ${x} ${yy.toFixed(0)}`}return p+'V1080Z'}
const svg=(defs,body)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`
const lin=(id,stops)=>`<linearGradient id="${id}" x2="0" y2="1">${stops.map(([o,c,a=1])=>`<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`
const rad=(id,stops)=>`<radialGradient id="${id}">${stops.map(([o,c,a=1])=>`<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`
const out=process.argv[2]
writeFileSync(out+'/sunrise.svg',svg(lin('s',[[0,'#5b3a63'],[.4,'#a8566a'],[.66,'#c9755a'],[.85,'#dc9a62']])+rad('u',[[0,'#ffd99a',.8],[.16,'#ffc580',.6],[.45,'#f7a566',.32],[1,'#ff9a6a',0]]),
 `<path fill="url(#s)" d="M0 0h1920v1080H0z"/><circle cx="1430" cy="720" r="620" fill="url(#u)"/>`+[[700,38,240,11,'#b7646a'],[770,46,200,23,'#96505f'],[845,44,260,37,'#733e54'],[925,40,220,51,'#4f2c44'],[1000,30,280,67,'#321d33']].map(([y,a,s,d,c])=>`<path fill="${c}" d="${ridge(y,a,s,d)}"/>`).join('')))
q=99
const stars=Array.from({length:70},()=>`<circle cx="${(rnd()*1920).toFixed(0)}" cy="${(rnd()*430).toFixed(0)}" r="${(.6+rnd()*1.2).toFixed(1)}" opacity="${(.2+rnd()*.5).toFixed(2)}"/>`).join('')
const rip=Array.from({length:34},(_,i)=>{const y=690+i*11.5,w=30+rnd()*150+i*4,x=960+(rnd()-.5)*(120+i*16);return `<path d="M${(x-w).toFixed(0)} ${y.toFixed(0)}h${(2*w).toFixed(0)}" opacity="${(.05+rnd()*.13).toFixed(2)}"/>`}).join('')
writeFileSync(out+'/lake.svg',svg(lin('s',[[0,'#071426'],[.6,'#12385a'],[1,'#2a5f7f']])+lin('w',[[0,'#1f4d6c'],[.35,'#0f3150'],[1,'#071627']])+rad('m',[[0,'#9cc4e4',.55],[.3,'#79acd2',.3],[1,'#5a9ac7',0]]),
 `<path fill="url(#s)" d="M0 0h1920v690H0z"/><g fill="#fff">${stars}</g><circle cx="960" cy="300" r="430" fill="url(#m)" opacity=".5"/><path fill="#123450" d="${ridge(610,52,210,5)}"/><path fill="#0b2239" d="${ridge(655,30,170,19)}"/><path fill="url(#w)" d="M0 680h1920v400H0z"/><g stroke="#cfe6f7" stroke-width="2.4" stroke-linecap="round">${rip}</g>`))
const arcs=[0,1,2,3,4].map(i=>`<circle cx="1920" cy="1080" r="${430+i*46}" opacity="${(.6-i*.11).toFixed(2)}"/><circle cx="0" cy="0" r="${300+i*46}" opacity="${(.5-i*.09).toFixed(2)}"/>`).join('')
writeFileSync(out+'/charcoal.svg',svg(rad('g',[[0,'#2b2d34'],[1,'#141519']])+`<linearGradient id="a" x2="1" y2="1"><stop stop-color="#e2bf78"/><stop offset="1" stop-color="#8d6b34"/></linearGradient>`,
 `<path fill="#141519" d="M0 0h1920v1080H0z"/><ellipse cx="960" cy="540" rx="1200" ry="760" fill="url(#g)"/><g fill="none" stroke="url(#a)" stroke-width="1.6">${arcs}</g><path d="M58 58h1804v964H58z" fill="none" stroke="#c9a45f" stroke-opacity=".34" stroke-width="1.5"/>`))
