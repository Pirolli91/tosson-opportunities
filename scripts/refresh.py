#!/usr/bin/env python3
"""Refresh public newsletter metadata and prepare federal leads for human review."""
import argparse
import fcntl
import hashlib
import json
import os
import re
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from datetime import date, datetime
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "data" / "site.json"
API = "https://api.grants.gov/v1/api/search2"
KEYWORDS = ("PFAS", "drinking water", "environmental monitoring")
SIZE_LIMIT = 8 * 1024 * 1024
FUNDING_STATUSES = {"Open", "Rolling", "Paused", "Closed", "Withdrawn"}
ROUTES = {"Business", "Individual", "Eligible lead only"}
ET_ZONE = ZoneInfo("America/New_York")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def secure_url(value):
    parsed = urlsplit(value)
    require(parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password,
            "Expected a public HTTPS URL")
    return parsed


def stamp(value):
    require(isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value), "Expected YYYY-MM-DD")
    return date.fromisoformat(value)


def validate(site):
    stamp(site["asOf"])
    for section in ("opportunities", "services", "issues"):
        require(isinstance(site[section], list) and site[section], "Empty section: " + section)
    for field in ("firmUrl", "capabilitiesUrl", "consultUrl", "dashboardUrl"):
        secure_url(site["organization"][field])
    for field in ("archive", "rss", "subscribe"):
        secure_url(site["newsletter"][field])
    for kind in ("opportunities", "issues"):
        ids = [r["id"] for r in site[kind]]
        require(len(set(ids)) == len(ids), "Duplicate " + kind + " id")
        require(all(re.fullmatch(r"[a-z0-9-]{1,100}", i) for i in ids), "Invalid record id")
    for row in site["opportunities"]:
        for key in ("id", "title", "funder", "sector", "instrument", "amount", "fit",
                    "eligibility", "nextStep", "deadlineNote"):
            require(isinstance(row[key], str) and row[key].strip(), row["id"] + " missing " + key)
        require(row["status"] in FUNDING_STATUSES and row["route"] in ROUTES, "Invalid status or route")
        stamp(row["verifiedOn"])
        if row["deadline"]:
            stamp(row["deadline"])
        if row["deadlineAt"]:
            precise = datetime.fromisoformat(row["deadlineAt"])
            require(precise.utcoffset() is not None and precise.date().isoformat() == row["deadline"],
                    "Deadline needs an offset and must match its source date: " + row["id"])
        require(row["status"] != "Rolling" or row["deadline"] is None, "Rolling item has a fixed deadline")
        secure_url(row["source"])
        for item in row["evidence"]:
            require(bool(item["label"]), "Empty evidence label")
            secure_url(item["url"])
    seen = set()
    for row in site["issues"]:
        stamp(row["published"])
        valid_issue_url(row["url"])
        require(row["url"] not in seen, "Duplicate issue URL")
        seen.add(row["url"])
        require(bool(row["title"]) and isinstance(row["tags"], list), "Invalid archive entry")
        require(row["issue"] is None or type(row["issue"]) is int and row["issue"] >= 0,
                "Invalid edition number")
        if row.get("correctedUrl"):
            secure_url(row["correctedUrl"])


def valid_issue_url(url):
    parsed = secure_url(url)
    require(parsed.hostname == "buttondown.com" and parsed.path.startswith("/carolinapfasweekly/archive/"),
            "Unexpected newsletter URL")


def request_bytes(url, body=None):
    req = Request(url, data=json.dumps(body).encode() if body else None, headers={
        "User-Agent": "TossonFundingArchive/1.0 (public data refresh)",
        "Accept": "application/json" if body else "application/rss+xml,application/xml",
        **({"Content-Type": "application/json"} if body else {})
    })
    for attempt in range(3):
        try:
            with urlopen(req, timeout=25) as response:
                content = response.read(SIZE_LIMIT + 1)
            require(0 < len(content) <= SIZE_LIMIT, "Unexpected source response size")
            return content
        except HTTPError as error:
            if error.code not in {429, 500, 502, 503, 504} or attempt == 2:
                raise
        except (TimeoutError, URLError):
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)
    raise RuntimeError("Source request did not complete")


def merge_archive(site, as_of):
    document = ET.fromstring(request_bytes(site["newsletter"]["rss"]))
    items = document.findall("./channel/item")
    require(items, "The publisher returned no RSS entries; archive was preserved")
    existing = {row["url"].rstrip("/"): row for row in site["issues"]}
    added = 0
    accepted = 0
    for item in items:
        url = (item.findtext("link") or "").strip()
        valid_issue_url(url)
        title = " ".join((item.findtext("title") or "").split())
        require(title, "RSS item missing title")
        published = parsedate_to_datetime(item.findtext("pubDate") or "").astimezone(ET_ZONE).date()
        if published > as_of:
            continue
        accepted += 1
        if url.rstrip("/") in existing:
            continue
        match = re.search(r"\bissue\s*#?\s*(\d+)", title, re.I)
        number = int(match.group(1)) if match else None
        short_id = hashlib.sha256(url.encode()).hexdigest()[:12]
        existing[url.rstrip("/")] = {
            "id": "dispatch-" + short_id, "issue": number, "published": published.isoformat(),
            "title": title, "summary": "", "url": url, "correctedUrl": None, "tags": []
        }
        added += 1
    require(accepted > 0, "No published RSS entry on or before the specified date")
    site["issues"] = sorted(existing.values(), key=lambda i: (i["published"], i["issue"] if i["issue"] is not None else -1),
                            reverse=True)
    return added


