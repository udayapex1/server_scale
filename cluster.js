import cluster from 'node:cluster';
import os from 'node:os';

const WORKERS = Number(process.env.WORKERS) || Math.min(6, os.cpus().length);

if (cluster.isPrimary) {
  console.log(`Primary ${process.pid} starting ${WORKERS} workers...`);

  for (let i = 0; i < WORKERS; i++) {
    cluster.fork();
  }

  // Forward SIGINT / SIGTERM to all workers for graceful shutdown
  const shutdownPrimary = (signal) => {
    console.log(`Primary received ${signal}, shutting down workers...`);
    for (const id in cluster.workers) {
      cluster.workers[id]?.process.kill(signal);
    }
  };

  process.on('SIGINT', () => shutdownPrimary('SIGINT'));
  process.on('SIGTERM', () => shutdownPrimary('SIGTERM'));

  cluster.on('exit', (worker, code, signal) => {
    console.log(`Worker ${worker.process.pid} exited (code=${code}, signal=${signal})`);
  });
} else {
  // Each worker runs our Fastify server
  await import('./server.js');
}