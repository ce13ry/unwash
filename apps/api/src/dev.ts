import { serve } from '@hono/node-server';
import handler from './index';

serve({ fetch: handler.fetch, hostname: '127.0.0.1', port: 8787 }, () =>
  console.log('API ready on http://127.0.0.1:8787'),
);
