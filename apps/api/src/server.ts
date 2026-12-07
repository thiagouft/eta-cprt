import { buildApp } from './app.js';
import { env } from './config/env.js';

const app = buildApp();

app
  .listen({ port: env.PORT, host: env.HOST })
  .then(() => {
    app.log.info(`API Controle ETA rodando em http://${env.HOST}:${env.PORT}`);
  })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
