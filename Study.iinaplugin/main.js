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
// A previous opt-in only covered Commons.
if(!prefs.providers19){prefs.online=false;prefs.providers19=true}
const note=x=>send(s,'note',x)
function save(){f.write(key,JSON.stringify(B));sync()}
function sync(){
 if(!B)return
 send(s,'book',{...B,subs:prefs.lines==="off"?shown.map(({a,b})=>({a,b,s:""})):shown,sd:delay(),ad:audio(),identity,queryName,files:choices.map(r=>!!r.file),options:choices.map(x=>x.label),prefs,zh,loop,edit})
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
 if(/^Dialogue:/im.test(t))return t.split(/\r?\n/).filter(v=>/^Dialogue:/i.test(v)).map(v=>{
 const fields=v.split(',')
 return {a:clock(fields[1]||''),b:clock(fields[2]||''),s:fields.slice(9).join(',').replace(/\{[^}]*\}/g,'').replace(/\\[Nn]/g,'\n').replace(/\\h/g,' ').trim()}
 }).filter(c=>c.s&&c.b>c.a)
 return t.replace(/\r/g,'').split(/\n\s*\n/).map(p=>{
 let r=p.match(/([\d:.,]+)\s*-->\s*([\d:.,]+).*\n([\s\S]+)/)
 if(r)return {a:clock(r[1]),b:clock(r[2]),s:r[3].replace(/<[^>]+>/g,'').trim()}
 }).filter(c=>c&&c.b>c.a)
}
function visibility(){
 const flag=prefs.lines==='off'?'no':'yes'
 m.command('set',['sub-visibility',flag])
 if(flag==='no'){
 if(!B.hiding){B.secondVisible=m.getFlag('secondary-sub-visibility');B.hiding=true}
 m.command('set',['secondary-sub-visibility','no'])
 }else if(B.hiding){
 m.command('set',['secondary-sub-visibility',B.secondVisible===false?'no':'yes']);delete B.hiding
 }
}
const disabledTools=new Set()
function helperError(name){
 return new Error(name+tr(' unavailable · check local build and macOS trust',' 不可用，请检查本机构建及系统信任'))
}
async function invoke(name,args){
 if(disabledTools.has(name))throw helperError(name)
 let timer
 const execute=async()=>{
 const path=binary(name)
 const flags=await u.exec('/usr/bin/xattr',[path])
 if(flags.status!==0||String(flags.stdout).includes('com.apple.quarantine'))throw helperError(name)
 if(disabledTools.has(name))throw helperError(name)
 const r=await u.exec(path,args)
 if(!r||r.status<0||r.status>=126)throw helperError(name)
 return r
 }
 try{
 return await Promise.race([execute(),new Promise((_,fail)=>{timer=setTimeout(()=>fail(helperError(name)),45000)})])
 }catch(e){disabledTools.add(name);throw helperError(name)}
 finally{clearTimeout(timer)}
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
 return /双语|中英|简英|繁英|bilingual/.test(n)||/\b(en|eng) (zh|chs|cht)\b/.test(n)?35:/\b(en|eng|english)\b/.test(n)?30:/\b(zh|chi|zho|cht|chs|chinese)\b|中文/.test(n)?5:10
}
function rank(video,file){
 const v=profile(video),a=profile(file)
 if(v.ep&&a.ep&&v.ep!==a.ep||v.year&&a.year&&v.year!==a.year)return -1
 if(a.title!==v.title||a.ep!==v.ep||v.version&&a.version&&v.version!==a.version||v.year&&!a.year)return 0
 return 100+langScore(file)+(a.n===v.n||a.n.startsWith(v.n+' ')?8:0)+(v.version&&v.version===a.version?8:0)
}
function cleanCues(text){
 const rows=parse(text.replace(/^\uFEFF/,'').replace(/\r/g,'')).sort((a,b)=>a.a-b.a)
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
 const res=await iina.http.get('https://commons.wikimedia.org/w/api.php?format=json&formatversion=2&action=query&'+query,{headers:{'User-Agent':'EnglishStudy/1.9 (https://github.com/superluckyyab/iina-english)'}})
 if(res.statusCode!==200||!res.data?.query)throw Error()
 return res.data.query
}
async function readChoice(row,id){
 let text
 if(row.remote){
 if(!prefs.online)return []
 const data=await commons('prop=revisions&rvprop=content&rvslots=main&pageids='+row.remote)
 text=data.pages[0].revisions[0].slots.main.content
  }else if(row.file){
 for(const encoding of ['utf8','utf16','GB_18030_2000']){
 try{
 const raw=f.read(row.file,{encoding})
 if(typeof raw==='string'&&/Dialogue:|-->/i.test(raw)){text=raw;break}
 }catch(e){}
 }
 if(!text)throw Error('encoding')
 }
 else{
 const tmp='@tmp/sub-'+Date.now()+'-'+Math.random()
 const r=await invoke('subs',[path,String(row.track['ff-index']),u.resolvePath(tmp)])
 if(r.status)throw Error()
 text=f.read(tmp,{});f.delete(tmp)
 }
 if(id!==scanId)return []
 return cleanCues(text)
}
function applySubs(row,cues,manual,select){
 playing=null;B.subs=cues;B.subName=row.label;B.subManual=manual
 job++;undo={};filtered()
 if(select||prefs.lines||rate()!==1)display()
 else visibility()
 const saved=B.offsets?.[trackKey()]
 if(saved!=null||B.offsets)m.command('set',['sub-delay',String(saved||0)])
 sourceSid=currentSid();save()
}
let shown=[],undo={},job=0
const audio=()=>num('audio-delay')||0
const trackKey=()=>JSON.stringify([B.subName,B.subs.length,B.subs[0]?.s])
const rate=()=>B.rates?.[trackKey()]||1
function filtered(){
 const mode=prefs.lines==='off'?'':prefs.lines
 const k=rate()
 shown=B.subs.map(c=>({...c,a:c.a*k,b:c.b*k,s:c.s.split('\n').filter(line=>{
 const han=/[\u3400-\u9fff]/.test(line)
 return !mode||(mode==='zh'?han:!han&&/[a-z]/i.test(line))
 }).join('\n')})).filter(c=>c.s)
}
function display(){
 filtered()
 const old=tracks().filter(t=>t['external-filename']?.split('/').pop()?.startsWith('study-'+identity+'-'))
 if(shown.length){
 const tmp='@tmp/study-'+identity+'-'+Date.now()+'.srt'
 const fmt=t=>new Date(t*1000).toISOString().slice(11,23).replace('.',',')
 f.write(tmp,shown.map((q,i)=>(i+1)+'\n'+fmt(q.a)+' --> '+fmt(q.b)+'\n'+q.s.replace(/[{}]/g,'')).join('\n\n'))
 m.command('sub-add',[u.resolvePath(tmp),'select'])
 visibility()
 }else m.command('set',['sid','no'])
 for(const t of old)m.command('sub-remove',[String(t.id)])
 sourceSid=currentSid()
 note(shown.length?'':tr('No lines in this language','该语言无字幕'))
}
function offset(k,v,remember=true,slope=rate()){
 const old=rate();if(k==="sub")undo.rate=old
 if(!Number.isFinite(v)||Math.abs(v)>600)return
 job++
 if(remember)undo[k]=k==='sub'?delay():audio()
 m.command('set',[k+'-delay',String(Math.round(v*1000)/1000)])
 if(k==="sub"&&slope!==old){playing=null;B.rates=B.rates||{};B.rates[trackKey()]=slope;display()}
 if(k==='sub'){B.offsets=B.offsets||{};B.offsets[trackKey()]=v}
 save()
}
function estimate(text,cues){
 const votes=[]
 for(const row of text.trim().split('\n')){
 const [start,...db]=row.split(' ').map(Number)
 const sorted=db.slice().sort((a,b)=>a-b),hi=sorted[Math.floor(db.length*.92)],lo=sorted[Math.floor(db.length*.15)]
 if(!db.length||hi< -65||hi-lo<8)continue
 const y=db.map(x=>+(x>Math.max(hi-19,lo+6)))
 const mask=new Uint8Array(db.length+400)
 for(const c of cues)mask.fill(1,Math.max(0,Math.round(c.a*20)-start+200),Math.max(0,Math.round(c.b*20)-start+200))
 const scores=[]
 for(let d=-200;d<=200;d++){
 let a=0,b=0,ab=0,n=y.length
 for(let i=0;i<n;i++){const x=mask[i+200-d];a+=x;b+=y[i];ab+=x*y[i]}
 scores.push({d,r:(n*ab-a*b)/Math.sqrt((n-a)*a*(n-b)*b||1)})
 }
 scores.sort((a,b)=>b.r-a.r)
 const best=scores[0]
 if(best.r>.42&&best.r-scores.find(x=>Math.abs(x.d-best.d)>12).r>.09){
 const edges=[]
 for(let i=1;i<y.length;i++)if(y[i]&&!y[i-1])edges.push(i)
 const offsets=[]
 for(let i=1;i<mask.length;i++)if(mask[i]&&!mask[i-1]){
 const expected=i-200+best.d
 const near=edges.filter(j=>Math.abs(j-expected)<=6)
 if(near.length)offsets.push(near[0]-expected)
 }
 offsets.sort((a,b)=>a-b)
 votes.push(best.d+(offsets.length>=3?offsets[Math.floor(offsets.length/2)]:0))
 }
 }
 votes.sort((a,b)=>a-b)
 if(votes.length<3||votes.at(-1)-votes[0]>7||Math.abs(votes[Math.floor(votes.length/2)])>=199)return null
 return votes[Math.floor(votes.length/2)]/20
}
const words=s=>s.toLowerCase().replace(/['’]/g,'').match(/[a-z]+/g)||[]
function speechWords(text){
 const result=[]
 for(const row of text.split('\n')){
 const [t,part]=row.split('\t')
 if(!part)continue
 const w=words(part)[0]
 if(!w)continue
 if(!/^\s/.test(part)&&result.length)result[result.length-1].w+=w
 else result.push({t:+t,w})
 }
 return result
}
// Find distinctive cue beginnings using ordered word overlap, allowing insertions.
function anchors(cues,tokens){
 const index=new Map(),out=[]
 tokens.forEach(({w},i)=>{if(!index.has(w))index.set(w,[]);index.get(w).push(i)})
 for(const c of cues){
 const target=words(c.s).slice(0,9)
 if(target.length<4)continue
 const hits=[]
 for(const i of index.get(target[0])||[]){
 let j=i,score=0
 for(const w of target){
 for(let k=j;k<j+3&&k<tokens.length;k++)if(tokens[k].w===w){j=k+1;score++;break}
 }
 if(score>=Math.max(4,target.length*.64))hits.push({x:c.a,y:tokens[i].t,score})
 }
 hits.sort((a,b)=>b.score-a.score)
 if(hits.length&&(!hits[1]||hits[0].score>hits[1].score))out.push(hits[0])
 }
 return out
}
const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)]
function fit(points,duration,precise=false){
 const p=points.filter((v,i)=>!i||v.x-points[i-1].x>1)
 const tol=precise?.23:1.15
 if(p.length<5)return
 let best=[]
 const step=Math.max(1,Math.floor(p.length/36))
 for(let i=0;i<p.length;i+=step)for(let j=i+1;j<p.length;j+=step){
 const k=(p[j].y-p[i].y)/(p[j].x-p[i].x)
 if(!(k>.94&&k<1.06))continue
 const d=p[i].y-k*p[i].x
 const group=p.filter(v=>Math.abs(v.y-v.x*k-d)<tol)
 if(group.length>best.length)best=group
 }
 if(best.length<Math.max(5,p.length*.74)||best.at(-1).y-best[0].y<duration*.47)return
 const slopes=[]
 for(let i=0;i<best.length;i+=step)for(let j=i+1;j<best.length;j+=step){
 const a=best[i],b=best[j]
 if(b.x-a.x>duration*.25)slopes.push((b.y-a.y)/(b.x-a.x))
 }
 if(!slopes.length)return
 let k=median(slopes)
 for(const r of [1,25/24,24/25,25/23.976,23.976/25])if(Math.abs(r-k)*duration<(precise?.12:1.1)){k=r;break}
 const d=median(best.map(v=>v.y-k*v.x))
 if(Math.abs(d)>590||best.filter(v=>Math.abs(v.y-k*v.x-d)<tol).length<best.length*.8)return
 return {k,d,n:best.length}
}
let aligning=false
async function align(){
 if(aligning)return
 aligning=true
 try{await analyze()}finally{aligning=false}
}
async function analyze(){
 const a=()=> (m.getNative('track-list')||[]).find(t=>t.type==='audio'&&t.selected)
 const t=a(),id=++job,book=B,prev=delay(),ad=audio(),duration=num('duration')
 if(!t||t.external||!path.startsWith('/')||!B.subs.length||!(duration>=30))return note(tr('Need local audio, subtitles and 30 seconds','需本地音轨、字幕和至少30秒'))
 const valid=()=>id===job&&book===B&&a()?.id===t.id&&prev===delay()&&ad===audio()
 const run=async(name,args)=>{
 const tmp='@tmp/timing-'+Date.now()+'-'+Math.random()
 try{
 const r=await invoke(name,[path,String(t['ff-index']),...args,u.resolvePath(tmp),...(name==='subs'?['energy']:[])])
 if(r.status)throw Error(name+tr(' · decode or dependency error ',' · 解码或依赖错误 ')+r.status)
 return f.read(tmp,{})
 }finally{try{f.delete(tmp)}catch(e){}}
 }
 try{
 note(tr('Checking dialogue…','检查对白…'))
 const energy=await run('subs',[])
 if(!valid())throw Error('changed')
 const active=energy.trim().split('\n').filter(s=>s.split(' ').slice(1).some(v=>+v> -58))
 if(active.length<2)return note(tr('Silent or missing audio · unchanged','静音或无有效采样，未修改'))
 let model,source='CC'
 for(const track of tracks().filter(t=>!t.external&&!/pgs|dvd|vobsub|dvb/i.test(t.codec||'')).slice(0,4)){
 try{
 const ref=await readChoice({track},scanId)
 if(!valid())throw Error()
 const tokens=ref.flatMap(c=>words(c.s).map(w=>({w,t:c.a})))
 model=fit(anchors(B.subs,tokens),duration,true)
 if(model)break
 }catch(e){}
 }
 if(!model&&B.subs.filter(c=>words(c.s).length>=4).length>=5){
 const tokens=[],n=Math.min(9,Math.floor(duration/26))
 source='EN'
 for(let i=0;i<n;i++){
 if(!valid())throw Error('changed')
 note(tr('Matching dialogue ','离线匹配对白 ')+(i+1)+' / '+n)
 const start=(duration-26)*(i+.5)/n
 const raw=await run('anchor',[String(start),String(start+26),'en',binary('model.bin')])
 tokens.push(...speechWords(raw))
 }
 model=refine(anchors(B.subs,tokens),energy,B.subs,duration)||fit(anchors(B.subs,tokens),duration)
 if(model){
 const fine=estimate(energy,B.subs.map(c=>({a:model.k*c.a+model.d,b:model.k*c.b+model.d})))
 if(fine!==null&&Math.abs(fine)<1.2)model.d+=fine
 else if(fine===null&&model.score===undefined)model.d+=pooled(energy,B.subs,model)||0
 }
 }else if(!model){
 const d=estimate(energy,B.subs)
 if(d!==null)model={k:1,d,n:0},source='VAD'
 }
 if(!valid())throw Error('changed')
 if(!model)return note(tr('Too few consistent anchors · check edition or audio','对白锚点不足或偏移不一致，请检查版本和音轨'))
 const v=Math.round(((Math.abs(model.d)<.08?0:model.d)+ad)*1000)/1000
 offset('sub',v,true,model.k)
 note(source+' · '+model.n+tr(' anchors · ',' 个锚点 · ')+v.toFixed(2)+' s × '+model.k.toFixed(5))
 }catch(e){if(id===job)note(tr('Sync stopped · ','对时停止 · ')+String(e.message).slice(0,92))}
}
async function findSubs(force=false,typed=''){
 const q=titleParts(force?typed:stem(path))
 if(force&&!q){note(tr('Enter a movie or series title, not a path','请输入片名或剧名，不要输入路径'));return}
 queryName=q?.display||''
 const id=++scanId,book=B
 choices=[];sourceSid=currentSid()
 sync();if(!path.startsWith('/'))return
 const dir=path.slice(0,path.lastIndexOf('/')),seen=new Set()
 function add(file,track){
 if(/\/study-[a-f0-9]+-[a-f0-9]+-\d+\.srt$/i.test(file))return
 if(!file?.startsWith('/')||!(/\.(srt|ass|ssa|vtt)$/i.test(file))||seen.has(file))return
 if(rank(path,file)<0)return
 const score=rank(force&&q?q.display+'.mp4':path,file)
 if(score<0||force&&q&&score===0&&!word(file.split('/').pop()).includes(word(q.title)))return
 seen.add(file);choices.push({file,track,label:file.slice(file.lastIndexOf('/')+1),score:score+(track?2:0)})
 }
 for(const t of tracks()){
 if(t.external)add(t['external-filename'],t)
 else if((!force||q?.display===titleParts(stem(path))?.display)&&!/pgs|dvd|vobsub|dvb/i.test(t.codec||'')){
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
 // The host may have selected a download before our first poll.
 if(!force&&sourceSid&&!B.subManual){
 const t=tracks().find(t=>t.id===sourceSid)
 const file=t?.['external-filename']
 if(t&&(!t.external||file?.startsWith('/'))&&!/pgs|dvd|vobsub|dvb/i.test(t.codec||'')&&
 !(file&&profile(path).ep&&profile(file).ep&&profile(file).ep!==profile(path).ep)){
 if(await chooseSub({track:t,file,label:file?.split('/').pop()||t.title||t.lang||'#'+sourceSid},false,false,id))return
 if(id!==scanId)return
 }
 }
 if(B.subs.length&&!force){
 const match=choices.find(r=>r.label===B.subName)
 if(!force&&(B.subManual===true||!sourceSid||match?.file)){
 applySubs(match||{cached:true,label:B.subName||tr('Saved subtitles','已保存字幕')},B.subs,B.subManual,true)
 }else{save()}
 return
 }
 if(force&&q?.season&&profile(path).ep&&profile(path).ep!==q.season+'x'+q.episode){note(tr('Different episode · check the title','季集与当前视频不同，请核对'));return}
 if(!B.subManual)for(const row of choices){
 if(row.score<100||id!==scanId)break
 if(choices.filter(x=>x.score===row.score).length>1&&!choices.some(x=>x.score===row.score&&x.track?.selected)){
 note(tr('Multiple matches · choose a subtitle','多个匹配，请手选字幕'));return
 }
 if(await chooseSub(row,false,!!row.file||!row.track?.selected,id))return
 }
 if(id!==scanId)return
 if(!q)return note(tr('Enter a movie title or series and S01E01','请输入片名或剧名和 S01E01'))
 if(!prefs.online)return note(tr('Choose a local subtitle or enable the globe for online search','请选择本地字幕，或点击地球启用联网搜索'))
 await onlineSearch(q,id)
}
let apiKey='',queryName=''
function titleParts(value){
 const raw=value.trim()
 if(/[\\/:@?#=]|(?:token|password|secret|apikey|bearer|[a-f0-9]{24})/i.test(raw))return null
 const info=profile(raw+'.mp4')
 const title=raw.replace(/[._]+/g,' ').split(/\b(?:s\d+\s*e\d+|\d+x\d+|(?:19|20)\d\d|\d{3,4}p|blu[ -]?ray|web[ -]?dl|web[ -]?rip|hdtv|[xh]26[45])\b/i)[0].replace(/[\s([\-]+$/g,'').trim()
 if(!title||title.length>100)return null
 const [season,episode]=(info.ep||'').split('x')
 return {title,season,episode,year:info.year,display:title+(season?' S'+season.padStart(2,'0')+'E'+episode.padStart(2,'0'):info.year?' '+info.year:'')}
}
function officialURL(q){
 const title=encodeURIComponent(q.title).replace(/'/g,'%27')
 const filter=q.season?'/season-'+q.season+'/episode-'+q.episode:q.year?'/movieyear-'+q.year:''
 return 'https://www.opensubtitles.org/en/search2/sublanguageid-all/moviename-'+title+filter
}
async function films(q,id){
 const url='https://api.opensubtitles.com/api/v1/subtitles?query='+encodeURIComponent(q.title)+(q.season?'&season_number='+q.season+'&episode_number='+q.episode:'')+(q.year?'&year='+q.year:'')+'&languages=en,zh'
 const headers={'User-Agent':'EnglishStudy v1.9'}
 if(apiKey)headers['Api-Key']=apiKey
 try{
 const r=await iina.http.get(url,{headers})
 if(id!==scanId)return ''
 if(!Array.isArray(r.data?.data))throw r
 let hits=0
 for(const entry of r.data.data){
 const a=entry.attributes,f=a?.feature_details
 if(!f||q.season&&(+f.season_number!==+q.season||+f.episode_number!==+q.episode))continue
 if(!/^https:\/\/(?:www\.)?opensubtitles\.com\//i.test(a.url||''))continue
 choices.push({label:'OpenSubtitles ↗ '+a.language+' · '+(a.release||f.title),link:a.url});hits++
 }
 return hits?tr('OpenSubtitles · select ↗ then import','OpenSubtitles · 选 ↗ 后下载并导入'):tr('OpenSubtitles · no matches','OpenSubtitles · 无结果')
 }catch(e){
 return [401,403].includes(e?.statusCode)?tr('OpenSubtitles · API key required or invalid. Or use IINA → Subtitles → Find Online Subtitles.','OpenSubtitles · 需授权或密钥无效。也可用 IINA → 字幕 → 查找在线字幕。'):tr('OpenSubtitles · request failed','OpenSubtitles · 请求失败')
 }
}
async function onlineSearch(q,id){
 note(tr('Searching online…','正在联网查询…'))
 const status=await films(q,id)
 if(id!==scanId)return
 if(q.season){sync();note(status);return}
 const base=q.title
 try{
 const data=await commons('list=allpages&apnamespace=102&aplimit=100&apprefix='+encodeURIComponent(base.charAt(0).toUpperCase()+base.slice(1)))
 if(id!==scanId)return
 const remote=[]
 for(const p of data.allpages){
 const hit=p.title.match(/^TimedText:(.+)\.[^.]+\.(en|zh|zh-hans|zh-hant)\.(srt|vtt)$/i)
 if(hit&&rank(q.display+'.mp4',hit[1]+'.mp4')>=0)remote.push({label:p.title,remote:p.pageid,exact:word(hit[1])===word(q.display),score:langScore(hit[2])})
 }
 remote.sort((a,b)=>b.score-a.score)
 choices.push(...remote);sync()
 const exact=remote.filter(x=>x.exact)
 if(!B.subs.length&&exact.length&&exact[0].score!==exact[1]?.score){if(!await chooseSub(exact[0],false,true,id)&&id===scanId)note(tr('Commons subtitle unavailable','Commons 字幕读取失败'))}
 else note(status+(remote.length?tr(' · Choose a Commons subtitle',' · 请选择 Commons 字幕'):tr(' · Commons: no matches',' · Commons 无结果')))
 }catch(e){if(id===scanId){sync();note(status+tr(' · Commons request failed',' · Commons 请求失败'))}}
}
let identity='',seekingUntil=0
function load(){
 if(B?.offsets)m.command("set",["sub-delay","0"])
 shown=[];job++;undo={}
 path=m.getString('path')||''
 const safe=path.startsWith('/')?path:path.split(/[?#]/)[0].replace(/(\/\/)[^/]*@/,'$1')
 const hash=n=>Array.from(safe).reduce((a,c)=>Math.imul(a^c.codePointAt(0),n)>>>0,2166136261).toString(16)
 identity=hash(16777619)+'-'+hash(65599)
 key='@data/reader18-'+identity+'.json'
 B=read(key,{subs:[],masks:[]})
 playing=null;edit=false;note('');if(prefs.lines==='off')visibility();blur();findSubs()
}
function seek(t){seekingUntil=Date.now()+200;m.command('seek',[String(Math.max(0,t)),'absolute+exact'])}
function act(x){
 if(!B)return
 switch(x.k){
 case 'locale':zh=!zh;f.write(localeFile,zh?'zh':'en');setMenu();menu.forceUpdate();break
 case 'online':case 'sentences':
 prefs[x.k]=!prefs[x.k];f.write(settings,JSON.stringify(prefs))
 if(x.k==='online'){note('');if(!prefs.online)apiKey='';findSubs(prefs.online&&!!x.v,x.v)}
 else playing=null
 break
 case 'web':{
 if(!prefs.online)return
 const q=titleParts(x.v)
 if(!q)return note(tr('Check the title','请检查片名'))
 if(q.season&&profile(path).ep&&profile(path).ep!==q.season+'x'+q.episode)return note(tr('Different episode','季集不符'))
 u.open(officialURL(q));return
 }
 case 'search':note('');findSubs(true,x.v);return
 case 'api':apiKey=x.v.trim();note(tr('Key held for this window · search again','密钥仅当前窗口有效，请重新搜索'));return
 case 'pick':chooseSub(choices[x.i]);return
 case 'import':{
 const book=B
 u.chooseFile(tr('Choose subtitles','选择字幕'),{allowedFileTypes:['srt','vtt','ass','ssa']}).then(p=>{
 if(B===book&&p)chooseSub({file:p,label:p.split('/').pop()})
 });return}
 case 'loop':loop=!loop;break
 case 'lines':if(!['','zh','en','off'].includes(x.v))return;prefs.lines=x.v;f.write(settings,JSON.stringify(prefs));playing=null;if(B.subs.length)display();else visibility();save();return
 case 'align':align();return
 case 'offset':{
 const k=x.target
 const v=x.op==='undo'?undo[k]:x.op==='step'?(k==='sub'?delay():audio())+x.v:x.v
 offset(k,v,true,x.op==="undo"?undo.rate:x.op==="set"?1:rate());note('');return}
 case 'play':{
 const cue=shown[x.i]
 if(!cue||x.identity!==identity)return
 playing=prefs.sentences?cue:null
 seek(Math.max(0,cue.a+delay()));m.set('pause',false);return}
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
 if(playing&&Date.now()>seekingUntil&&t>=playing.b){if(loop)seek(Math.max(0,playing.a+delay()));else{playing=null;m.set('pause',true)}}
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
async function chooseSub(row,manual=true,select=true,id=++scanId){
 if(!row)return false
 if(row.link){if(prefs.online)u.open(row.link);return true}
 try{
 const cues=await readChoice(row,id)
 if(id!==scanId||!cues.length)throw Error()
 applySubs(row,cues,manual,select);return true
 }catch(e){if(id===scanId&&disabledTools.has('subs'))note(helperError('subs').message);else if(manual&&id===scanId)note(tr('Cannot read subtitle · check access, encoding and timestamps','读取失败，请检查文件权限、编码和时间轴'));return false}
}
function refine(points,energy,cues,duration){
 if(points.length<5)return
 const blocks=energy.trim().split('\n').map(line=>{
 const [first,...e]=line.split(' ').map(Number),sorted=e.slice().sort((a,b)=>a-b)
 const high=sorted[Math.floor(e.length*.93)],low=sorted[Math.floor(e.length*.1)]
 if(high-low<9||high< -60)return
 const y=e.map(v=>+(v>Math.max(low+7,high-24)))
 const sums=[0]
 y.forEach(v=>sums.push(sums.at(-1)+v))
 return {first,n:y.length,sums}
 }).filter(Boolean)
 if(blocks.length<3)return
 const trial=[]
 for(let k of [1,25/24,24/25,23.976/25,25/23.976,...Array.from({length:49},(_,i)=>.94+i*.0025)]){
 const ds=points.map(p=>p.y-k*p.x)
 const d=median(ds)
 if(ds.filter(v=>Math.abs(v-d)<4).length<points.length*.57)continue
 const peaks=[]
 for(const {first,n,sums} of blocks){
 const b=sums[n]
 const spans=cues.filter(c=>c.a*k+d<(first+n)/20+7&&c.b*k+d>first/20-7)
 const scores=[]
 for(let j=-120;j<=120;j++){
 const drift=d+j/20
 let a=0,ab=0,last=0
 for(const c of spans){
 const l=Math.max(last,Math.round((c.a*k+drift)*20)-first),r=Math.min(n,Math.round((c.b*k+drift)*20)-first)
 if(r>l){a+=r-l;ab+=sums[r]-sums[l];last=r}
 }
 scores.push({d:drift,r:(n*ab-a*b)/Math.sqrt(a*b*(n-a)*(n-b)||1)})
 }
 scores.sort((a,b)=>b.r-a.r)
 if(scores[0].r>.41&&scores[0].r-scores.find(t=>Math.abs(t.d-scores[0].d)>1).r>.06)peaks.push({...scores[0],at:first})
 }
 if(peaks.length<3||peaks.at(-1).at-peaks[0].at<duration*9)continue
 const v=peaks.reduce((s,p)=>s+p.d,0)/peaks.length
 if(peaks.some(p=>Math.abs(p.d-v)>.66))continue
 const good=points.filter(p=>Math.abs(p.y-k*p.x-v)<3.5)
 if(good.length<Math.max(5,points.length*.7)||good.at(-1).y-good[0].y<duration*.45)continue
 trial.push({k,d:v,n:good.length,score:([1,25/24,24/25,23.976/25,25/23.976].includes(k)?.65:0)+peaks.reduce((s,p)=>s+p.r-Math.abs(v-p.d)*.6,0)})
 }
 return trial.sort((a,b)=>b.score-a.score)[0]
}
// Refine a text-only estimate on a shared local timeline. Sparse windows
// can be informative together even when none gives a unique global peak.
function pooled(raw,cues,model){
 const blocks=raw.trim().split('\n').map(line=>{
 const [start,...db]=line.split(' ').map(Number),n=db.length
 const sorted=db.slice().sort((a,b)=>a-b)
 const lo=sorted[Math.floor(.2*n)],hi=sorted[Math.floor(.92*n)]
 if(hi-lo<9||hi< -60)return
 const y=db.map(v=>Math.max(0,Math.min(1,(v-lo)/(hi-lo))))
 const avg=y.reduce((a,b)=>a+b,0)/n
 const x=new Uint8Array(n+60)
 for(const c of cues){
 const bin=t=>Math.max(0,Math.round((t*model.k+model.d)*20)-start+30)
 x.fill(1,bin(c.a),bin(c.b))
 }
 const scores=[]
 for(let j=-30;j<=30;j++){
 let s=0,m=0
 for(let i=0;i<n;i++){const hit=x[i+30-j];m+=hit;s+=hit*(y[i]-avg)}
 scores.push(s/Math.sqrt(Math.max(1,m*(n-m))))
 }
 return scores
 }).filter(Boolean)
 if(blocks.length<3)return
 const total=blocks[0].map((_,i)=>blocks.reduce((s,b)=>s+b[i],0)/blocks.length)
 const peak=Math.max(...total),i=total.indexOf(peak)
 const votes=blocks.filter(b=>Math.max(...b)>.07&&Math.abs(b.indexOf(Math.max(...b))-i)<=3)
 if(votes.length<2||peak<.075||peak-total[30]<.006||Math.abs(i-30)>20)return
 return (i-30)/20
}
