import { invoke, isTauri } from '@tauri-apps/api/core';
import type { Snapshot } from '../types';
export async function command<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri())
    throw new Error(
      '请在 Study Desk 桌面应用中使用。运行 npm run tauri dev 可连接本地 SQLite 数据库。',
    );
  return invoke<T>(name, args);
}
export const fetchSnapshot = () => command<Snapshot>('snapshot');
