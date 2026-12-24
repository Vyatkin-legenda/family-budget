import {configured,connect} from './cloud.js?v=kova9';
import {cats,today,toCents,format,totals,days,dayTotals,parseSpeech,validate,validCategory,csvCell,shouldShowMobileInstall} from './core.js?v=kova8';
const $=id=>document.getElementById(id),dialog=$('entryDialog'),form=$('entryForm'),key='family-budget-v1';
let items=[],range=7,editing=null,recognition=null;
const categoryKey='family-budget-categories-v1',custom={expense:[],income:[]},defaultCats={expense:[...cats.expense],income:[...cats.income]};
let cloud=null,authUser=null,remoteUser=null,remoteReady=false,revision=0,saving=false,authMode='login',authGeneration=0,authInitializing=configured,stateInvalid=false;
let family=null,groupId=null,familyBusy=false,familyReady=false,scopeEpoch=0;
try{const saved=JSON.parse(localStorage.getItem(categoryKey)||'{}');for(const k of ['expense','income'])if(Array.isArray(saved[k]))for(const v of saved[k])if(validCategory(v)&&!cats[k].some(x=>x.toLowerCase()===v.toLowerCase())){custom[k].push(v);cats[k].push(v)}}catch{}
try{const raw=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(raw))items=raw.filter(validate)}catch{}
async function persist(){
 if(authInitializing){alert('Подожди, загружается профиль.');return false}
 if(saving){alert('Подожди, сохраняется предыдущая операция.');return false}
 if(remoteUser){
  if(stateInvalid){alert('Бюджет содержит некорректные данные. Сохранение заблокировано.');return false}if(!remoteReady||!cloud){alert('Облачные данные ещё не загружены.');return false}
  saving=true;try{revision=await cloud.write(remoteUser.uid,revision,items,custom,groupId);$('syncStatus').textContent='Синхронизировано';return true}
  catch(e){$('syncStatus').textContent='Не синхронизировано';alert(e.message==='OUT_OF_DATE'?'Данные изменились на другом устройстве. Открой профиль и нажми «Обновить данные», затем повтори.':e.code==='permission-denied'?'Сохранение отклонено защитой. Обнови страницу до последней версии и проверь данные.':'Не удалось сохранить в облако. Проверь соединение.');return false}
  finally{saving=false}
 }
 try{localStorage.setItem(key,JSON.stringify(items));localStorage.setItem(categoryKey,JSON.stringify(custom));return true}catch{alert('Не удалось сохранить данные в браузере.');return false}
}
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const dateLabel=d=>new Date(d+'T12:00:00').toLocaleDateString('ru-RU',{day:'2-digit',month:'short'});
const palette=['#6B7F5B','#C96F4F','#D9C9B2','#2E3A2F','#9AAB89','#A35D47','#BFA78B','#78837B'];
function drawHistory(data,max){
 const svgNS='http://www.w3.org/2000/svg',W=640,H=248,left=70,right=12,top=15,bottom=30,plotW=W-left-right,plotH=H-top-bottom;
 const incomeByDate=new Map(data.map(d=>[d.date,0]));for(const item of items)if(item.type==='income'&&incomeByDate.has(item.date))incomeByDate.set(item.date,incomeByDate.get(item.date)+item.cents);
 const axis=Math.max(400,Math.ceil(Math.max(max,...incomeByDate.values())/400)*400),base=H-bottom,y=v=>base-v/axis*plotH,step=plotW/data.length,barW=Math.min(24,step*.34);
 function node(tag,attrs={},text){const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e}
 const svg=node('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':'Доходы и расходы за '+data.length+' дней',class:'history-svg'});
 const number=new Intl.NumberFormat('ru-RU',{notation:'compact',maximumFractionDigits:1});
 for(let l=0;l<=4;l++){const v=axis*l/4,yy=y(v);svg.append(node('line',{x1:left,x2:W-right,y1:yy,y2:yy,stroke:l?'#2E3A2F30':'#2E3A2F','stroke-width':'1'}));svg.append(node('text',{x:left-7,y:yy+4,'text-anchor':'end',class:'chart-axis'},number.format(v/100)))}
 data.forEach((d,i)=>{const xx=left+(i+.5)*step,inc=incomeByDate.get(d.date),desc=dateLabel(d.date)+': доходы '+format(inc)+', расходы '+format(d.cents);if(data.length===7||i===0||i===data.length-1||i%7===0)svg.append(node('text',{x:xx,y:H-8,'text-anchor':'middle',class:'chart-axis'},d.date.slice(-2)));const g=node('g',{tabindex:0,'aria-label':desc});g.append(node('title',{},desc));for(const [value,offset,color] of [[inc,-barW-1,'#6B7F5B'],[d.cents,1,'#C96F4F']])g.append(node('rect',{x:xx+offset,y:y(value),width:barW,height:base-y(value),fill:color}));svg.append(g)});
 $('chart').replaceChildren(svg);
}

