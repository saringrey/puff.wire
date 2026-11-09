import { describe, expect, it } from 'vitest';
import { isAllowedAppNavigation, isSafeExternalUrl } from './urlPolicy';

describe('external URL allowlist', () => {
  it('opens only HTTPS and mailto links', () => {
    expect(isSafeExternalUrl('https://puffco.app/')).toBe(true);
    expect(isSafeExternalUrl('mailto:support@puffco.app')).toBe(true);
  });

  it('rejects schemes that can execute or read local files', () => {
    for (const url of [
      'http://puffco.app',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'chrome://settings',
      'not a url',
    ]) {
      expect(isSafeExternalUrl(url)).toBe(false);
    }
  });
});

describe('app navigation guard', () => {
  const dev = 'http://127.0.0.1:5173/';
  const file = 'file:///opt/puff.wire/dist/index.html';

  it('allows the app document and its dev-server routes', () => {
    expect(isAllowedAppNavigation('http://127.0.0.1:5173/#settings', dev)).toBe(true);
    expect(isAllowedAppNavigation('http://127.0.0.1:5173/index.html', dev)).toBe(true);
    expect(isAllowedAppNavigation('file:///opt/puff.wire/dist/index.html', file)).toBe(true);
  });

  it('denies navigation away from the app', () => {
    expect(isAllowedAppNavigation('https://evil.test/', dev)).toBe(false);
    expect(isAllowedAppNavigation('http://127.0.0.1:9999/', dev)).toBe(false);
    expect(isAllowedAppNavigation('file:///etc/passwd', file)).toBe(false);
    expect(isAllowedAppNavigation('javascript:alert(1)', file)).toBe(false);
  });

  it('denies file:// navigation through another host (Windows UNC)', () => {
    expect(isAllowedAppNavigation('file://evil-host/opt/puff.wire/dist/index.html', file)).toBe(false);
    expect(isAllowedAppNavigation('file://evil-host/C:/puff.wire/dist/index.html', file)).toBe(false);
    expect(isAllowedAppNavigation('file://localhost/opt/puff.wire/dist/index.html', file)).toBe(true);
  });
});
