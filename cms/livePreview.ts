/** Draft-preview URL for a site path (turns on Next draft mode, then redirects). */
export const previewPath = (path: string): string => `/preview/enter?path=${encodeURIComponent(path)}`;

/**
 * URL for the Live Preview iframe. Relative on purpose: Payload resolves it against the
 * address the admin is open on, and the two only exchange messages on the same address.
 */
export const livePreviewUrl = previewPath;
