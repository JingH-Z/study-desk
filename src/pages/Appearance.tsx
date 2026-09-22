import { ImagePlus, RotateCcw, Trash2, Type } from 'lucide-react';
import { convertFileSrc } from '@tauri-apps/api/core';
import { FONT_OPTIONS, backgroundFit, type Theme, type BackgroundFit } from '../lib/appearance';
import type { AppearanceController } from '../hooks/useAppearance';
export function AppearancePage({
  appearance: a,
  theme,
  onTheme,
}: {
  appearance: AppearanceController;
  theme: Theme;
  onTheme: (theme: Theme) => void;
}) {
  const s = a.settings;
  return (
    <section className="appearance-page">
      <header className="page-heading">
        <div>
          <div className="eyebrow">MAKE IT YOURS</div>
          <h1>设置 · 外观</h1>
          <p>让学习桌更像你喜欢的样子。</p>
        </div>
        <span className="appearance-save-state" role="status">
          {a.busy ? '正在处理…' : a.saving ? '正在保存…' : s ? '已自动保存' : '正在加载…'}
        </span>
      </header>
      {a.error && (
        <div className="error-banner" role="alert">
          {a.error}
          <button className="text-button" onClick={() => void a.reload()}>
            重新加载
          </button>
        </div>
      )}
      {(s?.warning || a.fontError) && (
        <div className="appearance-notice" role="status">
          {[s?.warning, a.fontError].filter(Boolean).join(' ')}
        </div>
      )}
      {!s ? (
        <p className="hint">正在读取外观设置。</p>
      ) : (
        <>
          <div className="appearance-columns">
            <section className="panel appearance-background-panel">
              <div className="panel-heading">
                <h2>背景图片</h2>
                <ImagePlus size={18} className="muted" />
              </div>
              <div className="appearance-preview" data-fit={s.background_fit}>
                {s.background_file ? (
                  <img
                    alt="背景图片预览"
                    src={convertFileSrc(s.background_file)}
                    style={{
                      opacity: s.background_visibility / 100,
                      objectFit: backgroundFit(s.background_fit),
                    }}
                  />
                ) : (
                  <div className="appearance-placeholder">
                    <ImagePlus size={34} />
                    <p>选择一张喜欢的图片</p>
                    <span>JPG / PNG / WebP · 最大 32 MB</span>
                  </div>
                )}
                <div className="preview-tint" style={{ opacity: s.background_visibility / 100 }} />
                {s.background_file && (
                  <div className="preview-card">
                    <strong>专注当下，慢慢来。</strong>
                    <span>背景变化，内容依然清晰。</span>
                  </div>
                )}
              </div>
              <div className="form-content appearance-controls">
                <div className="appearance-file-row">
                  <div>
                    <strong>{s.background_image_name || '默认背景'}</strong>
                    <p className="hint">图片副本保存在应用中，移动原文件不影响使用。</p>
                  </div>
                </div>
                <div className="appearance-actions">
                  <button
                    className="button primary"
                    disabled={a.busy}
                    onClick={() => void a.run('choose_appearance_asset', { kind: 'background' })}
                  >
                    <ImagePlus size={16} />
                    {s.background_image_path ? '更换背景图片' : '选择背景图片'}
                  </button>
                  <button
                    className="button secondary"
                    disabled={a.busy || !s.background_image_path}
                    onClick={() => void a.run('remove_appearance_asset', { kind: 'background' })}
                  >
                    <Trash2 size={15} />
                    移除背景图片
                  </button>
                </div>
                <label className="visibility-label">
                  <span>
                    背景可见度 <output>{s.background_visibility}%</output>
                  </span>
                  <input
                    aria-label="背景可见度"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    disabled={a.busy}
                    value={s.background_visibility}
                    onChange={(e) => a.update({ background_visibility: Number(e.target.value) })}
                  />
                  <span className="range-labels">
                    <small>0% · 隐藏</small>
                    <small>100% · 完整显示</small>
                  </span>
                </label>
                <label className="visibility-label">
                  <span>
                    界面元素不透明度 <output>{s.content_opacity}%</output>
                  </span>
                  <input
                    aria-label="界面元素不透明度"
                    type="range"
                    min={20}
                    max={100}
                    step={1}
                    disabled={a.busy}
                    value={s.content_opacity}
                    onChange={(e) => a.update({ content_opacity: Number(e.target.value) })}
                  />
                  <span className="range-labels">
                    <small>20% · 最透明</small>
                    <small>100% · 完全不透明</small>
                  </span>
                  <small className="hint">
                    统一作用于侧栏、卡片、课表、按钮、表单与弹窗，不改变背景图片。
                  </small>
                </label>
                <label>
                  背景显示方式
                  <select
                    aria-label="背景显示方式"
                    disabled={a.busy}
                    value={s.background_fit}
                    onChange={(e) => a.update({ background_fit: e.target.value as BackgroundFit })}
                  >
                    <option value="cover">填充 · Cover</option>
                    <option value="contain">完整显示 · Contain</option>
                    <option value="stretch">拉伸 · Stretch</option>
                    <option value="center">居中 · Center</option>
                  </select>
                </label>
              </div>
            </section>
            <div className="appearance-stack">
              <section className="panel">
                <div className="panel-heading">
                  <h2>主题与字体</h2>
                  <Type size={18} className="muted" />
                </div>
                <div className="form-content">
                  <label>
                    主题
                    <select
                      aria-label="界面主题"
                      value={theme}
                      onChange={(e) => onTheme(e.target.value as Theme)}
                    >
                      <option value="system">跟随系统</option>
                      <option value="light">浅色</option>
                      <option value="dark">深色</option>
                    </select>
                  </label>
                  <label>
                    界面字体
                    <select
                      aria-label="界面字体"
                      disabled={a.busy}
                      value={s.font_mode === 'custom' ? 'custom' : s.font_family}
                      onChange={(e) => {
                        const font = e.target.value;
                        a.update({
                          font_mode:
                            font === 'system' ? 'system' : font === 'custom' ? 'custom' : 'builtin',
                          font_family: font === 'custom' ? 'Study Desk Custom' : font,
                        });
                      }}
                    >
                      <option value="system">系统默认</option>
                      {FONT_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                      {s.custom_font_path && (
                        <option value="custom">自定义 · {s.custom_font_name}</option>
                      )}
                    </select>
                  </label>
                  <div className="font-sample">
                    <strong>把大目标，拆成小小的日常。</strong>
                    <span>Study Desk · Aa Bb Cc · 0123456789</span>
                  </div>
                  <p className="hint">
                    字体应用到整个界面。未安装的字体或缺少的中文字形会使用系统字体补足。
                  </p>
                  <button
                    className="button secondary"
                    disabled={a.busy}
                    onClick={() => void a.run('choose_appearance_asset', { kind: 'font' })}
                  >
                    <Type size={16} />
                    导入自定义字体
                  </button>
                  <p className="hint">
                    支持 TTF / OTF / WOFF / WOFF2，最大 32 MB。仅导入你有权使用的本地字体。
                  </p>
                  {s.custom_font_path && (
                    <div className="custom-font-file">
                      <span>{s.custom_font_name}</span>
                      <button
                        className="icon-button"
                        disabled={a.busy}
                        aria-label="移除自定义字体"
                        onClick={() => void a.run('remove_appearance_asset', { kind: 'font' })}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </section>
              <section className="panel appearance-reset">
                <h2>恢复默认</h2>
                <p className="hint">
                  恢复默认背景、字体和系统主题。课程、课表、任务及考试保持不变。
                </p>
                <button
                  className="button secondary"
                  disabled={a.busy}
                  onClick={async () => {
                    if (await a.run('reset_appearance')) onTheme('system');
                  }}
                >
                  <RotateCcw size={15} />
                  恢复默认外观
                </button>
              </section>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
