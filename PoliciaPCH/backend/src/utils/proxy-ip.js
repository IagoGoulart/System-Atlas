const KNOWN_PROXY_CIDRS = [
  '104.23.243.0/24',
  '172.68.19.0/24'
]

export const isKnownProxyIpSql = column =>
  `${column} <<= ANY(ARRAY[${KNOWN_PROXY_CIDRS.map(cidr => `'${cidr}'::inet`).join(',')}])`
