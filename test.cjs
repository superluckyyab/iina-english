const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const iina={sidebar:{postMessage(){}},mpv:{getNumber(){return 0}},event:{on(){}},menu:{item(){},addItem(){}},file:{exists(){return false}}}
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
assert(!prefs.online)
let saved
save=()=>saved=JSON.stringify(B);B={subs:[],masks:[]}
applySubs({label:'en'},cues,true,false)
applySubs({label:'en'},cues,true,false)
assert.equal(JSON.parse(saved).subs.length,1)
applySubs({label:'zh'},[],true,false)
assert(!saved.includes('Hello'))
`,{iina,assert})
for(const p of ['panel','overlay'])new vm.Script(fs.readFileSync('Study.iinaplugin/'+p+'.html','utf8').split('<script>')[1].split('</script>')[0])
