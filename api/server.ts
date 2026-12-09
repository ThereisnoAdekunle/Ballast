import { createApp } from './app.js';
import { env } from '../data/env.js';

const app = createApp();

app.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(`ballast api listening on http://localhost:${env.port}`);
});
