import { upload as uploadToBlob } from '@vercel/blob/client';

/**
 * Browser side of photo and PDF uploads. An upload has two steps: send the file
 * straight to Vercel Blob, then save its Photos & Files record (the server makes
 * the smaller copies then). Used by cms/components/UploadFeedback.tsx.
 */

/** What the progress panel shows. `percent` is only known while sending. */
export type UploadProgress = { name: string; step: 'sending'; percent: number } | { name: string; step: 'saving' };

type OnProgress = (progress: UploadProgress | null) => void;

type UploadArgs = { docPrefix?: string; file: File; updateFilename: (filename: string) => void };

/** Matches serverHandlerPath in @payloadcms/storage-vercel-blob. */
const UPLOAD_ROUTE = '/api/vercel-blob-client-upload-route';

/**
 * Send a file to Blob. Same steps as VercelBlobClientUploadHandler in
 * @payloadcms/storage-vercel-blob (compare them when upgrading Payload), plus
 * progress, which the original doesn't report.
 */
export async function sendToBlob({ docPrefix, file, updateFilename }: UploadArgs, onPercent: (percent: number) => void) {
  const issued = await fetch(`${UPLOAD_ROUTE}?issue-client-upload=1`, {
    body: JSON.stringify({ collectionSlug: 'media', docPrefix, filename: file.name, mimeType: file.type }),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
  if (!issued.ok) throw new Error(`Could not start the upload (${issued.status})`);
  const { clientUploadContext, filename, pathname } = await issued.json();
  updateFilename(filename);
  await uploadToBlob(pathname, file, {
    access: 'public',
    clientPayload: JSON.stringify({ collectionSlug: 'media', mimeType: file.type, signedReceipt: clientUploadContext.signedReceipt }),
    contentType: file.type,
    handleUploadUrl: UPLOAD_ROUTE,
    onUploadProgress: ({ percentage }) => onPercent(percentage),
  });
  return { prefix: clientUploadContext.prefix, signedReceipt: clientUploadContext.signedReceipt };
}

/**
 * The upload handler given to Payload: shows progress, and always reports a failure.
 *
 * Payload's bulk upload ignores an error thrown here and counts the file as
 * "Successfully saved". Returning nothing instead makes the save request go
 * ahead without an upload receipt, which the server refuses, so the file is
 * counted as failed and stays in the window to try again.
 */
export function uploadWithFeedback(
  send: typeof sendToBlob,
  { onFailure, onProgress }: { onFailure: (message: string) => void; onProgress: OnProgress },
) {
  return async (args: UploadArgs) => {
    const { name } = args.file;
    onProgress({ name, step: 'sending', percent: 0 });
    try {
      const receipt = await send(args, (percent) => onProgress({ name, step: 'sending', percent }));
      onProgress({ name, step: 'saving' });
      return receipt;
    } catch (error) {
      console.error('Upload failed', error);
      onProgress(null);
      onFailure(`“${name}” didn’t upload. Check your internet connection and try again.`);
      return undefined;
    }
  };
}

/** Creating a Photos & Files record, or replacing the file of an existing one. */
function isMediaSave(input: RequestInfo | URL, init?: RequestInit): boolean {
  const path = (input instanceof Request ? input.url : String(input)).replace(/[?#].*/, '');
  const method = init?.method?.toUpperCase();
  return (method === 'POST' && path.endsWith('/api/media')) || (method === 'PATCH' && /\/api\/media\/\d+$/.test(path));
}

/** The file being saved: the file itself, or details of the one just sent to Blob. */
function savedFileName(body: unknown): string | null {
  const file = body instanceof FormData ? body.get('file') : null;
  if (file instanceof File) return file.name;
  try {
    return file ? ((JSON.parse(file) as { filename?: string }).filename ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * Wrap the browser's `fetch` to follow the save step. A save that gets no
 * proper answer (a server timeout page, or a dropped connection) comes back as
 * an ordinary CMS error: Payload's bulk upload otherwise ignores it and counts
 * the file as "Successfully saved". Other requests are passed straight through.
 */
export function withSaveFeedback(send: typeof fetch, onProgress: OnProgress): typeof fetch {
  return async (input, init) => {
    if (!isMediaSave(input, init)) return send(input, init);
    const name = savedFileName(init?.body);
    if (name) onProgress({ name, step: 'saving' });
    let status = 503;
    try {
      const response = await send(input, init);
      if (response.headers.get('content-type')?.includes('application/json')) return response;
      if (response.status >= 400) status = response.status;
    } catch (error) {
      console.error('Saving the file failed', error);
    } finally {
      onProgress(null);
    }
    return Response.json({ errors: [{ message: 'The website didn’t finish saving this file. Click Save to try again.' }] }, { status });
  };
}
