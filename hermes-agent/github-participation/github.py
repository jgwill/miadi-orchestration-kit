"""GitHub.com REST adapter. Credentials never travel in URLs, argv or model text."""

import json
import urllib.error
import urllib.request
from dataclasses import dataclass

from .config import positive_id
from .core import BoundaryError, Comment, Pointer, Reply, instant

API = "https://api.github.com"
MAX_RESPONSE = 12_000_000


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Renames and transfers must be deliberately re-admitted.


def transport(resolve_token):
    opener = urllib.request.build_opener(NoRedirect)

    def request(path, *, body=None):
        token = resolve_token()
        if not token or not isinstance(token, str) or not token.isascii() or any(c.isspace() for c in token):
            raise BoundaryError("Missing or invalid GitHub credential")
        data = None if body is None else json.dumps({"body": body}).encode()
        req = urllib.request.Request(API + path, data=data, headers={
            "Authorization": f"Bearer {token}", "User-Agent": "hermes-github-participation",
            "Accept": "application/vnd.github+json", "Content-Type": "application/json",
            "X-GitHub-Api-Version": "2022-11-28",
        })
        try:
            with opener.open(req, timeout=15) as response:
                raw = response.read(MAX_RESPONSE + 1)
                if len(raw) > MAX_RESPONSE:
                    raise BoundaryError("GitHub response exceeded its size limit")
                return json.loads(raw), response.headers
        except urllib.error.HTTPError as exc:
            exc.close()
            raise BoundaryError(f"GitHub returned HTTP {exc.code}") from None
        except (OSError, ValueError):
            raise BoundaryError("GitHub transport or response failed") from None

    return request


def _same_url(value, expected):
    return isinstance(value, str) and value.lower() == expected.lower()


def _text(value):
    if not isinstance(value, str):
        raise ValueError("expected a string")
    return value


@dataclass
class GitHub:
    reader: object
    writer: object

    @staticmethod
    def _repository(request, repo, expected):
        row, _ = request(f"/repos/{repo}")
        if (not isinstance(row, dict) or type(row.get("id")) is not int or row["id"] != expected
                or not _same_url(row.get("full_name"), repo) or row.get("visibility") != "public"
                or row.get("private") is not False):
            raise BoundaryError("Only explicitly admitted public repositories are supported")
        return row["full_name"]

    def fetch(self, pointer, policy):
        repo_id = policy.repositories[pointer.repo.lower()]
        repo = self._repository(self.reader, pointer.repo, repo_id)
        issue_path = f"/repos/{repo}/issues/{pointer.issue}"
        issue, _ = self.reader(issue_path)
        row, _ = self.reader(f"/repos/{repo}/issues/comments/{pointer.comment}")
        try:
            if (positive_id(issue["number"]) != pointer.issue or positive_id(row["id"]) != pointer.comment
                    or not _same_url(issue["repository_url"], f"{API}/repos/{repo}")
                    or not _same_url(row["issue_url"], API + issue_path)
                    or not _same_url(issue["html_url"], Pointer(repo, pointer.issue, pointer.comment).url.split("#")[0])
                    or not _same_url(row["html_url"], Pointer(repo, pointer.issue, pointer.comment).url)):
                raise ValueError("mismatched source")
            instant(row["created_at"])
            instant(row["updated_at"])
            return Comment(repo_id, repo, pointer.issue, pointer.comment, positive_id(row["user"]["id"]),
                           _text(row["user"]["type"]), _text(issue["state"]), "pull_request" in issue,
                           row["created_at"], row["updated_at"], _text(row["body"]), _text(issue["title"]),
                           _text(issue["body"] if issue["body"] is not None else ""), positive_id(issue["id"]))
        except (KeyError, ValueError, TypeError):
            raise BoundaryError("GitHub comment did not bind to the exact issue and repository") from None

    def check_writer(self, source, policy):
        actor, _ = self.writer("/user")
        if (not isinstance(actor, dict) or type(actor.get("id")) is not int or actor["id"] != policy.agent
                or not _same_url(actor.get("login"), policy.login) or actor.get("type") != "User"):
            raise BoundaryError("Configured GitHub writer identity did not match")
        self._repository(self.writer, source.repo, source.repo_id)

    def post(self, source, body):
        row, _ = self.writer(f"/repos/{source.repo}/issues/{source.issue}/comments", body=body)
        try:
            return positive_id(row["id"])
        except (KeyError, ValueError, TypeError):
            raise BoundaryError("GitHub did not return a valid reply ID") from None

    @staticmethod
    def _reply(source, row):
        try:
            reply = Reply(positive_id(row["id"]), positive_id(row["user"]["id"]), _text(row["body"]))
            if (not _same_url(row["issue_url"], f"{API}/repos/{source.repo}/issues/{source.issue}")
                    or not _same_url(row["html_url"], Pointer(source.repo, source.issue, reply.id).url)):
                raise ValueError("mismatched reply")
            return reply
        except (KeyError, ValueError, TypeError):
            raise BoundaryError("GitHub reply could not be bound to the destination issue") from None

    def read_reply(self, source, reply_id):
        row, _ = self.writer(f"/repos/{source.repo}/issues/comments/{reply_id}")
        return self._reply(source, row)

    def replies(self, source):
        path = f"/repos/{source.repo}/issues/{source.issue}/comments"
        for page in range(1, 6):
            rows, headers = self.reader(f"{path}?per_page=100&page={page}")
            if not isinstance(rows, list) or len(rows) > 100:
                raise BoundaryError("Invalid GitHub comment page")
            for row in rows:
                yield self._reply(source, row)
            if 'rel="next"' not in headers.get("Link", ""):
                return
        raise BoundaryError("Issue exceeds the 500-comment receipt scan limit")
