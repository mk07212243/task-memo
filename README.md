# タスクメモ (task-memo)

日付ごとのタスクとサブタスクを、Mac と Android の両方から見られるようにする自分用の Web アプリです。
タスクは端末の中で暗号化してから同期します。

**https://mk07212243.github.io/task-memo/**

- 日付ごとのタスクとサブタスクの追加、編集、完了、削除、日付の変更
- 過去の未完了タスクを先頭に表示
- Google ログインした本人だけが読み書きできる同期(Firestore)
- パスキー(PRF 拡張)による暗号化と、復旧コード、予備のパスキー

Chrome(Mac / Android)を想定しています。パスキーの動作確認ページは `prf-check.html` です。

設計は [docs/design.md](docs/design.md)、必要な設定は [docs/setup.md](docs/setup.md) にあります。

## 手元で動かす

Node.js 22.12 以降が必要です(それより古いと `npm run lint` が動きません)。

```bash
npm install
npm run dev      # http://localhost:5173/
npx vite --mode fake  # 同期先を使わずに試す
npm test
npm run lint
npm run build
```

## 使用技術

TypeScript / React / Vite / Firebase(Authentication, Firestore) / Web Crypto / WebAuthn(PRF 拡張) / Vitest / oxlint

開発支援: Claude Code
