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

/** True only for globally routable addresses. Rejects loopback, private, link-local and reserved ranges. */
export const isPublicAddress = (address: string): boolean => {
  const family = isIP(address);
  if (family === 4) return !isBlockedV4(address);
  if (family === 6) {
    const ip = address.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
    if (mapped?.[1]) return !isBlockedV4(mapped[1]);
    if (ip === '::' || ip === '::1') return false;
    if (/^f[cd]/.test(ip)) return false; // fc00::/7 unique-local
    if (/^fe[89ab]/.test(ip)) return false; // fe80::/10 link-local
    return true;
  }
  return false;
};
