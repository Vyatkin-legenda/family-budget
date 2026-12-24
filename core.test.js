import test from 'node:test';import assert from 'node:assert/strict';import {toCents,totals,days,dayTotals,parseSpeech,validate,cats,validCategory,csvCell,shouldShowMobileInstall} from './core.js';
test('Копейки и исправление',()=>{let items=[{type:'income',cents:toCents('10 000'),date:'2026-12-24'},{type:'expense',cents:toCents('149,90'),date:'2026-12-24'},{type:'expense',cents:toCents('300,10'),date:'2026-12-24'}];assert.equal(totals(items).balance,955000);items[2].cents=toCents('300,09');assert.equal(totals(items).balance,955001);assert.equal(dayTotals(items,['2026-12-24'])[0].cents,44999);assert.equal(totals(JSON.parse(JSON.stringify(items))).balance,955001)});
test('Некорректная сумма',()=>{for(const s of ['-5','0','2.123','abc','1e3','','1,2,3'])assert.equal(toCents(s),null);assert.equal(toCents('1,5'),150)});
test('Голос и текст',()=>{assert.equal(parseSpeech('Потратил 450 рублей на продукты').cents,45000);assert.equal(parseSpeech('потратил четыреста пятьдесят рублей на продукты').cents,45000);assert.equal(parseSpeech('Потратил 450 рублей на продукты').category,'Продукты')});
test('Даты',()=>assert.deepEqual(days(2,new Date(2026,11,24)),['2026-12-23','2026-12-24']));
test('Своя категория',()=>{cats.expense.push('Питомцы');assert.ok(validate({id:'1',type:'expense',category:'Питомцы',cents:100,date:'2026-12-24',description:'Корм'}));assert.ok(!validate({id:'2',type:'income',category:'Питомцы',cents:100,date:'2026-12-24',description:''}))});

test('Инструкция только на телефоне после регистрации',()=>{
 assert.equal(shouldShowMobileInstall({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Mobile Safari'}),true);
 assert.equal(shouldShowMobileInstall({userAgent:'Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/130 Mobile Safari'}),true);
 assert.equal(shouldShowMobileInstall({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130',mobile:false}),false);
 assert.equal(shouldShowMobileInstall({userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari'}),false);
 assert.equal(shouldShowMobileInstall({userAgent:'Mozilla/5.0 (iPad; CPU OS 26_0) Mobile Safari'}),false);
 assert.equal(shouldShowMobileInstall({userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome/130 Safari'}),false);
 assert.equal(shouldShowMobileInstall({userAgent:'iPhone',standalone:true}),false);
 assert.equal(shouldShowMobileInstall({userAgent:'Android 15 Mobile',standalone:true}),false);
});

test('Manual and voice UI wiring',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('./index.html',import.meta.url),'utf8');
 const app=await readFile(new URL('./app.js',import.meta.url),'utf8');
 assert.deepEqual([...html.matchAll(/data-mode="([^"]+)"/g)].map(m=>m[1]),['manual','voice']);
 assert.ok(!/scan|receipt|tesseract/i.test(app));
 for(const m of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(html.includes('id="'+m[1]+'"'),'Missing DOM id: '+m[1]);
});
test('Hostile transaction fields are rejected',()=>{
 const good={id:'x1',type:'expense',cents:100,date:'2026-12-24',category:'Продукты',description:'test'};
 assert.ok(validate(good));
 for(const bad of [null,[],{...good,type:'constructor'},{...good,type:'__proto__'},{...good,cents:-1},{...good,cents:100000000001},{...good,date:'2026-02-31'},{...good,date:123},{...good,description:'x'.repeat(101)},{...good,extra:'field'}])assert.equal(validate(bad),false);
 assert.equal(validCategory(' bad '),false);assert.equal(validCategory('a\n'),false);
});
test('CSV hostile formula values are neutralized',()=>{
 for(const v of ['=1+1','  =1+1','\n=1+1','\tdata','＋1','@SUM(1)','\uFEFF=1'])assert.ok(csvCell(v).startsWith('"\''));
 assert.equal(csvCell('hello,"world"'),'"hello,""world"""');
});
test('Мобильная подсказка при desktop UA и узком сенсорном экране',()=>{
 assert.equal(shouldShowMobileInstall({userAgent:'Macintosh Safari',platform:'MacIntel',touchPoints:5,coarsePointer:true,screenShortSide:390}),true);
 assert.equal(shouldShowMobileInstall({userAgent:'Macintosh Safari',platform:'MacIntel',touchPoints:5,coarsePointer:true,screenShortSide:820}),false);
 assert.equal(shouldShowMobileInstall({userAgent:'Windows NT',touchPoints:0,coarsePointer:false,screenShortSide:390}),false);
 assert.equal(shouldShowMobileInstall({userAgent:'iPhone',touchPoints:5,coarsePointer:true,screenShortSide:390,standalone:true}),false);
});

test('Firebase хранит вход между перезапусками и поддерживает явный выход',async()=>{
 const {readFile}=await import('node:fs/promises');const source=await readFile(new URL('./cloud.js',import.meta.url),'utf8');
 assert.match(source,/setPersistence\(session,auth\.browserLocalPersistence\)/);
 assert.match(source,/async logout\(\)\{return auth\.signOut\(session\)\}/);
});
