"""Every call to an outside service goes through get_json, so timeouts and errors are handled
the same way for all of them."""

from typing import Any

import requests

TIMEOUT = (5, 20)  # seconds to connect, seconds to wait for an answer


class UpstreamNotFound(Exception):
    """The service answered that it has no such record."""


class UpstreamUnavailable(Exception):
    """The service didn't answer, answered with an error, or sent something that isn't JSON."""


def get_json(url: str) -> Any:
    try:
        response = requests.get(url, headers={"Accept": "application/json"}, timeout=TIMEOUT)
    except requests.RequestException as error:
        raise UpstreamUnavailable(f"{url}: {error}") from error
    if response.status_code == 404:
        raise UpstreamNotFound(url)
    if response.status_code != 200:
        raise UpstreamUnavailable(f"{url}: HTTP {response.status_code}")
    try:
        return response.json()
    except ValueError as error:
        raise UpstreamUnavailable(f"{url}: the response isn't JSON") from error
