type UploadArgs = { file: File };

/**
 * Wrap the browser → Blob upload so a failure is always reported.
 *
 * Payload's bulk upload ignores an error thrown here and counts the file as
 * "Successfully saved". Returning nothing instead makes the save request go
 * ahead without an upload receipt, which the server refuses, so the file is
 * counted as failed and stays in the window to try again.
 */
export function reportUploadFailures<Args extends UploadArgs, Result>(
  upload: (args: Args) => Promise<Result>,
  onFailure: (message: string) => void,
): (args: Args) => Promise<Result | undefined> {
  return async (args) => {
    try {
      return await upload(args);
    } catch (error) {
      console.error('Upload failed', error);
      onFailure(`“${args.file.name}” didn’t upload. Check your internet connection and try again.`);
      return undefined;
    }
  };
}

const isMediaSave = (input: RequestInfo | URL, init?: RequestInit) =>
  init?.method?.toUpperCase() === 'POST' && /^[^?#]*\/api\/media(\?|$)/.test(input instanceof Request ? input.url : String(input));

/**
 * Wrap the browser's `fetch` so a photo save that gets no proper answer (a
 * server timeout page, or a dropped connection) comes back as an ordinary CMS
 * error. Payload's bulk upload otherwise ignores it and counts the file as
 * "Successfully saved". Every other request is passed straight through.
 */
export function reportSaveFailures(send: typeof fetch): typeof fetch {
  return async (input, init) => {
    if (!isMediaSave(input, init)) return send(input, init);
    let status = 503;
    try {
      const response = await send(input, init);
      if (response.headers.get('content-type')?.includes('application/json')) return response;
      if (response.status >= 400) status = response.status;
    } catch (error) {
      console.error('Saving the file failed', error);
    }
    return Response.json({ errors: [{ message: 'The website didn’t finish saving this file. Click Save to try again.' }] }, { status });
  };
}