function render(){
 for(const id of ['newExpense','manual','voice','export','heroVoice'])if($(id))$(id).disabled=authInitializing||familyBusy||Boolean(remoteUser&&!remoteReady);
 $('budgetLabel').textContent=groupId&&family?'Семья: '+family.name:'Личный бюджет';
 const t=totals(items);$('heroBalance').textContent=format(t.balance);$('income').textContent=format(t.income);$('expense').textContent=format(t.expense);
 const data=dayTotals(items,days(range)),sum=data.reduce((s,d)=>s+d.cents,0),max=Math.max(1,...data.map(d=>d.cents));$('periodTotal').textContent=format(sum);$('average').textContent=format(Math.round(sum/range));$('averagePeriod').textContent='За последние '+range+' дней';$('donutTotal').textContent=format(sum);
 drawHistory(data,max);
 const by=Object.create(null);for(const item of items)if(item.type==='expense'&&data.some(d=>d.date===item.date))by[item.category]=(by[item.category]||0)+item.cents;
 const groups=Object.entries(by).sort((a,b)=>b[1]-a[1]);let at=0,stops=[];$('categoryList').replaceChildren();groups.forEach(([cat,amount],i)=>{const end=at+amount/sum*100;stops.push(palette[i%palette.length]+' '+at+'% '+end+'%');at=end;const row=el('div','category-row'),dot=el('i');dot.style.background=palette[i%palette.length];row.append(dot,el('span','',cat),el('b','',format(amount)));$('categoryList').append(row)});
 $('donut').style.background=stops.length?'linear-gradient(to right,'+stops.join(',')+')':'#E8E5DC';if(!groups.length)$('categoryList').append(el('p','sub','Нет расходов в этом периоде.'));
 $('count').textContent=items.length?items.length+' операций':'Нет операций';$('empty').hidden=items.length>0||authInitializing;$('demo').hidden=Boolean(remoteUser);$('transactionsList').replaceChildren();
 [...items].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id)).forEach(t=>{const row=el('div','tx'),desc=el('div');desc.append(el('b','',t.description||t.category),el('small','',t.category+' · '+dateLabel(t.date)));const actions=el('div','tx-actions'),edit=el('button','icon','✎'),del=el('button','icon','×');edit.type=del.type='button';edit.setAttribute('aria-label','Изменить '+(t.description||t.category));del.setAttribute('aria-label','Удалить '+(t.description||t.category));edit.onclick=()=>open('manual',t);del.onclick=async()=>{if(confirm('Удалить эту операцию?')){const old=items;items=items.filter(x=>x.id!==t.id);if(!await persist())items=old;render()}};actions.append(edit,del);row.append(el('div','tx-mark',t.type==='income'?'↑':'↓'),desc,el('span','tx-amount '+t.type,(t.type==='income'?'+':'−')+format(t.cents)),actions);$('transactionsList').append(row)});
}
const type=()=>form.querySelector('[name=type]:checked').value;
function categories(value){$('category').replaceChildren(...cats[type()].map(s=>{const o=el('option','',s);o.value=s;return o}));if(cats[type()].includes(value))$('category').value=value}
function setMode(next){for(const b of form.querySelectorAll('[data-mode]'))b.classList.toggle('selected',b.dataset.mode===next);$('voicePane').hidden=next!=='voice';$('feedback').textContent=''}
function open(next='manual',t=null){if(authInitializing||saving||familyBusy){return}if(remoteUser&&!remoteReady){alert('Обнови данные в профиле, прежде чем добавлять операции.');return}editing=t?.id||null;form.reset();$('categoryEditor').hidden=true;$('formError').textContent='';$('dialogTitle').textContent=t?'Изменить операцию':'Добавить операцию';form.querySelector('[value="'+(t?.type||'expense')+'"]').checked=true;categories(t?.category);$('date').value=t?.date||today();$('amount').value=t?(t.cents/100).toFixed(2).replace('.',','):'';$('description').value=t?.description||'';setMode(next);dialog.showModal();if(next==='manual')$('amount').focus()}
function prefill(info){if(info.cents){$('amount').value=(info.cents/100).toFixed(2).replace('.',',');$('feedback').textContent='Проверь сумму, категорию и дату перед сохранением.'}else $('feedback').textContent='Не удалось определить сумму. Введи её вручную.';if(info.category)categories(info.category);if(info.description)$('description').value=info.description}
form.addEventListener('change',e=>{if(e.target.name==='type')categories()});form.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));$('newExpense').onclick=$('manual').onclick=()=>open();$('voice').onclick=()=>open('voice');if($('heroVoice'))$('heroVoice').onclick=()=>open('voice');$('closeDialog').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{try{recognition?.stop()}catch{}});
form.onsubmit=async e=>{e.preventDefault();if(saving||familyBusy||authInitializing)return;const t={id:editing||(remoteUser?"r-"+(revision+1):crypto.randomUUID()),type:type(),cents:toCents($('amount').value),date:$('date').value,category:$('category').value,description:$('description').value.trim()};if(!validate(t)){$('formError').textContent='Укажи положительную сумму с точностью до копеек и дату.';return}const old=items;items=editing?items.map(x=>x.id===editing?t:x):[...items,t];if(!await persist()){items=old;return}dialog.close();render()};
function updateRange(n){range=n;$('week').classList.toggle('selected',n===7);$('month').classList.toggle('selected',n===30);render()};$('week').onclick=()=>updateRange(7);$('month').onclick=()=>updateRange(30);

