"""Tariff loaders, one per jurisdiction, behind one contract.

Add a jurisdiction by writing a module with a ``load()`` that returns
``(release, lines)`` and registering it in ``LOADERS``. The shared checks in
``base.validate_lines`` then apply unchanged: no rate is invented, and no line
is published without an effective date.
"""
from . import base, canada, eu_taric, uk_tariff, us_hts

LOADERS = {
    "US": us_hts.load,
    "GB": uk_tariff.load,
    "EU": eu_taric.load,
    "CA": canada.load,
}

__all__ = ["LOADERS", "base", "canada", "eu_taric", "uk_tariff", "us_hts"]
