import { lookup } from 'node:dns/promises';
import { createHash, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { IncomingHttpHeaders, RequestOptions } from 'node:http';
import type { EvidenceRecord, GuardedFetch, GuardedFetchResult } from './types';

interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

interface RawResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

function ipv4Number(address: string): number {
  return address.split('.').reduce((value, part) => ((value << 8) | Number(part)) >>> 0, 0);
}

function inIpv4Range(address: string, network: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4Number(address) & mask) === (ipv4Number(network) & mask);
}

export function isPrivateIpv4(address: string): boolean {
  const ranges: Array<[string, number]> = [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
    ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
    ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
    ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
    ['224.0.0.0', 4], ['240.0.0.0', 4],
  ];
  return ranges.some(([network, bits]) => inIpv4Range(address, network, bits));
}

function ipv6Number(address: string): bigint | null {
  let value = address.toLowerCase().split('%')[0];
  if (value.includes('.')) {
    const lastColon = value.lastIndexOf(':');
    const ipv4 = value.slice(lastColon + 1);
    if (isIP(ipv4) !== 4) return null;
    const number = ipv4Number(ipv4);
    const high = ((number >>> 16) & 0xffff).toString(16);
    const low = (number & 0xffff).toString(16);
    value = `${value.slice(0, lastColon + 1)}${high}:${low}`;
  }
  const halves = value.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  const groups = halves.length === 2
    ? [...left, ...Array(Math.max(0, missing)).fill('0'), ...right]
    : left;
  if (groups.length !== 8 || groups.some((group) => !/^[a-f0-9]{1,4}$/.test(group))) return null;
  return groups.reduce((result, group) => (result << 16n) | BigInt(`0x${group}`), 0n);
}

function inIpv6Range(address: bigint, network: bigint, bits: number): boolean {
  const shift = BigInt(128 - bits);
  return (address >> shift) === (network >> shift);
}

export function isPrivateIpv6(address: string): boolean {
  const value = ipv6Number(address);
  if (value === null) return true;
  const ranges: Array<[bigint, number]> = [
    [0n, 128], // unspecified
    [1n, 128], // loopback
    [0x00000000000000000000ffff00000000n, 96], // IPv4-mapped
    [0xfc000000000000000000000000000000n, 7], // unique local
    [0xfe800000000000000000000000000000n, 10], // link local
    [0xff000000000000000000000000000000n, 8], // multicast
    [0x0064ff9b000000000000000000000000n, 96], // NAT64 well-known prefix
    [0x20010db8000000000000000000000000n, 32], // documentation
    [0x20020000000000000000000000000000n, 16], // 6to4 transition
  ];
  return ranges.some(([network, bits]) => inIpv6Range(value, network, bits));
}

async function resolvePublicAddress(hostname: string): Promise<ResolvedAddress> {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.test')
  ) {
    throw new Error('GuardedFetch blocked a local or non-public hostname.');
  }

  const family = isIP(host);
  if (family === 4) {
    if (isPrivateIpv4(host)) throw new Error('GuardedFetch blocked a non-public IPv4 destination.');
    return { address: host, family: 4 };
  }
  if (family === 6) {
    if (isPrivateIpv6(host)) throw new Error('GuardedFetch blocked a non-public IPv6 destination.');
    return { address: host, family: 6 };
  }

  const addresses = await lookup(host, { all: true, verbatim: true });
  if (addresses.length === 0) throw new Error('GuardedFetch could not resolve the destination hostname.');
  if (addresses.some((item) => item.family === 4 ? isPrivateIpv4(item.address) : isPrivateIpv6(item.address))) {
    throw new Error('GuardedFetch blocked a hostname resolving to a non-public IP address.');
  }
  const selected = addresses[0];
  return { address: selected.address, family: selected.family as 4 | 6 };
}

function normalizeHeaders(headers: IncomingHttpHeaders): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value !== undefined) normalized[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
  }
  return normalized;
}

function redactEndpoint(input: URL): string {
  const safe = new URL(input.toString());
  for (const key of [...safe.searchParams.keys()]) {
    if (/key|token|secret|password|auth|signature|credential|api.?key/i.test(key)) {
      safe.searchParams.set(key, '[REDACTED]');
    }
  }
  return safe.toString();
}

