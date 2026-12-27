import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { createServer } from 'vite';

// The HSK preview names each local recording by its content hash, as R2 does.
async function localClips(directory) {
  const files = (await readdir(directory)).filter((file) =>
    file.endsWith('.mp3'),
  );
  return new Map(
    await Promise.all(
      files.map(async (file) => {
        const bytes = await readFile(join(directory, file));
        const hash = createHash('sha256').update(bytes).digest('hex');
        return [`/pronunciation/sha256/${hash}.mp3`, bytes];
      }),
    ),
  );
}

export default async function startFixture(config) {
  const { hostname, port } = new URL(config.projects[0].use.baseURL);
  process.env.VITE_APP_ENV = 'local';
  process.env.VITE_CLERK_PUBLISHABLE_KEY = 'pk_test_fixture_placeholder';
  const manualScenarios = config.metadata.manualScenarios === true;
  const readingGoalsPreview = config.metadata.readingGoalsPreview === true;
  const curriculumMedia = fileURLToPath(
    new URL('../../../curriculum/media/', import.meta.url),
  ).replaceAll('\\', '/');
  const clips =
    config.metadata.hskPreview === true && process.env.UNWASH_HSK_AUDIO
      ? await localClips(process.env.UNWASH_HSK_AUDIO)
      : new Map();
  const vite = await createServer({
    define: {
      'import.meta.env.VITE_UNWASH_MANUAL_SCENARIOS': JSON.stringify(
        manualScenarios ? '1' : '0',
      ),
      'import.meta.env.VITE_UNWASH_READING_GOALS_PREVIEW': JSON.stringify(
        readingGoalsPreview ? '1' : '0',
      ),
      'import.meta.env.VITE_UNWASH_HSK_PREVIEW': JSON.stringify(
        config.metadata.hskPreview === true ? '1' : '0',
      ),
      'import.meta.env.VITE_UNWASH_LISTENING': JSON.stringify(
        clips.size ? '1' : '0',
      ),
      'import.meta.env.VITE_UNWASH_PREVIEW_MEDIA': JSON.stringify(
        readingGoalsPreview ? '/@fs/' + curriculumMedia : '',
      ),
    },
    plugins: manualScenarios
      ? [
          {
            name: 'unwash-local-scenarios',
            configureServer(server) {
              server.middlewares.use((request, response, next) => {
                const media = '/@fs/' + curriculumMedia;
                const clip =
                  request.url?.startsWith(media) &&
                  clips.get('/' + request.url.slice(media.length));
                if (clip) {
                  response.setHeader('Content-Type', 'audio/mpeg');
                  response.setHeader('Content-Length', clip.length);
                  response.end(clip);
                  return;
                }
                if (request.url === '/scenarios')
                  request.url = '/browser/manual-scenarios.html';
                if (request.url === '/listening')
                  request.url = '/browser/listening.html';
                next();
              });
            },
          },
        ]
      : [],
    resolve: {
      alias: {
        '@clerk/react': fileURLToPath(
          new URL('./p1-clerk-fixture.mjs', import.meta.url),
        ),
      },
    },
    server: {
      host: hostname,
      port: Number(port),
      strictPort: true,
      ...(config.metadata.fixtureApiPort && {
        proxy: { '/api': 'http://127.0.0.1:' + config.metadata.fixtureApiPort },
      }),
    },
  });
  try {
    await vite.listen();
  } catch (error) {
    await vite.close();
    throw error;
  }
  return () => vite.close();
}
