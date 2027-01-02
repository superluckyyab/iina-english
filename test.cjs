const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const iina={sidebar:{postMessage(){}},mpv:{command(){},getNumber(){return 0}},event:{on(){}},menu:{item(){},addItem(){}},file:{exists(){return false}}}
const code=fs.readFileSync('Study.iinaplugin/main.js','utf8')
vm.runInNewContext(code+`
assert(rank('Orbit.S01E02.mp4','Orbit.S01E01.en.srt')<0)
assert(rank('Orbit.S01E02.mp4','Orbit.1x02.eng.srt')>rank('Orbit.S01E02.mp4','Orbit.1x02.zh.srt'))
assert(rank('Orbit.2020.mkv','Orbit.1990.en.srt')<0)
assert(rank('Orbit.2020.WEB-DL.mkv','Orbit.2020.BluRay.en.srt')<100)
assert(rank('Orbit.S01E02.mkv','Orbit.eng.srt')<100)
const cues=cleanCues('1\\n00:00:01,000 --> 00:00:03,000\\nHello\\n\\n2\\n00:00:01,000 --> 00:00:03,000\\n你好')
assert.equal(cues.length,1);assert.equal(cues[0].s,'Hello\\n你好')
assert.equal(cleanCues('WEBVTT\\n\\n00:01.000 --> 00:02.500\\nhi')[0].b,2.5)
assert.equal(cleanCues('[Events]\\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Hi')[0].s,'Hi')
assert.deepEqual(Object.keys(prefs).sort(),["lines","sentences","sigma"])
let saved
sync=()=>saved=JSON.stringify(B);B={subs:[],masks:[]}
applySubs({label:'en'},cues,true,false)
applySubs({label:'en'},cues,true,false)
assert.equal(JSON.parse(saved).subs.length,1)
applySubs({label:'zh'},[],true,false)
assert(!saved.includes('Hello'))
`,{iina,assert})
for(const p of ['panel','overlay'])new vm.Script(fs.readFileSync('Study.iinaplugin/'+p+'.html','utf8').split('<script>')[1].split('</script>')[0])
vm.runInNewContext(code+`
assert(rank('Orbit S03E05.mp4','Orbit S03E04.简英.ass')<0)
`,{iina,assert})
vm.runInNewContext(code+`
B={subs:cleanCues('[Events]\\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,{\\\\i1}Hello\\\\N你好\\nDialogue: 0,0:00:03.00,0:00:04.00,Default,,0,0,0,,再见\\\\NBye')}
prefs.lines='en';filtered();assert.equal(shown.map(c=>c.s).join(','),'Hello,Bye')
prefs.lines='zh';filtered();assert.equal(shown.map(c=>c.s).join(','),'你好,再见')
prefs.lines='';filtered();assert.equal(shown[0].s,'Hello\\n你好')
assert.equal(estimate('0 -120 -120 -120',B.subs),null)
`,{iina,assert})
vm.runInNewContext(code+`
assert.equal(typeof chooseSub,'function')
for(const d of [-19,16,0]){
 const p=Array.from({length:10},(_,i)=>({x:30*i+22,y:(30*i+22)*25/24+d}))
 const r=fit(p,325,true)
 assert(Math.abs(r.k-25/24)<.00001&&Math.abs(r.d-d)<.01)
 p.slice(5).forEach(v=>v.y+=20)
 assert(!fit(p,325,true))
}
assert.equal(anchors([{a:1,s:'This is the wrong episode'}],speechWords('1\\thello')).length,0)
`,{iina,assert})
const guarded={...iina,utils:{resolvePath:()=>'/test/.data/local.english.study/x',exec:async path=>{
 assert.equal(path,'/usr/bin/xattr')
 return {status:0,stdout:'com.apple.quarantine\n'}
}}}
vm.runInNewContext(code+`
;(async()=>{
 await assert.rejects(invoke('subs',[]),/unavailable/)
 assert(disabledTools.has('subs'))
 iina.utils.exec=()=>{throw Error('unexpected retry')}
 await assert.rejects(invoke('subs',[]),/unavailable/)
 B={subs:[{a:1,b:2,s:'Hello'}],masks:[]}
 prefs.lines='off';filtered();assert.equal(shown[0].s,'Hello')
})()`,{iina:guarded,assert,setTimeout,clearTimeout}).catch(e=>{console.error(e);process.exitCode=1})
const manifest=JSON.parse(fs.readFileSync('Study.iinaplugin/Info.json'))
assert.deepEqual(manifest.permissions,['file-system','video-overlay'])
assert(!manifest.allowedDomains)
for(const name of ['main.js','panel.html','overlay.html']){
 assert.doesNotMatch(fs.readFileSync('Study.iinaplugin/'+name,'utf8'),/https?:|iina\.http|opensubtitles|commons|online|titleQuery|apiKey|u\.open\(|fetch\(|XMLHttpRequest|WebSocket|联网|官网/i)
}
vm.runInNewContext(code+';assert.deepEqual(Object.keys(prefs).sort(),["lines","sentences","sigma"]);assert.equal(prefs.lines,"")',{assert,iina:{...iina,file:{exists:()=>true,read:()=>JSON.stringify({online:true,providers19:true,lines:'en'})}}})
vm.runInNewContext(code+`
for(let n=1;n<=22;n++){
 const e=String(n).padStart(2,'0'),v='Orbit.Show (2009) - S09E'+e+' (1080p WEB-DL x265 Team).mkv'
 const score=rank(v,'Orbit Show S09E'+e+' Title.简英.ass')
 assert(score>rank(v,'Orbit Show S09E'+e+'.en.srt')&&score>100)
 assert(rank(v,'Other S09E'+e+'.简英.ass')<0)
 assert(rank(v,'Orbit Show S08E'+e+'.简英.ass')<0)
}
`,{assert,iina})
assert.doesNotMatch(code,/\bf\.(write|delete|move|trash|mkdir)|@tmp|localStorage|preferences\.set/)
for(const name of ['Subs.c','Anchor.cpp','Energy.h'])assert.doesNotMatch(fs.readFileSync(name,'utf8'),/\b(fopen|open|unlink|rename|mkdir|remove|freopen|creat)\s*\(/)
