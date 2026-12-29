// Shared browser snapshot + pure findings: the responsive copies must each be
// internally correct, and only the currently rendered copy may be visible.
export function captureNavSnapshot() {
  const nav = document.querySelector('nav, [role="navigation"]');
  if (!nav) return { responsive: false, links: [], disclosure: null };
  const visible = (el) => {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return false;
    for (let p = el; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse' || Number(s.opacity) === 0) return false;
    }
    return true;
  };
  const exposed = (el) => !el.closest('[aria-hidden="true"], [inert]');
  const name = (el) => {
    if (!el) return '';
    const label = el.getAttribute('aria-label');
    if (label && label.trim()) return label.trim();
    const by = el.getAttribute('aria-labelledby');
    if (by) { const text = by.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ').trim(); if (text) return text; }
    return (el.textContent || '').trim();
  };
  const disclosures = [...nav.querySelectorAll('details.nav-disclosure')];
  const responsive = nav.classList.contains('navbar') && disclosures.length > 0;
  const d = disclosures[0], summaries = d ? [...d.children].filter(el => el.tagName === 'SUMMARY') : [];
  const summary = summaries[0], size = summary?.getBoundingClientRect();
  return {
    responsive,
    disclosure: responsive ? { count: disclosures.length, open: !!d.open, visible: visible(d), summaryCount: summaries.length,
      summaryVisible: visible(summary), summaryExposed: !!summary && exposed(summary), summaryName: name(summary),
      summaryWidth: size?.width || 0, summaryHeight: size?.height || 0, summaryDisabled: !!summary && (summary.hasAttribute('disabled') || summary.getAttribute('aria-disabled') === 'true') } : null,
    links: [...nav.querySelectorAll('a[href]')].map(a => {
      const wrap = a.closest('.wrap');
      const group = !responsive ? 'single' : a.closest('details.nav-disclosure') ? 'mobile' : wrap?.parentElement === nav ? 'desktop' : 'other';
      let target = ''; try { target = new URL(a.href).pathname; } catch { /* malformed href */ }
      return { href: a.getAttribute('href'), target, current: a.getAttribute('aria-current'), group, visible: visible(a), exposed: exposed(a) };
    }),
  };
}

export function navCurrentFindings(snapshot, route, width, phase = 'normal') {
  const findings = [];
  const add = (assertion, message) => findings.push({ assertion, message, width });
  const navIssue = message => add('A10-aria-current-nav', message);
  const rows = snapshot.links;
  const match = rows.some(row => row.target === route);
  const groups = snapshot.responsive ? ['desktop', 'mobile', 'other'] : ['single'];
  for (const group of groups) {
    const members = rows.filter(row => row.group === group);
    if (snapshot.responsive && group !== 'other' && !members.length) navIssue(group + ' responsive navigation copy has no links');
    const marked = members.filter(row => row.current);
    if (marked.length > 1) navIssue(group + ' navigation copy has ' + marked.length + ' marked links');
    if (members.some(row => row.target === route) && marked.length === 0)
      navIssue(group + ' navigation copy contains this route but marks no current link');
    if (snapshot.responsive && group !== 'other' && match && !members.some(row => row.target === route))
      navIssue(group + ' responsive copy is missing the current route');
    for (const row of marked) {
      if (row.current !== 'page') navIssue(group + ' navigation link has unexpected aria-current=' + JSON.stringify(row.current));
      if (!row.target || row.target !== route) add('A11-aria-current-matches-url', 'aria-current on ' + (row.target || row.href) + ' while page is ' + route);
    }
  }
  const visible = rows.filter(row => row.visible);
  const markedVisible = visible.filter(row => row.current);
  if (markedVisible.length > 1) navIssue('multiple rendered navigation links are marked current');
  if (markedVisible.some(row => !row.exposed)) navIssue('rendered current navigation link is hidden from accessibility');
  const d = snapshot.disclosure;
  if (snapshot.responsive && width <= 380) {
    if (!d || d.count !== 1 || !d.visible || d.summaryCount !== 1 || !d.summaryVisible || !d.summaryExposed ||
        d.summaryDisabled || d.summaryWidth < 44 || d.summaryHeight < 44)
      navIssue('mobile navigation disclosure or its 44px usable summary is missing/hidden/disabled');
    if (!d?.summaryName) add('A15-control-name', 'mobile navigation summary has no accessible name');
    if (phase === 'closed') {
      if (d?.open) navIssue('mobile navigation disclosure did not close');
      if (visible.length) navIssue('closed mobile menu exposes navigation links');
      return findings;
    }
    if (!d?.open) navIssue('mobile navigation disclosure did not open');
    if (visible.some(row => row.group !== 'mobile')) navIssue('opened mobile menu exposes another navigation copy');
  } else if (snapshot.responsive) {
    if (d?.visible || visible.some(row => row.group === 'mobile')) navIssue('desktop viewport exposes the mobile disclosure or its links');
    if (visible.some(row => row.group !== 'desktop')) navIssue('desktop viewport exposes another navigation copy');
  }
  if (match && !visible.some(row => row.target === route)) navIssue('the navigation contains this route, but no rendered current-route link');
  if (match && markedVisible.filter(row => row.target === route && row.current === 'page').length !== 1)
    navIssue('expected exactly one rendered link marked current for this route');
  return findings;
}
