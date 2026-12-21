"""ClinGen Allele Registry: a CAID's genomic and transcript names, and its IDs in other
databases (ClinVar, dbSNP, gnomAD). Public, no sign-in.
API docs: https://reg.clinicalgenome.org/doc/AlleleRegistry_1.01.xx_api_v1.pdf
"""

from datetime import timedelta
from typing import Any

from app.external.http import UpstreamNotFound, UpstreamUnavailable, get_json

BASE_URL = "https://reg.clinicalgenome.org"
CAID_PATTERN = r"^CA[0-9]+$"  # [0-9], not \d, which also matches other scripts' digits
# A ClinVar Variation ID without its "VCV" prefix and leading zeros, so each ID has one cache key.
CLINVAR_VARIATION_ID_PATTERN = r"^[1-9][0-9]{0,11}$"

# A record's alleles don't change, but other databases' IDs are added to it over time.
CACHE_FOR = timedelta(days=7)


def fetch_allele(caid: str) -> Any:
    return get_json(f"{BASE_URL}/allele/{caid}")


def fetch_alleles_by_clinvar_variation_id(variation_id: str) -> list[Any]:
    """The records whose ClinVar Variation ID is variation_id: usually one, possibly several.
    The Registry answers an unknown ID with an empty list (HTTP 200), which is raised here as
    UpstreamNotFound so the API returns 404 and doesn't cache it."""
    records = get_json(f"{BASE_URL}/alleles?ClinVar.variationId={variation_id}")
    if not isinstance(records, list):
        raise UpstreamUnavailable(f"ClinVar.variationId={variation_id}: expected a list")
    if not records:
        raise UpstreamNotFound(f"ClinVar.variationId={variation_id}")
    return records
