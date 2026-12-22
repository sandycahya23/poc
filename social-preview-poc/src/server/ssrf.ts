import { isIP } from 'node:net';

const IPV4_BLOCKED: readonly [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const ipv4ToInt = (ip: string): number =>
  ip.split('.').reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;

const isBlockedV4 = (ip: string): boolean => {
  const value = ipv4ToInt(ip);
  return IPV4_BLOCKED.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) === (ipv4ToInt(base) & mask);
  });
};

/**
 * Converts an IPv4-mapped IPv6 address (::ffff:a.b.c.d) to dotted IPv4.
 * WHATWG URL and Node normalise the dotted form to hex (::ffff:7f00:1), so both forms are handled.
 */
const mappedV4 = (ip: string): string | null => {
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (dotted?.[1]) return dotted[1];
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
  if (!hex?.[1] || !hex[2]) return null;
  const high = Number.parseInt(hex[1], 16);
  const low = Number.parseInt(hex[2], 16);
  return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
};

/**
 * True only for globally routable addresses. IPv6 is accepted only inside 2000::/3 (global unicast),
 * so loopback, unspecified, unique-local, link-local, IPv4-compatible and NAT64 forms are all rejected.
 */
export const isPublicAddress = (address: string): boolean => {
  const family = isIP(address);
  if (family === 4) return !isBlockedV4(address);
  if (family === 6) {
    const ip = address.toLowerCase();
    const v4 = mappedV4(ip);
    if (v4) return !isBlockedV4(v4);
    const firstHextet = Number.parseInt(ip.split(':')[0] ?? '', 16);
    return firstHextet >= 0x2000 && firstHextet <= 0x3fff;
  }
  return false;
};
