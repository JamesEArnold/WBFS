import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reportSaveFailures, reportUploadFailures } from '@/lib/cms/uploadFailures';

const photo = new File(['x'], 'outing-1.jpg', { type: 'image/jpeg' });

describe('failed uploads are never reported as saved', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('passes a successful upload’s receipt through, with no message', async () => {
    const messages: string[] = [];
    const upload = reportUploadFailures(async () => ({ signedReceipt: 'abc' }), (m) => messages.push(m));
    expect(await upload({ file: photo })).toEqual({ signedReceipt: 'abc' });
    expect(messages).toEqual([]);
  });

  it('names the photo that failed and gives no receipt, so the server refuses to save it', async () => {
    const messages: string[] = [];
    const upload = reportUploadFailures(
      async () => {
        throw new TypeError('Failed to fetch');
      },
      (m) => messages.push(m),
    );
    expect(await upload({ file: photo })).toBeUndefined();
    expect(messages).toEqual(['“outing-1.jpg” didn’t upload. Check your internet connection and try again.']);
  });

  const save = (answer: () => Promise<Response>, url = '/api/media?depth=0', method = 'POST') =>
    reportSaveFailures(answer as typeof fetch)(url, { method });

  it('turns a server timeout page into an error the upload window understands', async () => {
    const res = await save(async () => new Response('FUNCTION_INVOCATION_TIMEOUT', { status: 504, headers: { 'content-type': 'text/plain' } }));
    expect(res.status).toBe(504);
    expect((await res.json()).errors[0].message).toMatch(/didn’t finish saving/);
  });

  it('does the same when the connection drops', async () => {
    const res = await save(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(res.ok).toBe(false);
    expect((await res.json()).errors[0].message).toMatch(/try again/);
  });

  it('leaves the CMS’s own answers alone, saved or refused', async () => {
    const saved = Response.json({ doc: { id: 1 } }, { status: 201 });
    const refused = Response.json({ errors: [{ message: 'Too big' }] }, { status: 400 });
    expect(await save(async () => saved)).toBe(saved);
    expect(await save(async () => refused)).toBe(refused);
  });

  it('leaves every other request alone', async () => {
    const page = new Response('<html>', { status: 500, headers: { 'content-type': 'text/html' } });
    expect(await save(async () => page, '/api/events')).toBe(page);
    expect(await save(async () => page, '/api/media/access')).toBe(page);
    expect(await save(async () => page, '/api/media?limit=1', 'GET')).toBe(page);
    await expect(
      save(async () => {
        throw new TypeError('Failed to fetch');
      }, '/api/events'),
    ).rejects.toThrow('Failed to fetch');
  });
});