def api_date(value):
    return datetime.strptime(value, "%m/%d/%Y").date() if value else None


def federal_leads(as_of, per_term):
    records = {}
    counts = {}
    for term in KEYWORDS:
        result = json.loads(request_bytes(API, {"rows": per_term, "startRecordNum": 0,
                                                 "keyword": term, "oppStatuses": "posted"}))
        require(result.get("errorcode") == 0 and isinstance(result.get("data"), dict),
                "Grants.gov error for " + term)
        payload = result["data"]
        hits = payload["oppHits"]
        require(isinstance(hits, list) and isinstance(payload["hitCount"], int), "Unexpected search2 response")
        counts[term] = {"totalReturnedByCatalog": payload["hitCount"], "rowsRead": len(hits)}
        for item in hits:
            identifier = str(item["id"])
            require(identifier.isdigit(), "Grants.gov returned an invalid identifier")
            opens, closes = api_date(item.get("openDate")), api_date(item.get("closeDate"))
            if item.get("oppStatus") != "posted" or (opens and opens > as_of) or (closes and closes < as_of):
                continue
            if identifier not in records:
                records[identifier] = {
                    "id": identifier, "number": item.get("number"), "title": item["title"],
                    "agency": item.get("agency") or item.get("agencyName") or item.get("agencyCode"),
                    "opens": opens.isoformat() if opens else None,
                    "closes": closes.isoformat() if closes else None, "matchedTerms": [],
                    "url": "https://www.grants.gov/search-results-detail/" + identifier
                }
            records[identifier]["matchedTerms"].append(term)
    return counts, list(records.values())


def write_json(path, obj):
    raw = (json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode()
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.read_bytes() == raw:
        return
    tmp = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix="." + path.name, delete=False) as f:
            tmp = f.name
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    finally:
        if tmp and os.path.exists(tmp):
            os.unlink(tmp)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--validate", action="store_true", help="Validate the checked-in data offline")
    mode.add_argument("--archive-only", action="store_true", help="Update the public RSS edition index")
    mode.add_argument("--funding-only", action="store_true", help="Produce funding review leads only")
    p.add_argument("--review-out", type=Path, help="Optional JSON for Muse outside the repository")
    p.add_argument("--per-term", type=int, choices=range(1, 101), metavar="1..100", default=25)
    p.add_argument("--as-of", type=stamp, default=datetime.now(ET_ZONE).date())
    args = p.parse_args()
    if args.review_out:
        require(not args.review_out.resolve().is_relative_to(ROOT),
                "Write unreviewed funding leads outside this repository")
    original = SITE.read_bytes()
    site = json.loads(original)
    validate(site)
    if args.validate:
        print(f"Valid: {len(site['opportunities'])} opportunities and {len(site['issues'])} newsletter editions.")
        return
    pending = None
    added = 0
    if not args.funding_only:
        added = merge_archive(site, args.as_of)
        validate(site)
    if not args.archive_only:
        counts, hits = federal_leads(args.as_of, args.per_term)
        pending = {
            "asOf": args.as_of.isoformat(), "terms": counts, "discovery": hits,
            "sponsorReview": [{k:r[k] for k in ("id","title","source","evidence","verifiedOn","deadline","status")}
                              for r in site["opportunities"]]
        }
    if pending is not None:
        if args.review_out:
            write_json(args.review_out, pending)
            print(f"Prepared {len(pending['discovery'])} distinct federal leads for review.")
        else:
            print(json.dumps(pending, ensure_ascii=False, indent=2))
    if added:
        # A network fetch can outlive a curator's edit or another refresh.
        # Lock the data directory across compare-and-replace on Muse's Linux host.
        directory_fd = os.open(SITE.parent, os.O_RDONLY)
        try:
            fcntl.flock(directory_fd, fcntl.LOCK_EX)
            require(SITE.read_bytes() == original,
                    "Edition changed during refresh. Keep the newer file and rerun")
            write_json(SITE, site)
        finally:
            os.close(directory_fd)
    if not args.funding_only:
        print(f"RSS comparison complete: {added} new editions. Curated corrections retained.", file=sys.stderr)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, TypeError, ET.ParseError) as exc:
        print("Refresh failed. " + str(exc), file=sys.stderr)
        sys.exit(1)
