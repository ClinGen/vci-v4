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
