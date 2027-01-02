/**
 * Vercel refuses a request of more than about 4.5 MB before our code runs
 * (measured, src/lib/upload-limits.ts). Cloud Run lets 32 MiB through, and most
 * routes read the body before they know who is asking, so a few dozen such
 * requests would fill the container. This puts the same ceiling back, in the
 * image only: loaded with `node --require` ahead of Next's server.js.
 *
 * A body whose length is declared is refused before our code sees it; one without
 * a length is counted as it arrives.
 */
const http = require('node:http');

const MAX = 4_500_000;
const emit = http.Server.prototype.emit;

function refuse(res) {
  if (res.headersSent) return res.destroy();
  res.writeHead(413, { 'content-type': 'text/plain' });
  res.end('Request Entity Too Large');
}

let stopping = false;
http.Server.prototype.emit = function (event, req, res) {
  // Told to stop, Next waits until every connection is closed. One that served
  // its last answer during the stop would stay open for its full 620 s.
  if (!stopping && event === 'request') {
    stopping = true;
    process.once('SIGTERM', () => setInterval(() => this.closeIdleConnections(), 200).unref());
  }
  if (event === 'request') {
    if (Number(req.headers['content-length']) > MAX) {
      // Read and dropped, not cut off: a sender still writing would otherwise
      // see a broken connection in place of the answer.
      req.resume();
      refuse(res);
      return true;
    }
    if (req.headers['transfer-encoding']) {
      const push = req.push;
      let seen = 0;
      req.push = function (chunk, ...rest) {
        if (chunk) seen += chunk.length;
        if (seen > MAX) {
          // The rest is read and dropped. What reads the body is told it broke,
          // never that this was all of it.
          req.push = (rest) => { if (rest === null) req.destroy(); return true; };
          refuse(res);
          return true;
        }
        return push.call(this, chunk, ...rest);
      };
    }
  }
  return emit.apply(this, arguments);
};
