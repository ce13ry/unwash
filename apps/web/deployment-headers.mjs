import { Buffer } from 'node:buffer';
import { fileURLToPath, URL } from 'node:url';
import { loadEnv } from 'vite';

export function deploymentHeaders() {
  const { VITE_APP_ENV: environment, VITE_CLERK_PUBLISHABLE_KEY: key } =
    loadEnv(
      'production',
      fileURLToPath(new URL('./', import.meta.url)),
      'VITE_',
    );
  const encoded = /^(?:pk_test_|pk_live_)([A-Za-z0-9+/]+={0,2})$/u.exec(key);
  const decoded = encoded && Buffer.from(encoded[1], 'base64').toString('utf8');
  // Clerk publishable keys contain the frontend API hostname followed by '$'.
  const host = decoded && /^([a-z0-9-]+(?:\.[a-z0-9-]+)+)\$$/iu.exec(decoded);
  if (!host && environment !== 'local')
    throw new Error(
      'The public Clerk key must identify an HTTPS frontend API.',
    );

  const clerk = host ? ` https://${host[1]}` : '';
  const challenge =
    'https://challenges.cloudflare.com https://*.protect.clerk.com';
  return {
    'Content-Security-Policy': [
      "default-src 'self'",
      "base-uri 'none'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      `script-src 'self'${clerk} ${challenge}`,
      `connect-src 'self'${clerk} https://*.protect.clerk.com:*`,
      `frame-src 'self' ${challenge}`,
      "img-src 'self' data: https://img.clerk.com",
      "style-src 'self' 'unsafe-inline'",
      "worker-src 'self' blob:",
      'media-src https://unwash-audio.ubcguessr.com',
    ].join('; '),
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=()',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  };
}
