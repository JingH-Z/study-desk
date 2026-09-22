import { describe, it, expect } from 'vitest';
import { backgroundFit, fontStack, SYSTEM_FONT, FONT_OPTIONS } from './appearance';
describe('appearance presentation', () => {
  it('maps all four background modes', () => {
    expect(
      ['cover', 'contain', 'stretch', 'center'].map((fit) =>
        backgroundFit(fit as Parameters<typeof backgroundFit>[0]),
      ),
    ).toEqual(['cover', 'contain', 'fill', 'none']);
  });
  it('uses a fallback stack for every font and rejects arbitrary font strings', () => {
    for (const family of FONT_OPTIONS)
      expect(fontStack('builtin', family)).toBe(`"${family}", ${SYSTEM_FONT}`);
    expect(fontStack('system', 'system')).toBe(SYSTEM_FONT);
    expect(fontStack('builtin', 'unexpected')).toBe(SYSTEM_FONT);
    expect(fontStack('custom', 'Study Desk Custom')).toContain(SYSTEM_FONT);
  });
});
