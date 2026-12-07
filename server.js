import Fastify from 'fastify';

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';

// Disable Fastify's built-in Pino logger when LOG=off for clean benchmarks
const fastify = Fastify({
  logger: process.env.LOG !== 'off',
});

let isReady = true;
let requestsTotal = 0;

const healthSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        status: { type: 'string' },
      },
    },
  },
};

// Liveness probe: is the event loop alive?
fastify.get('/health', { schema: healthSchema }, async () => {
  return { status: 'ok' };
});

// Readiness probe: should HAProxy send traffic here?
fastify.get('/ready', async (request, reply) => {
  if (isReady) {
    return { status: 'ready' };
  }
  return reply.code(503).send({ status: 'draining' });
});

// Metrics endpoint
fastify.get('/metrics', async (request, reply) => {
  reply.type('text/plain');
  return `requests_total ${requestsTotal}\n`;
});

const shutdown = async (signal) => {
  if (!isReady) return; // Prevent double-trigger
  isReady = false;
  fastify.log.info(`Received ${signal}, draining in-flight requests...`);
  try {
    await fastify.close();
    process.exit(0);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

try {
  await fastify.listen({ port: PORT, host: HOST });
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}