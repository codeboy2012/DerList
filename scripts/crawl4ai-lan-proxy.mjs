#!/usr/bin/env node
// Exposes the loopback Crawl4AI server on the LAN.
//
// macOS 15 drops local-network sockets opened by the unsigned Python build that
// runs Crawl4AI (the connection is accepted, then torn down). Node is permitted,
// so this proxy accepts on the public address and forwards to the loopback
// server. Started automatically by scripts/local-crawler.sh when
// CRAWL4AI_HOST is not a loopback address.
import net from 'node:net';

const host = process.env.CRAWL4AI_HOST || '0.0.0.0';
const port = Number(process.env.CRAWL4AI_PORT || 11235);
const upstreamHost = '127.0.0.1';
const upstreamPort = Number(process.env.CRAWL4AI_INTERNAL_PORT || 11236);

if (!port || !upstreamPort || port === upstreamPort) {
  console.error('Invalid CRAWL4AI_PORT/CRAWL4AI_INTERNAL_PORT');
  process.exit(1);
}

const server = net.createServer((client) => {
  client.on('error', () => {});
  const upstream = net.connect(upstreamPort, upstreamHost);
  upstream.on('error', () => client.destroy());
  client.on('close', () => upstream.destroy());
  upstream.on('close', () => client.destroy());
  client.pipe(upstream).pipe(client);
});

server.on('error', (error) => {
  console.error(`LAN proxy error: ${error.message}`);
  process.exit(1);
});

server.listen(port, host, () => {
  console.log(`Crawl4AI LAN proxy on http://${host}:${port} -> ${upstreamHost}:${upstreamPort}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close();
    process.exit(0);
  });
}