$('parseSpeech').onclick=()=>prefill(parseSpeech($('speechText').value));
$('listen').onclick=()=>{const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;if(!Speech){$('feedback').textContent='Голосовой ввод не поддерживается. Используй диктовку клавиатуры или введи текст.';return}try{recognition=new Speech();recognition.lang='ru-RU';recognition.interimResults=false;recognition.onstart=()=>{$('listen').disabled=true;$('feedback').textContent='Слушаю…'};recognition.onresult=e=>{$('speechText').value=e.results[0][0].transcript;prefill(parseSpeech($('speechText').value))};recognition.onerror=()=>{$('feedback').textContent='Не удалось распознать речь. Попробуй ещё раз или введи текст.'};recognition.onend=()=>{$('listen').disabled=false};recognition.start()}catch{$('feedback').textContent='Микрофон недоступен. Введи текст.'}};
$('demo').onclick=async()=>{if(items.length||remoteUser||saving||authInitializing)return;const d=days(7);items=[{id:'d0',type:'income',cents:1000000,date:d[0],category:'Зарплата',description:'Демо: доход'},{id:'d1',type:'expense',cents:14990,date:d[2],category:'Продукты',description:'Демо: магазин'},{id:'d2',type:'expense',cents:30010,date:d[5],category:'Транспорт',description:'Демо: транспорт'}];if(!await persist())items=[];render()};
$('export').onclick=()=>{const safe=csvCell;const csv='\uFEFF'+[['Дата','Тип','Категория','Описание','Сумма (руб.)'],...items.map(t=>[t.date,t.type==='income'?'Доход':'Расход',t.category,t.description,(t.cents/100).toFixed(2).replace('.',',')])].map(a=>a.map(safe).join(';')).join('\r\n');let url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));let a=el('a');a.href=url;a.download='budget.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500)};
if(configured)items=[];render();
$('showCategory').onclick=()=>{$('categoryEditor').hidden=!$('categoryEditor').hidden;if(!$('categoryEditor').hidden)$('newCategory').focus()};
$('addCategory').onclick=async()=>{const k=type(),v=$('newCategory').value.trim();if(!validCategory(v)){$('feedback').textContent='Название категории должно содержать от 1 до 30 обычных символов.';return}const exists=cats[k].find(x=>x.toLowerCase()===v.toLowerCase());if(exists){categories(exists);$('feedback').textContent='Такая категория уже есть.';return}custom[k].push(v);if(!await persist()){custom[k].pop();$('feedback').textContent='Не получилось сохранить категорию.';return}cats[k].push(v);categories(v);$('newCategory').value='';$('categoryEditor').hidden=true;$('feedback').textContent='Категория добавлена.'};
$('dashDate').textContent=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric'}).format(new Date());

