const {mpv:m,file:f,sidebar:s,overlay:o,event,menu,utils:u}=iina
let path='',key,B,playing,loop=false,ready=false,edit=false,filter=false
const num=k=>m.getNumber(k),now=()=>num('time-pos'),delay=()=>num('sub-delay')||0
const send=(v,k,x)=>v.postMessage(k,{value:encodeURIComponent(JSON.stringify(x))})
const localeFile='@data/interface-language.txt'
let zh=typeof f!=='undefined'&&f.exists(localeFile)&&f.read(localeFile,{})==='zh'
const tr=(en,cn)=>zh?cn:en

const settings='@data/reader18.json'
function read(file,fallback){
 try{return f.exists(file)?JSON.parse(f.read(file,{})):fallback}catch(e){return fallback}
}
const prefs=read(settings,{sentences:false,online:false,sigma:65})
const note=x=>send(s,'note',x)
function save(){f.write(key,JSON.stringify(B));sync()}
function sync(){
 if(!B)return
 send(s,'book',{...B,identity,options:choices.map(x=>x.label),prefs,zh,loop,edit})
 send(o,'boxes',{boxes:B.masks,edit,ratio:num('dwidth')/num('dheight')||1.777})
 o.setClickable(edit);o.show()
}
function blur(){
 if(filter){m.command('vf',['remove','@studyglass']);filter=false}
 let hw=m.getString('hwdec-current')||'',g=hw&&hw!='no'&&!hw.endsWith('-copy')?'hwdownload,format=nv12,':''
 let i=0
 for(let b of B.masks.filter(b=>b.on)){
 let [x,y,w,h]=b.r.map((n,j)=>2*Math.floor(n*num(j%2?'height':'width')/2))
 if(!w||!h)continue
 g+='split[a'+i+'][b'+i+'];[a'+i+']crop='+w+':'+h+':'+x+':'+y+',gblur=sigma='+prefs.sigma+'[c'+i+'];[b'+i+'][c'+i+']overlay='+x+':'+y+','
 i++
 }
 if(i){g=g.slice(0,-1);m.command('vf',['add','@studyglass:lavfi=graph=%'+g.length+'%'+g]);filter=true}
}
function parse(t){
 let clock=x=>x.replace(',','.').split(':').reduce((a,b)=>a*60+(+b),0)
 return t.replace(/\r/g,'').split(/\n\s*\n/).map(p=>{
 let r=p.match(/([\d:.,]+)\s*-->\s*([\d:.,]+).*\n([\s\S]+)/)
 if(r)return {a:clock(r[1]),b:clock(r[2]),s:r[3].replace(/<[^>]+>/g,'').trim()}
 let q=p.match(/^Dialogue:\s*[^,]*,([^,]+),([^,]+),(?:[^,]*,){6}(.*)/m)
 if(q)return {a:clock(q[1]),b:clock(q[2]),s:q[3].replace(/\{[^}]*\}/g,'')}
 }).filter(c=>c&&c.b>c.a)
}
function binary(name){return u.resolvePath('@data/x').replace(/\.data\/local.english.study\/x$/,'local.english.study.iinaplugin/'+name)}

