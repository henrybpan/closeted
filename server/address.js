import { BlockList, isIPv4, isIPv6 } from 'node:net';

/** Every IPv4 range that is not ordinary public internet (IANA special-purpose registry), plus Azure's host address. */
const RESERVED_V4 = /** @type {const} */ ([
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3], ['168.63.129.16', 32],
]);
/** IPv6 is the other way round: only 2000::/3 is public, so mapped, translated, local and multicast forms never pass. */
const GLOBAL_V6 = /** @type {const} */ (['2000::', 3]);
/** Parts of 2000::/3 that are tunnels, documentation or protocol use. */
const RESERVED_V6 = /** @type {const} */ ([['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3ffe::', 16], ['3fff::', 20]]);

const reserved = new BlockList();
RESERVED_V4.forEach(([net, prefix]) => reserved.addSubnet(net, prefix, 'ipv4'));
RESERVED_V6.forEach(([net, prefix]) => reserved.addSubnet(net, prefix, 'ipv6'));
const globalV6 = new BlockList();
globalV6.addSubnet(...GLOBAL_V6, 'ipv6');

/** @param {string} address */
export function isPublicAddress(address) {
  if (isIPv4(address)) return !reserved.check(address, 'ipv4');
  return isIPv6(address) && !address.includes('%') && globalV6.check(address, 'ipv6') && !reserved.check(address, 'ipv6');
}
