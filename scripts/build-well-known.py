"""The agent-discovery documents, written into the bundle root under /.well-known/.

Cloudflare Pages serves a dot-directory when the files are in the upload - the Digital
Asset Links file this build has shipped since 17 December is proof, it answers at
/.well-known/assetlinks.json - so these are plain files in the bundle rather than a
Function. Nothing here runs per request: the documents are built once and cached.

What is published, and why only this:

  api-catalog      RFC 9727 linkset pointing at the OpenAPI description of the API.
  openapi.json     The two routes that answer without an account, described as they
                   actually behave. A route that needs an account is not listed.
  agent-skills/    The skills index (v0.2.0) and one SKILL.md per public route.

Every entry is a thing the site answers today. The digest in the index is computed
from the exact bytes written to the bundle, so it cannot describe a different file.
"""
import hashlib
import json

ORIGIN = 'https://atlasworkbench.pages.dev'

# RFC 9727: a linkset whose anchor is the API's base and whose service-desc points at
# the machine-readable description of that API.
API_CATALOG = {
    'linkset': [
        {
            'anchor': ORIGIN + '/api/',
            'service-desc': [
                {
                    'href': ORIGIN + '/.well-known/openapi.json',
                    'type': 'application/vnd.oai.openapi+json;version=3.1',
                }
            ],
        }
    ]
}

# OpenAPI 3.1 for the two routes that answer without an account or a key. The response
# shapes are the ones the routes return: a resolved estimate carries the tariff line,
# the charges read from it and the value they were applied to; an ambiguous
# description comes back as needs_choice with candidates instead of a guess.
OPENAPI = {
    'openapi': '3.1.0',
    'info': {
        'title': 'Atlas Workbench public API',
        'version': '1.0.0',
        'summary': 'Egyptian import-duty estimates and the reference FX rate they convert with.',
        'description': (
            'Two routes on atlasworkbench.pages.dev answer without an account and without a '
            'key: a customs estimate (POST) and the reference exchange rate it uses (GET). '
            'Neither stores the request. Routes that need an account are not described here.'
        ),
        'contact': {'name': 'Atlas Workbench', 'url': ORIGIN + '/'},
    },
    'servers': [{'url': ORIGIN}],
    'paths': {
        '/api/customs/estimate': {
            'post': {
                'operationId': 'estimateImportDuty',
                'summary': 'Estimate the Egyptian duty and VAT on a product',
                'description': (
                    'Takes a tariff code, a product description or a link and returns the '
                    'Egyptian tariff line it resolves to with the charges that line carries. '
                    'When a description fits more than one line the answer carries '
                    'needs_choice with the candidates instead of picking one. Answers are '
                    'provisional estimates, not a customs decision, and each charge cites the '
                    'statute it was read from. Nothing is stored and no account is needed.'
                ),
                'requestBody': {
                    'required': True,
                    'content': {
                        'application/json': {
                            'schema': {
                                'type': 'object',
                                'required': ['input'],
                                'properties': {
                                    'input': {
                                        'type': 'string',
                                        'description': (
                                            'A tariff code (8517130000), a product description, '
                                            'or a link to a product page.'
                                        ),
                                    },
                                    'kind': {
                                        'type': 'string',
                                        'enum': ['code', 'text', 'link', 'image'],
                                        'description': 'Optional hint; inferred from input when omitted.',
                                    },
                                    'image': {
                                        'type': 'string',
                                        'description': 'With kind=image, a data URL of the photograph to read.',
                                    },
                                    'value': {
                                        'type': 'object',
                                        'description': 'The invoice values the charges are applied to.',
                                        'properties': {
                                            'invoice': {'type': 'number'},
                                            'freight': {'type': 'number'},
                                            'insurance': {'type': 'number'},
                                            'currency': {
                                                'type': 'string',
                                                'description': 'ISO code, for example USD or EGP.',
                                            },
                                        },
                                    },
                                },
                            },
                            'examples': {
                                'code': {
                                    'summary': 'A code with a value',
                                    'value': {
                                        'input': '8517130000',
                                        'value': {
                                            'invoice': 1000,
                                            'freight': 100,
                                            'insurance': 0,
                                            'currency': 'USD',
                                        },
                                    },
                                },
                                'description': {
                                    'summary': 'A description that needs a choice',
                                    'value': {'input': 'iPhone 15'},
                                },
                            },
                        }
                    },
                },
                'responses': {
                    '200': {
                        'description': (
                            'An estimate, or a request for a choice between candidate lines '
                            '(needs_choice: true).'
                        ),
                        'content': {
                            'application/json': {
                                'schema': {
                                    'type': 'object',
                                    'properties': {
                                        'ok': {'type': 'boolean'},
                                        'jurisdiction': {'type': 'string', 'description': 'EG for the Egyptian schedule.'},
                                        'label': {'type': 'string'},
                                        'provisional': {'type': 'boolean'},
                                        'as_of': {'type': 'string', 'description': 'The date the tariff was read.'},
                                        'needs_choice': {'type': 'boolean'},
                                        'message': {'type': 'string'},
                                        'candidates': {'type': 'array', 'items': {'type': 'object'}},
                                        'line': {
                                            'type': 'object',
                                            'properties': {
                                                'code': {'type': 'string'},
                                                'hs6': {'type': 'string'},
                                                'description_ar': {'type': 'string'},
                                                'citation': {'type': 'string'},
                                            },
                                        },
                                        'conditions': {'type': 'object'},
                                        'value': {'type': 'object'},
                                        'read': {'type': 'object'},
                                        'classification': {'type': 'object'},
                                    },
                                }
                            }
                        },
                    },
                    '405': {'description': 'A GET: the body says the route is a POST with a JSON body.'},
                    '502': {'description': 'The tariff store, or the model behind a link or image, could not be read.'},
                },
            }
        },
        '/api/customs/fx': {
            'get': {
                'operationId': 'getReferenceRate',
                'summary': 'The reference exchange rate the estimate converts with',
                'description': (
                    'Returns the rate for one currency pair with the date the publisher gives '
                    'it, the publisher and its licence. Called without a base it lists the '
                    'currencies it can convert. The rate is cached at the edge for an hour.'
                ),
                'parameters': [
                    {
                        'name': 'base',
                        'in': 'query',
                        'required': False,
                        'schema': {'type': 'string'},
                        'description': 'ISO code of the currency being converted from, for example USD.',
                    },
                    {
                        'name': 'quote',
                        'in': 'query',
                        'required': False,
                        'schema': {'type': 'string', 'default': 'EGP'},
                        'description': 'ISO code of the currency being converted to. Defaults to EGP.',
                    },
                ],
                'responses': {
                    '200': {
                        'description': 'A rate, or the list of currencies when no base was given.',
                        'content': {
                            'application/json': {
                                'schema': {
                                    'type': 'object',
                                    'properties': {
                                        'ok': {'type': 'boolean'},
                                        'base': {'type': 'string'},
                                        'quote': {'type': 'string'},
                                        'rate': {'type': 'number'},
                                        'as_of': {'type': 'string'},
                                        'fetched_at': {'type': 'string'},
                                        'source': {
                                            'type': 'object',
                                            'properties': {
                                                'id': {'type': 'string'},
                                                'name': {'type': 'string'},
                                                'url': {'type': 'string'},
                                                'licence': {'type': 'string'},
                                            },
                                        },
                                        'cached': {'type': 'boolean'},
                                        'cache_seconds': {'type': 'integer'},
                                        'currencies': {'type': 'array', 'items': {'type': 'string'}},
                                    },
                                }
                            }
                        },
                    },
                    '502': {'description': 'The publisher could not be read; the body names the source that failed.'},
                },
            }
        },
    },
}

