# タスクメモ (task-memo)

日付ごとのタスクとサブタスクを、Mac と Android の両方から見られるようにする自分用の Web アプリです。
タスクは端末の中で暗号化してから同期します。

**開発中です。** 今あるのは次の 2 つです。

- パスキーの動作確認ページ(`prf-check.html`)
- 暗号化の中核部分とそのテスト(`src/crypto/`)

設計は [docs/design.md](docs/design.md)、必要な設定は [docs/setup.md](docs/setup.md) にあります。

## 手元で動かす

Node.js 22.12 以降が必要です(それより古いと `npm run lint` が動きません)。

```bash
npm install
npm run dev      # http://localhost:5173/prf-check.html
npm test
npm run lint
npm run build
```

## 使用技術

TypeScript / Vite / Web Crypto / WebAuthn(PRF 拡張) / Vitest / oxlint

開発支援: Claude Code
