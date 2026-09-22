export type Theme = 'system' | 'light' | 'dark';
export type BackgroundFit = 'cover' | 'contain' | 'stretch' | 'center';
export interface AppearanceOptions {
  background_visibility: number;
  content_opacity: number;
  background_fit: BackgroundFit;
  font_mode: 'system' | 'builtin' | 'custom';
  font_family: string;
}
export interface Appearance extends AppearanceOptions {
  background_image_path: string | null;
  background_image_name: string | null;
  background_position: string;
  custom_font_path: string | null;
  custom_font_name: string | null;
  background_file: string | null;
  font_file: string | null;
  warning: string | null;
}
export const SYSTEM_FONT = "'Segoe UI', 'Microsoft YaHei', system-ui, sans-serif";
export const FONT_OPTIONS = ['Segoe UI', 'Arial', 'Georgia', 'Cascadia Code', 'Consolas'];
export function fontStack(mode: string, family: string): string {
  if (mode === 'custom') return `"Study Desk Custom", ${SYSTEM_FONT}`;
  if (mode === 'builtin' && FONT_OPTIONS.includes(family)) return `"${family}", ${SYSTEM_FONT}`;
  return SYSTEM_FONT;
}
export function backgroundFit(fit: BackgroundFit): 'cover' | 'contain' | 'fill' | 'none' {
  return fit === 'stretch' ? 'fill' : fit === 'center' ? 'none' : fit;
}
export const optionsOf = (a: Appearance): AppearanceOptions => ({
  background_visibility: a.background_visibility,
  content_opacity: a.content_opacity,
  background_fit: a.background_fit,
  font_mode: a.font_mode,
  font_family: a.font_family,
});
