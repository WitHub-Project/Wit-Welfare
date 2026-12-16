/**
 * 鍵の管理と利用者（P3-02・P3-06）：初回の管理者作成、PIN でのロック解除・ロック、利用者の追加、PIN の変更。
 * PIN は任意（P32-01・ADR-0021）。PIN を使わない利用者は、データ鍵を端末ラップ鍵だけで包み、PIN なしで開く。
 * あとから PIN を登録すると、PIN で包み直してロックを使えるようにする
 */
import {
  generateDek,
  generateDeviceWrapKey,
  newKdfParams,
  openDekForDevice,
  sealDekForDevice,
  unwrapDek,
  wrapDek,
  type KdfParams,
  type WrappedKey,
} from '@yorisoi/crypto';
import type { YorisoiDB } from './schema';
import type { KeySource } from './sealed-store';
import type { Role, UserRec } from './types';

export const PIN_MIN_LENGTH = 6;
/** これだけ続けて間違えたら、しばらく試せないようにする */
export const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000;

export class VaultError extends Error {
  constructor(
    readonly code:
      | 'bad-pin'
      | 'locked-out'
      | 'weak-pin'
      | 'not-admin'
      | 'last-admin'
      | 'no-user'
      | 'not-setup'
      | 'already-setup'
      | 'no-pin'
      | 'has-pin'
      | 'bad-name',
    message: string,
    readonly retryAt?: number,
  ) {
    super(message);
    this.name = 'VaultError';
  }
}

export function validatePin(pin: string): void {
  if (!/^\d+$/u.test(pin) || pin.length < PIN_MIN_LENGTH) {
    throw new VaultError('weak-pin', `PINは${PIN_MIN_LENGTH}桁以上の数字にしてください`);
  }
  if (/^(\d)\1+$/u.test(pin) || '0123456789012'.includes(pin) || '9876543210987'.includes(pin)) {
    throw new VaultError('weak-pin', '同じ数字や連続した数字だけのPINは使えません');
  }
}

/** PIN を登録しているか（PIN を使わない利用者は deviceKey だけを持つ） */
/** 初めての登録で名前を入れなかったときの名前（P33-01） */
export const DEFAULT_ADMIN_NAME = '管理人';
/** 表示名の長さの上限 */
export const NAME_MAX = 40;

export function hasPin(user: Pick<UserRec, 'wrapped'> | null | undefined): boolean {
  return Boolean(user?.wrapped);
}

/** PIN で包んだ鍵。PIN を使わない利用者には PIN の操作をさせない */
function pinWrapped(user: UserRec): WrappedKey {
  if (!user.wrapped) throw new VaultError('no-pin', 'PINが登録されていません');
  return user.wrapped;
}

export interface VaultOptions {
  /** テストで KDF を軽くする */
  kdf?: () => KdfParams;
  now?: () => number;
  newId?: () => string;
}

export class Vault implements KeySource {
  private key: CryptoKey | null = null;
  private current: UserRec | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly kdf: () => KdfParams;
  private readonly now: () => number;
  private readonly newId: () => string;

  constructor(
    private readonly db: YorisoiDB,
    opts: VaultOptions = {},
  ) {
    this.kdf = opts.kdf ?? (() => newKdfParams());
    this.now = opts.now ?? (() => Date.now());
    this.newId = opts.newId ?? (() => crypto.randomUUID());
  }

  dek(): CryptoKey | null {
    return this.key;
  }

  get user(): UserRec | null {
    return this.current;
  }