let choices=[],scanId=0,sourceSid=-1
const stem=s=>s.split('/').pop().replace(/\.[^.]+$/,'')
const word=s=>s.toLowerCase().normalize('NFKC').replace(/[^a-z0-9\u3400-\u9fff]+/g,' ').trim()
function profile(name){
 const n=word(stem(name)),ep=n.match(/\b(?:s(\d+) *e|(\d+)x)(\d+)\b/)
 const title=n.split(/\b(?:s\d+ *e\d+|\d+x\d+|(?:19|20)\d\d|\d{3,4}p|bluray|web ?dl|webrip|hdtv|x26[45]|en|eng|english|zh|chs|cht|chi|zho|chinese|简体|双语|中英|中英双语)\b/)[0].trim()
 return {title:title||n,ep:ep?(+(ep[1]||ep[2]))+'x'+(+ep[3]):'',year:n.match(/\b(?:19|20)\d\d\b/)?.[0],version:n.match(/\b(?:bluray|web ?dl|webrip|hdtv|extended|remastered|directors cut)\b/)?.[0],n}
}
function langScore(s){
 const n=word(s)
 return /双语|中英|bilingual/.test(n)||/\b(en|eng) (zh|chs|cht)\b/.test(n)?35:/\b(en|eng|english)\b/.test(n)?30:/\b(zh|chi|zho|cht|chs|chinese)\b|中文/.test(n)?5:10
}
function rank(video,file){
 const v=profile(video),a=profile(file)
 if(v.ep&&a.ep&&v.ep!==a.ep||v.year&&a.year&&v.year!==a.year)return -1
 if(a.title!==v.title||a.ep!==v.ep||v.version&&a.version&&v.version!==a.version||v.year&&!a.year)return 0
 return 100+langScore(file)+(a.n===v.n||a.n.startsWith(v.n+' ')?8:0)+(v.version&&v.version===a.version?8:0)
}
function cleanCues(text){
 const rows=parse(text.replace(/^\uFEFF/,'').replace(/\r/g,'').replace(/\nDialogue:/gi,'\n\nDialogue:').replace(/\{[^}]*\}/g,'').replace(/\\[Nn]/g,'\n')).sort((a,b)=>a.a-b.a)
 const result=[]
 for(let c of rows){
 if(!c.s||c.a<0||!Number.isFinite(c.b)||c.b>=86400)continue
 const prev=result[result.length-1]
 if(prev&&Math.abs(prev.a-c.a)<.12&&Math.abs(prev.b-c.b)<.25){
 prev.s=Array.from(new Set((prev.s+'\n'+c.s).split('\n').map(x=>x.trim()).filter(Boolean))).join('\n')
 prev.b=Math.max(prev.b,c.b)
 }else result.push(c)
 }
 return result
}
const tracks=()=> (m.getNative('track-list')||[]).filter(t=>t.type==='sub')
const currentSid=()=>num('sid')||0
async function commons(query){
 const res=await iina.http.get('https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&action=query&'+query,{headers:{'User-Agent':'EnglishStudy/1.8 (https://github.com/superluckyyab/iina-english)'}})
 if(res.statusCode!==200||!res.data?.query)throw Error()
 return res.data.query
}
async function readChoice(row,id){
 let text
 if(row.remote){
 if(!prefs.online)return []
 const data=await commons('prop=revisions&rvprop=content&rvslots=main&pageids='+row.remote)
 text=data.pages[0].revisions[0].slots.main.content
 }else if(row.file)text=f.read(row.file,{})
 else{
 const tmp='@tmp/sub-'+Date.now()+'-'+Math.random()
 const r=await u.exec(binary('subs'),[path,String(row.track['ff-index']),u.resolvePath(tmp)])
 if(r.status)throw Error()
 text=f.read(tmp,{});f.delete(tmp)
 }
 if(id!==scanId)return []
 return cleanCues(text)
}
function applySubs(row,cues,manual,select){
 playing=null;B.subs=cues;B.subName=row.label;B.subManual=manual
 if(select){
 if(row.track)m.command('set',['sid',String(row.track.id)])
 else{
 let file=row.file
 if(row.remote||row.cached){
 const tmp='@tmp/study-'+identity+'-'+Date.now()+'.srt'
 const fmt=t=>new Date(t*1000).toISOString().slice(11,23).replace('.',',')
 f.write(tmp,cues.map((q,i)=>(i+1)+'\n'+fmt(q.a)+' --> '+fmt(q.b)+'\n'+q.s.replace(/[{}]/g,'')).join('\n\n'))
 file=u.resolvePath(tmp)
 }
 m.command('sub-add',[file,'select'])
 }
 }
 sourceSid=currentSid();save();note('')
}
async function chooseSub(row,manual=true,select=true,id=++scanId){
 if(!row)return false
 try{
 const cues=await readChoice(row,id)
 if(id!==scanId||!cues.length)throw Error()
 applySubs(row,cues,manual,select);return true
 }catch(e){if(manual&&id===scanId)note(tr('Subtitle unavailable','字幕不可用'));return false}
}
async function findSubs(force=false){
 const id=++scanId,book=B
 choices=[];sourceSid=currentSid()
 sync();if(!path.startsWith('/'))return
 const dir=path.slice(0,path.lastIndexOf('/')),seen=new Set()
 function add(file,track){
 if(!file?.startsWith('/')||!(/\.(srt|ass|ssa|vtt)$/i.test(file))||seen.has(file))return
 const score=rank(path,file)
 if(score<0)return
 seen.add(file);choices.push({file,track,label:file.slice(file.lastIndexOf('/')+1),score:score+(track?2:0)})
 }
 for(const t of tracks()){
 if(t.external)add(t['external-filename'],t)
 else if(!/pgs|dvd|vobsub|dvb/i.test(t.codec||'')){
 const label='#'+t.id+' '+(t.lang||'')+' '+(t.title||'')
 choices.push({track:t,label,score:100+langScore(label)})
 }
 }
 function files(p){try{return f.list(p,{})||[]}catch(e){return []}}
 const root=files(dir)
 for(const item of root){
 if(!item.isDir)add(dir+'/'+item.filename)
 else if(/^(subs?|subtitles?|captions?|字幕|english|en|外挂字幕)$/i.test(item.filename)){
 const sub=dir+'/'+item.filename
 for(const x of files(sub)){
 if(!x.isDir)add(sub+'/'+x.filename)
 else if(/^(en|english|zh|chs|chinese)$/i.test(x.filename))for(const y of files(sub+'/'+x.filename))if(!y.isDir)add(sub+'/'+x.filename+'/'+y.filename)
 }
 }
 }
 choices.sort((a,b)=>b.score-a.score||Number(!!b.track?.selected)-Number(!!a.track?.selected))
 sync()
 if(B.subs.length&&(!force||B.subManual!==false)){
 const match=choices.find(r=>r.label===B.subName)
 if(!force&&!match?.track?.selected&&(B.subManual===true||!sourceSid)){
 applySubs(match||{cached:true,label:B.subName||tr('Saved subtitles','已保存字幕')},B.subs,B.subManual,true)
 }else{save()}
 return
 }
 for(const row of choices){
 if(row.score<100||id!==scanId)break
 if(choices.filter(x=>x.score===row.score).length>1&&!choices.some(x=>x.score===row.score&&x.track?.selected)){
 note(tr('Multiple matches · choose a subtitle','多个匹配，请手选字幕'));return
 }
 if(await chooseSub(row,false,!row.track?.selected,id))return
 }
 if(!prefs.online||id!==scanId||B.subs.length)return
 const base=stem(path).replace(/_/g,' ').trim()
 if(/(?:token|password|secret|apikey|bearer|[a-f0-9]{24})/i.test(base)||!/^[\p{L}\p{N} .(),'-]{3,100}$/u.test(base))return
 try{
 const data=await commons('list=allpages&apnamespace=102&aplimit=100&apprefix='+encodeURIComponent(base.charAt(0).toUpperCase()+base.slice(1)))
 if(id!==scanId||B!==book||!prefs.online)return
 const remote=[]
 for(const p of data.allpages){
 const hit=p.title.match(/^TimedText:(.+)\.[^.]+\.(en|zh|zh-hans|zh-hant)\.(srt|vtt)$/i)
 if(hit&&rank(path,hit[1]+'.mp4')>=0)remote.push({label:p.title,remote:p.pageid,exact:word(hit[1])===word(base),score:langScore(hit[2])})
 }
 remote.sort((a,b)=>b.score-a.score)
 choices.push(...remote);sync()
 const exact=remote.filter(x=>x.exact)
 if(exact.length&&exact[0].score!==exact[1]?.score)await chooseSub(exact[0],false,true,id)
 else note(remote.length?tr('Choose a subtitle','请选择字幕'):tr('No Commons matches','Commons 未找到匹配'))
 }catch(e){if(id===scanId)note(tr('Commons unavailable','无法访问 Commons'))}
}
let identity='',seekingUntil=0
function load(){
 path=m.getString('path')||''
 const safe=path.startsWith('/')?path:path.split(/[?#]/)[0].replace(/(\/\/)[^/]*@/,'$1')
 const hash=n=>Array.from(safe).reduce((a,c)=>Math.imul(a^c.codePointAt(0),n)>>>0,2166136261).toString(16)
 identity=hash(16777619)+'-'+hash(65599)
 key='@data/reader18-'+identity+'.json'
 B=read(key,{subs:[],masks:[]})
 playing=null;edit=false;note('');blur();findSubs()
}
function seek(t){seekingUntil=Date.now()+200;m.command('seek',[String(Math.max(0,t)),'absolute+exact'])}
function act(x){
 if(!B)return
 switch(x.k){
 case 'locale':zh=!zh;f.write(localeFile,zh?'zh':'en');setMenu();menu.forceUpdate();break
 case 'online':case 'sentences':
 prefs[x.k]=!prefs[x.k];f.write(settings,JSON.stringify(prefs))
 if(x.k==='online')findSubs()
 else playing=null
 break
 case 'search':note('');findSubs(true);return
 case 'pick':chooseSub(choices[x.i]);return
 case 'import':{
 const book=B
 u.chooseFile(tr('Choose subtitles','选择字幕'),{allowedFileTypes:['srt','vtt','ass','ssa']}).then(p=>{
 if(B===book&&p)chooseSub({file:p,label:p.split('/').pop()})
 });return}
 case 'loop':loop=!loop;break
 case 'play':{
 const cue=B.subs[x.i]
 if(!cue||x.identity!==identity)return
 playing=prefs.sentences?cue:null
 seek(cue.a+delay());m.set('pause',false);return}
 case 'edit':edit=!edit;break
 case 'masks':B.masks=x.v;blur();if(m.getFlag('pause'))seek(now());save();return
 }
 sync()
}
function init(){
 if(ready)return
 ready=true;s.loadFile('panel.html');o.loadFile('overlay.html')
 s.onMessage('ready',sync);s.onMessage('act',act)
 setTimeout(()=>{o.onMessage('ready',sync);o.onMessage('act',act);sync()},250)
 setInterval(()=>{
 if(!B)return
 const sid=currentSid()
 if(sid!==sourceSid){
 sourceSid=sid;playing=null
 const track=tracks().find(v=>v.id===sid)
 if(!track)scanId++
 else if(!track.external||track['external-filename']?.startsWith('/'))chooseSub({track,file:track['external-filename'],label:track['external-filename']?.split('/').pop()||track.title||track.lang||'#'+sid},true,false)
 }
 const t=now()-delay()
 if(playing&&Date.now()>seekingUntil&&t>=playing.b){if(loop)seek(playing.a+delay());else{playing=null;m.set('pause',true)}}
 send(s,'tick',t)
 },150)
}
function setMenu(){
 if(menu.removeAllItems)menu.removeAllItems()
 menu.addItem(menu.item(tr('Open Study','打开学习侧栏'),()=>{init();s.show();sync()},{}))
}
setMenu()
event.on('iina.window-loaded',init)
event.on('iina.file-loaded',()=>{init();load();setTimeout(()=>s.show(),500)})
