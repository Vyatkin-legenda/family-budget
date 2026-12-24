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
 client={
  watch:cb=>auth.onAuthStateChanged(session,cb),
  async login(email,password){return auth.signInWithEmailAndPassword(session,email,password)},
  async register(email,password,name){const {user}=await auth.createUserWithEmailAndPassword(session,email,password);await auth.updateProfile(user,{displayName:name});await auth.sendEmailVerification(user);return user},
  async verify(){if(session.currentUser)await auth.sendEmailVerification(session.currentUser)},
  async reload(){const u=session.currentUser;if(!u)return null;await auth.reload(u);await u.getIdToken(true);return u},
  async reset(email){return auth.sendPasswordResetEmail(session,email)},
  async logout(){return auth.signOut(session)},
  async read(uid){const s=await db.getDocFromServer(db.doc(store,'budgets',uid));return s.exists()?s.data():{items:[],categories:{expense:[],income:[]},revision:0}},
  async write(uid,revision,items,categories){
    const ref=db.doc(store,'budgets',uid);return db.runTransaction(store,async tx=>{
       const snap=await tx.get(ref),current=snap.exists()?snap.data().revision:0;
       if(current!==revision)throw new Error('OUT_OF_DATE');
       const next=revision+1;tx.set(ref,{items,categories,revision:next,updatedAt:db.serverTimestamp()});return next;
    })
  }
 };return client;
}
