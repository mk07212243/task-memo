import type { Sealed, WrappedKey } from '../crypto/vault.ts'

export type User = { uid: string; email: string | null }

/** check は「正しいデータ鍵で開けたか」を確かめるための暗号文。 */
export type Vault = { check: Sealed; keys: WrappedKey[] }

/** sealed が null なら削除。 */
export type TaskChange = { id: string; sealed: Sealed | null }

/** セキュリティルールが未設定か、許可されていないアカウント。 */
export class AccessDeniedError extends Error {}

/** 同期先。ここから先には暗号文しか渡さない。 */
export interface Backend {
  onUser(callback: (user: User | null) => void): () => void
  signIn(): Promise<void>
  signOut(): Promise<void>
  /** 未作成なら null。確認できないときは必ず例外にする(誤って作り直させないため)。 */
  loadVault(uid: string): Promise<Vault | null>
  /** すでにあれば失敗する。 */
  createVault(uid: string, vault: Vault): Promise<void>
  putKey(uid: string, key: WrappedKey): Promise<void>
  watchTasks(
    uid: string,
    onChange: (changes: TaskChange[]) => void,
    onError: (error: Error) => void,
  ): () => void
  /** 返り値は同期先に届いたら完了する。オフライン中は待ち続ける。 */
  putTask(uid: string, id: string, sealed: Sealed): Promise<void>
  deleteTask(uid: string, id: string): Promise<void>
}
