// What a line says it leaves out, and what it attaches a condition to.
//
// The store records these per row (condition_ar, completeness,
// completeness_detail) and the loader keeps them; this reads them into one
// block the answer can show. Nothing here is parsed into a rule: the authority's
// Arabic sentence is carried verbatim, with its code and citation, because the
// rule behind a code is not in the store.

export function conditionsOf(line) {
  const items = Array.isArray(line && line.conditions) ? line.conditions : [];
  const shape = (i) => ({
    code: i.code, kind: i.kind, state: i.state,
    label_ar: i.label_ar, condition_ar: i.condition_ar, reason: i.reason,
    citation: i.citation, requires_input: i.requires_input || [],
  });
  const exemptions = (Array.isArray(line && line.condition_texts) ? line.condition_texts : []).map((c) => ({
    component: c.component, component_label_ar: c.component_label_ar, text: c.text,
  }));
  return {
    line_state: (line && line.completeness) || 'complete',
    included: items.filter((i) => i.state === 'applied').map(shape),
    excluded: items.filter((i) => i.state === 'excluded').map(shape),
    conditional: items.filter((i) => i.state === 'conditional').map(shape),
    exemptions,
    requires_input: (line && line.requires_input) || [],
  };
}

export default conditionsOf;
