import { createApp } from './app';
import type { ServerBindings } from './environment';

const app = createApp();

// Validation inside the app reports any setting that is missing here.
export default {
  fetch: (request: Request) =>
    app.fetch(request, process.env as unknown as ServerBindings),
};
