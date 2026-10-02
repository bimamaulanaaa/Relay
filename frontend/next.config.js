/** @type {import('next').NextConfig} */

// Explicit allowlist for next/image. Wildcard hostnames (`**`) turn the image
// optimizer into an open proxy that can be abused for SSRF and to bypass CSP,
// so every external host the UI loads from must be listed here.
//
// Extend via the NEXT_IMAGE_ALLOWED_HOSTS env var (comma-separated hostnames)
// when deploying — for example, your GoWA host, S3 bucket, or CDN.
const extraHosts = (process.env.NEXT_IMAGE_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);

const remotePatterns = [
    // Local API (uploads served from the backend)
    { protocol: 'http', hostname: 'localhost' },
    { protocol: 'http', hostname: '127.0.0.1' },
    // Google profile pictures (used for OAuth sign-in)
    { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    { protocol: 'https', hostname: 'lh4.googleusercontent.com' },
    { protocol: 'https', hostname: 'lh5.googleusercontent.com' },
    { protocol: 'https', hostname: 'lh6.googleusercontent.com' },
    // WhatsApp media CDN (avatars / message media)
    { protocol: 'https', hostname: 'pps.whatsapp.net' },
    { protocol: 'https', hostname: 'mmg.whatsapp.net' },
    ...extraHosts.flatMap((hostname) => [
        { protocol: 'http', hostname },
        { protocol: 'https', hostname },
    ]),
];

const nextConfig = {
    // Trace only the files the server actually needs at runtime. Without this the
    // Docker runtime stage has to copy the whole node_modules (dev deps included),
    // which made the web image 1.2 GB — big enough that a week of deploys filled
    // the box's 20 GB disk.
    output: 'standalone',
    images: {
        // The app renders plain <img> tags and never imports next/image, yet
        // the /_next/image optimizer endpoint was still live and fetching from
        // the hosts below. Next 14 cannot be patched against its advisories
        // (unauthenticated RCE via AVIF, DoS, unbounded disk cache) — those are
        // fixed only in 15.5.x — so switch the optimizer off: zero visual change,
        // and the endpoint stops being attack surface.
        unoptimized: true,
        remotePatterns,
    },
};

module.exports = nextConfig;
