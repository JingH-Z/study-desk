import { useEffect, useState } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import { backgroundFit, type Appearance } from '../lib/appearance';
export function AppearanceBackground({ settings }: { settings: Appearance | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  const file = settings?.background_file;
  const visible = !!file && failed !== file && (settings?.background_visibility ?? 0) > 0;
  useEffect(() => {
    document.documentElement.dataset.background = visible ? 'true' : 'false';
  }, [visible]);
  if (!file || failed === file || !settings) return null;
  return (
    <div className="app-background" aria-hidden="true">
      <img
        src={convertFileSrc(file)}
        alt=""
        style={{
          opacity: settings.background_visibility / 100,
          objectFit: backgroundFit(settings.background_fit),
        }}
        onError={() => setFailed(file)}
      />
      <div className="background-tint" style={{ opacity: settings.background_visibility / 100 }} />
    </div>
  );
}
