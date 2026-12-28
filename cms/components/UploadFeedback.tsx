'use client';

import { toast, useUploadHandlers } from '@payloadcms/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { sendToBlob, type UploadProgress, uploadWithFeedback, withSaveFeedback } from '@/lib/cms/uploads';

/**
 * Shows progress for every photo and PDF upload in the admin, and makes failed
 * ones show as failed (see lib/cms/uploads.ts). Mounted once for the whole
 * admin (payload.config.ts → admin.components.providers).
 */
export function UploadFeedback({ children }: { children?: ReactNode }) {
  const { getUploadHandler, setUploadHandler } = useUploadHandlers();
  const [progress, setProgress] = useState<UploadProgress | null>(null);

  // Runs after the storage plugin's own effect (it is nested inside this one), so its handler is already set.
  useEffect(() => {
    const original = getUploadHandler({ collectionSlug: 'media' });
    // None locally, where files upload through the server instead of to Blob.
    if (!original) return;
    setUploadHandler({
      collectionSlug: 'media',
      handler: uploadWithFeedback(sendToBlob, { onFailure: (message) => toast.error(message), onProgress: setProgress }),
    });
    return () => {
      setUploadHandler({ collectionSlug: 'media', handler: original });
    };
  }, [getUploadHandler, setUploadHandler]);

  useEffect(() => {
    const original = window.fetch;
    window.fetch = withSaveFeedback(original.bind(window), setProgress);
    return () => {
      window.fetch = original;
    };
  }, []);

  return (
    <>
      {children}
      {progress && createPortal(<ProgressPanel progress={progress} />, document.body)}
    </>
  );
}

function ProgressPanel({ progress }: { progress: UploadProgress }) {
  const percent = progress.step === 'sending' ? Math.round(progress.percent) : null;
  return (
    <div className="upload-progress" data-testid="upload-progress">
      <p className="upload-progress__step">
        <span role="status">{progress.step === 'sending' ? 'Step 1 of 2: Uploading' : 'Step 2 of 2: Saving and resizing'}</span>
        {percent !== null && <span className="upload-progress__percent">{percent}%</span>}
      </p>
      <p className="upload-progress__name">{progress.name}</p>
      <div
        className={`upload-progress__track${percent === null ? ' upload-progress__track--busy' : ''}`}
        role="progressbar"
        aria-label={`Uploading ${progress.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
      >
        <div className="upload-progress__bar" style={percent === null ? undefined : { transform: `scaleX(${percent / 100})` }} />
      </div>
      <p className="upload-progress__note">
        {percent === null ? 'Large photos can take up to a minute. Keep this page open.' : 'Keep this page open.'}
      </p>
    </div>
  );
}
