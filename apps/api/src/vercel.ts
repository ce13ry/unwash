import { getRequestListener } from '@hono/node-server';
import handler from './index';

// Vercel's Node runtime calls the default export with a Node request/response.
export default getRequestListener(handler.fetch);
