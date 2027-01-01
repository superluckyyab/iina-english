const {mpv:m,file:f,sidebar:s,overlay:o,event,menu,utils:u}=iina
let path='',key,B,start=null,playing,loop=false,job=0,ready=false,edit=false,filter=false
const num=k=>m.getNumber(k),now=()=>num('time-pos'),delay=()=>num('sub-delay')||0
const send=(v,k,x)=>v.postMessage(k,{value:encodeURIComponent(JSON.stringify(x))})
const localeFile='@data/interface-language.txt'
let zh=typeof f!=='undefined'&&f.exists(localeFile)&&f.read(localeFile,{})==='zh'
const tr=(en,cn)=>zh?cn:en
function labelMask(m){
 let name=m.name,tag=m.tag
 if(m.lang&&!m.named&&['英文','中文','字幕行 1','字幕行 2'].includes(name))
 name=m.lang==='en'?tr('English','英文'):m.lang==='zh'?tr('Chinese','中文'):tr('Line ','字幕行 ')+m.lang.slice(-1)
 if(!m.named&&/^遮罩 \d+$/.test(name))name=name.replace('遮罩',tr('Mask','遮罩'))
 if(!m.tagged&&tag==='自动')tag=tr('Auto','自动')
 if(!m.tagged&&tag==='英语')tag=tr('English','英语')
 return {...m,caption:name,category:tag}
}
const note=x=>send(s,'note',x)
function readJSON(file,def){try{return f.exists(file)?JSON.parse(f.read(file,{})):def}catch(e){return def}}
const settings='@data/settings16.json',catalog='@data/library16.json'
let prefs={captions:true,transcript:true,split:'Ctrl+Shift+k',open:'Ctrl+Shift+j',sigma:65,folder:'',...readJSON(settings,{})}
let identity,title,warning='',speechState='',copies=Promise.resolve()
function index(){return readJSON(catalog,{})}
function storePrefs(){f.write(settings,JSON.stringify(prefs))}
function folder(){return prefs.folder==='.'?(path.startsWith('/')?path.slice(0,path.lastIndexOf('/')):''):prefs.folder}
let outside={}
function discover(){
 outside={}
 const dir=folder()
 if(!dir||!f.list)return
 try{
 for(const item of f.list(dir,{})||[]){
 const match=/^([\w\u3400-\u9fff. -]+)-([a-f0-9]{1,8}-[a-f0-9]{1,8})\.study\.json$/.exec(item.filename)
 if(item.isDir||!match)continue
 const id='ext'+Object.keys(outside).length+'-'+match[2]
 outside[id]={title:match[1],target:match[2],filename:item.filename,external:true}
 }
 }catch(e){}
}
function validBook(d){
 if(!d||typeof d.studyOwner!=='string'||!Array.isArray(d.cards)||!Array.isArray(d.masks)||!Array.isArray(d.subs))return false
 const rect=r=>Array.isArray(r)&&r.length===4&&r.every(v=>Number.isFinite(v)&&v>=0&&v<=1)
 const safeImg=v=>v==null||typeof v==='string'&&/^[A-Za-z0-9+/=]*$/.test(v)
 return d.masks.every(b=>b&&rect(b.r)&&typeof b.name==='string')&&d.subs.every(s=>s&&Number.isFinite(s.a)&&Number.isFinite(s.b)&&typeof s.s==='string')&&d.cards.every(c=>c&&Number.isFinite(c.a)&&Number.isFinite(c.b)&&safeImg(c.img)&&['zh','en','line1','line2'].every(k=>!c[k]||safeImg(c[k].img))&&(!c.box||Array.isArray(c.box)&&c.box.every(rect)))
}
function restore(row,manual=false){
 if(!row||!folder())return false
 const d=readJSON(folder()+'/'+row.filename,null)
 if(!validBook(d))return false
 let dest='@data/'+row.filename
 if(manual||f.exists(dest)){
 dest='@data/'+title+'-copy'+Date.now()+'-'+identity+'.study.json'
 d.studyOwner=Date.now()+'-'+Math.random()
 }
 if(f.exists(dest))return false
 for(const c of d.cards)if(c.voice)delete c.img
 d.path=path.startsWith('/')?path:title
 f.write(dest,JSON.stringify(d))
 const db=index()
 if(db[identity]&&db[identity].key!==dest&&f.exists(db[identity].key))db['saved'+Date.now()]=db[identity]
 db[identity]={title,key:dest};f.write(catalog,JSON.stringify(db))
 return true
}
function matchFolder(){
 const matches=Object.values(outside).filter(r=>r.target===identity)
 return matches.length===1&&restore(matches[0])
}
function chooseFolder(dir){
 prefs.folder=dir;storePrefs();discover()
 if(!B.hasStudyContent&&!B.cards.length&&!B.masks.length&&!B.subs.length&&matchFolder()){load();return}
 save()
}
function library(){
 const local=path.startsWith('/')
 const safe=local?path:path.split(/[?#]/)[0].replace(/(\/\/)[^/]*@/,'$1')
 title=(local?safe.split('/').pop():safe.split('/')[2]||'Stream').replace(/[^\w\u3400-\u9fff. -]/g,'_').slice(0,54)||'Study'
 const hash=n=>Array.from(safe).reduce((a,c)=>Math.imul(a^c.codePointAt(0),n)>>>0,2166136261).toString(16)
 identity=hash(16777619)+'-'+hash(65599)
 discover()
 const db=index(),old='@data/'+identity+'.json'
 key=db[identity]?.key||'@data/'+title+'-'+identity+'.study.json'
 if(!f.exists(key)&&!f.exists(old)&&matchFolder()){db[identity]=index()[identity];key=db[identity].key}
 let localBook=readJSON(key,null)||readJSON(old,null)
 if(!localBook&&f.exists(key))key='@data/'+title+'-recovered'+Date.now()+'-'+identity+'.study.json'
 B=localBook||{masks:[],cards:[],subs:[],source:'all'}
 B.path=local?path:title
 B.studyOwner=B.studyOwner||Date.now()+'-'+Math.random()
 for(const c of B.cards)if(c.voice){delete c.img;if(!c.en&&!c.zh)c.failure='mask'}
 db[identity]={title,key};f.write(catalog,JSON.stringify(db))
 warning=''
}
function save(){
 if(B.cards.length||B.masks.length||B.subs.length)B.hasStudyContent=true
 f.write(key,JSON.stringify(B))
 const book=B,file=key,dir=folder()
 warning=prefs.folder&&!dir?tr('Stream · saved locally','网络流 · 已存本机'):''
 if(dir&&(B.cards.length||B.masks.length||B.subs.length||B.hasStudyContent))copies=copies.then(async()=>{
 try{
 const r=await u.exec(binary('mirror'),[u.resolvePath(file),dir+'/'+file.slice(6)])
 if(r.status)throw Error()
 }catch(e){if(book===B){warning=tr('Folder unavailable · saved locally','目录不可写或同名冲突 · 已存本机');sync()}}
 })
 sync()
}
function sync(){
 if(!B)return
 send(s,'book',{...B,prefs,recording,warning,library:{...index(),...outside},identity,conflict:reserved(prefs.split)||reserved(prefs.open),voice,zh,masks:B.masks.map(labelMask),start,edit,loop,automatic:enabled(),display:readDisplay()})
 send(o,'boxes',{boxes:B.masks.map(labelMask),edit,ratio:num('dwidth')/num('dheight')||1.777})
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

async function embedded(){
 const book=B,tracks=(m.getNative('track-list')||[]).filter(t=>t.type=='sub'&&!t.external)
 const track=tracks.find(t=>t.selected)||tracks[0]
 if(!track)return note(tr('No embedded subtitle track','未发现内嵌文字轨'))
 const tmp='@tmp/sub-'+Date.now()+'-'+Math.random()
 try{
 const r=await u.exec(binary('subs'),[path,String(track['ff-index']),u.resolvePath(tmp)])
 if(r.status)throw Error(String(r.status))
 const text=f.read(tmp,{});f.delete(tmp)
 if(book!=B)return
 const cues=parse(text.replace(/\{[^}]*\}/g,'').replace(/\\N/g,'\n'))
 if(!cues.length)throw Error(tr('No text','无文本'))
 B.subs=cues;save();note(tr('Embedded subtitles · ','内嵌字幕 ')+cues.length+tr(' lines',' 句'))
 }catch(e){if(book==B)note(tr('Track unavailable. Import subtitles.','内嵌轨不可用，请导入字幕'))}
}
function load(){
 send(o,'caption','')
 recording='';editing=false;resetSpeech(0);note('');path=m.getString('path')||'';job++;playing=null;start=null;edit=false
 library()
 if(!B.subs.length&&path.startsWith('/')){
 let tracks=m.getNative('track-list')||[]
 for(let p of [...tracks.filter(t=>t.type=='sub').map(t=>t['external-filename']),...['srt','vtt','ass'].map(e=>path.replace(/\.[^.\/]+$/,'.'+e))]){
 if(p&&/\.(srt|vtt|ass)$/i.test(p)&&f.exists(p)){B.subs=parse(f.read(p,{}).replace(/\nDialogue:/g,'\n\nDialogue:'));break}
 }}
 blur();save();for(const c of B.cards.filter(c=>c.pending))capture(c);automatic();if(!B.subs.length&&path.startsWith('/')&&(m.getNative('track-list')||[]).some(t=>t.type=='sub'&&!t.external))embedded()
}
function regions(){return B.masks.filter(b=>B.source=='all'?b.on:b.id==B.source).map(b=>b.r).sort((a,b)=>a[1]-b[1])}
let seq=0
async function media(box,t,end,scan=false){
 const tmp='@tmp/'+Date.now()+'-'+(++seq)+'-'+Math.random()+'.txt'
 const bin=binary('media')
 const args=[path,JSON.stringify(box),String(t),u.resolvePath(tmp)]
 if(end)args.push(String(end));if(scan)args.push('detect')
 let r
 try {r=await u.exec(bin,args)} catch(e){}
 if(!r||r.status||!f.exists(tmp))r=await u.exec(binary('frames'),args)
 if(r.status||!f.exists(tmp))throw Error(tr('Media helper unavailable','媒体工具不可用'))
 let data=f.read(tmp,{});f.delete(tmp);return data
}
async function card(a,b,text,type,box=regions(),t=(a+b)/2){
 if(!(b>a)||B.cards.some(c=>c.a==a&&c.b==b&&c.type==type))return
 let book=B,c={a,b,s:text,type,box,timeOnly:B.source==='time'}
 B.cards.push(c)
 if(c.timeOnly){save();return}
 await capture(c)
}
let captureQueue=Promise.resolve(),editing=false
// Require base64 JPEG SOI and EOI, including both padding variants.
function validImage(data){
 if(!data||data.length<300||!data.startsWith('/9j/')||data.length%4)return false
 const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
 let bits=0,value=0
 for(let ch of data.slice(-8)){if(ch==='=')break;value=value<<6|abc.indexOf(ch);bits+=6}
 return ((value>>>(bits%8))&65535)===65497
}
async function grab(box,times,book){
 for(const t of times){
 if(B!==book)break
 try{let img=await media(box,t);if(validImage(img))return img}catch(e){}
 }
 throw Error('decode')
}
function capture(c,force=false){
 if(c.timeOnly&&!force)return Promise.resolve()
 const book=B
 if(force){c.timeOnly=false;c.box=regions()}
 c.pending=true;delete c.failure
 if(c.type==='手动'||force||c.voice)save()
 const work=async()=>{
 if(B!==book||!book.cards.includes(c))return
 const ts=(c.b-c.a>10?[.5,.27,.74,.1,.9,.03,.97,.39,.63]:[.5,.27,.74,.1,.9]).map(v=>c.a+(c.b-c.a)*v)
 let any=false,failed=false,decoded=false
 try{
 if(c.voice){
 delete c.img
 for(const lang of ['en','zh']){
 const mask=book.masks.find(v=>(v.speechLang||v.lang)===lang)
 if(!mask)continue
 try{c[lang]={img:await grab([mask.r],ts,book),r:mask.r};any=true}catch(e){failed=true}
 }
 if(!any)c.failure=failed?'decode':'mask'
 }else{
 let best={},bestScore=-1
 for(let t of ts){
 if(B!==book)return
 let row
 try{row=JSON.parse(await media([[0,0,1,1]],t,t+.01,true))[0]}catch(e){continue}
 if(B!==book)return
 if(!row)continue
 decoded=true
 let pair=linePair(row),score=0
 for(let k of ['en','zh'])if(pair[k])score+=1+pair[k].q*.25+pair[k].sharp*.25
 if(score>bestScore){bestScore=score;best=pair}
 if(score>=2.65)break
 }
 for(const k of ['en','zh']){
 if(B!==book)return
 const line=best[k]
 if(!line)continue
 if(c.box?.length&&!c.box.some(r=>middle(line)>=r[1]-.015&&middle(line)<=r[1]+r[3]+.015))continue
 let r=padded(line.r),other=best[k==='en'?'zh':'en']
 if(other){
 const split=(middle(line)+middle(other))/2
 if(middle(line)<split)r[3]=Math.min(r[3],split-r[1])
 else if(r[1]<split){r[3]-=split-r[1];r[1]=split}
 }
 try{
 const img=await grab([r],[best.t],book)
 c[k]={img,r,s:line.s||c[k]?.s||'',t:best.t};any=true
 }catch(e){failed=true}
 }
 }
 if(!any&&!c.voice){
 const box=!c.box?.length?[[0,0,1,1]]:c.box
 c.img=await grab(box,ts,book);any=true
 if(!c.voice)c.failure=decoded?'unclassified':'scan'
 }
 if(failed)c.failure='partial'
 }catch(e){c.failure='decode'}
 finally{
 if(B===book&&book.cards.includes(c)){
 delete c.pending
 if(any&& !c.failure)delete c.failure
 save()
 }
 }
 }
 captureQueue=captureQueue.then(work,work)
 return captureQueue
}
function cut(){
 if(!B||editing)return
 const t=now()
 if(start===null){start=t;sync()}
 else if(t>start+.03){const a=start;start=t;card(a,t,'','手动')}
 else return
 if(iina.core)iina.core.osd(tr('Marked ','已标记 ')+t.toFixed(2)+' s')
}
function reserved(k){return !!(iina.input&&iina.input.getAllKeyBindings()[iina.input.normalizeKeyCode(k)])}
const bound=new Set()
let recording='',recordUntil=0
function bind(arm=false){
 if(!iina.input)return
 const candidates=arm?Array.from('abcdefghijklmnopqrstuvwxyz0123456789').flatMap(k=>['Ctrl+'+k,'Ctrl+Shift+'+k]):[prefs.split,prefs.open]
 for(const k of candidates){
 if(bound.has(k)||(!arm&&reserved(k)))continue
 bound.add(k)
 iina.input.onKeyDown(k,e=>{
 if(recording&&Date.now()<recordUntil){
 if(!e.isRepeat)act({k:'bind',id:recording,v:k})
 return true
 }
 if(editing||reserved(k)||![prefs.split,prefs.open].includes(k))return false
 if(!e.isRepeat){if(k===prefs.split)cut();else s.show()}
 return true
 },iina.input.PRIORITY_HIGH)
 }
}
bind()
let failures=0,retryAt=0,started=0
let nextSpeech=0
let voice='',epoch=0,cursor=0,lastTime=0,busy=false,track=-1
function resetSpeech(t){preview=null;epoch++;failures=retryAt=0;speechState="";nextSpeech=0;cursor=lastTime=t;busy=false}
// Stored cues use media time. A first-pass recognition result may arrive
// after its cue ended, so show a brief preview only on continuous playback.
let preview=null,captionTime=-1
function captionText(t,stream,paused){
 if(t<captionTime-.18||t-captionTime>1.2||paused||playing)preview=null
 captionTime=t
 if(!prefs.captions)return ''
 const active=c=>c.voice&&c.s&&c.a<=t&&t<c.b
 if(playing&&active(playing))return playing.s
 let match
 for(const c of B.cards){
 if(!active(c)||c.track!=null&&stream!=null&&c.track!==stream)continue
 if(!match||c.voice===voice&&match.voice!==voice||c.voice===match.voice&&c.a>=match.a)match=c
 }
 if(match){preview=null;return match.s}
 if(preview&&stream===preview.clip.track&&t>=preview.clip.b&&t<preview.until)return preview.clip.s
 return ''
}
function updateCaption(t){
 const current=(m.getNative('track-list')||[]).find(x=>x.type==='audio'&&x.selected)
 const stream=current?(current.external?-1:current['ff-index']):null
 send(o,'caption',captionText(t,stream,m.getFlag('pause')))
}
async function speechTick(t){
 if(!voice||!B||!Number.isFinite(t))return
 if(!path.startsWith('/')){speechState=tr('Local files only','仅本地文件');return}
 if(busy&&Date.now()-started>20000){const confirmed=cursor;resetSpeech(t);cursor=confirmed;speechState=tr('Timeout · retrying','超时重试')}

 const selected=(m.getNative('track-list')||[]).find(x=>x.type==='audio'&&x.selected&&!x.external)
 if(!selected||selected['ff-index']==null){if(track!==-1&&speechState!==tr('Waiting for audio','等待内置音轨')){const confirmed=cursor;resetSpeech(t);cursor=confirmed}
 if(t<lastTime-.25||t-lastTime>1.3)cursor=t
 lastTime=t;speechState=tr('Waiting for audio','等待内置音轨');return}
 const stream=selected['ff-index']
 if(stream!==track||t<lastTime-.25||t-lastTime>1.3||playing){track=stream;resetSpeech(t);return}
 lastTime=t
 if(Date.now()<retryAt)return
 speechState=busy?tr('Transcribing','转写中'):m.getFlag('pause')?tr('Paused','暂停'):tr('Listening','监听中')
 const span=t-cursor
 if(busy||t<nextSpeech&&!m.getFlag('pause')||span<.55||span<3.2&&!m.getFlag('pause')&&num('duration')-t>.35)return
 const id=epoch,book=B,lang=voice,a=cursor,end=Math.min(a+7,t)
 busy=true;started=Date.now()
 const temp='@tmp/voice-'+Date.now()+'-'+Math.random()
 try{
 const result=await u.exec(binary('speech'),[path,String(stream),String(a),String(end),lang,binary('model.bin'),u.resolvePath(temp)])
 if(result.status||!f.exists(temp))throw Error('speech')
 const raw=f.read(temp,{});f.delete(temp)
 if(id!==epoch||B!==book)return
 failures=0;cursor=end
 if(!raw){if(!m.getFlag('pause'))cursor=Math.max(a,end-.35);return}
 const parts=raw.split('\n'),from=+parts.shift(),to=+parts.shift(),text=parts.join(' ').trim()
 if(to>end-.1&&span<6.5&&!m.getFlag('pause')&&num('duration')-t>.35){cursor=a;nextSpeech=t+.8;return}
 cursor=Math.min(end,Math.max(a+.2,to+.08))
 if(!text||!(to>from)||B.cards.some(c=>c.voice===lang&&c.track===stream&&Math.min(c.b,to)-Math.max(c.a,from)>.45*Math.min(c.b-c.a,to-from)))return
 const clip={a:from,b:to,s:text,type:'ASR',voice:lang,track:stream}
 B.cards.push(clip)
 const at=now()
 if(prefs.captions&&!playing&&!m.getFlag('pause')&&at>=to&&at-to<=4&&Math.abs(at-lastTime)<1.2)preview={clip,until:at+2}
 updateCaption(at);capture(clip)
 }catch(e){if(id===epoch){failures++;retryAt=Date.now()+Math.min(8000,1000*failures);speechState=tr('Retrying ','重试 ')+failures
 cursor=a}}
 finally{if(id===epoch)busy=false}
}
function similar(a,b){
 const norm=s=>s.toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]/g,'')
 a=norm(a);b=norm(b)
 if(a==b)return true
 if(Math.min(a.length,b.length)<5)return false
 let d=Array.from({length:b.length+1},(_,i)=>i)
 for(let x of a){let n=[d[0]+1];for(let j=0;j<b.length;j++)n.push(Math.min(n[j]+1,d[j+1]+1,d[j]+(x==b[j]?0:1)));d=n}
 return d[b.length]<=Math.max(a.length,b.length)*.23
}
async function batch(ocr){
 const id=++job,box=regions(),len=num('duration')
 try{
 if(!ocr){
 let cues=B.subs,d=delay()
 if(!cues.length)return note(tr('Import subtitles first','请先导入字幕'))
 for(let i=0;i<cues.length&&job==id;i++){
 let c=cues[i];await card(c.a+d,c.b+d,c.s,'字幕',box)
 if(job==id&&i%10==0){note((i+1)+' / '+cues.length)}
 }
 }else{
 if(!box.length)return note(tr('Select a mask first','请选择有效遮罩'))
 let last,blank
 for(let t=0;t<len&&job==id;t+=6){
 note('OCR '+Math.floor(t/len*100)+'%')
 let rows=JSON.parse(await media(box,t,Math.min(t+6,len)))
 if(job!=id)return
 for(let r of rows){
 if(last&&!r.s&&blank==null){blank=r.t;continue}
 if(last&&r.s&&similar(last.s,r.s)){blank=null;continue}
 if(last){await card(last.t,blank==null?r.t:blank,last.s,'OCR',box);last=null;blank=null}
 if(job!=id)return
 if(!last&&r.s)last=r
 }}
 if(last&&job==id)await card(last.t,blank==null?len:blank,last.s,'OCR',box)
 }
 if(job==id){save();note(tr('Done · ','分段完成 · ')+B.cards.length+tr(' clips',' 张'))}
 }catch(e){if(id==job){save();note(tr('Scan failed. Check format and file permissions.','扫描失败，请检查媒体格式、工具权限或改用字幕分段'))}}
}
const languages=['en','zh','line1','line2']
const viewFile='@data/card-display.json'
function readDisplay(){
 try{if(f.exists(viewFile))return JSON.parse(f.read(viewFile,{}))}catch(e){}
 return {mode:'image',lang:'both'}
}
const disabledFile='@data/automatic-disabled.txt'
function enabled(){return !f.exists(disabledFile)}
const middle=l=>l.r[1]+l.r[3]/2
function linePair(row){
 const out={t:row.t},unknown=[]
 for(const l of row.lines){
 const [x,y,w,h]=l.r,dx=Math.abs(x+w/2-.5)
 const han=(l.s.match(/[\u3400-\u9fff]/g)||[]).length,latin=(l.s.match(/[a-z]/ig)||[]).length
 const lang=han>=2||han===1&&latin===0?'zh':latin>=2?'en':null
 if(dx>.23||h<.014||h>.14||w<.015)continue
 const rank=l.q+.4*l.sharp+Math.min(w,.45)-dx+(y>.55?.25:0)
 if(!lang){
 if(l.edges&&dx<.15&&w>.038&&l.sharp>.015)unknown.push({...l,rank})
 continue
 }
 if(!out[lang]||out[lang].rank<rank)out[lang]={...l,rank}
 }
 for(const l of unknown.sort((a,b)=>b.rank-a.rank)){
 if(languages.some(k=>out[k]&&Math.abs(middle(out[k])-middle(l))<.022))continue
 let mask=B.masks.find(v=>v.lang&&!out[v.lang]&&Math.abs(v.r[1]+v.r[3]/2-middle(l))<.035)
 let k=mask?mask.lang:!out.line1?'line1':'line2'
 if(!out[k]&&languages.filter(i=>out[i]).length<2)out[k]=l
 }
 return out
}
function sameShape(x,y){
 if(!x.edges||!y.edges||Math.abs(middle(x)-middle(y))>.027||Math.min(x.r[2],y.r[2])<.84*Math.max(x.r[2],y.r[2]))return false
 let total=0,diff=0
 for(let i=0;i<x.edges.length;i++){
 total+=x.edges[i]+y.edges[i]
 diff+=Math.abs(x.edges[i]-y.edges[i])
 }
 return total>0&&diff/total<.19
}
function agrees(a,b){
 const reliable=['en','zh'].filter(k=>a[k]?.s&&b[k]?.s&&a[k].q>=.4&&b[k].q>=.4)
 if(reliable.length>=2&&reliable.every(k=>!similar(a[k].s,b[k].s)))return false
 if(reliable.length===1){
 const k=reliable[0]
 if(!similar(a[k].s,b[k].s)&&Math.abs(a[k].r[2]-b[k].r[2])>.02)return false
 }
 return languages.some(k=>a[k]&&b[k]&&(sameShape(a[k],b[k])||
 (a[k].s&&b[k].s&&similar(a[k].s,b[k].s))))
}
// Borrow only the language label, never another frame's transcription.
function align(rows){
 for(let row of rows)for(let k of ['line1','line2']){
 const line=row[k]
 if(!line)continue
 const lang=['en','zh'].find(l=>!row[l]&&rows.some(r=>r[l]&&Math.abs(middle(r[l])-middle(line))<.025&&Math.abs(row.t-r.t)<=2))
 if(lang){row[lang]=line;delete row[k]}
 }
 return rows
}
function stable(rows){
 const groups=[]
 let group=[]
 for(let r of rows){
 if(!languages.some(k=>r[k]))continue
 if(group.length&&(r.t-group[group.length-1].t>1.01||!agrees(group[0],r))){
 groups.push(group);group=[]
 }
 group.push(r)
 }
 if(group.length)groups.push(group)
 let good=[]
 for(let g of groups.filter(x=>x.length>=2)){
 let prev=good[good.length-1]
 if(prev&&g[0].t-prev[prev.length-1].t<=1.01&&agrees(prev[0],g[0]))prev.push(...g)
 else good.push(g)
 }
 return good
}
function padded(r){
 const [x,y,w,h]=r,l=Math.max(0,x-.018),top=Math.max(0,y-h*.18)
 return [l,top,Math.min(1,x+w+.018)-l,Math.min(1,y+h*1.18)-top]
}
function bestLine(g,k){
 const candidates=g.filter(r=>r[k])
 if(!candidates.length||candidates.length===1&&g.length>1)return null
 const mid=(g[0].t+g[g.length-1].t)/2
 let count=new Map()
 for(let r of candidates)count.set(r[k].s,(count.get(r[k].s)||0)+1)
 const score=r=>r[k].q+.55*r[k].sharp+count.get(r[k].s)/g.length-.04*Math.abs(r.t-mid)/g.length
 let pick=candidates.sort((a,b)=>score(b)-score(a))[0]
 return {s:pick[k].s,r:padded(pick[k].r),t:pick.t}
}
async function automatic(reset=false){
 if(!B||!enabled()||!path.startsWith('/')||!(num('duration')>0)||!num('width'))return
 const len=num('duration'),stamp=[num('file-size'),len,num('width'),num('height')].join('-')
 if(!B.auto||reset||B.auto.stamp!==stamp){
 B.auto={stamp,next:0,pending:[]}
 }
 const state=B.auto
 if(state.done){note(tr('Loaded saved clips','已读取自动识别缓存'));return}
 const id=++job,book=B
 try{
 while(state.next<len&&id===job){
 const end=Math.min(len,state.next+6)
 note(tr('Scanning ','自动识别中英字幕 ')+Math.floor(100*state.next/len)+'%')
 const scans=JSON.parse(await media([[0,0,1,1]],state.next,end,true))
 if(id!==job||B!==book||!enabled())return
 const rows=align(state.pending.concat(scans.map(linePair)))
 const groups=stable(rows)
 let keep=rows.filter(r=>r.t>=end-1)
 for(let g of groups){
 const first=g[0].t,last=g[g.length-1].t
 if(end<len&&last>=end-1){keep=rows.filter(r=>r.t>=first);break}
 if(book.cards.some(c=>c.type==='自动'&&c.a===first&&c.stamp===stamp&&!reset))continue
 const c={type:'自动',s:'',stamp,a:first,b:Math.min(len,last+.25)}
 for(let k of languages){
 const line=bestLine(g,k)
 if(!line)continue
 let mask=book.masks.find(v=>v.lang===k)
 if(!mask){
 const [,y,,h]=line.r
 mask={lang:k,id:'detect-'+k,name:k==='en'?'英文':k==='zh'?'中文':'字幕行 '+k.slice(-1),tag:'自动',r:[.04,y,.92,h],on:false,lock:false}
 book.masks.push(mask)
 }
 if(mask.adjusted)line.r=mask.r.slice()
 const opposite=g.find(r=>r.t===line.t)?.[k==='en'?'zh':'en']
 if(opposite&&(k==='en'||k==='zh')){
 const other=middle(opposite),y=middle(g.find(r=>r.t===line.t)[k]),split=(other+y)/2
 if(other>y)line.r[3]=Math.min(line.r[3],split-line.r[1])
 else if(line.r[1]<split){line.r[3]-=split-line.r[1];line.r[1]=split}
 if(line.r[3]<=0)line.r=padded(g.find(r=>r.t===line.t)[k].r)
 }
 try{line.img=await grab([line.r],[line.t,...g.filter(x=>x[k]).map(x=>x.t).slice(0,3)],book)}catch(e){line.error=true;c.failure='decode'}
 if(id!==job||B!==book)return
 c[k]=line
 }
 if(languages.some(k=>c[k])){
 const index=book.cards.findIndex(x=>x.type==='自动'&&x.a===first&&x.stamp===stamp)
 if(index<0)book.cards.push(c)
 else book.cards[index]=c
 }
 }
 state.next=end;state.pending=end<len?keep:[];state.done=end>=len
 save()
 }
 if(id===job)note(tr('Scanned · ','自动识别完成 · ')+book.cards.filter(c=>c.type==='自动').length+tr(' clips',' 张'))
 }catch(e){if(id===job)note(tr('Scan interrupted. Retry or mark clips manually.','自动识别中断，可重试或使用手动模式'))}
}

