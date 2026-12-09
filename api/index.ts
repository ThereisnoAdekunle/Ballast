// The .js suffix is required: the deployed runtime is Node ESM, which resolves
// explicit extensions only. TypeScript's Bundler moduleResolution maps .js → app.ts.
import { createApp } from './app.js';

// The deploy runtime invokes `export default` as the request handler. The Express app is
// already a (req, res, next) chain, so it can be handed over directly.
export default createApp();