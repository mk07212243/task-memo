import { FirebaseError, initializeApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDocFromCache,
  getDocFromServer,
  getDocsFromCache,
  getDocsFromServer,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  runTransaction,
  serverTimestamp,
  setDoc,
  type DocumentData,
} from 'firebase/firestore'
import type { Sealed, WrappedKey } from '../crypto/vault.ts'
import { firebaseConfig } from './config.ts'
import { AccessDeniedError, type Backend, type Vault } from './types.ts'

const app = initializeApp(firebaseConfig)
const auth = getAuth(app)
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

const vaultRef = (uid: string) => doc(db, 'users', uid, 'vault', 'main')
const keysRef = (uid: string) => collection(db, 'users', uid, 'keys')
const taskRef = (uid: string, id: string) => doc(db, 'users', uid, 'tasks', id)

const toSealed = (d: DocumentData): Sealed => ({ v: d.v, iv: d.iv, ct: d.ct })
const toKey = (d: DocumentData): WrappedKey => ({
  ...toSealed(d),
  kind: d.kind,
  id: d.id,
  salt: d.salt,
})

const isCode = (e: unknown, code: string) => e instanceof FirebaseError && e.code === code

async function loadVault(uid: string): Promise<Vault | null> {
  try {
    const vault = await getDocFromServer(vaultRef(uid))
    if (!vault.exists()) return null
    const keys = await getDocsFromServer(keysRef(uid))
    return { check: toSealed(vault.data()), keys: keys.docs.map((d) => toKey(d.data())) }
  } catch (e) {
    if (isCode(e, 'permission-denied')) throw new AccessDeniedError()
    if (!isCode(e, 'unavailable')) throw e
    // オフライン。前に読んだものがあれば使う。無ければ例外のままにする
    const vault = await getDocFromCache(vaultRef(uid)).catch(() => null)
    if (!vault?.exists()) throw new Error('オフラインのため読み込めません', { cause: e })
    const keys = await getDocsFromCache(keysRef(uid))
    return { check: toSealed(vault.data()), keys: keys.docs.map((d) => toKey(d.data())) }
  }
}

export const backend: Backend = {
  onUser: (callback) =>
    onAuthStateChanged(auth, (u) => callback(u && { uid: u.uid, email: u.email })),
  async signIn() {
    const provider = new GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    await signInWithPopup(auth, provider)
  },
  signOut: () => signOut(auth),
  loadVault,
  createVault: (uid, vault) =>
    runTransaction(db, async (tx) => {
      if ((await tx.get(vaultRef(uid))).exists()) {
        throw new Error('別の端末ですでに設定済みです。ページを再読み込みしてください')
      }
      tx.set(vaultRef(uid), vault.check)
      for (const key of vault.keys) tx.set(doc(keysRef(uid), key.id), key)
    }),
  putKey: (uid, key) => setDoc(doc(keysRef(uid), key.id), key),
  watchTasks: (uid, onChange, onError) =>
    onSnapshot(
      collection(db, 'users', uid, 'tasks'),
      (snapshot) =>
        onChange(
          snapshot.docChanges().map((c) => ({
            id: c.doc.id,
            sealed: c.type === 'removed' ? null : toSealed(c.doc.data()),
          })),
        ),
      onError,
    ),
  putTask: (uid, id, sealed) =>
    setDoc(taskRef(uid, id), { ...sealed, updatedAt: serverTimestamp() }),
  deleteTask: (uid, id) => deleteDoc(taskRef(uid, id)),
}
