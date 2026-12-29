import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { brotliDecompress } from 'node:zlib';

const origin = 'https://unwash-audio.ubcguessr.com/';
const timeoutMs = 4_000;
const maxBytes = 64 * 1024 * 1024;
const decompress = promisify(brotliDecompress);

/** Where the compressed copy of a release is stored on R2, by content hash. */
export const releaseFileKey = (hash: string) =>
  `releases/sha256/${hash}.json.br`;

/** Downloads a release from R2 and proves it is the published content. */
export async function downloadRelease(
  hash: string,
  send: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const response = await send(origin + releaseFileKey(hash), {
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`The release file returned HTTP ${response.status}.`);
  }
  const content = await decompress(Buffer.from(await response.arrayBuffer()), {
    maxOutputLength: maxBytes,
  });
  if (createHash('sha256').update(content).digest('hex') !== hash)
    throw new Error('The release file does not match its content hash.');
  return JSON.parse(content.toString('utf8')) as Record<string, unknown>;
}
