"""Data from outside services, fetched by the API and cached (see app/external)."""

from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, Path, status

from app.db.session import SessionDep
from app.db.vocab import ExternalSource
from app.external import allele_registry
from app.external.cache import cached
from app.external.http import UpstreamNotFound, UpstreamUnavailable

router = APIRouter(prefix="/api/external", tags=["external data"])


@router.get("/allele-registry/{caid}")
def allele_registry_record(
    caid: Annotated[str, Path(pattern=allele_registry.CAID_PATTERN, examples=["CA015944"])],
    session: SessionDep,
) -> dict[str, Any]:
    """The ClinGen Allele Registry's record for a CAID. Cached for 7 days."""
    try:
        return cached(
            session,
            ExternalSource.ALLELE_REGISTRY,
            caid,
            allele_registry.CACHE_FOR,
            lambda: allele_registry.fetch_allele(caid),
        )
    except UpstreamNotFound:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, f"{caid} isn't in the ClinGen Allele Registry."
        ) from None
    except UpstreamUnavailable:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "The ClinGen Allele Registry didn't respond. Try again in a minute.",
        ) from None


@router.get("/allele-registry/by-clinvar/{variation_id}")
def allele_registry_records_by_clinvar(
    variation_id: Annotated[
        str, Path(pattern=allele_registry.CLINVAR_VARIATION_ID_PATTERN, examples=["177629"])
    ],
    session: SessionDep,
) -> list[dict[str, Any]]:
    """The ClinGen Allele Registry's records for a ClinVar Variation ID (digits only, no "VCV"
    prefix or leading zeros): usually one, possibly several. Cached for 7 days."""
    try:
        return cached(
            session,
            ExternalSource.ALLELE_REGISTRY,
            f"clinvar:{variation_id}",
            allele_registry.CACHE_FOR,
            lambda: allele_registry.fetch_alleles_by_clinvar_variation_id(variation_id),
        )
    except UpstreamNotFound:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            f"No ClinGen Allele Registry record has ClinVar Variation ID {variation_id}.",
        ) from None
    except UpstreamUnavailable:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "The ClinGen Allele Registry didn't respond. Try again in a minute.",
        ) from None
