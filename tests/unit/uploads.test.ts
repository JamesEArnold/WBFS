import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type UploadProgress, uploadWithFeedback, withSaveFeedback } from '@/lib/cms/uploads';

const photo = new File(['x'], 'outing-1.jpg', { type: 'image/jpeg' });

describe('failed uploads are never reported as saved', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  /** Run one upload, recording what the editor is shown. */
  async function run(send: Parameters<typeof uploadWithFeedback>[0]) {
    const messages: string[] = [];
    const shown: (UploadProgress | null)[] = [];
    const upload = uploadWithFeedback(send, { onFailure: (m) => messages.push(m), onProgress: (p) => shown.push(p) });
    const receipt = await upload({ file: photo, updateFilename: () => {} });
    return { messages, receipt, shown };
  }

  it('shows how much has been sent, then that it is saving', async () => {
    const { messages, receipt, shown } = await run(async (_args, onPercent) => {
      onPercent(40);
      onPercent(100);
      return { prefix: '', signedReceipt: 'abc' };
    });
    expect(receipt).toEqual({ prefix: '', signedReceipt: 'abc' });
    expect(messages).toEqual([]);
    expect(shown).toEqual([
      { name: 'outing-1.jpg', step: 'sending', percent: 0 },
      { name: 'outing-1.jpg', step: 'sending', percent: 40 },
      { name: 'outing-1.jpg', step: 'sending', percent: 100 },
      { name: 'outing-1.jpg', step: 'saving' },
    ]);
  });

  it('names the photo that failed, hides the progress, and gives no receipt, so the server refuses to save it', async () => {
    const { messages, receipt, shown } = await run(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(receipt).toBeUndefined();
    expect(messages).toEqual(['“outing-1.jpg” didn’t upload. Check your internet connection and try again.']);
    expect(shown.at(-1)).toBeNull();
  });

  const save = (answer: () => Promise<Response>, url = '/api/media?depth=0', method = 'POST') =>
    withSaveFeedback(answer as typeof fetch, () => {})(url, { method });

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

  it('shows progress while a file is saved, new or replaced, and hides it afterwards even if saving fails', async () => {
    for (const [url, method] of [['/api/media?depth=0', 'post'], ['/api/media/12?depth=0', 'PATCH']]) {
      const shown: (UploadProgress | null)[] = [];
      const body = new FormData();
      body.set('file', JSON.stringify({ filename: 'outing-1.jpg' }));
      const send = withSaveFeedback((async () => new Response('timeout', { status: 504 })) as typeof fetch, (p) => shown.push(p));
      await send(url, { method, body });
      expect(shown).toEqual([{ name: 'outing-1.jpg', step: 'saving' }, null]);
    }
  });

  it('shows no upload progress when only a description is edited', async () => {
    const shown: (UploadProgress | null)[] = [];
    const body = new FormData();
    body.set('_payload', '{"alt":"New words"}');
    await withSaveFeedback((async () => Response.json({ doc: {} })) as typeof fetch, (p) => shown.push(p))('/api/media/12', { method: 'PATCH', body });
    expect(shown.filter(Boolean)).toEqual([]);
  });
});
