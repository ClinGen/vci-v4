import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
import requests
from sqlalchemy import select, update

from app.db.models import ExternalResponse
from app.external import http

# A real Registry response, saved so tests never call the Registry.
RECORD = json.loads((Path(__file__).parent / "fixtures" / "allele_registry_CA015944.json").read_text())
URL = "/api/external/allele-registry/CA015944"
REGISTRY_URL = "https://reg.clinicalgenome.org/allele/CA015944"


class FakeResponse:
    def __init__(self, status_code=200, body=None):
        self.status_code = status_code
        self._body = body

    def json(self):
        if self._body is None:
            raise requests.JSONDecodeError("Expecting value", "<html>", 0)
        return self._body


@pytest.fixture
def registry(monkeypatch):
    """Stands in for the Registry. Set .answer to a FakeResponse or an exception to raise;
    .calls lists the URLs the API requested."""

    class Registry:
        answer = FakeResponse(200, RECORD)
        calls: list[str] = []

    fake = Registry()
    fake.calls = []

    def get(url, **kwargs):
        fake.calls.append(url)
        if isinstance(fake.answer, Exception):
            raise fake.answer
        return fake.answer

    monkeypatch.setattr(http.requests, "get", get)
    return fake


def expire_cache(db):
    db.execute(update(ExternalResponse).values(expires_at=datetime.now(UTC) - timedelta(minutes=1)))


def test_returns_the_record_and_caches_it(client, db, registry):
    first = client.get(URL)
    assert first.status_code == 200
    assert first.json() == RECORD
    assert registry.calls == [REGISTRY_URL]

    second = client.get(URL)
    assert second.json() == RECORD
    assert registry.calls == [REGISTRY_URL], "the second request should come from the cache"

    row = db.scalar(select(ExternalResponse))
    assert (row.source, row.request_key) == ("allele_registry", "CA015944")
    assert row.expires_at > datetime.now(UTC) + timedelta(days=6)


def test_fetches_again_after_the_cache_expires(client, db, registry):
    client.get(URL)
    expire_cache(db)
    registry.answer = FakeResponse(200, RECORD | {"communityStandardTitle": ["updated"]})

    response = client.get(URL)
    assert response.json()["communityStandardTitle"] == ["updated"]
    assert len(registry.calls) == 2


def test_returns_the_expired_copy_when_the_registry_is_down(client, db, registry):
    client.get(URL)
    expire_cache(db)
    registry.answer = requests.ConnectionError("connection refused")

    response = client.get(URL)
    assert response.status_code == 200
    assert response.json() == RECORD


@pytest.mark.parametrize(
    "answer",
    [requests.Timeout("timed out"), FakeResponse(500), FakeResponse(429), FakeResponse(200, None)],
    ids=["timeout", "server error", "rate limited", "not JSON"],
)
def test_returns_502_when_the_registry_fails_and_nothing_is_cached(client, registry, answer):
    registry.answer = answer
    response = client.get(URL)
    assert response.status_code == 502
    assert "didn't respond" in response.json()["detail"]


def test_unknown_caid_returns_404_and_isnt_cached(client, db, registry):
    registry.answer = FakeResponse(404, {"errorType": "NotFound"})
    response = client.get("/api/external/allele-registry/CA999999999")
    assert response.status_code == 404
    assert db.scalar(select(ExternalResponse)) is None


@pytest.mark.parametrize("caid", ["ca015944", "CA", "PA123", "12345", "CA12x", "CA\u0661\u0662"])
def test_malformed_caid_is_rejected_without_calling_the_registry(client, registry, caid):
    assert client.get(f"/api/external/allele-registry/{caid}").status_code == 422
    assert registry.calls == []


# --- Lookup by ClinVar Variation ID

CLINVAR_URL = "/api/external/allele-registry/by-clinvar/177629"
REGISTRY_CLINVAR_URL = "https://reg.clinicalgenome.org/alleles?ClinVar.variationId=177629"


def test_clinvar_lookup_returns_the_records_and_caches_them(client, db, registry):
    registry.answer = FakeResponse(200, [RECORD])

    first = client.get(CLINVAR_URL)
    assert first.status_code == 200
    assert first.json() == [RECORD]
    assert registry.calls == [REGISTRY_CLINVAR_URL]

    assert client.get(CLINVAR_URL).json() == [RECORD]
    assert registry.calls == [REGISTRY_CLINVAR_URL], "the second request should come from the cache"

    row = db.scalar(select(ExternalResponse))
    assert (row.source, row.request_key) == ("allele_registry", "clinvar:177629")


def test_clinvar_lookup_returns_every_matching_record(client, registry):
    other = RECORD | {"@id": "http://reg.genome.network/allele/CA000001"}
    registry.answer = FakeResponse(200, [RECORD, other])
    assert client.get(CLINVAR_URL).json() == [RECORD, other]


def test_unknown_clinvar_id_returns_404_and_isnt_cached(client, db, registry):
    # The Registry answers an unknown ID with an empty list, not a 404.
    registry.answer = FakeResponse(200, [])
    response = client.get(CLINVAR_URL)
    assert response.status_code == 404
    assert "177629" in response.json()["detail"]
    assert db.scalar(select(ExternalResponse)) is None


@pytest.mark.parametrize(
    "answer",
    [
        requests.Timeout("timed out"),
        FakeResponse(500),
        FakeResponse(200, None),
        FakeResponse(200, RECORD),
    ],
    ids=["timeout", "server error", "not JSON", "not a list"],
)
def test_clinvar_lookup_returns_502_when_the_registry_fails(client, registry, answer):
    registry.answer = answer
    response = client.get(CLINVAR_URL)
    assert response.status_code == 502
    assert "didn't respond" in response.json()["detail"]


# The frontend strips the "VCV" prefix and leading zeros before calling.
@pytest.mark.parametrize(
    "variation_id", ["VCV000177629", "0177629", "0", "177629.5", "1234567890123", "١٢"]
)
def test_malformed_clinvar_id_is_rejected_without_calling_the_registry(
    client, registry, variation_id
):
    assert client.get(f"/api/external/allele-registry/by-clinvar/{variation_id}").status_code == 422
    assert registry.calls == []
