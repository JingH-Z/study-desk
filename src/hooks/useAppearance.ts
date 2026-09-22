import { useEffect, useRef, useState } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import {
  fontStack,
  SYSTEM_FONT,
  optionsOf,
  type Appearance,
  type AppearanceOptions,
} from '../lib/appearance';
export function useAppearance() {
  const [settings, setSettings] = useState<Appearance | null>(null);
  const current = useRef<Appearance | null>(null),
    saved = useRef<Appearance | null>(null);
  const [error, setError] = useState(''),
    [fontError, setFontError] = useState('');
  const [busy, setBusy] = useState(false),
    [saving, setSaving] = useState(false);
  const pending = useRef<AppearanceOptions | null>(null),
    writing = useRef<Promise<void> | null>(null);
  const actionLock = useRef(false);
  function accept(value: Appearance) {
    saved.current = value;
    current.current = value;
    setSettings(value);
  }
  async function reload() {
    try {
      accept(await invoke<Appearance>('get_appearance'));
      setError('');
    } catch (e) {
      setError(String(e));
    }
  }
  useEffect(() => {
    void reload();
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--content-opacity',
      String((settings?.content_opacity ?? 100) / 100),
    );
  }, [settings?.content_opacity]);
  function flush(): Promise<void> {
    if (writing.current) return writing.current;
    setSaving(true);
    writing.current = (async () => {
      while (pending.current) {
        const options = pending.current;
        pending.current = null;
        try {
          const value = await invoke<Appearance>('save_appearance', { options });
          saved.current = value;
          if (!pending.current) {
            current.current = value;
            setSettings(value);
          }
        } catch (e) {
          setError(`外观设置未保存：${String(e)}`);
          if (!pending.current && saved.current) {
            current.current = saved.current;
            setSettings(saved.current);
          }
        }
      }
    })().finally(() => {
      writing.current = null;
      setSaving(false);
    });
    return writing.current;
  }
  function update(patch: Partial<AppearanceOptions>) {
    if (!current.current || actionLock.current) return;
    const value = { ...current.current, ...patch };
    current.current = value;
    setSettings(value);
    setError('');
    pending.current = optionsOf(value);
    void flush();
  }
  async function run(command: string, args: Record<string, unknown> = {}) {
    if (actionLock.current) return false;
    actionLock.current = true;
    setBusy(true);
    setError('');
    try {
      await flush();
      const value = await invoke<Appearance | null>(command, args);
      if (value) accept(value);
      return value !== null;
    } catch (e) {
      setError(String(e));
      return false;
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--app-font', SYSTEM_FONT);
    setFontError('');
    if (!settings) return;
    if (settings.font_mode !== 'custom') {
      root.style.setProperty('--app-font', fontStack(settings.font_mode, settings.font_family));
      return;
    }
    if (!settings.font_file) {
      setFontError('自定义字体不可用，已回退到系统字体。');
      return;
    }
    let active = true;
    const face = new FontFace(
      'Study Desk Custom',
      `url(${JSON.stringify(convertFileSrc(settings.font_file))})`,
    );
    void face
      .load()
      .then((loaded) => {
        if (!active) return;
        document.fonts.add(loaded);
        root.style.setProperty('--app-font', fontStack('custom', 'Study Desk Custom'));
      })
      .catch(() => {
        if (active) setFontError('字体无法加载，已回退到系统字体。请重新导入有效字体。');
      });
    return () => {
      active = false;
      document.fonts.delete(face);
    };
  }, [settings?.font_mode, settings?.font_family, settings?.font_file]);
  return { settings, busy, saving, error, fontError, update, run, reload };
}
export type AppearanceController = ReturnType<typeof useAppearance>;
