from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, UniqueConstraint
from sqlalchemy.orm import Mapped

from app.db.base import Base, Timestamps, UUIDPrimaryKey, check_in
from app.db.vocab import ExternalSource


class ExternalResponse(Base, UUIDPrimaryKey, Timestamps):
    """A cached response from an outside service. Only a cache: any row can be deleted at any
    time, and the next request fetches it again. updated_at is when it was last fetched."""

    __tablename__ = "external_responses"

    source: Mapped[str]
    # What was asked for, unique within the source, e.g. a CAID for the Allele Registry.
    request_key: Mapped[str]
    body: Mapped[dict[str, Any]]
    expires_at: Mapped[datetime]

    __table_args__ = (
        UniqueConstraint("source", "request_key"),
        CheckConstraint(check_in("source", ExternalSource), name="source"),
    )
