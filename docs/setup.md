# 自分でやる設定

画面の文言は変わっていることがある。

## A. GitHub

1. 公開リポジトリを空で作る(README・.gitignore・ライセンスは付けない)。
2. Settings → Pages → Source を **GitHub Actions** にする。

`main` に push すると、テストに通ったものだけが公開される。

## B. Firebase

1. <https://console.firebase.google.com/> でプロジェクトを作る。Google アナリティクスは無効でよい。料金プランは無料の Spark のまま。
2. Authentication → Sign-in method で **Google** を有効にする。
3. Authentication → Settings → 承認済みドメインに `<ユーザー名>.github.io` を追加する。
4. Firestore Database を作る。場所は `asia-northeast1`(東京)。**後から変えられない**。
   ルールは **本番環境モード**(最初は全部拒否)を選ぶ。
5. プロジェクトの設定 → マイアプリ → ウェブアプリを追加し、表示された `firebaseConfig` を `src/backend/config.ts` に書く(別のプロジェクトを使うなら `vite.config.ts` の `frame-src` も直す)。
6. アプリにログインし、表示されたセキュリティルールを Firestore Database → ルール に貼って公開する。

サービスアカウントの秘密鍵は使わないので、作らない。
