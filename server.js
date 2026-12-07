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

const DRAIN_DELAY_MS = Number(process.env.DRAIN_DELAY_MS) || 2500;

const shutdown = async (signal) => {
  if (!isReady) return;
  isReady = false;
  fastify.log.info(`Received ${signal}, marking /ready=503 and waiting ${DRAIN_DELAY_MS}ms for HAProxy to drain...`);

  // Wait longer than HAProxy's (inter 1s * fall 2) so HAProxy removes this node before we close the socket
  await new Promise((resolve) => setTimeout(resolve, DRAIN_DELAY_MS));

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