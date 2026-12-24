// Run against an isolated Firestore emulator, never a live project.
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp,Timestamp,query,where,collection,getDocs} from 'firebase/firestore';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const env=await initializeTestEnvironment({projectId:'demo-family-budget',firestore:{rules:await readFile(new URL('./firestore.rules',import.meta.url),'utf8')}});
try {
 const user=(uid,email,verified=true)=>env.authenticatedContext(uid,{email,email_verified:verified}).firestore();
 const owner=user('owner','owner@example.test'),member=user('member','member@example.test'),stranger=user('stranger','other@example.test'),unverified=user('unverified','member@example.test',false),anon=env.unauthenticatedContext().firestore();
 const id='11111111-1111-4111-8111-111111111111',code='22222222-2222-4222-8222-222222222222';
 const budget=(d,uid)=>doc(d,'budgets',uid),family=d=>doc(d,'families',id),membership=(d,uid)=>doc(d,'familyMemberships',uid),invite=d=>doc(d,'familyInvites',code);
 const empty=()=>({items:[],categories:{expense:[],income:[]},revision:1,updatedAt:serverTimestamp()});
 const person=(email,inviteCode='')=>({groupId:id,inviteCode,email});
 const txn=(id,cents=12510,category='Продукты',type='expense')=>({id,type,cents,date:'2026-12-24',category,description:'Test only'});
 const t1=txn('r-1'),t2=txn('r-2');
 const legacy=txn('33333333-3333-4333-8333-333333333333');
 const familyItem=txn('r-2');
 const patch=(revision,values)=>({...values,revision,updatedAt:serverTimestamp()});
 const first=user('first','first@example.test'),firstBudget=budget(first,'first');
 // Reject malformed first writes, corrupted types, arbitrary fields and bad values.
 for(const item of [null,{}, {id:'example',cents:12510},
   {...t1,cents:-1},{...t1,cents:0},{...t1,cents:100000000001},{...t1,cents:1.5},
   {...t1,type:'constructor'},{...t1,category:'Unknown'},{...t1,date:'2026-13-24'},
   {...t1,date:'2026-12-32'},{...t1,date:'2026-02-29'},{...t1,date:'2026-02-31'},{...t1,date:'2026-04-31'},{...t1,date:'1900-02-29'},{...t1,description:'x'.repeat(101)},{...t1,extra:'unexpected'}]){
   await assertFails(setDoc(firstBudget,{...empty(),items:[item]}));
 }
 await assertFails(setDoc(firstBudget,{...empty(),items:[t1,t2]}));
 await assertFails(setDoc(firstBudget,{...empty(),categories:{expense:[{}],income:[]}}));
 await assertFails(setDoc(firstBudget,{...empty(),categories:{expense:[' '],income:[]}}));
 for(const name of ['a\nb','a\tb','a\u0000b','a\u007fb']) await assertFails(setDoc(firstBudget,{...empty(),categories:{expense:[name],income:[]}}));
 for(const date of ['2000-02-29','2024-02-29','2100-02-28','2026-04-30','2026-12-31']){
   const u=user('date-'+date,'dates@example.test');
   await assertSucceeds(setDoc(budget(u,'date-'+date),{...empty(),items:[{...t1,date}]}));
 }
 await assertSucceeds(setDoc(firstBudget,{...empty(),items:[t1]}));
 await assertFails(updateDoc(firstBudget,patch(3,{items:[t1,t2]}))); // skip revision
 await assertFails(updateDoc(firstBudget,patch(2,{items:[t1,t1]}))); // duplicate
 await assertFails(updateDoc(firstBudget,patch(2,{items:[t1,{...t1,cents:2}]}))); // duplicate ID, different data
 await assertFails(updateDoc(firstBudget,patch(2,{items:[t1,legacy]}))); // cached/old client cannot insert a UUID
 await assertSucceeds(updateDoc(firstBudget,patch(2,{items:[t1,t2]})));
 await assertFails(updateDoc(firstBudget,patch(3,{items:[]}))); // mass delete
 await assertFails(updateDoc(firstBudget,patch(3,{items:[{...t1,cents:1},{...t2,cents:1}]}))); // bulk edit
 await assertSucceeds(updateDoc(firstBudget,patch(3,{items:[{...t1,cents:1},t2]})));
 await assertSucceeds(updateDoc(firstBudget,patch(4,{items:[{...t1,cents:1}]})));
 await assertFails(updateDoc(firstBudget,patch(5,{categories:{expense:['A','B'],income:[]}})));
 await assertFails(updateDoc(firstBudget,patch(5,{categories:{expense:['A'],income:['B']}})));
 await assertSucceeds(updateDoc(firstBudget,patch(5,{categories:{expense:['Pets'],income:[]}})));
 await assertFails(updateDoc(firstBudget,patch(6,{categories:{expense:[],income:[]}})));
 await assertFails(updateDoc(firstBudget,patch(6,{categories:{expense:['Pets','Pets'],income:[]}})));
 await assertFails(updateDoc(firstBudget,patch(6,{items:[{...t1,cents:1},{...t2,id:'r-6',category:'Pets'}],categories:{expense:['Pets','Other'],income:[]}})));
 await assertSucceeds(updateDoc(firstBudget,patch(6,{items:[{...t1,cents:1},{...t2,id:'r-6',category:'Pets'}]})));

 const legacyUser=user('legacy','legacy@example.test'),legacyBudget=budget(legacyUser,'legacy');
 await env.withSecurityRulesDisabled(async context=>setDoc(budget(context.firestore(),'legacy'),{...empty(),items:[legacy]}));
 await assertSucceeds(getDoc(legacyBudget));
 await assertSucceeds(updateDoc(legacyBudget,patch(2,{items:[{...legacy,cents:100}]})));
 await assertSucceeds(updateDoc(legacyBudget,patch(3,{items:[{...legacy,cents:100},txn('r-3')]})));
 await assertSucceeds(setDoc(budget(owner,'owner'),empty()));await assertSucceeds(getDoc(budget(owner,'owner')));
 await assertFails(getDoc(budget(member,'owner')));await assertFails(getDoc(budget(anon,'owner')));
 let batch=writeBatch(owner);batch.set(family(owner),{...empty(),name:'Test family',owner:'owner'});batch.set(membership(owner,'owner'),person('owner@example.test'));await assertSucceeds(batch.commit());
 await assertSucceeds(getDoc(family(owner)));await assertFails(getDoc(family(member)));await assertFails(getDoc(family(anon)));
 await assertFails(setDoc(membership(stranger,'stranger'),person('other@example.test')));
 await assertSucceeds(setDoc(invite(owner),{groupId:id,email:'member@example.test',expiresAt:Timestamp.fromMillis(Date.now()+86400000)}));
 await assertFails(getDoc(invite(stranger)));await assertFails(getDoc(invite(unverified)));await assertSucceeds(getDoc(invite(member)));
 await assertFails(setDoc(membership(member,'member'),person('member@example.test',code))); // code must be consumed atomically
 batch=writeBatch(member);batch.set(membership(member,'member'),person('member@example.test',code));batch.delete(invite(member));await assertSucceeds(batch.commit());
 await assertSucceeds(getDoc(family(member)));await assertFails(getDoc(family(stranger)));await assertFails(getDoc(budget(member,'owner')));
 await assertFails(updateDoc(family(member),patch(2,{items:[null]})));
 await assertFails(updateDoc(family(member),patch(2,{items:[{...familyItem,type:'constructor'}]})));
 await assertFails(updateDoc(family(member),patch(2,{items:[{...familyItem,cents:-1}]})));
 await assertFails(updateDoc(family(member),patch(2,{items:[t1,t2]})));
 await assertFails(updateDoc(family(member),patch(2,{categories:{expense:[{}],income:[]}})));
 await assertSucceeds(updateDoc(family(member),{items:[familyItem],revision:2,updatedAt:serverTimestamp()}));
 assert.equal((await getDoc(family(owner))).data().items[0].cents,12510);assert.equal((await getDoc(budget(owner,'owner'))).data().items.length,0);
 await assertFails(updateDoc(family(member),{owner:'member',revision:3,updatedAt:serverTimestamp()}));await assertFails(updateDoc(family(stranger),{revision:3,updatedAt:serverTimestamp()}));
 const list=await assertSucceeds(getDocs(query(collection(owner,'familyMemberships'),where('groupId','==',id))));assert.equal(list.size,2);
 await assertFails(getDocs(query(collection(member,'familyMemberships'),where('groupId','==',id))));
 await assertFails(deleteDoc(membership(member,'owner')));await assertSucceeds(deleteDoc(membership(owner,'member')));await assertFails(getDoc(family(member)));
 await assertFails(setDoc(membership(member,'member'),person('member@example.test',code))); // expired/consumed code cannot rejoin
 await assertFails(deleteDoc(membership(owner,'owner')));
 console.log('PASS: access isolation, one-time invite, revisions, revocation, entry/category schema, duplicate/mass mutation rejection');
} finally {await env.cleanup()}
