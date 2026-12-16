"""Fallback DNS resolution for networks whose resolver refuses some hostnames.

If the system resolver fails, retry via public DNS (Cloudflare / Google).
Only the IP lookup changes; the hostname is still used for TLS/SNI, which
Neon needs to route connections.
"""
import logging
import socket

logger = logging.getLogger("DNSFallback")
_orig_getaddrinfo = socket.getaddrinfo
_cache: dict = {}


def _public_lookup(host):
    import dns.resolver
    r = dns.resolver.Resolver(configure=False)
    r.nameservers = ["1.1.1.1", "8.8.8.8"]
    r.lifetime = 5
    ips = []
    for rtype in ("A", "AAAA"):
        try:
            ips += [a.to_text() for a in r.resolve(host, rtype)]
        except Exception:
            pass
    return ips


def _getaddrinfo(host, port, family=0, type=0, proto=0, flags=0):
    try:
        return _orig_getaddrinfo(host, port, family, type, proto, flags)
    except socket.gaierror:
        if not isinstance(host, str) or not host or host in ("localhost",):
            raise
        ips = _cache.get(host) or _public_lookup(host)
        if not ips:
            raise
        _cache[host] = ips
        logger.warning("System DNS failed for %s; resolved via public DNS", host)
        out = []
        for ip in ips:
            try:
                out += _orig_getaddrinfo(ip, port, family, type, proto, flags)
            except socket.gaierror:
                continue
        if not out:
            raise
        return out


def install():
    if socket.getaddrinfo is not _getaddrinfo:
        socket.getaddrinfo = _getaddrinfo


install()
