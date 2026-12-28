import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reportUploadFailures } from '@/lib/cms/uploadFailures';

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
});