# ARD (Agentic Resource Discovery) / AI Catalog: what this origin offers an agent,
# one entry per real thing. The entries point at the API catalog, the skills index, the
# customs estimate route and the MCP server card - every one of them answers today. The
# card entry was added only once functions/mcp/index.js existed: a card pointing at
# nothing is worse than no card. specVersion 0.9 is the AI Catalog document format
# version the current release candidate uses.
AI_CATALOG = {
    'specVersion': '0.9',
    'host': {
        'displayName': 'Atlas Workbench',
        'identifier': 'did:web:atlasworkbench.pages.dev',
    },
    'entries': [
        {
            'identifier': 'urn:air:atlasworkbench.pages.dev:api-catalog',
            'displayName': 'Atlas Workbench API catalog',
            'type': 'application/linkset+json',
            'url': ORIGIN + '/.well-known/api-catalog',
            'representativeQueries': [
                'what does a smartphone pay in Egyptian import duty',
                'estimate Egyptian customs on an imported phone',
                'what is the USD to EGP reference rate',
            ],
        },
        {
            'identifier': 'urn:air:atlasworkbench.pages.dev:agent-skills',
            'displayName': 'Atlas Workbench agent skills',
            'type': 'application/json',
            'url': ORIGIN + '/.well-known/agent-skills/index.json',
            'representativeQueries': [
                'how does an agent estimate an Egyptian import duty here',
                'which skills does atlasworkbench publish for agents',
            ],
        },
        {
            'identifier': 'urn:air:atlasworkbench.pages.dev:customs:mcp',
            'displayName': 'Atlas Workbench customs MCP server',
            'type': 'application/mcp-server-card+json',
            'url': ORIGIN + '/mcp/server-card',
            'representativeQueries': [
                'estimate the Egyptian import duty on a smartphone',
                'what is the USD to EGP reference rate today',
            ],
        },
        {
            'identifier': 'urn:air:atlasworkbench.pages.dev:customs/estimate',
            'displayName': 'Egyptian import duty estimate',
            'type': 'application/json',
            'url': ORIGIN + '/api/customs/estimate',
            'representativeQueries': [
                'estimate the duty and VAT on 8517130000 entering Egypt',
                'what tariff line does a product description fall under in Egypt',
            ],
        },
    ],
}

