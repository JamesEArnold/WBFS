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
