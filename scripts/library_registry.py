"""One validator for every cad.library-registry.v1 catalog we publish.

The dental registry and the prosthetics catalog share this schema so a page can read both
without a special case. The part that matters is `kind`: it is a closed vocabulary, and a
consumer has to reject a value it does not know rather than accept it. An open vocabulary is
not a schema, and this is the kind of thing that rots quietly if nothing checks it.
"""

SCHEMA = 'cad.library-registry.v1'

# The closed vocabulary. anatomy-reference is measured anatomy from a published source;
# parametric-model is geometry generated from published measurements by a script here;
# research-software is code, not geometry.
KINDS = ('anatomy-reference', 'parametric-model', 'research-software')


class RegistryError(ValueError):
    """A catalog that does not hold to the schema."""


def validate(catalog, where='catalog'):
    """Raise RegistryError for anything the schema does not allow; return the catalog."""
    if not isinstance(catalog, dict):
        raise RegistryError('%s: not an object' % where)
    if catalog.get('schema') != SCHEMA:
        raise RegistryError('%s: schema is %r, expected %r'
                            % (where, catalog.get('schema'), SCHEMA))

    declared = catalog.get('kinds') or {}
    if not isinstance(declared, dict):
        raise RegistryError('%s: kinds must be an object' % where)
    for kind in KINDS:
        if kind not in declared:
            raise RegistryError('%s: kinds does not define %r' % (where, kind))
    for kind in declared:
        if kind.startswith('_'):
            continue
        if kind not in KINDS:
            raise RegistryError('%s: kinds defines %r, which is not in the closed vocabulary %s'
                                % (where, kind, list(KINDS)))
    if '_rule' not in declared:
        raise RegistryError('%s: kinds carries no _rule, so nothing says unknown values must be '
                            'rejected' % where)

    assets = catalog.get('assets')
    if not isinstance(assets, list) or not assets:
        raise RegistryError('%s: assets must be a non-empty list' % where)

    seen = set()
    for position, asset in enumerate(assets):
        label = '%s: asset %d' % (where, position)
        if not isinstance(asset, dict):
            raise RegistryError('%s: not an object' % label)
        for field in ('id', 'title', 'kind'):
            if not asset.get(field):
                raise RegistryError('%s: no %s' % (label, field))
        kind = asset['kind']
        if kind not in KINDS:
            raise RegistryError('%s (%s): unknown kind %r; the vocabulary is %s'
                                % (label, asset.get('id'), kind, list(KINDS)))
        if asset['id'] in seen:
            raise RegistryError('%s: duplicate id %r' % (label, asset['id']))
        seen.add(asset['id'])
        if kind != 'research-software':
            for field in ('license', 'licenseUrl'):
                if not asset.get(field):
                    raise RegistryError('%s (%s): a %s asset needs %s'
                                        % (label, asset['id'], kind, field))
        if kind == 'parametric-model':
            # A model built to published measurements is only honest if the population and
            # the measurement source travel with it.
            coverage = asset.get('coverage') or {}
            population = (asset.get('population') or asset.get('populationNote')
                          or (coverage.get('population') if isinstance(coverage, dict) else None))
            if not population:
                raise RegistryError('%s (%s): a parametric-model names its population'
                                    % (label, asset['id']))
    return catalog