function readResponse(
  url: URL,
  address: ResolvedAddress,
  method: 'GET' | 'HEAD' | 'POST',
  headers: Record<string, string>,
  body: string | undefined,
  signal: AbortSignal,
  timeoutMs: number,
  maxBytes: number,
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('GuardedFetch request was aborted.'));
      return;
    }
    const requestFn = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const requestOptions: RequestOptions = {
      protocol: url.protocol,
      hostname: url.hostname.replace(/^\[|\]$/g, ''),
      port: url.port ? Number(url.port) : undefined,
      path: `${url.pathname || '/'}${url.search}`,
      method,
      headers: {
        'user-agent': 'HALBiz-GuardedFetch/1.0',
        accept: '*/*',
        'accept-encoding': 'identity',
        ...headers,
      },
      ...(url.protocol === 'https:' && isIP(url.hostname.replace(/^\[|\]$/g, '')) === 0
        ? { servername: url.hostname }
        : {}),
      lookup: ((_hostname, _options, callback) => {
        callback(null, address.address, address.family);
      }) as never,
    };
    const request = requestFn(requestOptions, (response) => {
      const chunks: Buffer[] = [];
      let total = 0;
      response.on('data', (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buffer.length;
        if (total > maxBytes) {
          request.destroy(new Error(`GuardedFetch response exceeded ${maxBytes} bytes.`));
          return;
        }
        chunks.push(buffer);
      });
      response.on('end', () => {
        resolve({
          status: response.statusCode ?? 0,
          headers: normalizeHeaders(response.headers),
          body: method === 'HEAD' ? '' : Buffer.concat(chunks).toString('utf8'),
        });
      });
      response.on('error', reject);
    });

    const abort = () => request.destroy(new Error('GuardedFetch request was aborted.'));
    const cleanup = () => {
      signal.removeEventListener('abort', abort);
    };
    signal.addEventListener('abort', abort, { once: true });
    request.setTimeout(timeoutMs, () => request.destroy(new Error('GuardedFetch request timed out.')));
    request.once('close', cleanup);
    request.once('error', (error) => {
      cleanup();
      reject(error);
    });
    if (body) request.write(body);
    request.end();
  });
}

export function createGuardedFetch(input: {
  workspaceId: string;
  toolRunId: string;
  signal: AbortSignal;
  recordEvidence(record: EvidenceRecord, rawResponseBody: string): Promise<void>;
  maxEvidenceRecords: number;
}): GuardedFetch {
  return {
    async request(urlInput, options = {}): Promise<GuardedFetchResult> {
      const method = options.method ?? 'GET';
      if (!['GET', 'HEAD', 'POST'].includes(method)) {
        throw new Error('GuardedFetch only permits GET, HEAD and POST requests.');
      }
      if (method !== 'POST' && options.body !== undefined) {
        throw new Error('GuardedFetch request bodies are only accepted for POST.');
      }
      if (options.body !== undefined && Buffer.byteLength(options.body, 'utf8') > 128 * 1024) {
        throw new Error('GuardedFetch request body exceeds 128 KB.');
      }
      const timeoutMs = Math.max(1, Math.min(options.timeoutMs ?? 8_000, 30_000));
      const maxBytes = Math.max(1, Math.min(options.maxBytes ?? 2 * 1024 * 1024, 5 * 1024 * 1024));
      if (!Number.isInteger(input.maxEvidenceRecords) || input.maxEvidenceRecords < 1) {
        throw new Error('GuardedFetch requires a positive evidence-record budget.');
      }
      const ttlSeconds = Math.max(0, options.ttlSeconds ?? 300);
      let current = new URL(urlInput);

      const evidenceRecords: EvidenceRecord[] = [];
      const redirectChain: Array<{ url: string; status: number }> = [];
      let requestHeaders = { ...(options.headers ?? {}) };
      for (let redirectCount = 0; redirectCount <= 5; redirectCount += 1) {
        if (evidenceRecords.length >= input.maxEvidenceRecords) {
          throw new Error('Tool evidence request budget has been exhausted.');
        }
        if (current.protocol !== 'http:' && current.protocol !== 'https:') {
          throw new Error('GuardedFetch only permits HTTP and HTTPS destinations.');
        }
        if (current.username || current.password) {
          throw new Error('GuardedFetch does not permit URL-embedded credentials.');
        }
        const address = await resolvePublicAddress(current.hostname);
        const response = await readResponse(
          current,
          address,
          method,
          requestHeaders,
          options.body,
          input.signal,
          timeoutMs,
          maxBytes,
        );
        const responseHash = createHash('sha256').update(response.body, 'utf8').digest('hex');
        const requestHash = createHash('sha256')
          .update(`${method}\n${current.toString()}`, 'utf8')
          .digest('hex');
        const evidence: EvidenceRecord = {
          id: randomUUID(),
          workspaceId: input.workspaceId,
          toolRunId: input.toolRunId,
          source: options.source ?? current.hostname,
          endpoint: redactEndpoint(current),
          requestHash,
          responseStatus: response.status,
          responseHash,
          observedAt: new Date().toISOString(),
          ttlSeconds,
          confidence: null,
        };
        await input.recordEvidence(evidence, response.body);
        evidenceRecords.push(evidence);
        redirectChain.push({ url: evidence.endpoint, status: response.status });

        const location = response.headers.location;
        if (response.status >= 300 && response.status < 400 && location) {
          if (redirectCount === 5) throw new Error('GuardedFetch stopped after five redirects.');
          const nextUrl = new URL(location, current);
          if (nextUrl.origin !== current.origin) {
            requestHeaders = Object.fromEntries(
              Object.entries(requestHeaders).filter(([name]) =>
                ['accept', 'accept-encoding', 'content-type', 'user-agent'].includes(name.toLowerCase())
              ),
            );
          }
          current = nextUrl;
          continue;
        }
        return { ...response, evidence, evidenceRecords, redirectChain };
      }
      throw new Error('GuardedFetch redirect processing failed.');
    },
  };
}
