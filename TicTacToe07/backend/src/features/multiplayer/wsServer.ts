import crypto from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';

export interface WsClient {
  id: string;
  uid: string | null;
  socket: Duplex;
  send: (payload: unknown) => void;
  close: (code?: number, reason?: string) => void;
}

export interface WsServerOptions {
  path: string;
  onMessage: (client: WsClient, raw: string) => void;
  onClose: (client: WsClient) => void;
}

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

export function attachWebSocketServer(server: Server, options: WsServerOptions): void {
  server.on('upgrade', (req: IncomingMessage, socket: Duplex) => {
    const urlPath = (req.url ?? '').split('?')[0];
    if (urlPath !== options.path) {
      socket.destroy();
      return;
    }

    const key = req.headers['sec-websocket-key'];
    const upgradeHeader = (req.headers.upgrade ?? '').toLowerCase();
    if (!key || typeof key !== 'string' || upgradeHeader !== 'websocket') {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + WS_GUID)
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '\r\n',
      ].join('\r\n'),
    );

    let closed = false;
    let buffer = Buffer.alloc(0);
    let fragmentedChunks: Buffer[] = [];
    let fragmentedOpcode = 0;

    const client: WsClient = {
      id: crypto.randomUUID(),
      uid: null,
      socket,
      send(payload: unknown) {
        if (closed || socket.destroyed) { return; }
        try {
          const data = Buffer.from(JSON.stringify(payload), 'utf8');
          socket.write(encodeFrame(0x1, data));
        } catch {
          // Ignore write errors on closing sockets
        }
      },
      close(code = 1000, reason = '') {
        if (closed) { return; }
        closed = true;
        try {
          const reasonBuf = Buffer.from(reason, 'utf8');
          const closeBuf = Buffer.alloc(2 + reasonBuf.length);
          closeBuf.writeUInt16BE(code, 0);
          reasonBuf.copy(closeBuf, 2);
          socket.write(encodeFrame(0x8, closeBuf));
        } catch {
          // Ignore
        }
        socket.end();
        options.onClose(client);
      },
    };

    const cleanup = () => {
      if (closed) { return; }
      closed = true;
      options.onClose(client);
    };

    socket.on('close', cleanup);
    socket.on('error', cleanup);

    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      // Guard against oversized frames (> 64KB)
      if (buffer.length > 65_536) {
        client.close(1009, 'Message too big');
        return;
      }

      while (buffer.length >= 2) {
        const b0 = buffer[0];
        const b1 = buffer[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (buffer.length < 4) { break; }
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.length < 10) { break; }
          const bigLen = buffer.readBigUInt64BE(2);
          if (bigLen > 65_536n) {
            client.close(1009, 'Message too big');
            return;
          }
          payloadLen = Number(bigLen);
          offset = 10;
        }

        if (payloadLen > 65_536) {
          client.close(1009, 'Message too big');
          return;
        }

        const maskLen = masked ? 4 : 0;
        if (buffer.length < offset + maskLen + payloadLen) {
          break;
        }

        let payload = buffer.subarray(offset + maskLen, offset + maskLen + payloadLen);
        if (masked) {
          const maskKey = buffer.subarray(offset, offset + 4);
          const unmasked = Buffer.allocUnsafe(payloadLen);
          for (let i = 0; i < payloadLen; i++) {
            unmasked[i] = payload[i] ^ maskKey[i % 4];
          }
          payload = unmasked;
        }

        buffer = buffer.subarray(offset + maskLen + payloadLen);

        if (opcode === 0x8) {
          // Close frame
          client.close(1000);
          return;
        }
        if (opcode === 0x9) {
          // Ping -> Pong
          if (!closed && !socket.destroyed) {
            socket.write(encodeFrame(0xa, payload));
          }
          continue;
        }
        if (opcode === 0xa) {
          // Pong
          continue;
        }

        if (opcode === 0x0) {
          fragmentedChunks.push(payload);
          if (fin) {
            const full = Buffer.concat(fragmentedChunks);
            fragmentedChunks = [];
            if (fragmentedOpcode === 0x1) {
              options.onMessage(client, full.toString('utf8'));
            }
          }
        } else if (opcode === 0x1 || opcode === 0x2) {
          if (fin) {
            if (opcode === 0x1) {
              options.onMessage(client, payload.toString('utf8'));
            }
          } else {
            fragmentedOpcode = opcode;
            fragmentedChunks = [payload];
          }
        }
      }
    });
  });
}
