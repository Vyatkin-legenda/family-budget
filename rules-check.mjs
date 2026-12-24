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
 await assertSucceeds(updateDoc(family(member),{items:[{id:'example',cents:12510}],revision:2,updatedAt:serverTimestamp()}));
 assert.equal((await getDoc(family(owner))).data().items[0].cents,12510);assert.equal((await getDoc(budget(owner,'owner'))).data().items.length,0);
 await assertFails(updateDoc(family(member),{owner:'member',revision:3,updatedAt:serverTimestamp()}));await assertFails(updateDoc(family(stranger),{revision:3,updatedAt:serverTimestamp()}));
 const list=await assertSucceeds(getDocs(query(collection(owner,'familyMemberships'),where('groupId','==',id))));assert.equal(list.size,2);
 await assertFails(getDocs(query(collection(member,'familyMemberships'),where('groupId','==',id))));
 await assertFails(deleteDoc(membership(member,'owner')));await assertSucceeds(deleteDoc(membership(owner,'member')));await assertFails(getDoc(family(member)));
 await assertFails(setDoc(membership(member,'member'),person('member@example.test',code))); // expired/consumed code cannot rejoin
 await assertFails(deleteDoc(membership(owner,'owner')));
 console.log('PASS: verified owner, invited member, isolated budgets, one-time invite, revision and revocation');
} finally {await env.cleanup()}