# One skill per public route. A skill is a description of work an agent can actually do
# here, with the request and the shape of the answer, so a skill is never written for a
# route that would refuse.
SKILLS = [
    {
        'name': 'customs-estimate',
        'description': (
            'Estimate the Egyptian duty and VAT on a product from a tariff code, a description '
            'or a link, using the Atlas Workbench customs route. No key, nothing stored.'
        ),
        'body': """# Estimate an Egyptian import duty

Use this when you need what an item pays to enter Egypt: the tariff line it falls
under and the duty and VAT that line carries.

    POST https://atlasworkbench.pages.dev/api/customs/estimate
    Content-Type: application/json

    { "input": "8517130000",
      "value": { "invoice": 1000, "freight": 100, "insurance": 0, "currency": "USD" } }

`input` is a tariff code, a product description, or a link to a product page.
`value` is optional; without it you get the line and the rates, not an amount.
No key, no account, and nothing is stored.

## Reading the answer

A 200 carries `ok: true` and one of two shapes.

A resolved line:

- `line.code`, `line.hs6`, `line.description_ar`, and `line.citation` (the statute or
  lookup the line was read from)
- `conditions`: the charges the line carries, each with its own citation, plus any
  that need an input you have not given
- `as_of`: the date the tariff was read. Quote it; a rate without a date is a number
  nobody can check.

A description that fits more than one line comes back with `needs_choice: true` and a
`candidates` array instead of an answer. Pick the candidate that is the product and
post its `code` as `input`, or describe what the item is made of and what it is used
for.

## What not to claim

Every answer is a provisional estimate, not a customs decision: the body says so in
`label` and `provisional`. Say the same when you pass it on, and keep the citation
with the number.

## Converting the value

The estimate takes the value in the currency you name. For the reference rate the site
itself uses, see the `customs-fx` skill.
""",
    },
    {
        'name': 'customs-fx',
        'description': (
            'Read the reference exchange rate the Atlas Workbench customs estimate converts '
            'with, including its publisher, its date and its licence.'
        ),
        'body': """# Read the reference exchange rate

    GET https://atlasworkbench.pages.dev/api/customs/fx?base=USD&quote=EGP

`quote` defaults to EGP. With no `base` the route lists the currencies it can convert
instead of a rate.

## Reading the answer

- `rate`, `base`, `quote`
- `as_of`: the date the publisher gives the rate
- `source.name`, `source.url`, `source.licence`: where the rate came from and what it
  may be used for
- `cached`: true when the answer came from the one-hour edge cache, and
  `cache_seconds` for how long it is kept

The rate is a reference rate read from the publisher, not a bank's dealing rate and not
a quote for a transfer. Keep `as_of` and `source` with the number when you pass it on.
""",
    },
]

SCHEMA = 'https://schemas.agentskills.io/discovery/0.2.0/schema.json'


def make_well_known():
    """Return {path in the bundle: text} for everything under /.well-known/."""
    files = {
        '.well-known/api-catalog': json.dumps(API_CATALOG, indent=2, ensure_ascii=False) + '\n',
        '.well-known/openapi.json': json.dumps(OPENAPI, indent=2, ensure_ascii=False) + '\n',
        '.well-known/ai-catalog.json': json.dumps(AI_CATALOG, indent=2, ensure_ascii=False) + '\n',
    }
    index = {'$schema': SCHEMA, 'skills': []}
    for skill in SKILLS:
        body = skill['body']
        files['.well-known/agent-skills/%s/SKILL.md' % skill['name']] = body
        index['skills'].append({
            'name': skill['name'],
            'type': 'skill-md',
            'description': skill['description'],
            'url': '%s/.well-known/agent-skills/%s/SKILL.md' % (ORIGIN, skill['name']),
            'digest': 'sha256:' + hashlib.sha256(body.encode('utf-8')).hexdigest(),
        })
    files['.well-known/agent-skills/index.json'] = json.dumps(index, indent=2, ensure_ascii=False) + '\n'
    return files
