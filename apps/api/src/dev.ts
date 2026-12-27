import { serve } from '@hono/node-server';
import handler from './index';

const port = Number(process.env.API_PORT ?? '8787');

serve({ fetch: handler.fetch, hostname: '127.0.0.1', port }, () =>
  console.log(`API ready on http://127.0.0.1:${port}`),
);
