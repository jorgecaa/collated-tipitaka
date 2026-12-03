"""Write the country map for NGINX using the ipverse RIR prefix lists (CC0)."""

import ipaddress
import json
import socket
import urllib.parse
from urllib.request import urlopen


SOURCE = "https://raw.githubusercontent.com/ipverse/country-ip-blocks/master/country"
COUNTRIES = ("BD", "ES", "IN", "KH", "LA", "LK", "MM", "TH")
HOSTS = {"raw.githubusercontent.com"}   # the only host the prefix lists are read from


def read_networks(country):
    url = f"{SOURCE}/{country.lower()}/aggregated.json"
    parts = urllib.parse.urlsplit(url)
    host = parts.hostname or ""
    if parts.scheme not in ("http", "https") or host not in HOSTS:
        raise ValueError(f"Unexpected host in {url}")
    for info in socket.getaddrinfo(host, parts.port or 443):
        if not ipaddress.ip_address(info[4][0]).is_global:   # loopback, private and reserved addresses are refused
            raise ValueError(f"{host} is not at a public address: {info[4][0]}")
    with urlopen(url, timeout=20) as response:
        data = json.load(response)
    if data["countryCode"] != country:
        raise ValueError(f"Unexpected country in prefix list for {country}")
    for family, version in (("ipv4", 4), ("ipv6", 6)):
        prefixes = data["prefixes"][family]
        if not prefixes:
            raise ValueError(f"Empty {family} prefix list for {country}")
        for prefix in prefixes:
            network = ipaddress.ip_network(prefix)
            if network.version != version or network.prefixlen == 0:
                raise ValueError(f"Invalid {family} prefix for {country}: {prefix}")
            yield network


def main():
    countries_by_network = {}
    for country in COUNTRIES:
        for network in read_networks(country):
            other = countries_by_network.setdefault(network, country)
            if other != country:
                raise ValueError(f"Prefix {network} occurs for both {country} and {other}")

    print("# Generated from ipverse/country-ip-blocks (CC0).")
    print("geo $tipitaka_geoip_country {")
    print("    default ZZ;")
    for network, country in countries_by_network.items():
        print(f"    {network} {country};")
    print("}")


if __name__ == "__main__":
    main()
