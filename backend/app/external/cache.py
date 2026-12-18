import logging
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.db.models import ExternalResponse
from app.db.vocab import ExternalSource
from app.external.http import UpstreamUnavailable

log = logging.getLogger(__name__)


def cached(
    session: Session,
    source: ExternalSource,
    request_key: str,
    cache_for: timedelta,
    fetch: Callable[[], Any],
) -> Any:
    """Returns the stored response while it's fresh. Otherwise calls fetch, stores the result
    and returns it. If the service is unavailable, returns the expired copy when there is one.
    "Not found" answers aren't stored."""
    row = session.scalar(
        select(ExternalResponse).where(
            ExternalResponse.source == source, ExternalResponse.request_key == request_key
        )
    )
    now = datetime.now(UTC)
    if row is not None and row.expires_at > now:
        return row.body

    try:
        body = fetch()
    except UpstreamUnavailable:
        if row is None:
            raise
        log.warning("%s is unavailable; returning %s from %s", source, request_key, row.updated_at)
        return row.body

    # Two requests can miss at the same moment; the second one overwrites the first's row.
    values = {"body": body, "expires_at": now + cache_for, "updated_at": now}
    session.execute(
        insert(ExternalResponse)
        .values(source=source, request_key=request_key, **values)
        .on_conflict_do_update(index_elements=["source", "request_key"], set_=values)
    )
    session.commit()
    return body