  get unlocked(): boolean {
    return this.key !== null;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  async isSetUp(): Promise<boolean> {
    return (await this.db.device.get('device')) !== undefined && (await this.db.users.count()) > 0;
  }

  async listUsers(): Promise<UserRec[]> {
    const users = await this.db.users.toArray();
    return users.sort((a, b) => a.createdAt - b.createdAt);
  }

  private async dwk(): Promise<CryptoKey> {
    const d = await this.db.device.get('device');
    if (!d) throw new VaultError('not-setup', '初回の設定がまだです');
    return d.dwk;
  }

  /**
   * 初回：端末ラップ鍵・データ鍵・管理者を作り、ロックを解除する。
   * PIN を渡さないときは PIN なしで使い始める（P32-01）。あとから registerPin で PIN を登録できる
   */
  async setup(displayName: string, pin?: string): Promise<UserRec> {
    if (await this.isSetUp()) throw new VaultError('already-setup', 'すでに設定されています');
    if (pin !== undefined) validatePin(pin);
    const dwk = await generateDeviceWrapKey();
    const dek = await generateDek();
    const id = this.newId();
    const kdf = this.kdf();
    const keys = pin === undefined ? { deviceKey: await sealDekForDevice(dek, dwk, id) } : { wrapped: await wrapDek(dek, pin, dwk, id, kdf) };
    const user: UserRec = {
      id,
      displayName: displayName.trim().slice(0, NAME_MAX) || DEFAULT_ADMIN_NAME,
      role: 'admin',
      patientIds: [],
      ...keys,
      failedAttempts: 0,
      lockedUntil: 0,
      createdAt: this.now(),
    };
    await this.db.transaction('rw', this.db.device, this.db.users, async () => {
      await this.db.device.put({ id: 'device', dwk, createdAt: this.now(), kdfDefault: kdf.alg });
      await this.db.users.put(user);
    });
    return pin === undefined ? this.openWithoutPin(user.id) : this.unlock(user.id, pin);
  }

  /** PIN を使わない利用者を開く（P32-01）。PIN を登録した利用者には使えない */
  async openWithoutPin(userId: string): Promise<UserRec> {
    const user = await this.db.users.get(userId);
    if (!user) throw new VaultError('no-user', '利用者が見つかりません');
    if (user.wrapped || !user.deviceKey) throw new VaultError('has-pin', 'PINを入れてください');
    this.key = await openDekForDevice(user.deviceKey, await this.dwk(), user.id);
    this.current = user;
    this.emit();
    return user;
  }

  /**
   * 起動したとき、PIN なしで開いてよい利用者（利用者が1人で、PIN を登録していない）。
   * 利用者が2人以上のときは、ロック画面で選んでもらう
   */
  async autoOpenUser(): Promise<UserRec | null> {
    const users = await this.listUsers();
    return users.length === 1 && !hasPin(users[0]) ? users[0]! : null;
  }

  /**
   * PIN を使っていない今の利用者が PIN を登録する（P32-01。ロックの画面から）。
   * データ鍵を PIN で包み直し、端末ラップ鍵だけで包んだものは消す。データ自体は暗号化し直さない
   */
  async registerPin(pin: string): Promise<void> {
    const me = this.current;
    if (!me) throw new VaultError('no-user', 'ロックを解除してください');
    if (me.wrapped || !me.deviceKey) throw new VaultError('has-pin', 'PINはもう登録されています');
    validatePin(pin);
    const dwk = await this.dwk();
    const dek = await openDekForDevice(me.deviceKey, dwk, me.id, true);
    const wrapped = await wrapDek(dek, pin, dwk, me.id, this.kdf());
    // 包み直したもので開けることを確かめてから、PIN なしの鍵を消す
    await unwrapDek(wrapped, pin, dwk, me.id);
    await this.db.users.update(me.id, { wrapped, deviceKey: undefined, failedAttempts: 0, lockedUntil: 0 });
    const { deviceKey: _drop, ...rest } = me;
    this.current = { ...rest, wrapped };
    this.emit();
  }

  async unlock(userId: string, pin: string): Promise<UserRec> {
    const user = await this.db.users.get(userId);
    if (!user) throw new VaultError('no-user', '利用者が見つかりません');
    const now = this.now();
    if (user.lockedUntil > now) {
      throw new VaultError('locked-out', 'しばらく時間をおいてから試してください', user.lockedUntil);
    }
    let dek: CryptoKey;
    try {
      dek = await unwrapDek(pinWrapped(user), pin, await this.dwk(), user.id);
    } catch (e) {
      if (e instanceof VaultError) throw e;
      const failed = user.failedAttempts + 1;
      const over = failed - MAX_ATTEMPTS;
      const lockedUntil = over >= 0 ? now + LOCKOUT_MS * 2 ** Math.min(over, 6) : 0;
      await this.db.users.update(user.id, { failedAttempts: failed, lockedUntil });
      if (lockedUntil) throw new VaultError('locked-out', 'PINを続けて間違えたため、しばらく試せません', lockedUntil);
      throw new VaultError('bad-pin', `PINが違います（あと${MAX_ATTEMPTS - failed}回）`);
    }
    await this.db.users.update(user.id, { failedAttempts: 0, lockedUntil: 0 });
    this.key = dek;
    this.current = { ...user, failedAttempts: 0, lockedUntil: 0 };
    this.emit();
    return this.current;
  }

  lock(): void {
    this.key = null;
    this.current = null;
    this.emit();
  }

  private requireAdmin(): UserRec {
    if (!this.current || this.current.role !== 'admin') throw new VaultError('not-admin', '管理者だけが行えます');
    return this.current;
  }

  /**
   * 管理者が自分の PIN を入れ直して、新しい利用者に鍵を渡す。
   * ほかの人と端末を使うことになるので、PIN を登録していない管理者は先に PIN を登録する（P32-01）
   */
  async addUser(adminPin: string, u: { displayName: string; role: Role; pin: string; patientIds?: string[] }): Promise<UserRec> {
    const admin = this.requireAdmin();
    const adminWrapped = pinWrapped(admin);
    validatePin(u.pin);
    const dwk = await this.dwk();
    const dek = await unwrapDek(adminWrapped, adminPin, dwk, admin.id, true).catch(() => {
      throw new VaultError('bad-pin', '管理者のPINが違います');
    });
    const id = this.newId();
    const user: UserRec = {
      id,
      displayName: u.displayName.trim(),
      role: u.role,
      patientIds: u.patientIds ?? [],
      wrapped: await wrapDek(dek, u.pin, dwk, id, this.kdf()),
      failedAttempts: 0,
      lockedUntil: 0,
      createdAt: this.now(),
    };
    await this.db.users.put(user);
    return user;
  }

  /** 管理者が、PIN を忘れた利用者に新しい PIN を設定する */
  async resetPin(adminPin: string, userId: string, newPin: string): Promise<void> {
    const admin = this.requireAdmin();
    const adminWrapped = pinWrapped(admin);
    validatePin(newPin);
    const dwk = await this.dwk();
    const dek = await unwrapDek(adminWrapped, adminPin, dwk, admin.id, true).catch(() => {
      throw new VaultError('bad-pin', '管理者のPINが違います');
    });
    const wrapped = await wrapDek(dek, newPin, dwk, userId, this.kdf());
    await this.db.users.update(userId, { wrapped, deviceKey: undefined, failedAttempts: 0, lockedUntil: 0 });
  }

  async changePin(oldPin: string, newPin: string): Promise<void> {
    const me = this.current;
    if (!me) throw new VaultError('no-user', 'ロックを解除してください');
    const myWrapped = pinWrapped(me);
    validatePin(newPin);
    const dwk = await this.dwk();
    const dek = await unwrapDek(myWrapped, oldPin, dwk, me.id, true).catch(() => {
      throw new VaultError('bad-pin', '今のPINが違います');
    });
    const wrapped = await wrapDek(dek, newPin, dwk, me.id, this.kdf());
    await this.db.users.update(me.id, { wrapped });
    this.current = { ...me, wrapped };
  }

  /** 今の利用者が自分の表示名を変える（P33-01）。役割にかかわらずできる */
  async renameMe(displayName: string): Promise<UserRec> {
    const me = this.current;
    if (!me) throw new VaultError('no-user', 'ロックを解除してください');
    const name = displayName.trim();
    if (!name) throw new VaultError('bad-name', '名前を入力してください');
    if (name.length > NAME_MAX) throw new VaultError('bad-name', `名前は${NAME_MAX}文字までにしてください`);
    await this.db.users.update(me.id, { displayName: name });
    this.current = { ...me, displayName: name };
    this.emit();
    return this.current;
  }

  async updateUser(userId: string, patch: Partial<Pick<UserRec, 'displayName' | 'role' | 'patientIds'>>): Promise<void> {
    this.requireAdmin();
    const users = await this.listUsers();
    const target = users.find((u) => u.id === userId);
    if (!target) throw new VaultError('no-user', '利用者が見つかりません');
    if (target.role === 'admin' && patch.role && patch.role !== 'admin' && users.filter((u) => u.role === 'admin').length <= 1) {
      throw new VaultError('last-admin', '管理者が1人もいなくなるため変更できません');
    }
    await this.db.users.update(userId, patch);
  }

  async removeUser(userId: string): Promise<void> {
    const admin = this.requireAdmin();
    const users = await this.listUsers();
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    if (target.role === 'admin' && users.filter((u) => u.role === 'admin').length <= 1) {
      throw new VaultError('last-admin', '最後の管理者は削除できません');
    }
    if (target.id === admin.id) throw new VaultError('last-admin', '自分自身は削除できません');
    await this.db.users.delete(userId);
  }
}
