import { describe, expect, it } from 'vitest';
import { isDesktopOrAndroidFirefox } from './storage';

describe('isDesktopOrAndroidFirefox（P34-01）', () => {
  it('Service Worker がないことをプライベートの目印にするのは Firefox のときだけ', () => {
    expect(isDesktopOrAndroidFirefox('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe(true);
    expect(isDesktopOrAndroidFirefox('Mozilla/5.0 (Android 14; Mobile; rv:124.0) Gecko/124.0 Firefox/124.0')).toBe(true);
    // iPhone の Firefox・Googleアプリの中のブラウザ・Safari は含めない
    expect(isDesktopOrAndroidFirefox('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/124.0 Mobile/15E148 Safari/605.1.15')).toBe(false);
    expect(isDesktopOrAndroidFirefox('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/380.0.756128529 Mobile/15E148 Safari/604.1')).toBe(false);
    expect(isDesktopOrAndroidFirefox('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1')).toBe(false);
  });
});