const profileDialog=$('profileDialog'),authForm=$('authForm');
function setAuthMode(mode){authMode=mode;$('loginTab').classList.toggle('selected',mode==='login');$('registerTab').classList.toggle('selected',mode==='register');$('nameLabel').hidden=mode==='login';$('spamHint').hidden=mode==='login';$('authName').required=mode==='register';$('authPassword').autocomplete=mode==='login'?'current-password':'new-password';$('authPassword').minLength=mode==='login'?6:12;$('authPassword').placeholder=mode==='login'?'Пароль':'Не менее 12 символов';$('authSubmit').textContent=mode==='login'?'Войти':'Создать аккаунт'}
function profileUI(){
 const user=authUser;authForm.hidden=Boolean(user)||!configured;$('profileInfo').hidden=!user;
 $('authMessage').textContent=!configured?'Облачный проект ещё не подключён. Гостевой режим полностью работает.':user?(user.emailVerified?(groupId?'Общий бюджет семьи':'Личное финансовое пространство'):'Подтверди email, чтобы включить синхронизацию. Не видишь письмо? Проверь папку «Спам».'):'Войдите, чтобы открывать бюджет на разных устройствах.';
 $('profileLabel').textContent=user?user.displayName||'Мой аккаунт':'Мой профиль';
 $('profileButton').querySelector('.avatar').textContent=(user?.displayName||user?.email||'Г')[0].toUpperCase();
 familyUI();
 if(user){$('profileName').textContent=user.displayName||'Пользователь';$('profileEmail').textContent=user.email||'';$('verifyEmail').hidden=user.emailVerified;$('refreshVerification').hidden=user.emailVerified;$('refreshSync').hidden=!user.emailVerified;$('syncStatus').textContent=user.emailVerified?(stateInvalid?'Обнаружены некорректные данные. Сохранение заблокировано, чтобы не потерять записи.':remoteReady?'Синхронизация подключена':'Загрузка личного бюджета…'):'Сначала подтверди email.'}
}
function loadState(state){
 stateInvalid=false;
 for(const k of ['expense','income']){
  custom[k]=[];cats[k]=[...defaultCats[k]];
  const source=state?.categories?.[k];
  if(remoteReady&&!Array.isArray(source))stateInvalid=true;
  for(const v of Array.isArray(source)?source:[]){if(validCategory(v)&&!cats[k].includes(v)){custom[k].push(v);cats[k].push(v)}else if(remoteReady)stateInvalid=true}
 }
 const raw=Array.isArray(state?.items)?state.items:[];
 const seen=new Set();
 items=raw.filter(t=>{if(!validate(t)||seen.has(t.id)){if(remoteReady)stateInvalid=true;return false}seen.add(t.id);return true});
 if(remoteReady&&(!Array.isArray(state?.items)||raw.length>2000||custom.expense.length>100||custom.income.length>100||!Number.isSafeInteger(state.revision)||state.revision<0))stateInvalid=true;
 if(stateInvalid)remoteReady=false; // Never silently overwrite an invalid stored budget.
 render();
}
function guestState(){let guestItems=[],guestCategories={};try{guestItems=JSON.parse(localStorage.getItem(key)||'[]');guestCategories=JSON.parse(localStorage.getItem(categoryKey)||'{}')}catch{}return {items:guestItems,categories:guestCategories}}
async function switchUser(user){
 const generation=++authGeneration;scopeEpoch++;authUser=user;authInitializing=false;remoteReady=false;revision=0;family=null;groupId=null;familyReady=false;familyBusy=false;$('inviteResult').hidden=true;$('copyInvite').hidden=true;$('inviteResult').value='';$('inviteEmail').value='';$('inviteCode').value='';$('familyMessage').textContent='';$('familyMembers').replaceChildren();if(dialog.open)dialog.close();
 if(user?.emailVerified){remoteUser=user;loadState({items:[],categories:{}});profileUI();try{const state=await cloud.read(user.uid);if(generation!==authGeneration)return;revision=state.revision||0;remoteReady=true;loadState(state);profileUI();void refreshFamily()}catch{if(generation===authGeneration){profileUI();$('syncStatus').textContent='Не удалось загрузить облачные данные. Попробуй обновить.'}}}
 else {remoteUser=null;loadState(guestState());profileUI()}
}
async function refreshCloud(){
 if(!remoteUser||saving||familyBusy||dialog.open)return;
 const uid=remoteUser.uid,active=groupId,epoch=scopeEpoch,startRevision=revision;
 try{const state=await cloud.read(uid,active);if(remoteUser?.uid!==uid||scopeEpoch!==epoch||revision!==startRevision||saving||dialog.open)return;revision=state.revision||0;remoteReady=true;loadState(state);profileUI()}
 catch(e){if(scopeEpoch!==epoch)return;if(active&&e.code==='permission-denied'){family=null;familyReady=false;await switchScope(null);$('familyMessage').textContent='Доступ к семейному бюджету изменился.';familyUI()}else $('syncStatus').textContent='Не удалось обновить облачный бюджет.'}
 void refreshFamily();
}
$('profileButton').onclick=$('budgetLabel').onclick=()=>{if(saving||authInitializing||familyBusy)return;profileUI();profileDialog.showModal();if(remoteUser)void refreshFamily()};
for(const id of ['familyShortcut','familyShortcutBottom'])if($(id))$(id).onclick=()=>$('profileButton').click();$('closeProfile').onclick=()=>profileDialog.close();
$('loginTab').onclick=()=>setAuthMode('login');$('registerTab').onclick=()=>setAuthMode('register');
let authBusy=false,nextAuthAt=0;
async function authAction(fn){if(authBusy||Date.now()<nextAuthAt){$('authMessage').textContent='Подожди несколько секунд и попробуй снова.';return}authBusy=true;try{await fn()}finally{authBusy=false;nextAuthAt=Date.now()+4000}}
function authError(e){const c=e?.code||'';if(c.includes('invalid-credential')||c.includes('wrong-password')||c.includes('user-not-found'))return 'Email или пароль неверны.';if(c.includes('email-already-in-use'))return 'Не удалось создать аккаунт. Попробуй войти или восстановить пароль.';if(c.includes('weak-password')||c.includes('password-does-not-meet-requirements'))return 'Используй пароль не короче 12 символов.';if(c.includes('too-many-requests'))return 'Слишком много попыток. Попробуй позже.';if(c.includes('network'))return 'Проверь интернет.';return 'Не удалось выполнить действие. Проверь данные или попробуй позже.'}
authForm.onsubmit=async e=>{e.preventDefault();if(!cloud||saving)return;await authAction(async()=>{const email=$('authEmail').value.trim(),password=$('authPassword').value,name=$('authName').value.trim();$('authSubmit').disabled=true;try{if(authMode==='register'){const result=await cloud.register(email,password,name);$('authMessage').textContent=result.verificationSent?'Письмо подтверждения отправлено. Не видишь письмо? Проверь папку «Спам».':'Аккаунт создан, но письмо пока не отправлено. Запроси его повторно в профиле.';showInstallAfterRegistration(result.verificationSent)}else{await cloud.login(email,password);$('authMessage').textContent='Вход выполнен.'}}catch(e){$('authMessage').textContent=authError(e)}finally{$('authPassword').value='';$('authSubmit').disabled=false}})};
$('resetPassword').onclick=async()=>{if(!cloud)return;const field=$('authEmail'),email=field.value.trim();if(!email||!field.checkValidity()){$('authMessage').textContent='Укажи корректный email.';return}await authAction(async()=>{try{await cloud.reset(email);$('authMessage').textContent='Если аккаунт существует, письмо отправлено.'}catch(e){$('authMessage').textContent=e?.code?.includes('user-not-found')?'Если аккаунт существует, письмо отправлено.':authError(e)}})};
$('verifyEmail').onclick=async()=>{if(!cloud)return;await authAction(async()=>{try{await cloud.verify();$('authMessage').textContent='Письмо подтверждения отправлено. Проверь папку «Спам», если его нет во входящих.'}catch(e){$('authMessage').textContent=authError(e)}})};
$('refreshVerification').onclick=async()=>{try{const user=await cloud.reload();await switchUser(user);if(!user?.emailVerified)$('authMessage').textContent='Email ещё не подтверждён. Проверь папку «Спам» и перейди по ссылке из письма.'}catch(e){$('authMessage').textContent=authError(e)}};
$('refreshSync').onclick=refreshCloud;$('signOut').onclick=async()=>{if(saving||familyBusy)return;try{await cloud.logout();$('authPassword').value=''}catch(e){$('authMessage').textContent=authError(e)}};
function familyUI(){
 const enabled=Boolean(authUser?.emailVerified);
 $('familyPanel').hidden=!enabled;$('familySetup').hidden=!familyReady||Boolean(family);$('familyCurrent').hidden=!familyReady||!family;
 $('familyLoading').hidden=familyReady;
 const owner=family?.owner===authUser?.uid;
 $('familyName').textContent=family?.name||'';$('familyRole').textContent=owner?'Владелец':'Участник';
 $('ownerControls').hidden=!owner;$('leaveFamily').hidden=owner;
 $('personalBudget').classList.toggle('selected',!groupId);$('sharedBudget').classList.toggle('selected',Boolean(groupId));
 $('personalBudget').disabled=familyBusy||!groupId;$('sharedBudget').disabled=familyBusy||Boolean(groupId);
 for(const id of ['createFamily','joinFamily','sendInvite','copyInvite','leaveFamily','refreshFamily','signOut','refreshSync'])$(id).disabled=familyBusy;
}
async function refreshFamily(){
 if(!remoteUser||familyBusy)return;const uid=remoteUser.uid,gen=authGeneration;
 try{const next=await cloud.membership(uid);if(gen!==authGeneration||familyBusy)return;
  const changed=family?.id!==next?.id;family=next;familyReady=true;familyUI();
  if(changed&&groupId&&groupId!==next?.id)await switchScope(null);
  if(profileDialog.open&&next?.owner===uid)await showMembers();
 }catch{if(gen===authGeneration&&!familyReady){$('familyLoading').textContent='Не удалось загрузить семейную группу. Нажми «Обновить».';familyUI()}}
}
async function switchScope(next){
 if(!remoteUser||(next&&family?.id!==next))return;
 const epoch=++scopeEpoch,uid=remoteUser.uid;groupId=next;remoteReady=false;revision=0;
 if(dialog.open)dialog.close();loadState({items:[],categories:{}});profileUI();
 try{const state=await cloud.read(uid,next);if(epoch!==scopeEpoch||uid!==remoteUser?.uid)return;revision=state.revision||0;remoteReady=true;loadState(state);profileUI()}
 catch(e){if(epoch===scopeEpoch){$('syncStatus').textContent='Не удалось загрузить бюджет. Обнови данные.';if(next&&e.code==='permission-denied'){family=null;familyReady=false;await switchScope(null)}}}
}
async function familyAction(fn){
 if(!remoteUser||saving||familyBusy)return;
 const gen=authGeneration;familyBusy=true;familyUI();render();$('familyMessage').textContent='Подожди…';
 try{await fn();if(gen===authGeneration&&$('familyMessage').textContent==='Подожди…')$('familyMessage').textContent='Готово.'}
 catch(e){if(gen===authGeneration)$('familyMessage').textContent=e.message==='ALREADY_MEMBER'?'Ты уже состоишь в семейной группе.':e.message==='INVALID_INVITE'||e.code==='permission-denied'?'Не удалось выполнить действие. Проверь код и email или права доступа.':'Не удалось выполнить действие. Проверь интернет.'}
 finally{if(gen===authGeneration){familyBusy=false;familyUI();render()}}
}
async function showMembers(){
 const id=family?.id,uid=remoteUser?.uid;if(!id||family.owner!==uid)return;
 try{const people=await cloud.members(id);if(family?.id!==id||remoteUser?.uid!==uid)return;
  $('familyMembers').replaceChildren();for(const person of people){const row=el('div','family-member');row.append(el('span','',person.email));if(person.uid===uid)row.append(el('small','sub','Ты'));else{const btn=el('button','secondary','Убрать');btn.onclick=()=>{if(confirm('Убрать участника из семьи? Доступ к общему бюджету будет отключён.'))void familyAction(async()=>{await cloud.removeMember(person.uid);await showMembers()})};row.append(btn)}$('familyMembers').append(row)}
 }catch{$('familyMembers').replaceChildren(el('p','sub','Список участников временно недоступен.'))}
}
$('refreshFamily').onclick=refreshFamily;
$('personalBudget').onclick=()=>familyAction(()=>switchScope(null));
$('sharedBudget').onclick=()=>familyAction(()=>switchScope(family.id));
$('createFamily').onclick=()=>{const name=$('newFamilyName').value.trim();if(!name){$('familyMessage').textContent='Введи название вашей семьи.';return}void familyAction(async()=>{family=await cloud.createFamily(remoteUser.uid,name);familyReady=true;await switchScope(family.id);await showMembers();$('newFamilyName').value=''})};
$('joinFamily').onclick=()=>{const code=$('inviteCode').value.trim().toLowerCase();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(code)){$('familyMessage').textContent='Введи полный код приглашения.';return}void familyAction(async()=>{family=await cloud.join(remoteUser.uid,code);familyReady=true;await switchScope(family.id);$('inviteCode').value=''})};
$('sendInvite').onclick=()=>{const field=$('inviteEmail'),email=field.value.trim();if(!field.checkValidity()||!email){$('familyMessage').textContent='Введи email участника.';return}void familyAction(async()=>{const code=await cloud.invite(family.id,email);$('inviteResult').value=code;$('inviteResult').hidden=false;$('copyInvite').hidden=false;$('familyMessage').textContent='Передай код этому участнику. Он действует 6 дней и один раз.'})};
$('copyInvite').onclick=async()=>{try{await navigator.clipboard.writeText($('inviteResult').value);$('familyMessage').textContent='Код скопирован.'}catch{$('inviteResult').select();$('familyMessage').textContent='Скопируй выделенный код.'}};
$('leaveFamily').onclick=()=>{if(confirm('Выйти из семейной группы? Личный бюджет останется.'))void familyAction(async()=>{await cloud.removeMember(remoteUser.uid);family=null;familyReady=true;await switchScope(null)})};
setAuthMode('login');profileUI();
if(configured){connect().then(c=>{cloud=c;cloud.watch(user=>{void switchUser(user)})}).catch(()=>{authInitializing=false;loadState(guestState());$('authMessage').textContent='Не удалось подключиться к облаку. Гостевой режим доступен.';authForm.hidden=true})}
window.addEventListener('focus',()=>{if(remoteUser&&!dialog.open&&!saving)void refreshCloud()});

