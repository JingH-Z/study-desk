import { useCallback, useEffect, useRef, useState } from 'react';
import { command, fetchSnapshot } from '../lib/api';
import type { Snapshot } from '../types';
export function useStudy() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const lock = useRef(false);
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchSnapshot());
      setError('');
    } catch (e) {
      console.error(e);
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  async function mutate(name: string, args: Record<string, unknown>): Promise<boolean> {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await command(name, args);
      try {
        setData(await fetchSnapshot());
      } catch (e) {
        console.error(e);
        setError('已保存，但列表刷新失败。请点击重新加载。');
      }
      return true;
    } catch (e) {
      console.error(e);
      setError(String(e));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { data, error, busy, loading, reload, mutate, clearError: () => setError('') };
}
