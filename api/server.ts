import { createApp } from './app';
import { env } from '../data/env';

const app = createApp();

app.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(`tailguard api listening on http://localhost:${env.port}`);
});
