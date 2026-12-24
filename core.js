export const cats={expense:['Продукты','Транспорт','Дом','Здоровье','Развлечения','Образование','Покупки','Другое'],income:['Зарплата','Подработка','Подарок','Другое']};
export function today(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function toCents(input){const s=String(input).trim().replace(/[\s\u00a0]/g,'').replace(',','.');if(!/^\d+(?:\.\d{1,2})?$/.test(s))return null;let [whole,fraction='']=s.split('.');const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));return Number.isSafeInteger(n)&&n>0&&n<=100000000000?n:null}
export function format(cents){return new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2}).format(cents/100)}
export function totals(items){return items.reduce((s,t)=>{s[t.type]+=t.cents;s.balance+=(t.type==='income'?1:-1)*t.cents;return s},{income:0,expense:0,balance:0})}
export function days(n,ref=new Date()){return Array.from({length:n},(_,i)=>{let d=new Date(ref);d.setDate(d.getDate()-n+1+i);return today(d)})}
export function dayTotals(items,keys){const map=Object.fromEntries(keys.map(k=>[k,0]));for(const t of items)if(t.type==='expense'&&Object.hasOwn(map,t.date))map[t.date]+=t.cents;return keys.map(date=>({date,cents:map[date]}))}
export function guessCategory(s){s=s.toLowerCase();for(const [cat,re] of [['Продукты',/продукт|магазин|пятёроч|пятероч|магнит|еда|супермаркет|перекр[её]сток/],['Транспорт',/такси|транспорт|автобус|метро|бензин|проезд/],['Дом',/квартир|коммун|свет|вода|аренд|жкх/],['Здоровье',/аптек|лекарств|врач|здоров/],['Развлечения',/кино|игр|театр|кафе|ресторан/],['Образование',/школ|книг|курс|учеб/],['Покупки',/одежд|обув|техник|маркетплейс/]])if(re.test(s))return cat;return 'Другое'}
const words={'ноль':0,'один':1,'одна':1,'два':2,'две':2,'три':3,'четыре':4,'пять':5,'шесть':6,'семь':7,'восемь':8,'девять':9,'десять':10,'одиннадцать':11,'двенадцать':12,'тринадцать':13,'четырнадцать':14,'пятнадцать':15,'шестнадцать':16,'семнадцать':17,'восемнадцать':18,'девятнадцать':19,'двадцать':20,'тридцать':30,'сорок':40,'пятьдесят':50,'шестьдесят':60,'семьдесят':70,'восемьдесят':80,'девяносто':90,'сто':100,'двести':200,'триста':300,'четыреста':400,'пятьсот':500,'шестьсот':600,'семьсот':700,'восемьсот':800,'девятьсот':900};
export function parseSpeech(s){let lower=s.toLowerCase(),digits=lower.match(/\d+(?:\s\d{3})*(?:[.,]\d{1,2})?/);let cents=digits?toCents(digits[0]):null;if(!cents){let sum=0,group=0,seen=false;for(const w of lower.split(/[^а-яё]+/)){if(Object.hasOwn(words,w)){group+=words[w];seen=true}else if(/^тысяч(?:а|и)?$/.test(w)){sum+=(group||1)*1000;group=0;seen=true}else if(seen)break}if(seen)cents=toCents(sum+group)}return {cents,category:guessCategory(s),description:s.trim().slice(0,100)}}
export function validCategory(v){return typeof v==='string'&&v.length<=30&&v.trim()===v&&v.length>0&&!/[\u0000-\u001f\u007f]/.test(v)}
export function validate(t){
 if(!t||typeof t!=='object'||Array.isArray(t)||Object.keys(t).length!==6||!['id','type','cents','date','category','description'].every(k=>Object.hasOwn(t,k)))return false;
 if(t.type!=='expense'&&t.type!=='income')return false;
 if(typeof t.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(t.id)||!Number.isSafeInteger(t.cents)||t.cents<=0||t.cents>100000000000||!validCategory(t.category)||!cats[t.type].includes(t.category)||typeof t.description!=='string'||t.description.length>100)return false;
 if(typeof t.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(t.date))return false;
 const d=new Date(t.date+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===t.date;
}
export function csvCell(value){let s=String(value);if(/^[\s\u0000-\u001f\u007f]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}

// The offer is intended for phones, not tablets or desktop browsers; skip existing home-screen apps.
export function shouldShowMobileInstall({userAgent='',platform='',mobile=false,standalone=false,touchPoints=0,coarsePointer=false,screenShortSide=Infinity}={}){
 if(standalone||/iPad/i.test(userAgent))return false;
 return /iPhone|iPod/i.test(platform)||/iPhone|iPod|Windows Phone|Android.*Mobile/i.test(userAgent)||mobile===true||(touchPoints>0&&coarsePointer&&screenShortSide<=600);
}
