'use client';

import { toast, useUploadHandlers } from '@payloadcms/ui';
import { type ReactNode, useEffect } from 'react';
import { reportSaveFailures, reportUploadFailures } from '@/lib/cms/uploadFailures';

/**
 * Makes failed photo and PDF uploads show as failed (see lib/cms/uploadFailures.ts).
 * Two steps can fail: sending the file to Blob (skipped locally, where files
 * upload through the server), then saving its Photos & Files record.
 */
export function UploadFailures({ children }: { children?: ReactNode }) {
  const { getUploadHandler, setUploadHandler } = useUploadHandlers();
  // Runs after the storage plugin's own effect (it is nested inside this one), so its handler is already set.
  useEffect(() => {
    const upload = getUploadHandler({ collectionSlug: 'media' });
    if (!upload) return;
    setUploadHandler({ collectionSlug: 'media', handler: reportUploadFailures(upload, (message) => toast.error(message)) });
    return () => {
      setUploadHandler({ collectionSlug: 'media', handler: upload });
    };
  }, [getUploadHandler, setUploadHandler]);
  useEffect(() => {
    const original = window.fetch;
    window.fetch = reportSaveFailures(original.bind(window));
    return () => {
      window.fetch = original;
    };
  }, []);
  return <>{children}</>;
}
