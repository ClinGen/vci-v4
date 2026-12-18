"""ClinGen Allele Registry: a CAID's genomic and transcript names, and its IDs in other
databases (ClinVar, dbSNP, gnomAD). Public, no sign-in.
API docs: https://reg.clinicalgenome.org/doc/AlleleRegistry_1.01.xx_api_v1.pdf
"""

from datetime import timedelta
from typing import Any

from app.external.http import get_json

BASE_URL = "https://reg.clinicalgenome.org"
CAID_PATTERN = r"^CA[0-9]+$"  # [0-9], not \d, which also matches other scripts' digits

# A record's alleles don't change, but other databases' IDs are added to it over time.
CACHE_FOR = timedelta(days=7)


def fetch_allele(caid: str) -> Any:
    return get_json(f"{BASE_URL}/allele/{caid}")
