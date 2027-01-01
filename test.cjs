const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert')
const ctx={iina:{event:{on(){}},menu:{item(){},addItem(){}}},assert}
vm.runInNewContext(fs.readFileSync('Study.iinaplugin/main.js','utf8')+`
B={masks:[{on:true,id:'1',r:[0,.7,1,.1]},{on:false,id:'2',r:[0,.3,1,.1]},{on:true,id:'3',r:[0,.1,1,.1]}],source:'all'}
assert.deepStrictEqual(regions().map(r=>r[1]),[.1,.7])
B.source='2';assert.deepStrictEqual(regions(),[[0,.3,1,.1]])
B.source='time';assert.strictEqual(regions().length,0)
assert(similar('Hello, how are you today?','Hello how are you today!'))
assert(!similar('Hello','Goodbye'))
`,ctx)
vm.runInNewContext(`
const ln=(s,y)=>({s,r:[.32,y,.36,.055],q:.7,sharp:.4})
const at=(t,en,zh)=>linePair({t,lines:[en&&ln(en,.87),zh&&ln(zh,.76)].filter(Boolean)})
const cues=[at(0,'I can swim.','我会游泳。'),at(.5,'I can swim','我会游泳。'),at(1),at(1.5,'I can swim.','我会游泳。'),at(2,'We can run.','我们会跑。'),at(2.5,'We can run.','我们会跑。')]
let gs=stable(cues)
assert.strictEqual(gs.length,2)
assert.strictEqual(gs[0].length,3)
assert(bestLine(gs[0],'zh').r[1]<bestLine(gs[0],'en').r[1])
assert.strictEqual(stable([at(0,'Noise'),at(.5),at(1)]).length,0)
assert.strictEqual(stable([at(0,null,'你好'),at(.5,null,'你好'),at(1,null,'再见'),at(1.5,null,'再见')]).length,2)
assert.strictEqual(stable([at(0,'12:34'),at(.5,'12:34')]).length,0)
assert.strictEqual(linePair({t:1,lines:[{s:'LOGO',q:1,r:[.01,.03,.1,.03],sharp:.1}]}).en,undefined)
`,ctx)
vm.runInNewContext(`
const region=(s,q,t)=>linePair({t,lines:[{s,q,r:[.32,.78,.36,.05],sharp:.6,edges:[11,19,22,31]}]})
const missing=stable(align([region('',0,0),region('',0,.5),region('',0,1)]))
assert.strictEqual(missing.length,1)
assert.strictEqual(bestLine(missing[0],'line1').s,'')
assert.strictEqual(stable(align([region('Totally wrong',.05,0),region('Unrelated text',.02,.5)])).length,1)
assert.strictEqual(align([region('Hello',.5,0),region('',0,.5)])[1].en.s,'')
`,ctx)
vm.runInNewContext(`
const first=at(0,'Hello, how are you today?', '你好，今天怎么样？')
const second=at(1,'I am studying English.', '我在学英语。')
for(const x of [first,second])for(const k of ['en','zh'])x[k].edges=[30,40,50]
assert.strictEqual(stable([first,{...first,t:.25},{t:.5},second,{...second,t:1.25}]).length,2)
assert.strictEqual(validImage('broken'),false)
`,ctx)
vm.runInNewContext(`
assert(validImage('/9j/'+ 'A'.repeat(312) +'/9k='))
assert(!validImage('/9j/'+ 'A'.repeat(316)))
`,ctx)
const keys={}
let pos=2010
const hot={iina:{input:{PRIORITY_HIGH:10,normalizeKeyCode:x=>x,getAllKeyBindings:()=>({}),onKeyDown:(k,fn)=>keys[k]=fn},mpv:{getNumber:()=>pos},menu:ctx.iina.menu,event:ctx.iina.event},assert}
vm.runInNewContext(fs.readFileSync('Study.iinaplugin/main.js','utf8')+`
B={};sync=()=>{};let marks=[];card=(a,b)=>marks.push([a,b])
`,hot)
const split=keys['Ctrl+Shift+k']
split({isRepeat:false});pos+=.3;split({isRepeat:true});pos+=.2;split({isRepeat:false})
vm.runInNewContext("editing=true",hot);pos++;split({isRepeat:false})
vm.runInNewContext("assert.deepStrictEqual(marks,[[2010,2010.5]])",hot)
const db=new Map()
const lib={assert,iina:{file:{exists:k=>db.has(k),read:k=>db.get(k),write:(k,v)=>db.set(k,v)},menu:ctx.iina.menu,event:ctx.iina.event}}
vm.runInNewContext(fs.readFileSync('Study.iinaplugin/main.js','utf8')+`
sync=()=>{}
path='/a/same.mp4';library();const first=key;B.cards.push({voice:'zh',img:'full-frame'});save()
path='/b/same.mp4';library();assert.notEqual(key,first);save()
path='/a/same.mp4';library();assert.equal(key,first);assert(!B.cards[0].img);save()
path='https://guest:secret@media.example/title?token=secret';library();const streamKey=key;save()
path='https://media.example/title?token=b';library();assert.equal(streamKey,key)
`,lib)
assert(![...db.values()].join('').includes('secret'))
// Rebuild from external storage in an empty local library, then import a copy for a moved file.
lib.iina.file.list=dir=>Array.from(db.keys()).filter(k=>k.startsWith(dir+'/')).map(k=>({filename:k.slice(dir.length+1)}))
vm.runInNewContext(`
prefs.folder='/external';path='/video/a/clip.mp4';library()
const original=identity
const backup={studyOwner:'test',masks:[],cards:[{a:1,b:2,s:'hello',en:{img:'YWJj'}}],subs:[{a:1,b:2,s:'hello'}],source:'all'}
const ext='/external/clip.mp4-'+identity+'.study.json'
f.write(ext,JSON.stringify(backup))
f.write(catalog,'{}')
library()
assert.equal(B.cards[0].en.img,'YWJj')
assert.equal(B.subs[0].s,'hello')
path='/video/b/clip.mp4';library()
assert.notEqual(original,identity);assert(!B.cards.length)
assert(restore(Object.values(outside)[0],true))
library();assert.equal(B.cards[0].s,'hello')
assert.notEqual(B.studyOwner,backup.studyOwner)
assert.equal(f.read(ext),JSON.stringify(backup))
assert(!validBook({...backup,cards:[{a:1,b:2,img:'\" onerror='}]}))
assert(!validBook({...backup,masks:[{name:'bad',r:[1,1,1,'bad']}]}))
assert(!validBook(null))
`,lib)
vm.runInNewContext(`
const speechClip={voice:'en',a:2,b:4,s:'spoken',track:1}
B={cards:[{...speechClip,track:2,s:'other'},speechClip,{a:2,b:4,s:'file'}]}
assert.equal(captionText(1,1,true),'')
assert.equal(captionText(2,1,true),'spoken')
assert.equal(captionText(3,2,true),'other')
assert.equal(captionText(4,1,true),'')
preview={clip:speechClip,until:6}
assert.equal(captionText(4.2,1,false),'spoken')
assert.equal(captionText(4.3,1,true),'')
assert.equal(captionText(4.4,1,false),'')
prefs.transcript=false
assert.equal(captionText(3,1,false),'spoken')
prefs.captions=false
assert.equal(captionText(3,1,false),'')
prefs.captions=true;playing=speechClip
assert.equal(captionText(2.3,2,false),'spoken')
`,lib)