function showInstall(afterRegistration=false){$('installRegistrationNote').hidden=!afterRegistration;if(!$('installDialog').open)$('installDialog').showModal()}
function showInstallAfterRegistration(verificationSent=true){if(!shouldShowMobileInstall({userAgent:navigator.userAgent,platform:navigator.platform,mobile:navigator.userAgentData?.mobile,standalone:navigator.standalone===true||window.matchMedia('(display-mode: standalone)').matches,touchPoints:navigator.maxTouchPoints,coarsePointer:window.matchMedia('(pointer: coarse)').matches,screenShortSide:Math.min(screen.width,screen.height)}))return;$('installRegistrationNote').textContent=verificationSent?'Аккаунт создан! Не забудь подтвердить email из письма. Если письма нет во входящих, проверь «Спам».':'Аккаунт создан, но письмо пока не отправлено. Запроси его повторно в профиле.';if(profileDialog.open)profileDialog.close();showInstall(true)}
$('installKova').onclick=()=>showInstall();
$('closeInstall').onclick=()=>$('installDialog').close();

const ratingButton=$('ratingButton'),ratingDialog=$('ratingDialog'),ratingFrame=$('ratingFrame');
if(ratingButton&&ratingDialog&&ratingFrame){
 ratingButton.onclick=()=>{if(!ratingFrame.hasAttribute('src'))ratingFrame.src=ratingFrame.dataset.src;ratingDialog.showModal()};
 $('closeRating').onclick=()=>ratingDialog.close();
}