function seek(t){m.command('seek',[String(Math.max(0,t)),'absolute+exact'])}
function act(x){
 if(!B)return
 switch(x.k){
 case 'record':{
 recording=recording===x.id?'':x.id
 const deadline=recordUntil=Date.now()+10000
 bind(true)
 note(recording?tr('Press Ctrl + letter or digit, optionally Shift','请按 Ctrl 加字母或数字，可加 Shift'):'')
 sync()
 setTimeout(()=>{if(recording&&recordUntil===deadline){recording='';sync();note('')}},10000)
 return}
 case 'bind':{
 recording='';sync()
 if(!/^Ctrl\+(Shift\+)?[a-z0-9]$/.test(x.v))return
 if(!['split','open'].includes(x.id))return
 if(x.v===prefs[x.id==='split'?'open':'split']||reserved(x.v))return note(tr('Shortcut in use','快捷键冲突'))
 prefs[x.id]=x.v;storePrefs();bind();setMenu();menu.forceUpdate();note('');sync();return}
 case 'defaults':recording='';prefs.split='Ctrl+Shift+k';prefs.open='Ctrl+Shift+j';storePrefs();bind();setMenu();menu.forceUpdate();sync();return
 case 'sigma':prefs.sigma=Math.min(100,Math.max(5,+x.v));storePrefs();blur();if(m.getFlag('pause'))seek(now());sync();return
 case 'folder':
 if(x.v==='pick'){u.chooseFile(tr('Study folder','学习目录'),{chooseDir:true}).then(p=>{if(p){chooseFolder(p)}else sync()});return}
 chooseFolder(x.v);return
 case 'refresh':discover();sync();return
 case 'link':{
 if(outside[x.v]){
 if(restore(outside[x.v],true))load();else note(tr('Invalid or unavailable study file','资源无效或不可读取'))
 return}
 const db=index(),row=db[x.v]
 if(!row||!f.exists(row.key))return
 if(db[identity]&&db[identity].key!==row.key)db['saved'+Date.now()]=db[identity]
 db[identity]={title,key:row.key};f.write(catalog,JSON.stringify(db));load();return}
 case 'focus':editing=x.v;return
 case 'repair':if(B.cards[x.i]&&!B.cards[x.i].pending)capture(B.cards[x.i],true);return
 case 'captions':case 'transcript':
 prefs[x.k]=!prefs[x.k];storePrefs();if(x.k==='captions')preview=null
 updateCaption(now());sync();return
 case 'voice':voice=voice===x.v?'':x.v;resetSpeech(now());track=-1;note(voice?tr('Listening to current track','正在转写当前音轨'):'');sync();return
 case 'locale':
 zh=!zh;f.write(localeFile,zh?'zh':'en');setMenu();menu.forceUpdate();note('');sync();return
 case 'sub':playing=null;seek(x.t+delay());return
 case 'embedded':embedded();return
 case 'import':{let book=B;u.chooseFile(tr('Choose subtitles','选择字幕'),{allowedFileTypes:['srt','vtt','ass']}).then(p=>{if(B==book&&p){B.subs=parse(f.read(p,{}).replace(/\nDialogue:/g,'\n\nDialogue:'));save();note(B.subs.length+tr(' lines',' 句'))}});return}
 case 'display':{
 const display=readDisplay()
 if(['image','text'].includes(x.mode))display.mode=x.mode
 if(['both','zh','en'].includes(x.lang))display.lang=x.lang
 f.write(viewFile,JSON.stringify(display));sync();return
 }
 case 'auto':
 job++
 if(enabled()){f.write(disabledFile,'off');note(tr('Auto scan off','已停用自动识别'))}
 else{f.delete(disabledFile);automatic()}
 sync();return
 case 'rescan':if(enabled())automatic(true);else note(tr('Enable auto scan first','请先开启自动识别'));return
 case 'masks':
 for(let mask of x.v){
 delete mask.caption;delete mask.category
 const old=B.masks.find(v=>v.id===mask.id)
 if(mask.lang&&old&&JSON.stringify(old.r)!==JSON.stringify(mask.r))mask.adjusted=true
 }
 B.masks=x.v;if(!['all','time'].includes(B.source)&&!B.masks.some(b=>b.id==B.source))B.source='all';blur();if(m.getFlag('pause'))seek(now());break
 case 'edit':edit=!edit;break
 case 'source':B.source=x.v;break
 case 'start':start=now();break
 case 'end':{let a=start,b=now();if(a==null||b<=a)return note(tr('Mark a start and advance playback first','先标起点，再向后播放'));start=b;card(a,b,'','手动',regions(),Math.max(a,b-.08));return}
 case 'loop':loop=!loop;break
 case 'stop':playing=null;return note(tr('Normal playback','普通播放'))
 case 'play':playing=B.cards[x.i];seek(playing.a);m.set('pause',false);return
 case 'del':B.cards.splice(x.i,1);break
 case 'batch':batch(x.ocr);return
 case 'cancel':job++;note(tr('Cancelled','已取消'));break
 }
 save()
}
function init(){
 if(ready)return
 ready=true;s.loadFile('panel.html');o.loadFile('overlay.html')
 s.onMessage('ready',sync);s.onMessage('act',act);setTimeout(()=>{o.onMessage('ready',sync);o.onMessage('act',act);sync()},250)
 setInterval(()=>{
 if(!B)return
 let t=now()
 speechTick(t)
 updateCaption(t)
 if(playing&&t>=playing.b){if(loop)seek(playing.a);else{playing=null;m.set('pause',true)}}
 send(s,'tick',{speechState:voice?speechState:'',t,d:delay(),live:m.getString('sub-text')||''})
 },150)
}
function setMenu(){
 if(menu.removeAllItems)menu.removeAllItems()
 menu.addItem(menu.item(tr('Mark / Split','标记 / 连续切段')+(reserved(prefs.split)?tr(' (shortcut in use)','（快捷键冲突）'):'  '+prefs.split),cut,{}))
 menu.addItem(menu.item(tr('Open Study','打开学习侧栏')+'  '+prefs.open,()=>{init();s.show();sync()},{}))
}
setMenu()
event.on('iina.window-loaded',init)
event.on('iina.file-loaded',()=>{init();load();setTimeout(()=>s.show(),500)})
