"""Write the country map for NGINX using the ipverse RIR prefix lists (CC0)."""

import ipaddress
import json
from urllib.request import urlopen


SOURCE = "https://raw.githubusercontent.com/ipverse/country-ip-blocks/master/country"
COUNTRIES = ("BD", "ES", "IN", "KH", "LA", "LK", "MM", "TH")


def read_networks(country):
    with urlopen(f"{SOURCE}/{country.lower()}/aggregated.json", timeout=20) as response:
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
