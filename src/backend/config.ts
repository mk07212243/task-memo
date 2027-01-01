// 配信する JS に必ず含まれる公開情報で、秘密ではない。
// データは firestore.rules(本人の UID だけ許可)と端末内での暗号化で守る。
export const firebaseConfig = {
  apiKey: 'AIzaSyDIUa_O3Fa9Ue0DNl18o2plhh_gp3hbnJg',
  authDomain: 'task-memo-d7a78.firebaseapp.com',
  projectId: 'task-memo-d7a78',
  appId: '1:1038264659051:web:22654d32f15ec25183952e',
}
