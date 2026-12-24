import process from 'node:process';
import { URL } from 'node:url';
import { createServer } from 'vite';

export default async function startFixture(config) {
  const { hostname, port } = new URL(config.projects[0].use.baseURL);
  process.env.VITE_APP_ENV = 'local';
  process.env.VITE_CLERK_PUBLISHABLE_KEY = 'pk_test_fixture_placeholder';

  const vite = await createServer({
    server: { host: hostname, port: Number(port), strictPort: true },
  });

  try {
    await vite.listen();
  } catch (error) {
    await vite.close();
    throw error;
  }

  return () => vite.close();
}
