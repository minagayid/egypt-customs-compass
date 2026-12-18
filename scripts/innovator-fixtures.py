#!/usr/bin/env python3
"""Fixture answers for the Innovator client test. Review/test only.

Serves a built Innovator tree from the directory given, and answers the four
API calls with hand-written fixtures. Nothing is generated and no register or
model is called.
"""

import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(sys.argv[2] if len(sys.argv) > 2 else '.').resolve()
LAST_REQUEST = {}

PAPERS = {
    "query": "solar mango dryer",
    "rows": [
        {"id": "doi:10.1000/mango1", "doi": "10.1000/mango1",
         "title": "Design and performance of a baffled solar mango slice dryer",
         "author": "A. Author", "authorCount": 3,
         "authorList": ["A. Author", "B. Author", "C. Author"],
         "journal": "Solar Energy", "year": 2023, "type": "journal-article", "cited": 41,
         "source": "Crossref", "url": "https://doi.org/10.1000/mango1",
         "abstract": "A baffled cabinet dryer for mango slices."},
        {"id": "arxiv:2401.00001", "doi": "", "title": "A note on moisture transport in solar dryers",
         "author": "F. Author", "authorCount": 1, "authorList": ["F. Author"],
         "journal": "arXiv", "year": 2024, "type": "preprint", "cited": 0,
         "source": "arXiv", "url": "https://arxiv.org/abs/2401.00001",
         "abstract": "Preprint on moisture transport."},
    ],
    "sources": [
        {"id": "crossref", "name": "Crossref", "status": "ok", "count": 597607, "returned": 1},
        {"id": "openalex", "name": "OpenAlex", "status": "failed", "reason": "rate_limited", "count": 0, "returned": 0},
        {"id": "arxiv", "name": "arXiv", "status": "ok", "count": 1, "returned": 1},
    ],
    "duplicates": 0, "futureDropped": 0, "hasMore": False,
    "patents": {"id": "patents", "name": "Patents", "kind": "patent", "status": "not_searched",
                "reason": "no_key", "note": "Patents are not searched on this path."},
}

# One patent per availability state, so the page has to give five different answers.
PATENT_STATES = {
    "query": "solar mango dryer",
    "patents": [
        {"id": "patent:EP0729353B2", "number": "EP0729353B2", "kind": "B2", "date": "2012-09-12",
         "title": "Condensation foil for a drying cabinet", "source": "EPO OPS", "type": "grant",
         "url": "https://data.epo.org/publication-server/rest/v1.2/patents/EP0729353NWB2/document.pdf",
         "readable": True, "availability": {"state": "present", "exists": True, "readable": True, "status": "", "snapshot": "", "retrieved": "2026-12-18"}},
        {"id": "patent:EP1000000A1", "number": "EP1000000A1", "kind": "A1", "date": "2000-05-17",
         "title": "Application publication, withdrawn", "source": "EPO OPS", "type": "application",
         "url": "https://data.epo.org/publication-server/rest/v1.2/patents/EP1000000NWA1/document.pdf",
         "readable": False, "availability": {"state": "withdrawn", "retrieved": "2026-12-18", "exists": True, "readable": False, "status": "W", "snapshot": "2026-06-30"}},
        {"id": "patent:EP9999999A1", "number": "EP9999999A1", "kind": "A1", "date": "",
         "title": "Number never used", "source": "EPO OPS", "type": "application", "url": "",
         "readable": False, "availability": {"state": "number_unused", "retrieved": "2026-12-18", "exists": False, "readable": False, "status": "N", "snapshot": "2026-06-30"}},
        {"id": "patent:EP1000000B1", "number": "EP1000000B1", "kind": "B1", "date": "2003-02-12",
         "title": "Granted publication whose document the office cannot serve", "source": "EPO OPS", "type": "grant", "url": "",
         "readable": False, "availability": {"state": "document_missing", "retrieved": "2026-12-18", "exists": True, "readable": False, "status": "M", "snapshot": "2026-06-30"}},
        {"id": "patent:EP1234567B1", "number": "EP1234567B1", "kind": "B1", "date": "2019-04-03",
         "title": "Record absent from the dated snapshot", "source": "EPO OPS", "type": "grant", "url": "",
         "readable": False, "availability": {"state": "snapshot_miss", "retrieved": "2026-12-18", "exists": None, "readable": False, "status": "", "snapshot": "2026-06-30"}},
        {"id": "patent:EP7654321B1", "number": "EP7654321B1", "kind": "B1", "date": "2018-01-09",
         "title": "Register did not answer for this one", "source": "EPO OPS", "type": "grant", "url": "",
         "readable": False, "availability": {"state": "timeout", "retrieved": "2026-12-18", "exists": None, "readable": False, "status": "", "snapshot": ""}},
    ],
    "sources": [
        {"id": "epo-ops", "name": "EPO Open Patent Services", "kind": "patent", "status": "ok", "count": 6},
        {"id": "crossref", "name": "Crossref", "kind": "paper", "status": "ok", "count": 2},
    ],
}

