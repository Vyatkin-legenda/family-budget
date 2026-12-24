import { firebaseConfig } from './firebase-config.js';
export const configured=Boolean(firebaseConfig?.apiKey&&firebaseConfig?.projectId);
let client;
export async function connect(){
 if(!configured)return null;
 if(client)return client;
 const base='https://www.gstatic.com/firebasejs/13.5.1/';
 const [a,auth,db]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
 const app=a.initializeApp(firebaseConfig),session=auth.getAuth(app),store=db.getFirestore(app);
 session.languageCode='ru';
 try{await auth.setPersistence(session,auth.browserLocalPersistence)}catch{await auth.setPersistence(session,auth.browserSessionPersistence)}
 const ref=(collection,id)=>db.doc(store,collection,id);
 const budgetRef=(uid,groupId)=>groupId?ref('families',groupId):ref('budgets',uid);
 const memberRef=uid=>ref('familyMemberships',uid), inviteRef=code=>ref('familyInvites',code);
 const readDoc=async r=>{const s=await db.getDocFromServer(r);return s.exists()?s.data():null};
 const blank=()=>({items:[],categories:{expense:[],income:[]},revision:0});
 const memberData=(groupId,inviteCode)=>({groupId,inviteCode,email:session.currentUser.email});
 client={
  watch:cb=>auth.onAuthStateChanged(session,cb),
  async login(email,password){return auth.signInWithEmailAndPassword(session,email,password)},
  async register(email,password,name){const {user}=await auth.createUserWithEmailAndPassword(session,email,password);await auth.updateProfile(user,{displayName:name});let verificationSent=true;try{await auth.sendEmailVerification(user)}catch{verificationSent=false}return {user,verificationSent}},
  async verify(){if(session.currentUser)await auth.sendEmailVerification(session.currentUser)},
  async reload(){const u=session.currentUser;if(!u)return null;await auth.reload(u);await u.getIdToken(true);return u},
  async reset(email){return auth.sendPasswordResetEmail(session,email)},
  async logout(){return auth.signOut(session)},
  async read(uid,groupId=null){const data=await readDoc(budgetRef(uid,groupId));if(groupId&&!data)throw Error('GROUP_MISSING');return data||blank()},
  async write(uid,revision,items,categories,groupId=null){
    const r=budgetRef(uid,groupId);return db.runTransaction(store,async tx=>{
      const snap=await tx.get(r),current=snap.exists()?snap.data().revision:0;
      if(current!==revision)throw new Error('OUT_OF_DATE');
      const next=revision+1,values={items,categories,revision:next,updatedAt:db.serverTimestamp()};
      if(groupId)tx.update(r,values);else tx.set(r,values);
      return next;
    })
  },
  async membership(uid){
    const member=await readDoc(memberRef(uid));if(!member)return null;
    const group=await readDoc(ref('families',member.groupId));if(!group)return null;
    return {id:member.groupId,name:group.name,owner:group.owner};
  },
  async createFamily(uid,name){
    const id=crypto.randomUUID(),batch=db.writeBatch(store);
    batch.set(ref('families',id),{...blank(),owner:uid,name,revision:1,updatedAt:db.serverTimestamp()});
    batch.set(memberRef(uid),memberData(id,''));await batch.commit();
    return {id,name,owner:uid};
  },
  async invite(groupId,email){
    const code=crypto.randomUUID();
    await db.setDoc(inviteRef(code),{groupId,email,expiresAt:db.Timestamp.fromMillis(Date.now()+6*86400000)});
    return code;
  },
  async join(uid,code){
    await db.runTransaction(store,async tx=>{
      const member=await tx.get(memberRef(uid));if(member.exists())throw Error('ALREADY_MEMBER');
      const inv=await tx.get(inviteRef(code));if(!inv.exists())throw Error('INVALID_INVITE');
      const {groupId}=inv.data();tx.set(memberRef(uid),memberData(groupId,code));tx.delete(inviteRef(code));
    });
    return client.membership(uid);
  },
  async members(groupId){
    const q=db.query(db.collection(store,'familyMemberships'),db.where('groupId','==',groupId));
    const result=await db.getDocsFromServer(q);return result.docs.map(d=>({uid:d.id,email:d.data().email}));
  },
  async removeMember(uid){await db.deleteDoc(memberRef(uid))}
 };return client;
}
