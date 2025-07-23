/**
 * Port management utilities for the Sui Poker backend.
 *
 * Provides a cross-platform way to resolve the configured port and to verify
 * that it is free before the HTTP/Socket.IO server attempts to bind it. This
 * lets us fail fast with a clear, actionable message instead of a raw
 * EADDRINUSE stack trace.
 */

const net = require('net');

/**
 * Resolve the port to listen on.
 *
 * Precedence: the dedicated env var (e.g. BACKEND_PORT) -> generic PORT ->
 * the provided default. Invalid values fall back to the default.
 *
 * @param {string} envVar    Name of the preferred environment variable.
 * @param {number} defaultPort Fallback port when nothing valid is configured.
 * @returns {number}
 */
function getConfiguredPort(envVar, defaultPort) {
  const raw = process.env[envVar] || process.env.PORT;
  const parsed = parseInt(raw, 10);

  if (!Number.isNaN(parsed) && parsed > 0 && parsed < 65536) {
    return parsed;
  }

  return defaultPort;
}

/**
 * Check whether a TCP port is free by briefly binding to it.
 *
 * @param {number} port
 * @param {string} [host='0.0.0.0']
 * @returns {Promise<boolean>} true if the port can be bound, false if in use.
 */
function isPortAvailable(port, host = '0.0.0.0') {
  return new Promise((resolve) => {
    const tester = net.createServer();

    tester.once('error', (err) => {
      // Only a genuine "in use" should block startup. Any other error is
      // surfaced later by the real server's own listen() call.
      resolve(err.code !== 'EADDRINUSE');
    });

    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });

    tester.listen(port, host);
  });
}

/**
 * Ensure a port is available, throwing a descriptive error otherwise.
 *
 * @param {number} port
 * @param {string} [serviceName='Server']
 * @returns {Promise<true>}
 */
async function ensurePortAvailable(port, serviceName = 'Server') {
  const available = await isPortAvailable(port);

  if (!available) {
    throw new Error(
      `Port ${port} is already in use, so ${serviceName} cannot start.\n` +
        `Stop the process currently using it and try again ` +
        `(e.g. "npx kill-port ${port}" or close the other server).`
    );
  }

  return true;
}

module.exports = { getConfiguredPort, ensurePortAvailable, isPortAvailable };
