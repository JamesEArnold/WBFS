import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { livePreviewUrl } from '@/cms/livePreview';
import { adminServerURL } from '@/lib/server-url';

/**
 * weisburnforsheriff.com redirects to www.weisburnforsheriff.com, where editors
 * work. Browsers block admin requests (uploads, Unpublish, Live Preview
 * messages) sent through that redirect, so they must go to www directly.
 */
describe('the admin talks to the address editors are on', () => {
  beforeAll(() => {
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://weisburnforsheriff.com');
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it('sends uploads to www even when the site is configured with the bare domain', async () => {
    const { default: config } = await import('@/payload.config');
    expect((await config).serverURL).toBe('https://www.weisburnforsheriff.com');
  });

  it('accepts logins from both of the site’s addresses', async () => {
    const { default: config } = await import('@/payload.config');
    expect((await config).csrf).toEqual(expect.arrayContaining(['https://weisburnforsheriff.com', 'https://www.weisburnforsheriff.com']));
  });

  it('leaves preview and local addresses alone', () => {
    expect(adminServerURL('https://wbfs-preview.vercel.app/')).toBe('https://wbfs-preview.vercel.app');
    expect(adminServerURL('http://localhost:3000')).toBe('http://localhost:3000');
    expect(adminServerURL(undefined)).toBe('');
  });

  it('opens Live Preview on the same address as the form', () => {
    expect(livePreviewUrl('/events/picnic')).toBe('/preview/enter?path=%2Fevents%2Fpicnic');
  });
});
