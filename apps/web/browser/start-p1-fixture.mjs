import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { createServer } from 'vite';

export default async function startFixture(config) {
  const { hostname, port } = new URL(config.projects[0].use.baseURL);
  process.env.VITE_APP_ENV = 'local';
  process.env.VITE_CLERK_PUBLISHABLE_KEY = 'pk_test_fixture_placeholder';
  const vite = await createServer({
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
