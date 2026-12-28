/** The bare domain redirects here (Vercel → Settings → Domains), so this is the address editors are on. */
const LIVE_SITE = 'https://www.weisburnforsheriff.com';

/**
 * The address the CMS admin sends its requests to, from NEXT_PUBLIC_SERVER_URL.
 *
 * It has to be the address the admin is open on, not one that redirects there:
 * browsers block uploads and other admin requests that get redirected to
 * another domain ("Failed to fetch"). So the bare domain is swapped for www.
 */
export function adminServerURL(url: string | undefined): string {
  const trimmed = (url ?? '').trim().replace(/\/+$/, '');
  return trimmed === 'https://weisburnforsheriff.com' ? LIVE_SITE : trimmed;
}
