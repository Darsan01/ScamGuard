import 'dotenv/config';
import { Server } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app';
import { loadConfig } from './config/env';
import { InMemoryScanRepository } from './services/scan.repository';
import { MongoScanRepository } from './services/mongo-scan.repository';

async function startServer(): Promise<Server> {
  const config = loadConfig();
  let repository: InMemoryScanRepository | MongoScanRepository;

  if (config.mongodbUri) {
    await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 });
    repository = new MongoScanRepository();
  } else {
    if (config.nodeEnv === 'production') {
      throw new Error('Production requires MongoDB; in-memory storage is development-only.');
    }
    repository = new InMemoryScanRepository();
    console.info('Using bounded in-memory storage for scan metadata; no message text is retained.');
  }

  const app = createApp({ ...config, repository });
  const server = app.listen(config.port, config.host);
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  console.info(`ScamGuard API listening at http://${config.host}:${config.port}`);

  const shutdown = () => {
    server.close(() => {
      void mongoose.disconnect().finally(() => process.exit(0));
    });
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return server;
}

void startServer().catch((error: unknown) => {
  console.error(JSON.stringify({
    event: 'startup_failed',
    errorName: error instanceof Error ? error.name : 'UnknownError',
  }));
  process.exitCode = 1;
});
