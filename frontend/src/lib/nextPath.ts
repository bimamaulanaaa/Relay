// Helpers for carrying a post-login destination through the auth pages.
//
// The value arrives from the URL (?next=…), so it is untrusted: only same-site
// absolute paths are allowed. Anything else (absolute URLs, protocol-relative
// "//evil.com", backslash tricks) is discarded so ?next= can't be used as an
// open redirect to phish a freshly-authenticated user.

export const DEFAULT_AFTER_LOGIN = '/inbox';

export function safeNext(raw: string | null | undefined, fallback = DEFAULT_AFTER_LOGIN): string {
    if (!raw) return fallback;
    let value = raw.trim();
    try {
        value = decodeURIComponent(value);
    } catch {
        // keep the raw value if it isn't valid percent-encoding
    }
    if (!value.startsWith('/')) return fallback;      // must be a site-relative path
    if (value.startsWith('//') || value.startsWith('/\\')) return fallback; // protocol-relative
    return value;
}

// Builds "/login?next=<encoded>" (or any auth path) preserving the destination.
export function withNext(path: string, next: string | null | undefined): string {
    const target = next?.trim();
    if (!target) return path;
    const sep = path.includes('?') ? '&' : '?';
    return `${path}${sep}next=${encodeURIComponent(target)}`;
}

// Where a plan's "Choose <plan>" button should send an unauthenticated visitor.
// /billing auto-starts that plan's checkout once the visitor is signed in.
export function checkoutDestination(planId: string): string {
    return `/billing?checkout=${encodeURIComponent(planId)}`;
}
