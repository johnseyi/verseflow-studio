// Optional local regression checks. Run with Node.js 22.18+.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {parser,spoken,Scripture,splitKey} from './web/engine.js'
import {merge} from './web/storage.js'
const read=name=>JSON.parse(readFileSync(new URL('./web/'+name+'.json',import.meta.url)))
const books=read('books')
const parse=parser(books)
assert.equal(books.length,66)
for(const [name,count] of [['KJV',31102],['WEB',31098],['BSB',31086]]){
 const rows=read(name)
 assert.equal(Object.keys(rows).length,count)
 for(const [key,text] of Object.entries(rows)){
   assert.ok(text.length)
   const r=parse(key)
   const {book,chapter,verse}=splitKey(key)
   assert.equal(r?.book,book,key)
   assert.equal(r.chapter,chapter,key)
   assert.equal(r.verse,verse,key)
 }
 console.log(name,count,'typed references verified')
}
let bible=new Scripture(read('KJV'))
for(const name of books){
 const voice=name.toLowerCase().replace(/^\d/,d=>['','first','second','third'][+d])+' chapter one verse one'
 assert.equal(bible.resolve(parse(voice,true))[0],name+' 1:1',voice)
}
for(const [text,key] of [
 ['turn to john chapter three verse sixteen','John 3:16'],
 ['psalm one hundred nineteen verse one hundred and five','Psalms 119:105'],
 ['romans eight twenty eight','Romans 8:28'],
 ['first corinthians chapter thirteen verse for','1 Corinthians 13:4'],
 ['jude verse three','Jude 1:3'],
 ['psalm twenty three the first one','Psalms 23:1']
])assert.equal(bible.resolve(parse(text,true))[0],key)
const last=parse('John 3:16')
assert.equal(spoken('romans chapter and verse twenty eight','',parse,last),null)
assert.equal(bible.resolve(spoken('song twenty three verse one','',parse,last))[0],'Psalms 23:1')
assert.equal(bible.resolve(spoken('romans chapter and verse twenty eight','romans chapter eight verse twenty eight',parse,last))[0],'Romans 8:28')
assert.equal(bible.resolve(spoken('verse seventeen','',parse,last))[0],'John 3:17')
assert.equal(spoken('the lord is my shepherd','john chapter three verse sixteen',parse,last),null)
assert.deepEqual(bible.resolve(parse('John 3:16-18')),['John 3:16','John 3:17','John 3:18'])
assert.deepEqual(bible.resolve(parse('John 3:99')),[])
assert.equal(bible.resolve(parse('Psalm 23')).length,6)
for(const [words,ref] of [['for god so loved the world','John 3:16'],['the large is my shepherd i shall not want','Psalms 23:1'],['valley of the shadow of death','Psalms 23:4'],['be still and know','Psalms 46:10']]){
 assert.equal(bible.search(words,true)[0],ref)
}
const batch=merge(books,{},'John 3:16-18\tTest paragraph\nLuke 1:1\tTest verse')
assert.equal(new Scripture(batch).resolve(parse('John 3:17'))[0],'John 3:16-18')
assert.throws(()=>merge(books,batch,'John 3:16\tTest conflict'))
console.log('PASS · 66 book names, spoken numbers, phrases, chapter, range, follow-up, invalid references and import')