CONCEPTS = {
    "status": "ok",
    "concepts": [{
        "title": "Baffled mango tray with a clay heat sink",
        "abstract": "A dryer tray whose baffles slow the air over the fruit.",
        "description": ["Build the tray", "Fit the baffles", "Lay the clay slab",
                        "Glaze the cover", "Set the vent", "Test the airflow"],
        "use": "drying mango slices in a small workshop",
        "parts": ["tray", "baffles", "clay slab", "glazed cover", "vent"],
        "basedOn": ["doi:10.1000/mango1"],
        "takenFrom": [{"id": "doi:10.1000/mango1", "element": "baffled cabinet"}],
    }],
    "sources": [{"doi": "10.1000/mango1", "kind": "abstract", "chars": 900}],
    "dropped": [], "unused": [], "used": 1, "ticked": 1,
}

INVENTION = {
    "title": "Baffled mango dryer with a clay heat sink",
    "summary": "A cabinet dryer for mango slices.",
    "parts": [{"name": "tray", "material": "steel", "size": "to be measured", "role": "holds slices"},
              {"name": "baffles", "material": "aluminium", "size": "to be chosen", "role": "slow the air"},
              {"name": "clay slab", "material": "fired clay", "size": "to be measured", "role": "holds heat"}],
    "assembly": ["Build the frame", "Fit the tray", "Fit the baffles", "Lay the slab", "Seal the door", "Set the vent"],
    "use": "a small workshop drying mango in season",
    "toMeasure": ["drying time"], "limits": [], "changed": [], "warnings": [],
}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, *a):
        pass

    def _json(self, body, status=200):
        raw = json.dumps(body).encode()
        self.send_response(status)
        self.send_header('content-type', 'application/json')
        self.send_header('cache-control', 'no-store')
        self.send_header('content-length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path.split('?')[0] == '/__last':
            return self._json(LAST_REQUEST)
        return super().do_GET()

    def do_POST(self):
        length = int(self.headers.get('content-length') or 0)
        raw = self.rfile.read(length) if length else b'{}'
        try:
            body = json.loads(raw.decode('utf-8') or '{}')
        except Exception:
            body = {}
        path = self.path.split('?')[0]
        if path == '/api/innovator/papers':
            # Remember what the page asked for, so a test can prove the request carried it.
            LAST_REQUEST.clear()
            LAST_REQUEST.update(body if isinstance(body, dict) else {})
            return self._json(dict(PAPERS, received=body))
        if path == '/api/innovator/sources':
            return self._json(PATENT_STATES)
        if path == '/api/innovator/concepts':
            return self._json(CONCEPTS)
        if path == '/api/innovator/talk':
            # Three behaviours, so the page can be shown to say three different things.
            mode = os.environ.get('FIXTURE_TALK_MODE', 'ok')
            if mode == 'no_model':
                return self._json({"error": "ai_not_configured",
                                   "message": "The model is not bound to this deployment."}, 503)
            if mode == 'down':
                return self._json({"error": "upstream_failed",
                                   "message": "The provider did not answer."}, 502)
            items = body.get('items') if isinstance(body.get('items'), list) else []
            if not items:
                return self._json({"reply": "General answer: nothing is ticked.", "cited": [], "missing": [], "ready": False})
            first = items[0]
            return self._json({"reply": "From the record you ticked: a baffled tray with a clay heat sink.",
                               "cited": ['doi:' + first.get('doi', '')], "missing": ["drying time"], "ready": False})
        if path == '/api/innovator/image':
            return self._json({"kind": "none", "reason": "allowance_used"}, 402)
        return self._json({"error": "not_found"}, 404)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8811
    print('fixtures on http://127.0.0.1:%d from %s' % (port, ROOT))
    ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
