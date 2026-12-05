import { describe, expect, it } from 'vitest';
import { DEFAULT_EXTENSIONS, resolvePlausible, scriptFileName } from '@/lib/analytics';

describe('scriptFileName', () => {
  it('always loads manual mode, so the tracker never counts a pageview itself', () => {
    expect(scriptFileName([])).toBe('script.manual.js');
    expect(scriptFileName(DEFAULT_EXTENSIONS)).toContain('.manual.');
  });

  it('sorts extensions so one set always resolves to one URL', () => {
    expect(scriptFileName(['outbound-links', 'file-downloads'])).toBe(
      'script.file-downloads.manual.outbound-links.js',
    );
    expect(scriptFileName(['file-downloads', 'outbound-links'])).toBe(
      scriptFileName(['outbound-links', 'file-downloads']),
    );
  });

  it('never repeats manual when it is passed in as well', () => {
    expect(scriptFileName(['manual'])).toBe('script.manual.js');
  });

  it('ignores blank entries', () => {
    expect(scriptFileName(['', '  '])).toBe('script.manual.js');
  });
});

describe('resolvePlausible', () => {
  it('emits nothing in dev, so local browsing stays out of the stats', () => {
    expect(resolvePlausible({ prod: false })).toBeNull();
    expect(resolvePlausible({})).toBeNull();
  });

  it('emits the tracker for a production build', () => {
    expect(resolvePlausible({ prod: true })).toEqual({
      domain: 'raemone.github.io',
      src: 'https://plausible.io/js/script.file-downloads.manual.outbound-links.js',
    });
  });

  it('lets PUBLIC_PLAUSIBLE_ENABLED force the tracker on or off', () => {
    expect(resolvePlausible({ prod: false, enabled: 'true' })).not.toBeNull();
    expect(resolvePlausible({ prod: true, enabled: 'false' })).toBeNull();
    // An unrecognised value is not a decision, so the build mode still decides.
    expect(resolvePlausible({ prod: true, enabled: 'maybe' })).not.toBeNull();
  });

  it('points at a self-hosted instance when one is configured', () => {
    const config = resolvePlausible({ prod: true, host: 'https://stats.example.com', domain: 'example.com' });

    expect(config).toEqual({
      domain: 'example.com',
      src: 'https://stats.example.com/js/script.file-downloads.manual.outbound-links.js',
    });
  });

  it('does not double the slash when the host carries one', () => {
    expect(resolvePlausible({ prod: true, host: 'https://stats.example.com/' })?.src).toBe(
      'https://plausible.io/js/script.file-downloads.manual.outbound-links.js'.replace(
        'https://plausible.io',
        'https://stats.example.com',
      ),
    );
  });

  it('falls back to the published domain when the variable is blank', () => {
    expect(resolvePlausible({ prod: true, domain: '   ' })?.domain).toBe('raemone.github.io');
  });

  it('trims a domain that was pasted with whitespace', () => {
    expect(resolvePlausible({ prod: true, domain: ' example.com ' })?.domain).toBe('example.com');
  });
});
