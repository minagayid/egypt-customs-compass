"""Generate the Atlas Workbench pages: English and Arabic from one content source.

One file, four agents, and a collision every time two of them touch it. The rule for changing
this file, agreed on 24 December 2026 after a correct fix sat an hour behind two rebases:

  A change to this generator is declared before it is made, and taken one at a time. The
  declaration is a line in the commit message that starts with "generator:" and names the
  pages or functions it touches, and only one such change is in flight - open branch, open
  pull request, or pushed but not yet built - at any moment. A feature that needs a page
  change lands its page change first, alone, and the feature second.

  This is the mitigation, not the fix. The fix is splitting the generator by route so two
  agents cannot collide on one file; that refactor is tracked separately and needs an owner
  before it starts. Until then the queue is what keeps a correct patch from waiting an hour.

Nothing else in this repository has that rule, because nothing else is edited by four agents
at once.
"""
# -*- coding: utf-8 -*-
import json, html, hashlib, re
from pathlib import Path
from atlas_form_gallery import gallery as atlas_form_gallery, library_panel as anatomy_library_panel

SITE = 'https://atlasworkbench.pages.dev'

# ---------------------------------------------------------------- icons
def svg(paths, sw='1.7'):
    return ('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" '
            'stroke="currentColor" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round">%s</svg>' % (sw, paths))

I = {
 'mark': svg('<path d="M3 19 12 4l9 15M7.5 14.5h9M3 19h18"/>', '1.6'),
 'innovator': svg('<path d="M12 3v3.2m0 11.6V21M3 12h3.2m11.6 0H21M6.2 6.2l2.3 2.3m7 7 2.3 2.3m0-11.6-2.3 2.3m-7 7-2.3 2.3"/><circle cx="12" cy="12" r="3.4"/>'),
 'genopedia': svg('<path d="M6 3c0 8.5 12 6.5 12 15M18 3c0 8.5-12 6.5-12 15M8.4 7.2h7.2M8.4 14.8h7.2"/>'),
 'homzdoctor': svg('<path d="M4.5 4.5h15v15h-15z"/><path d="M12 8v8m-4-4h8"/>'),
 'procad': svg('<path d="m12 2.8 8.6 4.8v9.6L12 22 3.4 17.2V7.6zM12 22V12m8.6-4.4L12 12 3.4 7.6"/>'),
 'customs': svg('<path d="M3.5 5.5h17v13h-17zM3.5 9.5h17M7 15h3m3.4 0h3"/>'),
 'arrow': svg('<path d="M5 12h13m-5-5 5 5-5 5"/>', '1.8'),
 'ext': svg('<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v5.5H4.5V6H10"/>', '1.7'),
 'sun': svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2m0 14.6v2.2M2.5 12h2.2m14.6 0h2.2M5.2 5.2l1.6 1.6m10.4 10.4 1.6 1.6m0-13.6-1.6 1.6M6.8 17.2l-1.6 1.6"/>'),
 'moon': svg('<path d="M20 14.4A8.4 8.4 0 0 1 9.6 4 8.6 8.6 0 1 0 20 14.4Z"/>'),
 'check': svg('<path d="m5 12.5 4.5 4.5L19 7"/>', '2'),
 'chev': svg('<path d="m6 9.5 6 6 6-6"/>', '2'),
}

# ---------------------------------------------------------------- projects
def demo_innovator(t):
    return f'''
<nav class="iv-tabs" role="tablist" aria-label="{t['tabs_label']}">
  <button class="iv-tabbtn" type="button" role="tab" id="iv-tab-sources" aria-controls="iv-pane-sources" aria-selected="true">{t['tab_sources']}</button>
  <button class="iv-tabbtn" type="button" role="tab" id="iv-tab-chat" tabindex="-1" aria-controls="iv-pane-chat" aria-selected="false">{t['tab_chat']}</button>
  <button class="iv-tabbtn" type="button" role="tab" id="iv-tab-studio" tabindex="-1" aria-controls="iv-pane-studio" aria-selected="false">{t['tab_studio']}</button>
</nav>
<div class="iv-pane" id="iv-pane-chat" role="tabpanel" aria-labelledby="iv-tab-chat" hidden>
<p class="status" id="tk-mode" role="status" aria-live="polite"></p>
<section class="talk" id="tk-panel">
  <h2>{t['tk_h']}</h2>
  <p class="lede">{t['tk_lede']}</p>
  <div class="tk-thread" id="tk-thread" role="log" aria-live="polite"></div>
  <p class="pd-note" id="tk-disclose">{t['iv_disclose']}</p>
  <label class="check" for="tk-consent"><input type="checkbox" id="tk-consent" data-disclosure-version="disclosure-v2" aria-label="{t['iv_consent']}"> <span>{t['iv_consent']}</span></label>
  <p class="pd-note" id="tk-consent-note" role="status" hidden>{t['iv_consent_earlier']}</p>
  <div class="searchrow">
    <input id="tk-input" type="text" autocomplete="off" placeholder="{t['tk_ph']}" aria-label="{t['tk_ph']}">
    <button class="btn" id="tk-send" type="button">{t['tk_send']}</button>
  </div>
  <div class="tk-acts">
    <button class="btn ghost small" id="tk-mic" type="button" hidden>{t['tk_mic']}</button>
    <button class="btn" id="tk-compose" type="button" hidden>{t['tk_compose']}</button>
    <button class="btn ghost small" id="tk-clear" type="button" hidden>{t['tk_clear']}</button>
  </div>
  <p class="cc-status" id="tk-status" role="status" aria-live="polite"></p>
  <button class="btn ghost small" id="tk-retry" type="button" hidden>{t['retry']}</button>
  <div id="tk-out"></div>
</section>
</div>
<div class="tool">
<div class="iv-pane" id="iv-pane-sources" role="tabpanel" aria-labelledby="iv-tab-sources">
  <div class="searchrow">
    <input id="iv-q" type="search" autocomplete="off" spellcheck="false" placeholder="{t['q_ph']}" aria-label="{t['q_label']}">
    <button class="btn" id="iv-run" type="button">{t['search']}</button>
  </div>
  <p class="pd-note" id="iv-sources-note">{t['iv_sources_note']}</p>
  <p class="iv-file">
    <input id="iv-file" type="file" accept="application/pdf,.pdf" hidden>
    <label class="btn ghost small" for="iv-file">{t['file_label']}</label>
    <span class="hint">{t['file_note']}</span>
  </p>
  <p class="iv-interpret" id="iv-interpret" role="status" aria-live="polite"></p>
  <div class="chips" id="iv-examples" aria-label="{t['examples']}">
    <button type="button" data-q="hydrogen storage tank">{t['ex1']}</button>
    <button type="button" data-q="wind turbine blade">{t['ex2']}</button>
    <button type="button" data-q="solar panel soiling">{t['ex3']}</button>
  </div>
  <details class="adv">
    <summary>{t['opts']} <span class="adv-note">{t['opts_note']}</span></summary>
    <div class="adv-body">
      <div class="row two">
        <div class="field"><label for="iv-from">{t['from_label']} <span class="hint">{t['optional']}</span></label>
          <input id="iv-from" type="date"></div>
        <div class="field"><label for="iv-cut">{t['cut_label']} <span class="hint">{t['optional']}</span></label>
          <input id="iv-cut" type="date"></div>
      </div>
      <div class="row two" style="margin-top:12px">
        <div class="field"><label for="iv-mode">{t['mode_label']}</label>
          <select id="iv-mode"><option value="bibliographic">{t['mode_bib']}</option><option value="title">{t['mode_title']}</option></select></div>
        <div class="field"><label for="iv-type">{t['type_label']}</label>
          <select id="iv-type"><option value="">{t['type_any']}</option><option value="journal-article">{t['type_journal']}</option>
            <option value="proceedings-article">{t['type_proc']}</option><option value="book-chapter">{t['type_chapter']}</option>
            <option value="posted-content">{t['type_preprint']}</option></select></div>
      </div>
      <div class="row two" style="margin-top:12px">
        <div class="field"><label for="iv-sort">{t['sort_label']}</label>
          <select id="iv-sort"><option value="rel" selected>{t['sort_rel']}</option><option value="new">{t['sort_new']}</option>
            <option value="old">{t['sort_old']}</option>
            <option value="cited">{t['sort_cited']}</option></select></div>
        <div class="field"><label for="iv-rows">{t['rows_label']}</label>
          <select id="iv-rows"><option value="50">{t['rows_50']}</option><option value="100">{t['rows_100']}</option>
            <option value="20">{t['rows_20']}</option></select></div>
      </div>
      <div class="actions" style="margin-top:12px">
        <button class="btn ghost small" id="iv-clear" type="button">{t['clear']}</button>
      </div>
      <label class="check" style="margin-top:12px"><input type="checkbox" id="iv-readable"> {t['only_readable']}</label>
    </div>
  </details>
  <p class="status" id="iv-status" role="status" aria-live="polite">{t['idle']}</p>
  <button class="btn small" id="iv-retry" type="button" hidden>{t['retry']}</button>
  <ol class="results" id="iv-results"></ol>
  <div class="out dossier" id="iv-dossier" hidden>
    <h4>{t['dossier']}</h4>
    <ol class="dlist" id="iv-dossier-list"></ol>
    <div class="actions">
      <button class="btn small" id="iv-copy" type="button">{t['copy_btn']}</button>
      <button class="btn ghost small" id="iv-download" type="button">{t['download_btn']}</button>
      <button class="btn ghost small" id="iv-csv" type="button">{t['csv']}</button>
      <button class="btn ghost small" id="iv-ris" type="button">{t['ris']}</button>
      <button class="btn ghost small" id="iv-empty" type="button">{t['empty']}</button>
    </div>
    <p class="status" id="iv-dossier-status" role="status" aria-live="polite"></p>
  </div>
  <ul class="srclist" id="iv-sources" aria-live="polite"></ul>
  <div class="actions" style="margin-top:10px">
    <button class="btn ghost small" id="iv-more" type="button" hidden>{t['more']}</button>
  </div>
  <p class="selbar" id="iv-selection" hidden><span id="iv-selcount"></span></p>
</div>
<div class="iv-pane" id="iv-pane-studio" role="tabpanel" aria-labelledby="iv-tab-studio" hidden>
  <div class="pd cc" id="cc-panel">
    <h3>{t['cc_title']}</h3>
    <p class="pd-note">{t['cc_note']}</p>
    <div class="field">
      <label for="cc-field">{t['cc_field_label']} <span class="hint">{t['optional']}</span></label>
      <input id="cc-field" type="text" maxlength="300" placeholder="{t['cc_field_ph']}">
      <p class="pd-note" id="cc-field-note">{t['iv_field_note']}</p>
    </div>
    <p class="pd-note" id="cc-disclose">{t['iv_disclose']}</p>
    <label class="check" for="cc-consent"><input type="checkbox" id="cc-consent" data-disclosure-version="disclosure-v2" aria-label="{t['iv_consent']}"> <span>{t['iv_consent']}</span></label>
    <h4 class="pd-note" style="margin:14px 0 4px">{t['cc_sources']}</h4>
    <ul class="dlog" id="cc-evidence"></ul>
    <div class="actions" style="margin-top:10px">
      <button class="btn" id="cc-run" type="button" disabled>{t['cc_run']}</button>
      <button class="btn ghost small" id="cc-clear" type="button">{t['cc_clear']}</button>
    </div>
    <p class="status" id="cc-status" role="status" aria-live="polite"></p>
    <button class="btn ghost small" id="cc-filter" type="button" hidden>{t['only_readable']}</button>
    <div class="out" id="cc-out" hidden>
      <p class="pd-legal">{t['cc_novelty']}</p>
      <p class="status" id="cc-dropped" role="status"></p>
      <p class="status" id="cc-unused" role="status"></p>
      <div id="cc-concepts"></div>
      <h4 class="pd-note" style="margin:14px 0 4px">{t['cc_sources']}</h4>
      <ul class="dlog" id="cc-sources"></ul>
    </div>
  </div>
  <details class="adv" id="iv-log" hidden>
    <summary>{t['log_title']}</summary>
    <div class="adv-body">
      <p class="status" style="margin-top:0">{t['log_hint']}</p>
      <ol class="dlog" id="iv-log-list"></ol>
      <div class="actions" style="margin-top:10px">
        <button class="btn ghost small" id="iv-log-copy" type="button">{t['log_copy']}</button>
        <button class="btn ghost small" id="iv-log-clear" type="button">{t['log_clear']}</button>
      </div>
    </div>
  </details>
</div>
</div>'''

def demo_genopedia(t):
    return f'''
<div class="tool">
  <div class="searchrow">
    <input id="gp-q" type="search" autocomplete="off" spellcheck="false" placeholder="{t['q_ph']}" aria-label="{t['q_label']}">
    <button class="btn" id="gp-run" type="button">{t['search']}</button>
  </div>
  <div class="chips" id="gp-examples" aria-label="{t['examples']}">
    <button type="button" data-q="p53">TP53 / p53</button>
    <button type="button" data-q="hemoglobin beta">HBB</button>
    <button type="button" data-q="insulin">INS</button>
    <button type="button" data-q="collagen type I alpha 1">COL1A1</button>
  </div>
  <details class="adv">
    <summary>{t['opts']} <span class="adv-note">{t['opts_note']}</span></summary>
    <div class="adv-body">
      <div class="chips" style="margin-top:0">
        <button type="button" id="gp-reviewed" aria-pressed="true">{t['reviewed_only']}</button>
      </div>
      <div class="field" style="margin-top:12px;max-width:12em">
        <label for="gp-rows">{t['rows_label']}</label>
        <select id="gp-rows"><option value="10" selected>10</option><option value="25">25</option><option value="50">50</option></select>
      </div>
    </div>
  </details>
  <div class="chips" id="gp-recent" hidden style="margin-top:10px"></div>
  <p class="status" id="gp-status" role="status" aria-live="polite">{t['idle']}</p>
  <ol class="results" id="gp-results"></ol>
</div>'''

def demo_homzdoctor(t, lang):
    # The landing page takes the sentence and returns the case. It is the same pipeline
    # the case page uses, on the page the person landed on, because a project page that
    # shows a picture of a pipeline and links to the real one is a brochure, not a
    # product. Every language carries the same markup: the case service itself writes in
    # English and Arabic, and the six other languages say so in one line above the
    # answer rather than being given a page with no way to use it.
    app = '/ar/homzdoctor/app/' if lang == 'ar' else '/homzdoctor/app/'
    return f'''
<div class="tool hd-landing">
  <label class="visually-hidden" for="hd-one">{t['one_label']}</label>
  <textarea id="hd-one" rows="3" maxlength="1200" autocomplete="off" placeholder="{t['one_ph']}"></textarea>
  <p class="sub" id="hd-one-example">{t['one_example']}</p>
  <p class="sub" id="hd-one-marker">{t['marker_note']}</p>
  <div class="row two" style="margin-top:10px">
    <div class="field"><label for="hd-one-age">{t['age_label']}</label>
      <select id="hd-one-age"><option value="">{t['choose']}</option><option value="0-1">{t['age1']}</option><option value="2-11">{t['age2']}</option><option value="12-17">{t['age3']}</option><option value="18-64">{t['age4']}</option><option value="65+">{t['age5']}</option></select></div>
    <div class="field"><label for="hd-one-dur">{t['dur_label']}</label>
      <select id="hd-one-dur"><option value="">{t['choose']}</option><option value="d1">{t['d1']}</option><option value="d2">{t['d2']}</option><option value="d3">{t['d3']}</option><option value="d4">{t['d4']}</option></select></div>
  </div>
  <div class="field" style="margin-top:10px"><label for="hd-one-sev">{t['sev_label']} <span class="hint" id="hd-one-sev-val">–</span></label>
    <div class="slider" style="margin-top:0"><input id="hd-one-sev" type="range" min="0" max="10" step="1" value="0" aria-label="{t['sev_label']}"></div></div>
  <div class="actions" style="margin-top:12px"><button class="btn" id="hd-one-go" type="button">{t['one_go']}</button></div>
  <p class="sub" id="hd-one-note">{t['one_note']}</p>
  <p class="sub"><a class="textlink" href="{app}">{t['one_link']}</a></p>
  <p class="status" id="hd-one-status" role="status" aria-live="polite"></p>
  <div id="hd-one-out" hidden></div>
</div>'''


def demo_procad(t):
    return f'''
<div class="tool" id="pc-inspector">
  <div class="pc-open">
    <label class="btn small" for="pc-file">{t['file_label']}</label>
    <input id="pc-file" type="file" accept=".stl,.obj" class="visually-hidden">
    <button class="btn ghost small" id="pc-example" type="button">{t['example']}</button>
  </div>
  <p class="hint" style="margin:-4px 0 12px">{t['file_hint']}</p>
  <div class="stage" id="pc-stage">
    <canvas id="pc-canvas" width="760" height="560" role="img" aria-label="{t['alt']}" aria-describedby="pc-desc pc-example-view"></canvas>
    <p class="visually-hidden" id="pc-desc"></p>
    <span class="badge" id="pc-badge" data-example="{t['badge']}">{t['badge']}</span>
  </div>
  <ul class="stats">
    <li><b><span id="pc-w">–</span><span id="pc-mm-w"> mm</span><span id="pc-mu-w" hidden> {t['unit_model']}</span></b><span>{t['m1']}</span><span class="fine" id="pc-example-w-ratio" hidden></span></li>
    <li><b><span id="pc-h">–</span><span id="pc-mm-h"> mm</span><span id="pc-mu-h" hidden> {t['unit_model']}</span></b><span>{t['m2']}</span><span class="fine" id="pc-example-h-ratio" hidden></span></li>
    <li><b><span id="pc-d">–</span><span id="pc-mm-d"> mm</span><span id="pc-mu-d" hidden> {t['unit_model']}</span></b><span>{t['m3']}</span><span class="fine" id="pc-example-d-ratio" hidden></span></li>
  </ul>
  <p class="fine" id="pc-example-view" hidden></p>
  <div class="actions" style="margin-top:12px">
    <button class="btn small" id="pc-export" type="button">{t['export']}</button>
    <button class="btn ghost small" id="pc-reset" type="button">{t['reset']}</button>
    <button class="btn ghost small" id="pc-spin" type="button" aria-pressed="false">{t['spin']}</button>
  </div>
  <p class="fine" id="pc-export-why" hidden>{t['export_why']}</p>
  <details class="adv">
    <summary>{t['more']} <span class="adv-note">{t['more_note']}</span></summary>
    <div class="adv-body">
      <div class="slider" style="margin-top:0"><span>{t['zoom']}</span><input id="pc-zoom" type="range" min="60" max="180" value="100" aria-label="{t['zoom']}"></div>
      <div class="slider"><span>{t['slice_label']}</span><input id="pc-slice" type="range" min="1" max="99" value="50" aria-label="{t['slice_label']}"><span class="mono" id="pc-slice-h">–</span></div>
      <p class="fine" id="pc-example-slice-ratio" hidden></p>
      <div class="field" style="margin-top:8px;max-width:14em">
        <label for="pc-slice-mm">{t['slice_exact']}</label>
        <input id="pc-slice-mm" type="number" inputmode="decimal" step="0.1" min="0.1" aria-describedby="pc-example-slice-ratio">

      </div>
      <div class="row two" style="margin-top:10px">
        <dl class="kv">
          <dt>{t['m4']}</dt><dd><span id="pc-tris">–</span></dd>
          <dt>{t['m5']}</dt><dd><span id="pc-vol">–</span> <span id="pc-vol-unit">mm³</span></dd>
          <dt>{t['m6']}</dt><dd><span id="pc-area">–</span> <span id="pc-area-unit">mm²</span></dd>
          <dt>{t['ang_label']}</dt><dd><span id="pc-ang">{t['ang_withheld']}</span></dd>
          <p class="fine" id="pc-ang-note" style="margin:6px 0 0">{t['ang_reason']}</p>
        </dl>
        <dl class="kv">
          <dt>{t['slice_area']}</dt><dd><span id="pc-slice-area">–</span> <span id="pc-slice-area-unit">mm²</span></dd>
          <dt>{t['slice_perim']}</dt><dd><span id="pc-slice-perim">–</span> <span id="pc-slice-perim-unit">mm</span><span class="fine" style="display:block" id="pc-example-perim-ratio" hidden></span></dd>
          <dt>{t['slice_wd']}</dt><dd><span id="pc-slice-wd">–</span> <span id="pc-slice-wd-unit">mm</span><span class="fine" style="display:block" id="pc-example-wd-ratio" hidden></span></dd>
        </dl>
      </div>
      <div class="row two" style="margin-top:10px">
        <dl class="kv">
          <dt>{t['closed_label']}</dt><dd><span id="pc-closed">–</span></dd>
          <dt>{t['units_label']}</dt><dd>{t['units']}</dd>
          <p class="status" id="pc-scale-warn" hidden style="margin:-4px 0 8px"></p>
        </dl>
      </div>
      <div class="stage" style="margin-top:14px">
        <canvas id="pc-section" width="760" height="360" role="img" aria-label="{t['section_alt']}"></canvas>
        <span class="badge" id="pc-section-badge">{t['section_label']}</span>
      </div>
      <p class="fine" id="pc-example-section-ratio" hidden></p>
      <div class="actions" style="margin-top:12px">
        <button class="btn ghost small" id="pc-svg" type="button">{t['svg']}</button>
        <button class="btn ghost small" id="pc-verify" type="button">{t['verify']}</button>
      </div>
      <div class="out" id="pc-verify-out" hidden aria-live="polite" style="margin-top:12px">
        <h4>{t['verify_title']}</h4>
        <ul class="dlist" id="pc-verify-list"></ul>
        <p class="status" style="margin-top:8px">{t['verify_note']}</p>
      </div>
    </div>
  </details>
  <p class="status">{t['hint']}</p>
</div>'''

from atlas_customs_privacy import TEXT as CUSTOMS_ESTIMATE_PRIVACY

# Scope of the public worksheet, not of the optional back-end pricing experiments.
# The stored source and date remain on each line; no rate is a current legal decision.
CUSTOMS_MARKET_SCOPE = {
    'en': 'Archived tariff schedules: Egypt, Australia, United Kingdom, Canada, EU and US. Code lookup: all six; description search: Egypt, Australia, UK and Canada. This worksheet estimates amounts for Egypt only; other markets show published rates, not a payable total. Check the source and snapshot date shown with each line: rates may have changed.',
    'ar': 'جداول تعريفة محفوظة لمصر وأستراليا والمملكة المتحدة وكندا والاتحاد الأوروبي والولايات المتحدة. البحث بالكود متاح للأسواق الستة، وبالوصف لمصر وأستراليا والمملكة المتحدة وكندا. الورقة بتقدّر المبالغ لمصر فقط؛ باقي الأسواق بتعرض التعريفات المنشورة، مش إجمالي واجب الدفع. راجع المصدر وتاريخ النسخة الظاهرين مع كل بند، لأن التعريفات ممكن تكون اتغيّرت.',
    'de': 'Archivierte Zolltarife: Ägypten, Australien, Vereinigtes Königreich, Kanada, EU und USA. Suche nach Code: alle sechs Märkte; Beschreibungssuche: Ägypten, Australien, Vereinigtes Königreich und Kanada. Dieses Arbeitsblatt schätzt Beträge nur für Ägypten; andere Märkte zeigen veröffentlichte Sätze, keinen zu zahlenden Gesamtbetrag. Prüfen Sie Quelle und Stichtag je Position; die Sätze können sich geändert haben.',
    'es': 'Aranceles archivados: Egipto, Australia, Reino Unido, Canadá, UE y EE. UU. Búsqueda por código: los seis mercados; por descripción: Egipto, Australia, Reino Unido y Canadá. Esta hoja estima importes solo para Egipto; los demás mercados muestran tipos publicados, no un total a pagar. Revise la fuente y la fecha de la versión de cada partida; los tipos pueden haber cambiado.',
    'fr': 'Tarifs archivés : Égypte, Australie, Royaume-Uni, Canada, UE et États-Unis. Recherche par code : les six marchés ; par description : Égypte, Australie, Royaume-Uni et Canada. Cette feuille estime les montants uniquement pour l’Égypte ; les autres marchés affichent les taux publiés, pas un total à payer. Vérifiez la source et la date de la version indiquées pour chaque position : les taux peuvent avoir changé.',
    'hi': 'संग्रहित सीमा शुल्क अनुसूचियाँ: मिस्र, ऑस्ट्रेलिया, यूनाइटेड किंगडम, कनाडा, यूरोपीय संघ और अमेरिका। कोड से खोज: सभी छह बाज़ार; विवरण से खोज: मिस्र, ऑस्ट्रेलिया, ब्रिटेन और कनाडा। यह वर्कशीट केवल मिस्र के लिए राशि का अनुमान देती है; अन्य बाज़ार प्रकाशित दरें दिखाते हैं, देय कुल राशि नहीं। हर मद के साथ स्रोत और संग्रहित संस्करण की तारीख देखें; दरें बदल सकती हैं।',
    'ru': 'Архивные таможенные тарифы: Египет, Австралия, Великобритания, Канада, ЕС и США. Поиск по коду: все шесть рынков; по описанию: Египет, Австралия, Великобритания и Канада. Этот лист оценивает суммы только для Египта; остальные рынки показывают опубликованные ставки, а не итог к оплате. Проверьте источник и дату версии для каждой позиции: ставки могли измениться.',
    'zh-hans': '存档关税表：埃及、澳大利亚、英国、加拿大、欧盟和美国。六个市场均支持按商品编码查询；埃及、澳大利亚、英国和加拿大支持按描述查询。本工作表仅估算埃及的金额；其他市场显示公布税率，不提供应付总额。请查看每个税目所示的来源和快照日期，税率可能已变更。',
}

# Public estimate/check surfaces deliberately do not submit government declarations.
CUSTOMS_DECLARATION_SCOPE = {
    'en': 'This public site does not accept or file customs declarations and is not connected to a government declaration system. This is an intentional limit.',
    'ar': 'هذا الموقع العام لا يستقبل الإقرارات الجمركية ولا يقدّمها، وهو غير متصل بنظام حكومي لتقديم الإقرارات. هذا حد مقصود للأداة.',
    'de': 'Diese öffentliche Website nimmt keine Zollanmeldungen entgegen, reicht keine ein und ist nicht mit einem staatlichen Zollanmeldesystem verbunden. Das ist eine bewusste Einschränkung.',
    'es': 'Este sitio público no recibe ni presenta declaraciones aduaneras y no está conectado a un sistema gubernamental de declaración. Es una limitación intencionada.',
    'fr': 'Ce site public ne reçoit ni ne dépose de déclarations en douane et n’est pas connecté à un système gouvernemental de déclaration. Cette limitation est volontaire.',
    'hi': 'यह सार्वजनिक साइट सीमा शुल्क घोषणाएँ स्वीकार या दाखिल नहीं करती और किसी सरकारी घोषणा प्रणाली से जुड़ी नहीं है। यह एक जानबूझकर तय की गई सीमा है।',
    'ru': 'Этот публичный сайт не принимает и не подаёт таможенные декларации и не подключён к государственной системе декларирования. Это сознательное ограничение.',
    'zh-hans': '本站公开页面不受理或提交海关申报，也未连接政府申报系统。这是有意设定的功能边界。',
}

def demo_customs(t, lang):
    return f'''
<div class="tool">
  <div class="field" style="margin-bottom:10px">
    <label for="cc-dest">{t['dest_label']}</label>
    <select id="cc-dest"></select>
  </div>
  <p class="sub" id="cc-attrib" aria-live="polite">{t['eg_note']}</p>
  <p class="hint" id="cc-market-scope">{html.escape(CUSTOMS_MARKET_SCOPE[lang])}</p>
  <p class="hint" id="cc-declaration-scope">{html.escape(CUSTOMS_DECLARATION_SCOPE[lang])}</p>
  <div class="askbox">
    <label for="cc-ask">{t['ask_label']}</label>
    <textarea id="cc-ask" rows="3" autocomplete="off" placeholder="{t['ask_ph']}" aria-describedby="cc-ask-hint cc-ask-privacy"></textarea>
    <p class="hint" id="cc-ask-privacy">{html.escape(CUSTOMS_ESTIMATE_PRIVACY[lang])}</p>
    <script src="/site/customs-photo.js?v={V}" defer></script>
    <div class="searchrow">
      <button class="btn" id="cc-ask-go" type="button">{t['ask_go']}</button>
    </div>
    <p class="hint" id="cc-ask-hint">{t['ask_hint']}</p>
    <div id="cc-answer" hidden>
      <p class="status" id="cc-answer-status" role="status" aria-live="polite"></p>
      <div id="cc-a-confirm" hidden>
        <div id="cc-a-sheet" class="sheet"></div>
        <p class="hint" id="cc-a-confirm-text"></p>
        <button class="btn small" id="cc-a-confirm-go" type="button">{t['confirm_yes']}</button>
        <button class="btn ghost small" id="cc-a-confirm-no" type="button">{t['confirm_no']}</button>
      </div>
      <div class="out" id="cc-answer-head" hidden>
        <dl class="kv">
          <dt>{t['ask_line']}</dt><dd><span id="cc-a-code" class="mono"></span></dd>
          <dt>{t['ask_desc']}</dt><dd id="cc-a-desc"></dd>
          <dt>{t['ask_estimate']}</dt><dd><span id="cc-a-headline"></span></dd>
        </dl>
        <p class="sub" id="cc-a-cite" style="margin-top:8px"></p>
        <p class="hint" id="cc-a-kind">{t['estimate_kind']}</p>
        <p class="sub" id="cc-a-fx" hidden style="margin-top:8px"></p>
      </div>
      <!-- The other published lines the same words fit. Outside the answer head, because a
           reader who is shown one guessed line needs the alternatives in the same glance, not
           behind a confirmation they have not given yet. Filled by paintAlts(). -->
      <div id="cc-a-alts" class="alts" hidden style="margin:10px 0 4px"></div>
      <!-- One tap to the money, outside the answer head: that head is hidden while a guess
           waits for confirmation, and a prompt hidden with it would be invisible in exactly
           the state where a reader is wondering where the money is. The value fields stay
           collapsed, because a first screen of four money fields is the thing Mina objected
           to; this is the one line that says where they are. -->
      <button type="button" class="btn ghost small" id="cc-value-prompt" style="margin:8px 0" hidden>{t['value_prompt']}</button>
      <p class="hint" id="cc-answer-list-note" style="margin:8px 0 6px" hidden></p>
      <ul class="dlog" id="cc-answer-list"></ul>
      <p class="status" id="cc-a-covers"></p>
      <div id="cc-a-excludes" hidden>
        <h4 style="margin:12px 0 6px">{t['excl_title']}</h4>
        <ul class="dlog" id="cc-a-excludes-list"></ul>
      </div>
      <div id="cc-a-special" class="sheet-candidate" hidden></div>
    </div>
  </div>
  <!-- One box for the goods. The code search that stood here was a second way to ask the same
       question, and the description box already takes a code: digits typed there reach the same
       lookup. Hidden rather than deleted, because the lookup, the list and the keyboard handling
       are all wired to this input and removing the element would mean rewriting them for no
       gain a reader can see. -->
  <div class="searchrow" hidden>
    <input id="cc-search" type="search" autocomplete="off" placeholder="{t['code_ph']}" aria-label="{t['code_label']}" tabindex="-1">
  </div>
  <p class="hint" style="margin-top:8px">{t['code_hint']}</p>
  <p class="hint" id="cc-market-search-note" style="margin-top:6px" hidden></p>
  <ul class="results" id="cc-list" style="margin-top:10px"></ul>
  <p class="status" id="cc-status" role="status" aria-live="polite"></p>
  <div class="out" id="cc-rate" hidden>
    <h4>{t['rate_title']}</h4>
    <dl class="kv">
      <dt>{t['r_code']}</dt><dd><span id="cc-r-code" class="mono"></span></dd>
      <dt id="cc-l-desc">{t['r_desc']}</dt><dd id="cc-r-desc"></dd>
      <dt id="cc-l-rate">{t['r_rate']}</dt><dd id="cc-r-rate"></dd>
      <dt id="cc-l-origin" hidden>{t['r_origin']}</dt><dd id="cc-r-origin" hidden></dd>
      <dt id="cc-l-eff">{t['r_eff']}</dt><dd id="cc-r-eff"></dd>
      <dt id="cc-l-status" hidden>{t['r_status']}</dt><dd id="cc-r-status" hidden></dd>
      <dt>{t['r_seen']}</dt><dd id="cc-r-seen"></dd>
    </dl>
    <p class="status" id="cc-r-links" style="margin-top:10px"></p>
    <!-- The same one tap on the code card, because a code is the way most readers arrive
         and the card shows a rate, never money, until a value is entered. -->
    <button type="button" class="btn ghost small" id="cc-card-value-prompt" style="margin-top:10px" hidden>{t['value_prompt']}</button>
    <p class="hint" id="cc-r-coverage" style="margin-top:6px"></p>
    <div id="cc-pref" hidden style="margin-top:12px">
      <select id="cc-pref-agreement" aria-label="{t['pref_show']}" hidden></select>
      <button type="button" class="link" id="cc-pref-load">{t['pref_show']}</button>
      <p class="status" id="cc-pref-status" role="status" aria-live="polite"></p>
      <ul class="dlog" id="cc-pref-list"></ul>
    </div>
    <div id="cc-components" hidden style="margin-top:12px">
      <h4 style="margin:0 0 6px">{t['comp_title']}</h4>
      <ul class="dlog" id="cc-components-list"></ul>
      <p class="sub" id="cc-components-src" style="margin:6px 0 0">{t['comp_src_note']}</p>
      <p class="status" id="cc-components-note" role="status" aria-live="polite"></p>
    </div>
  </div>
  <div class="actions" id="cc-actions" hidden>
    <button class="btn small" id="cc-add" type="button">{t['add_line']}</button>
    <button class="btn ghost small" id="cc-download" type="button">{t['download_btn']}</button>
  </div>
  <details class="adv" id="cc-value-block">
    <summary>{t['value_title']} <span class="adv-note">{t['value_note']}</span></summary>
    <div class="adv-body">
      <div class="field" style="margin-bottom:10px">
        <label for="cc-cur">{t['fx_label']}</label>
        <select id="cc-cur"></select>
      </div>
      <p class="sub" id="cc-fx" aria-live="polite" hidden style="margin:0 0 14px"></p>
      <!-- type=text, not type=number: a number input refuses Arabic-Indic digits, so ١٠٠٠
           reached the script as an empty string and the amount vanished. The page's own
           parser normalises ٠-٩ and ۰-۹, and rejects anything it cannot read with the
           same sentence in both cases; inputmode keeps the numeric keypad on a phone. -->
      <div class="row three">
        <div class="field"><label for="cc-inv">{t['inv']}</label><input id="cc-inv" type="text" inputmode="decimal" autocomplete="off" aria-label="{t['inv']}"></div>
        <div class="field"><label for="cc-frt">{t['frt']}</label><input id="cc-frt" type="text" inputmode="decimal" autocomplete="off" aria-label="{t['frt']}"></div>
        <div class="field"><label for="cc-ins">{t['ins']}</label><input id="cc-ins" type="text" inputmode="decimal" autocomplete="off" aria-label="{t['ins']}"></div>
      </div>
      <div class="out" id="cc-value" hidden>
        <h4>{t['v_cif']}</h4>
        <dl class="kv">
          <dt>{t['v_inv']}</dt><dd><span id="cc-v-inv"></span></dd>
          <dt>{t['v_frt']}</dt><dd><span id="cc-v-frt"></span></dd>
          <dt>{t['v_ins']}</dt><dd><span id="cc-v-ins"></span></dd>
          <dt><strong>{t['v_cif']}</strong></dt><dd><strong><span id="cc-v-cif"></span></strong></dd>
        </dl>
        <p class="sub" id="cc-formula" style="margin-top:8px"></p>
        <p class="sub" style="margin-top:8px">{t['no_duty']}</p>
      </div>
    </div>
  </details>
  <details class="adv" id="cc-sheet" hidden>
    <summary>{t['sheet_title']}</summary>
    <div class="adv-body">
      <ul class="sheetlist" id="cc-sheet-body"></ul>
      <dl class="kv" style="margin-top:12px">
        <dt>{t['s_total']}</dt><dd><span id="cc-sheet-total">0.00</span> EGP</dd>
        <dt>{t['s_count']}</dt><dd><span id="cc-sheet-count">0</span></dd>
      </dl>
      <p class="sub" id="cc-sheet-note" style="margin-top:8px">{t['sheet_note']}</p>
      <p class="hint" id="cc-sheet-local">{t['sheet_local']}</p>
      <label class="hint" for="cc-sheet-consent" style="display:flex;gap:8px;align-items:flex-start;margin-top:8px"><input type="checkbox" id="cc-sheet-consent"> <span>{t['sheet_consent']}</span></label>
      <p class="hint" id="cc-consent-note" hidden>{t['sheet_keep_prior']}</p>
      <div class="actions" style="margin-top:12px">
        <button class="btn small" id="cc-sheet-csv" type="button">{t['s_csv']}</button>
        <button class="btn ghost small" id="cc-sheet-clear" type="button">{t['s_clear']}</button>
      </div>
    </div>
  </details>
  <details class="adv">
    <summary>{t['missing_title']}</summary>
    <div class="adv-body">
      <div id="cc-missing">
        <label class="check"><input type="checkbox"><span>{t['m1']}</span></label>
        <label class="check"><input type="checkbox"><span>{t['m2']}</span></label>
        <label class="check"><input type="checkbox"><span>{t['m3']}</span></label>
        <label class="check"><input type="checkbox"><span>{t['m4']}</span></label>
        <label class="check"><input type="checkbox"><span>{t['m5']}</span></label>
      </div>
      <p class="status" id="cc-missing-count"></p>
    </div>
  </details>
</div>'''

# The credential screens live in their own module so the copy and the layout can be read
# without scrolling through the site generator.
import importlib.util as _ilu
import pathlib as _pl
_spec = _ilu.spec_from_file_location('account_pages', _pl.Path(__file__).resolve().parent / 'account_pages.py')
_account_module = _ilu.module_from_spec(_spec)
_spec.loader.exec_module(_account_module)
_account_body = _account_module.account_body
ACCOUNT_TITLE = {'en': 'account', 'ar': 'الحساب'}
# "Sign in", in each language the site publishes. One word each, in the reader's own script.
# The header's sign-in chip, in every language the site is built in. One definition: the patch that
# added the chip and the patch that fixed the manifest both wanted this dict, and the chip's
# version - already built and served - is the one kept.
SIGNIN_LABEL = {
    'en': 'Sign in', 'ar': 'الدخول', 'es': 'Entrar', 'de': 'Anmelden',
    'fr': 'Se connecter', 'ru': 'Вход', 'hi': 'साइन इन', 'zh-hans': '登录',
}

# The word on the language switcher, in the language it opens. It lived in queue.js, which meant
# the hand-written trees that carry a switcher each had their own copy or none: the lab and queue
# pages served an English "Language" on a French page. One table, and the scripts read it.
LANGUAGE_LABEL = {
    'en': 'Language', 'ar': 'اللغة', 'es': 'Idioma', 'de': 'Sprache',
    'fr': 'Langue', 'ru': 'Язык', 'hi': 'भाषा', 'zh-hans': '语言',
}

# The name of each language in its own words. The switcher's accessible name is built from the word
# above and this one - "Language: English" on the English page, "Langue : Français" on the French -
# and the hand-written pages carried the English pair on every locale, because that is what the
# source page was written with.
LANGUAGE_NAME = {
    'en': 'English', 'ar': 'العربية', 'es': 'Español', 'de': 'Deutsch',
    'fr': 'Français', 'ru': 'Русский', 'hi': 'हिन्दी', 'zh-hans': '简体中文',
}
ACCOUNT_DESC = {
  'en': 'Sign in or create an account. The account keeps your email, your name, your organisation and what you did here. It never holds patient records.',
  'ar': 'ادخل أو اعمل حساب. الحساب بيحتفظ بإيميلك واسمك وجهتك واللي عملته هنا. ومش بيحتفظ بسجلات مرضى.',
}

PROJECTS = [
 dict(key='innovator', icon='innovator', js='innovator.js',
   en=dict(name='Innovator', cat='Prior-art search', short='Search six publication indexes, keep what matters in a dossier, and combine the records you tick into concepts a factory could evaluate.',
     eyebrow='Prior art', h1='Innovator', lede='Search publication sources from one box, 189,934,018 records in Crossref when it was checked on 16 December 2026, cut the list by publication date, keep what matters in a dossier, and combine the records you tick into three to five concepts with build steps.',
     # Not "live": OpenAlex refuses us on most days and arXiv and DataCite were not
     # named at all. The chip names the sources the page draws on, and the search
     # itself says which of them answered.
     tags=['Open sources'], t=dict(demo_title='Prior-art search', q_label='Topic or title', q_ph='passive cooling buildings', cut_label='Published on or before', from_label='Published from', optional='optional',
        examples='Example searches', ex1='Hydrogen storage', ex2='Wind turbine blade', ex3='Solar soiling', search='Search', clear='Clear', iv_field_note='This field is not sent to the search indexes. After you consent and request generation, Atlas forwards it as part of the model request.', iv_disclose='After you consent and send a request, Atlas may send your question, conversation history, invention draft when revising, field text, selected record titles, DOI or arXiv identifiers, abstracts and readable text excerpts, including extracted PDF text, to Groq or Cloudflare Workers AI. Illustration generation can send a concept-derived prompt to Cloudflare Workers AI, Pollinations or a Hugging Face Space; generated illustrations may be cached. Do not submit confidential or personal material.', iv_consent='I understand what is sent',
        mode_label='Search in', mode_bib='Title, author or journal', mode_title='Title only', type_label='Record type', type_any='Any type',
        type_journal='Journal article', type_proc='Conference paper', type_chapter='Book chapter', type_preprint='Preprint',
        sort_label='Sort by', sort_new='Newest first', sort_old='Oldest first', sort_rel='Most relevant', sort_cited='Most cited',
        rows_label='Results per search', rows_20='20', rows_50='50', rows_100='100', retry='Try again', tabs_label='Innovator sections', tab_sources='Sources', tab_chat='Chat', tab_studio='Studio', tk_clear='Clear',
        log_title='Search log', log_hint='Every search you run is kept here, so the dossier shows how each record was found.',
        log_copy='Copy log', log_clear='Clear log', download_btn='Download .txt', csv='Download CSV', ris='Download .ris',
        idle='Type a topic, or pick an example.', dossier='Dossier', copy_btn='Copy dossier', empty='Empty dossier',
        opts='Options', opts_note='dates, type, sort, results',
        date_conflict_line='the registers disagree on this date, so none is printed as agreed', prec_day='day', prec_month='month', prec_year='year', prec_label='precision', date_conflict='the registers disagree on this date', date_unknown='no publication date in the record', state_retracted='retracted: the register reports this finding was withdrawn', state_corrected='corrected: the register reports a correction to this record', ris_note='In the RIS file, M3 (document kind) is empty when the register did not send a kind; the kind is usually the last part of the publication number, such as B1 in EP0328049B1.', src_answered='answered', src_no_answer='did not answer', src_line='Registers on this search', pick_meta='Metadata only: no readable text, so it cannot be selected', pick_retracted='Retracted, so it cannot be selected',
        pick='Select', pick_one='Select {s}', sel_count='{n} selected', sel_none='Tick results to combine them.',
        sel_max='Eight records at a time. Untick one first.', more='Show more', oa='open access copy',
        src_matches='{n} matches', src_returned='{n} on this page', src_failed='did not answer ({s})',
        results_sources='{n} sources answered', results_source_one='1 source answered',
        cc_title='Concepts from the records you tick',
        cc_note='Tick up to eight records above, then combine them. Every concept is built from those records, cites them, and says where it would be used. This is not a novelty search and not a patent filing. Concepts come back in English.',
        cc_field_label='What are you building, and what for', cc_field_ph='A panel-cleaning brush a workshop could build',
        cc_run='Combine ticked records into concepts', cc_clear='Clear selection',
        cc_running='Reading {n} records, then writing the concepts...',
        cc_cost='Pressing this sends {n} records and {chars} characters to one model, which writes three to five concepts in a single call. That call comes out of this site’s free model allowance, which is shared and resets once a day at 02:00 Cairo. This page cannot read how much of it is left. If it is spent, the answer says so and nothing is written.',
        cc_send_preview='Sending {n} records and {chars} characters of text; {k} of them are longer than one record may send, so the end is left out.',
        iv_doi_outside='This record is dated {d}, outside the range you set. It is shown because you asked for it by its number.',
        cc_ready='{n} concepts, built from the ticked prior art.',
        cc_failed='The concepts did not come back. Try again.',
        cc_no_model='The model is not bound to this deployment, so no concepts were written.',
        cc_no_text='These records do not have open full text or an abstract this page can read, so no concept was written. Tick records that have full text, or search again.',
        cc_dropped='{n} concept(s) were dropped because they cited none of the ticked records or were incomplete.',
        cc_based='Built from the prior art above',
        cc_novelty='Novelty not assessed. Freedom to operate not assessed.',
        cc_steps='Build steps', cc_use='Where it is used', cc_parts='Parts',
        cc_schematic='Illustrative schematic. Not to scale. Not a manufacturing drawing.',
        cc_sch_alt='Schematic of the parts named in this concept',
        cc_sources='What the model read', cc_full='full text', cc_abs='abstract only', cc_none='no text found',
        cc_chars='{n} characters', cc_figs='Figures in the source article', cc_fig_open='open figure',
        cc_warn='This concept uses novelty wording. It is not a novelty finding.'),
     notes=[('What this does', ['Searches Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar and Europe PMC from one box, and shows how many matches each one reports next to what is on screen.',
        'Pages through the results as far as the registers will return them, and cuts the list by publication date and record type.',
        'Keeps the records you attach in a dossier stored in this browser, and records each search in a log, so the dossier shows how each record was found.',
        'Ticking records combines them into three to five concepts, each with an abstract, an ordered build sequence and a use statement. Every concept names the records it came from.']),
       ('What it does not do', ['The concepts are written by a language model from the records you ticked. It can state things those records do not support; each claim is worth checking against the cited record before you rely on it.',
        'It is not a novelty or patentability opinion, and not a patent filing. A search that returns nothing proves nothing.',
        'This page does not search patents. The number box in that panel looks up one number you already have.',
        'Concepts come back in English only, on the Arabic page too: the model reads and writes English, so the abstracts, build steps and use statements are English while the page around them stays in your language.',
        'A concept schematic is illustrative: not to scale, and not a manufacturing drawing. Dimensions and tolerances are not recoverable from prior art text.',
        'Figures are shown as exact references to the source article, with their captions, not as copies.',
        'The dossier lives in this browser only. Clearing site data clears it.']),
       ('Where the data comes from', ['DataCite adds public DOI metadata such as titles, dates and authors. It does not supply patents or the full text. Crossref REST API, <a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>, and OpenAlex, <a class="textlink" href="https://api.openalex.org/works" rel="noopener">api.openalex.org</a>. Neither needs a key or a card.',
        'Full text comes from the Europe PMC full-text API when an open-access copy exists; otherwise only the abstract is read, and the page says which one it read.',
        'Each result links to its DOI record at doi.org, which is the publisher\u2019s own record.'])]),
     ar=dict(name='Innovator', cat='بحث عن الأعمال السابقة', short='دوّر في ستة فهارس بحث، واحفظ اللي يهمك في ملف، واجمع السجلات اللي تأشّر عليها في أفكار مصنع يقدر يقيّمها.',
     eyebrow='الأعمال السابقة', h1='Innovator', lede='دوّر في ستة فهارس بحث، منهم Crossref بـ ١٨٩٬٩٣٤٬٠١٨ سجل وقت الفحص في ١٦ ديسمبر ٢٠٢٦، من خانة واحدة، قصّر القايمة بتاريخ النشر، واحفظ اللي يهمك في ملف، واجمع السجلات اللي تأشّر عليها في تلاتة لخمسة أفكار بخطوات تنفيذ.',
     tags=['مصادر مفتوحة'], t=dict(demo_title='بحث عن الأعمال السابقة', q_label='الموضوع أو العنوان', q_ph='مباني بتبريد سلبي', cut_label='نُشر قبل أو في', from_label='نُشر من', optional='اختياري',
        examples='أمثلة للبحث', ex1='تخزين الهيدروجين', ex2='ريشة توربينة رياح', ex3='تراب الألواح', search='ابحث', clear='مسح', iv_field_note='نص الخانة دي مش بيتبعت لمسجلات البحث. بعد موافقتك وطلب التوليد، أطلس بيبعته ضمن طلب النموذج.', iv_disclose='بعد موافقتك وإرسال الطلب، أطلس ممكن يبعت سؤالك وسجل المحادثة ومسودة الاختراع عند تعديلها ونص الخانة وعناوين السجلات المحددة ومعرّفات DOI أو arXiv والملخصات ومقتطفات النص المقروء، ومنها النص المستخرج من PDF، إلى Groq أو Cloudflare Workers AI. توليد الرسومات ممكن يبعت وصفًا مشتقًا من الفكرة إلى Cloudflare Workers AI أو Pollinations أو Hugging Face Space؛ والرسومات ممكن تتخزن مؤقتًا. ما تبعتش بيانات شخصية أو مواد سرية.', iv_consent='فاهم اللي بيتبعت',
        mode_label='ابحث في', mode_bib='العنوان أو المؤلف أو المجلة', mode_title='العنوان بس', type_label='نوع السجل', type_any='أي نوع',
        type_journal='مقال في مجلة', type_proc='بحث مؤتمر', type_chapter='فصل في كتاب', type_preprint='نسخة أولية (بريبرنت)',
        sort_label='الترتيب', sort_new='الأحدث الأول', sort_old='الأقدم الأول', sort_rel='الأكثر صلة', sort_cited='الأكثر استشهادًا',
        rows_label='نتايج في البحث', rows_20='٢٠', rows_50='٥٠', rows_100='١٠٠', retry='جرّب تاني', tabs_label='أقسام Innovator', tab_sources='المصادر', tab_chat='المحادثة', tab_studio='الاستوديو', tk_clear='امسح',
        log_title='سجل البحث', log_hint='كل بحث بتعمله بيتحفظ هنا، فالملف يوضّح إزاي وصلت لكل سجل.',
        log_copy='انسخ السجل', log_clear='امسح السجل', download_btn='نزّل ملف نصي', csv='نزّل CSV', ris='نزّل .ris',
        idle='اكتب موضوع أو اختار مثال.', dossier='الملف', copy_btn='انسخ الملف', empty='فضّي الملف',
        opts='خيارات', opts_note='التواريخ، النوع، الترتيب',
        date_conflict_line='السجلات مختلفة على التاريخ ده، فمفيش تاريخ معروض كإنه متفق عليه', prec_day='يوم', prec_month='شهر', prec_year='سنة', prec_label='الدقة', date_conflict='السجلات مختلفة على التاريخ ده', date_unknown='مفيش تاريخ نشر في السجل', state_retracted='مسحوبة: السجل بيقول إن النتيجة دي اتسحبت', state_corrected='مصحّحة: السجل بيقول فيه تصحيح للسجل ده', ris_note='في ملف RIS، خانة M3 (نوع المستند) بتكون فاضية لما السجل مبيبعتش نوع؛ النوع غالبًا آخر جزء من رقم النشر، زي B1 في EP0328049B1.', src_answered='ردّ', src_no_answer='مجاوبش', src_line='السجلات في البحث ده', pick_meta='ميتاداتا بس: مفيش نص مقروء، فمش ممكن تختاره', pick_retracted='مسحوبة، فمش ممكن تختارها',
        pick='اختار', pick_one='اختار {s}', sel_count='{n} متختار', sel_none='أشّر على نتايج عشان تجمعها.',
        sel_max='تمانية سجلات في المرة. شيل علامة واحد الأول.', more='اعرض أكثر', oa='نسخة مفتوحة',
        src_matches='{n} نتيجة', src_returned='{n} في الصفحة دي', src_failed='مجاوبش ({s})',
        results_sources='{n} مصدر ردّ', results_source_one='مصدر واحد ردّ',
        cc_title='أفكار من السجلات اللي تأشّر عليها',
        cc_note='أشّر على لحد تمانية سجلات فوق، وبعدين اجمعهم. كل فكرة مبنية من السجلات دي، وبتسمّيها، وبتقول هتتستخدم فين. ده مش بحث حداثة ولا تقديم براءة. الأفكار بترجع بالإنجليزي.',
        cc_field_label='بتعمل إيه، ولإيه', cc_field_ph='فرشاة تنظيف ألواح ورشة تقدر تصنعها',
        cc_run='اجمع السجلات المتختارة في أفكار', cc_clear='فضّي الاختيار',
        cc_running='بقرا {n} سجل، وبعدين بكتب الأفكار...',
        cc_cost='الضغط على الزرار ده بيبعت {n} سجل و{chars} حرف لموديل واحد، وهو بيكتب من تلاتة لخمسة أفكار في نداء واحد. النداء ده بيتخصم من سماحية الموديل المجانية بتاعة الموقع، وهي مشتركة وبتتجدد مرة في اليوم الساعة 02:00 بتوقيت القاهرة. الصفحة دي مش قادرة تقرا فاضل منها كام. ولو خلصت، الرد بيقول كده ومفيش حاجة بتتكتب.',
        cc_send_preview='ببعت {n} سجل و{chars} حرف من النص؛ {k} منهم أطول من اللي السجل الواحد يبعته، فآخرهم بيتشال.',
        iv_doi_outside='السجل ده تاريخه {d}، برّه المدى اللي انت حددته. ظاهر لأنك طلبته برقمه.',
        cc_ready='{n} فكرة، مبنية من الأعمال السابقة المتختارة.',
        cc_failed='الأفكار مجتش. جرّب تاني.',
        cc_no_model='الموديل مش مربوط بالنسخة دي، فمفيش أفكار اتكتبت.',
        cc_no_text='السجلات دي ملهاش نص كامل أو ملخص مفتوح تقدر الصفحة تقراه، فمفيش فكرة اتكتبت. اختار سجلات ليها نص كامل، أو دوّر تاني.',
        cc_dropped='{n} فكرة اتشالت لأنها مش بتمسّي أي سجل متختار أو كانت ناقصة.',
        cc_based='مبنية من الأعمال السابقة اللي فوق',
        cc_novelty='الحداثة مش متقيّمة. حرية التشغيل مش متقيّمة.',
        cc_steps='خطوات التنفيذ', cc_use='هتتستخدم فين', cc_parts='الأجزاء',
        cc_schematic='رسم توضيحي. مش بمقياس. مش رسم تصنيع.',
        cc_sch_alt='رسم توضيحي لأجزاء الفكرة',
        cc_sources='الموديل قرا إيه', cc_full='النص الكامل', cc_abs='الملخص بس', cc_none='مفيش نص',
        cc_chars='{n} حرف', cc_figs='صور في المقال الأصلي', cc_fig_open='افتح الصورة',
        cc_warn='الفكرة دي فيها كلام عن الحداثة. ده مش نتيجة حداثة.'),
     notes=[('الصفحة دي بتعمل إيه', ['بتبحث من خانة واحدة في Crossref وOpenAlex وarXiv وDataCite وSemantic Scholar وEurope PMC، وبتوضّح كام نتيجة في كل واحد جنب اللي معروض على الشاشة.',
        'بتكمل الصفحات لحد ما السجلات ترجّع، وبتقصّر القايمة بتاريخ النشر ونوع السجل.',
        'بتحفظ السجلات اللي تختارها في ملف جوه المتصفح، وبتسجّل كل بحث في سجل، فالملف يوضّح إزاي وصلت لكل سجل.',
        'لما تأشّر على سجلات، بتتجمع في تلاتة لخمسة أفكار، كل فكرة فيها ملخص وخطوات تنفيذ بالترتيب وجملة استخدام، وبتسمّي السجلات اللي جت منها.']),
       ('الصفحة دي مش بتعمل إيه', ['المفاهيم دي بيكتبها موديل لغوي من السجلات اللي علّمتها. ممكن يقول حاجات السجلات دي مش بتدعمها؛ فكل جملة فيه تستاهل تتراجع في السجل اللي مستشهد بيه قبل ما تعتمد عليها.',
        'مش رأي حداثة ولا رأي قانوني، ومش تقديم براءة. بحث مش لاقي حاجة مش معناه إن مفيش حاجة.',
        'الصفحة دي مش بتدوّر على براءات. خانة الرقم في البانل بتدور على رقم واحد عندك بالفعل.',
        'الأفكار بترجع بالإنجليزي بس، حتى في الصفحة العربية: الموديل بيقرا ويكتب إنجليزي، فالملخصات وخطوات التنفيذ وجمل الاستخدام إنجليزي، والصفحة حواليها بتبقى بلغتك.',
        'الرسم التوضيحي للفكرة مش بمقياس ومش رسم تصنيع. المقاسات والتفاوتات مش موجودة في نصوص الأعمال السابقة.',
        'الصور بتتعرض كإحالة دقيقة للمقال الأصلي مع تعليقها، مش كنسخة.',
        'الملف عايش جوه المتصفح ده بس. مسح بيانات الموقع بيمسحه.']),
       ('البيانات منين', ['DataCite بيضيف بيانات DOI عامة زي العنوان والتاريخ والمؤلفين. مش نص البحث الكامل ومش براءات. واجهة Crossref، <a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>، و OpenAlex، <a class="textlink" href="https://api.openalex.org/works" rel="noopener">api.openalex.org</a>. مفيش مفتاح ولا كارت.',
        'النص الكامل بييجي من واجهة Europe PMC لما تكون فيه نسخة مفتوحة، وإلا بيُقرا الملخص بس، والصفحة بتقول قرأت إيه.',
        'كل نتيجة بتحيل على سجل الـ DOI بتاعها على doi.org، وهو سجل الناشر نفسه.'])])),
 dict(key='genopedia', icon='genopedia', js='genopedia.js',
   en=dict(name='GenoPedia', cat='Protein records', short='Search UniProt human proteins, and read each record with its experimental structure and its AlphaFold prediction side by side.',
     eyebrow='Protein references', h1='GenoPedia', lede='Search UniProt’s reviewed human protein records from this page, and read each record with its canonical sequence, its transcript map, and, where that protein has them, the experimental structure from the PDB and the AlphaFold prediction, drawn side by side and never overlaid.',
     tags=['Live data'], t=dict(demo_title='Protein search', q_label='Protein, gene or keyword', q_ph='p53, hemoglobin, insulin', examples='Examples', search='Search', reviewed_only='Reviewed only',
        idle='Search by protein name, gene symbol or keyword, or paste an accession such as P04637.', rows_label='Results per search',
        opts='Options', opts_note='reviewed only, results'),
     notes=[('What this does', ['Searches UniProt through one small function on this site; your browser never talks to UniProt directly. Human records only (organism 9606), reviewed entries by default.',
        'Reads the record here: name, genes, organism, length and mass, the canonical sequence, the experimental entry from the PDB with its method and resolution, the AlphaFold prediction with its mean pLDDT, and the RefSeq transcript map.',
        'Every panel links to its own source record. The two structure panels are drawn at independent scales and are not aligned, and the page says so under them.']),
       ('What it does not do', ['pLDDT is the model’s own confidence in each residue, not a measured error: a high value means AlphaFold is confident, not that the structure is right.',
        'It is not a clinical or diagnostic tool and makes no claim about any person\u2019s health.',
        'It does not predict structures itself: the prediction shown is AlphaFold DB’s, published by EMBL-EBI and Google DeepMind. It does not interpret variants or replace a genetic report.',
        'UniProt updates its records continuously; the date of the query is shown on screen.',
        'The counts on screen are counts of reviewed human entries, not of every protein in UniProt; switch the reviewed filter off and the numbers change.']),
       ('Where the data comes from', ['UniProt REST API, <a class="textlink" href="https://rest.uniprot.org/uniprotkb/P04637" rel="noopener">rest.uniprot.org</a>, no key required.',
        'Record pages at uniprot.org carry the curation history and citations.',
        'Experimental coordinates come from the RCSB PDB, one linked entry per record, the first model of the deposited chains. The AlphaFold model is read from the RCSB mirror of AlphaFold DB, CC BY 4.0.'])]),
     ar=dict(name='GenoPedia', cat='سجلات البروتين', short='دوّر في بروتينات الإنسان على UniProt، واقرا كل سجل مع شكله التجريبي وتوقع AlphaFold جنب بعض.',
     eyebrow='مراجع البروتين', h1='GenoPedia', lede='دوّر في سجلات بروتينات الإنسان المراجَعة على UniProt من الصفحة دي، واقرا كل سجل بتسلسله المرجعي وخريطة نسخته، ولو البروتين عنده شكل تجريبي من PDB وتوقع AlphaFold، بيتعرضوا جنب بعض بمسطرتين مستقلتين ومن غير ما يتركّبوا على بعض.',
     tags=['بيانات حقيقية'], t=dict(demo_title='بحث البروتين', q_label='بروتين أو جين أو كلمة', q_ph='p53 أو هيموجلوبين أو أنسولين', examples='أمثلة', search='ابحث', reviewed_only='المراجَعة بس',
        idle='ابحث باسم البروتين أو رمز الجين أو كلمة مفتاحية، أو الصق رقم سجل زي P04637.', rows_label='نتايج في البحث',
        opts='خيارات', opts_note='المراجَعة، العدد'),
     notes=[('الصفحة دي بتعمل إيه', ['بتبحث في UniProt عن طريق دالة صغيرة واحدة على الموقع ده؛ متصفحك مش بيكلم UniProt على طول. سجلات الإنسان بس (الكائن 9606)، والمراجَعة بس في الأصل.',
        'بتقرا السجل هنا: الاسم، الجينات، الكائن، الطول والكتلة، التسلسل المرجعي، السجل التجريبي من PDB بطريقته ودقته، توقع AlphaFold بمتوسط pLDDT، وخريطة نسخة RefSeq.',
        'كل جزء ليه رابط لسجل مصدره. جزئين الشكل مرسومين بمسطرتين مستقلتين ومش متطابقين، والصفحة بتقول كده تحتهم.']),
       ('الصفحة دي مش بتعمل إيه', ['الـ pLDDT هو ثقة الموديل نفسه في كل وحدة بناء، مش خطأ متقاس: الرقم العالي معناه إن AlphaFold واثق، مش إن الشكل صح.',
        'مش أداة إكلينيكية أو تشخيصية، ومبتقولش أي حاجة عن صحة أي شخص.',
        'هي مش بتتوقع الشكل بنفسها: التوقع اللي على الشاشة من AlphaFold DB، منشور من EMBL-EBI وGoogle DeepMind. ومش بتفسّر الطفرات ولا بتغني عن تقرير وراثي.',
        'UniProt بيحدّث سجلاته باستمرار؛ تاريخ البحث ظاهر على الشاشة.',
        'الأرقام اللي على الشاشة هي عدد السجلات البشرية المراجَعة، مش كل البروتينات في UniProt؛ لو شلت فلتر المراجَعة الأرقام بتتغير.']),
       ('البيانات جاية منين', ['واجهة UniProt، <a class="textlink" href="https://rest.uniprot.org/uniprotkb/P04637" rel="noopener">rest.uniprot.org</a>، من غير مفتاح.',
        'صفحات السجلات على uniprot.org فيها تاريخ المراجعة والمراجع.',
        'الإحداثيات التجريبية من RCSB PDB، سجل واحد مرتبط لكل سجل، وأول موديل من السلاسل المودعة. وموديل AlphaFold بيتقرا من نسخة RCSB من AlphaFold DB، برخصة CC BY 4.0.'])])),
 dict(key='homzdoctor', icon='homzdoctor', js='homzdoctor.js',
   en=dict(name='HomzDoctor', cat='Case intake', short='One sentence becomes a case: screened for warning signs, read, and put in front of a clinician.',
     eyebrow='One field', h1='HomzDoctor', lede='Write what is happening in one sentence, in your own words. This page reads it, checks it against a fixed list of emergency warning signs, and builds the case a clinician will review. If it matches a warning sign it says so at the top and tells you to get emergency help now.',
     tags=['One field', 'Reads the sentence'], t=dict(demo_title='Case intake', app_note='The intake form and the clinician page are in English and Arabic only. Everything else on this page is in your language.', offline='offline · sample',
        age_label='Age band', age1='0–1', age2='2–11', age3='12–17', age4='18–64', age5='65+',
        sex_label='Sex', sex_f='Female', sex_m='Male', sex_n='Rather not say',
        main_label='Main concern', main_ph='knee pain when climbing stairs', dur_label='How long',
        choose='Choose one', d1='Under 24 hours', d2='1–7 days', d3='1–4 weeks', d4='Longer than a month',
        onset_label='How it started', onset_sudden='Suddenly', onset_gradual='Gradually', sev_label='How bad',
        worse_label='Worse with', better_label='Better with', symptoms_label='Anything else going on',
        sym1='Fever', sym2='Cough', sym3='Swelling', sym4='Rash', sym5='Dizziness', sym6='Vomiting', sym7='Unusual tiredness',
        meds_label='Medicines taken now', meds_ph='Name, dose and how often, one per line',
        drug_list_label='Medicine name suggestions',
        drug_note='Names only. A product dictionary from the U.S. FDA <bdi dir="ltr">openFDA</bdi> drug directory, snapshot <bdi dir="ltr">{coverage}</bdi>. This is not clinical guidance: no dosing, no indications, no interactions, no advice, and nothing here is checked against this case. Brand names are U.S. ones; Egyptian trade names differ, so read the box. <bdi dir="ltr">openFDA</bdi> states its data is not validated for clinical decisions. <bdi dir="ltr">openFDA</bdi> data is public domain under <bdi dir="ltr">CC0 1.0</bdi>, which is what lets us publish it. <bdi dir="ltr">RxCUI</bdi> codes courtesy of the U.S. National Library of Medicine; <bdi dir="ltr">NLM</bdi> is not responsible for this product and does not endorse it.',
        allergy_label='Allergies', history_label='Long-term conditions',
        have_label='What you already have', h1='Photos', h2='Lab or test results', h3='A list of medicines', h4='Past history',
        build='Build summary', reset='Reset', out_title='Summary to hand over', copy='Copy summary', print='Print',
        more='More details', more_note='sex, onset, symptoms',
        save_case='Save this case', cases_title='Saved cases', cases_note='Saved in this browser only, up to ten cases. Opening one fills the form again.', cases_download='Download all cases'),
     notes=[('What this does', ['Turns the answers into one ordered summary a clinician can read in a few seconds.',
        'This public demonstration sends the fictional sentence to the site server for a temporary check. It does not save a case. Do not enter real patient information.',
        'Names what is still missing, and ends with the questions to bring to the visit.',
        'The public demonstration does not keep a draft or case history after closing this page.',
        'Prints on one page for a paper hand-over.']),
       ('What it does not do', ['It does not diagnose, score severity or recommend treatment. It flags warning patterns from a fixed list and prepares the case for a clinician: decision support, not a diagnosis, and not a triage service.',
        'It is not a medical device and it is not a substitute for seeing a clinician.',
        'The example case is a sample; the form is the product.']),
       ('Where the data comes from', ['The answers you type. Nothing else. There is no external service behind this page.'])]),
     ar=dict(name='HomzDoctor', cat='استمارة حالة', short='جملة واحدة تبقى حالة: بتتفحص على علامات إنذار، وبتتقرا، وبتوصل للدكتور.',
     eyebrow='خانة واحدة', h1='HomzDoctor', lede='اكتب اللي بيحصل في جملة واحدة بكلامك. الصفحة بتقراها، وبتدوّر فيها على علامات إنذار من قايمة ثابتة، وبتجهّز الحالة اللي الدكتور هيراجعها. ولو لقيت علامة إنذار بتقولها فوق وبتقولك تطلب مساعدة طوارئ فورًا.',
     tags=['خانة واحدة', 'بتقرا الجملة'], t=dict(app_note='استمارة الحالة وصفحة الدكتور بالإنجليزي والعربي بس. باقي الصفحة بلغتك.', demo_title='استمارة الحالة', offline='أوفلاين · نموذج',
        age_label='الفئة العمرية', age1='٠‎–‎١', age2='٢‎–‎١١', age3='١٢‎–‎١٧', age4='١٨‎–‎٦٤', age5='+٦٥',
        sex_label='النوع', sex_f='أنثى', sex_m='ذكر', sex_n='مش عايز أقول',
        main_label='الشكوى الأساسية', main_ph='وجع في الركبة وقت طلوع السلالم', dur_label='بقالها قد إيه',
        choose='اختار واحدة', d1='أقل من ٢٤ ساعة', d2='من يوم لأسبوع', d3='من أسبوع لأربع أسابيع', d4='أكتر من شهر',
        onset_label='بدأت إزاي', onset_sudden='مرة واحدة', onset_gradual='بالراحة', sev_label='شدة الوجع',
        worse_label='بيزيد مع', better_label='بيخف مع', symptoms_label='في حاجة تانية',
        sym1='سخونية', sym2='كحة', sym3='تورم', sym4='طفح', sym5='دوخة', sym6='ترجيع', sym7='تعب غير معتاد',
        meds_label='أدوية بتاخدها دلوقتي', meds_ph='الاسم والجرعة وكل قد إيه، كل واحد في سطر',
        drug_list_label='اقتراحات أسماء أدوية',
        drug_note='أسماء بس. قاموس منتجات من دليل الأدوية بتاع إدارة الغذاء والدواء الأمريكية <bdi dir="ltr">openFDA</bdi>، نسخة <bdi dir="ltr">{coverage}</bdi>. ده مش إرشاد طبي: مفيش جرعات، ولا دواعي استعمال، ولا تداخلات، ولا نصايح، ومفيش حاجة هنا متطابقة مع الحالة دي. الأسماء التجارية أمريكية؛ الأسماء التجارية المصرية مختلفة، فاقرا العلبة. <bdi dir="ltr">openFDA</bdi> بتقول إن بياناتها مش متحققة عشان قرارات طبية. بيانات <bdi dir="ltr">openFDA</bdi> ملك عام تحت <bdi dir="ltr">CC0 1.0</bdi>، وده اللي بيسمح لنا ننشرها. أكواد <bdi dir="ltr">RxCUI</bdi> من المكتبة الوطنية الأمريكية للطب؛ <bdi dir="ltr">NLM</bdi> مش مسؤولة عن المنتج ده ومش بتوصي بيه.',
        allergy_label='حساسية', history_label='أمراض مزمنة',
        have_label='إيه اللي معاك دلوقتي', h1='صور', h2='تحاليل أو نتايج', h3='قايمة أدوية', h4='تاريخ مرضي',
        build='طلّع الملخّص', reset='إعادة', out_title='ملخّص للتسليم', copy='انسخ الملخّص', print='اطبع',
        more='تفاصيل أكتر', more_note='النوع، البداية، الأعراض',
        save_case='احفظ الحالة دي', cases_title='حالات محفوظة', cases_note='محفوظة في المتصفح ده بس، لحد عشر حالات. لما تفتح واحدة الاستمارة بترجع زي ما كانت.', cases_download='نزّل كل الحالات'),
     notes=[('الصفحة دي بتعمل إيه', ['بتحوّل الإجابات لملخّص مرتّب يقدر الطبيب يقراه في كام ثانية.',
        'العرض العام ده بيبعت الجملة الوهمية لسيرفر الموقع لفحص مؤقت، وما بيحفظش حالة. ما تدخلش أي بيانات مرضى حقيقية.',
        'بتسمّي الناقص، وبتخلّص بالأسئلة اللي تاخدها معاك للزيارة.',
        'العرض العام ما بيحتفظش بمسوّدة أو سجل حالات بعد قفل الصفحة.',
        'بتتطبع في صفحة واحدة لو محتاج تسلّمها ورق.']),
       ('الصفحة دي مش بتعمل إيه', ['مش بتشخّص ولا بتصنّف خطورة ولا بتقترح علاج. اللي بتعمله إنها تبيّن علامات الإنذار من قايمة ثابتة وتجهّز الحالة للدكتور: دعم للقرار، مش تشخيص، ومش خدمة فرز.',
        'مش جهاز طبي ومش بديل عن زيارة الطبيب.',
        'الحالة المعروضة نموذج؛ المنتج هو الاستمارة.']),
       ('البيانات جاية منين', ['الإجابات اللي بتكتبها. مش أكتر. مفيش خدمة خارجية ورا الصفحة دي.'])])),
 dict(key='procad', icon='procad', js='procad.js',
   en=dict(name='ProCAD', cat='Measurement from two radiographs', short='Open a dental mesh, or use the example, and measure it here.',
     eyebrow='Dental mesh measurement', h1='ProCAD', lede='An example tooth crown you can rotate with a finger, with dimensions measured from the mesh itself. The mesh is generated in the browser and labelled as an example.',
     tags=['In-browser 3D'], t=dict(demo_title='Example crown mesh', src='canvas 2D', badge='example mesh',
        alt='A rotating three-dimensional example tooth crown',
        zoom='Zoom', m1='Crown width', m2='Crown height', m3='Depth', m4='Triangles', m5='Mesh volume', m6='Surface area', ang_label='Angulation', ang_withheld='withheld', ang_reason='Angulation is not reported from this model: the mesh here is an example or comes from two radiographs, and neither carries a calibrated orientation, so an angulation figure would be invented. It is left out, not estimated.', unit_model='model units', unit_note='Model units, not millimetres; this model carries no absolute size.',
        reset='Reset view and slice', spin='Auto-rotate', hint='Drag to rotate, pinch or use the slider to zoom.',
        slice_label='Slice height', slice_exact='Or type a height in mm', slice_area='Area at the slice', slice_perim='Perimeter at the slice', slice_wd='Width × depth at the slice',
        closed_label='Mesh', units_label='Units', units='the file’s own — an STL carries no unit, so these are model units, not millimetres, unless the file declares them', export='Download measurements', export_why='The example is a worked example, not a measurement of your file. Open your own mesh and the download appears.',
        section_label='the cut, from above', section_alt='The cross-section of the mesh at the chosen height, seen from above',
        svg='Download the section as SVG',
        file_label='Open your own mesh', file_hint='An .stl or .obj file is read in this browser and never uploaded. Page views are counted anonymously, with no cookies.', example='Use the example',
        more='Slice and full measurements', more_note='slice, volume, area, export',
        verify='Run the benchmark on known shapes', verify_title='Benchmark: shapes with an exact answer',
        verify_note='This tests the page’s own arithmetic against two shapes whose answer is exact: a 20 mm cube and a 10 mm sphere. It says nothing about the accuracy of a file you open.'),
     notes=[('What this does', ['Draws a parametric crown mesh and measures it: bounding box, surface area, enclosed volume and triangle count.',
        'Opens your own .stl or .obj and measures that instead, then slices it at any height and reports the area and perimeter of the cut.',
        'Says whether the mesh is closed, because an open mesh has an approximate volume, and the numbers download as a text file.',
        'Rotates and zooms with touch, pointer or keyboard, and runs at phone frame rates without a library download.',
        'Every number on the page is computed from the mesh shown, not typed in.']),
       ('What it does not do', ['It is not a scanner and it does not read a patient\u2019s teeth. The example mesh is generated, and a file you open is measured as it is.',
        'Measurements are in millimetres of model space. They are not a clinical measurement, and a dentist\u2019s own software decides fit.',
        'No upload happens, so no scan leaves the device.']),
       ('Where the data comes from', ['Generated in this page by a small parametric surface function. The triangle, area and volume figures are computed from the vertices.'])]),
     ar=dict(name='ProCAD', cat='عارض أشكال ثلاثية الأبعاد', short='افتح مجسّم أسنان، أو استخدم المثال، وقيسه هنا.',
     eyebrow='قياس مجسّمات الأسنان', h1='ProCAD', lede='تاج سنة نموذجي تقدر تلفّه بصبعك، والمقاسات محسوبة من الشكل نفسه. الشكل بيتولّد جوه المتصفح ومكتوب عليه إنه نموذج.',
     tags=['ثلاثي الأبعاد في المتصفح'], t=dict(demo_title='شكل تاج نموذجي', src='كانفس ٢د', badge='شكل نموذجي',
        alt='تاج سنة ثلاثي الأبعاد بيلف',
        zoom='تكبير', m1='عرض التاج', m2='ارتفاع التاج', m3='العمق', m4='عدد المثلثات', m5='حجم الشكل', m6='مساحة السطح', ang_label='زاوية الميل', ang_withheld='محجوب', ang_reason='زاوية الميل مش بتتحسب من النموذج ده: المجسم هنا إما مثال أو جاي من صورتين أشعة، ومفيش فيهم اتجاه معاير، فأي رقم لزاوية الميل يبقى مُختلَق. بنسيبها من غير رقم، مش بنقدّرها.', unit_model='وحدات النموذج', unit_note='وحدات النموذج، مش ملليمترات؛ المجسم ده مفيهوش حجم مطلق.',
        reset='أعد الضبط للعرض والقطع', spin='لف تلقائي', hint='اسحب للف، اقرّب بصباعين أو بالشريط.',
        slice_label='ارتفاع القطع', slice_exact='أو اكتب الارتفاع بالمليمتر', slice_area='المساحة عند القطع', slice_perim='المحيط عند القطع', slice_wd='العرض × العمق عند القطع',
        closed_label='المجسم', units_label='الوحدة', units='وحدات الملف نفسه — ملف STL مفيهوش وحدة، فالأرقام دي وحدات النموذج مش ملليمترات، إلا لو الملف بيعلن وحدته', export='نزّل القياسات', export_why='المثال ده مثال محلول، مش قياس لملفك. افتح ملفك والتحميل هيظهر.',
        section_label='القطع من فوق', section_alt='مقطع المجسم على الارتفاع المختار، من فوق',
        svg='نزّل القطع SVG',
        file_label='افتح شكل من عندك', file_hint='ملف stl أو obj بيتقرا في المتصفح ومبيترفعش لأي مكان. عدد مرات فتح الصفحة بيتعدّ بشكل مجهول وبدون كوكيز.', example='استخدم المثال',
        more='القطع والقياسات الكاملة', more_note='القطع والتصدير',
        verify='شغّل المقارنة على أشكال معروفة', verify_title='مقارنة: أشكال إجابتها مضبوطة',
        verify_note='الشكلين مبنيين من نفس نوع المثلثات اللي الصفحة بتقيس بيها أي ملف. الكرة المبنيّة من مثلثات مسطّحة بتطلع أصغر شوية، والفرق ده هو مقدار قرب المجسم من الانحناء.'),
     notes=[('الصفحة دي بتعمل إيه', ['بترسم شكل تاج محسوب رياضيًا وبتقيسه: الأبعاد، مساحة السطح، الحجم، وعدد المثلثات.',
        'بتفتح ملف stl أو obj من عندك وتقيسه هو، وتقطعه على أي ارتفاع وتقول مساحة ومحيط القطع.',
        'بتقول لو المجسم مقفول ولا لأ، لأن المجسم المفتوح حجمه تقديري، والأرقام بتتنزّل في ملف نصي.',
        'بيلف وبيتقرّب باللمس أو الماوس أو الكيبورد، وبيشتغل بسرعة على الموبايل من غير تحميل مكتبة.',
        'كل رقم في الصفحة محسوب من الشكل المعروض، مش مكتوب بالإيد.']),
       ('الصفحة دي مش بتعمل إيه', ['مش ماسح ضوئي ومش بيقرا أسنان حد. الشكل النموذجي متولّد، والملف اللي بتفتحه بيتقاس زي ما هو.',
        'المقاسات بالمليمتر في مساحة النموذج، ومش قياس إكلينيكي، وبرنامج الطبيب هو اللي بيحكم على المطابقة.',
        'مفيش رفع لأي ملف، فأي سكان بيفضل على الجهاز.']),
       ('البيانات جاية منين', ['بتتولّد في الصفحة دي بدالة سطح بسيطة. أرقام المثلثات والمساحة والحجم محسوبة من رؤوس الشكل.'])])),
 dict(key='customs', icon='customs', js='customs.js',
   en=dict(name='Customs Compass', cat='Egyptian tariff lookup', short='Type a code, paste a product link, or describe the goods, and read the published import rate.',
     eyebrow='Trade and customs', h1='Customs Compass', lede='Type a commodity code, paste a product link, or describe the goods in your own words: the page reads whichever you give it, shows the published rate with its publisher and the date it was read, and works out the customs value from invoice, freight and insurance. Add the lines of a shipment to one worksheet and take it away as a CSV. The charges and the total are worked out for Egypt only; no checkout.',
     tags=['Official data', 'Published rates'], t=dict(comp_title='What the border takes', demo_title='Tariff worksheet', src='customs.gov.eg',
        code_label='Commodity code', code_ph='Choose a verified code', code_hint='Only lines read from the published tariff.',
        ask_label='What are you importing?',
        ask_ph='A code, a link, or the product in your own words — for example: wireless earbuds, 40 dollars, from China',
        ask_go='Read it',
        ask_photo='Upload a photo',
        ask_photo_hint='A photo cannot show what the goods are made of.',
        ask_photo_confirm='If this is the goods, confirm and the amount is worked out for this line.',
        ask_photo_line='Recognised from a photograph: {code} — {desc}.',
        ask_photo_yes='This is the goods',
        ask_photo_no='Not this one',
        ask_photo_pick='Pick the line that matches the goods, or type what it is made of.',
        ask_photo_fail='That file could not be read. Try another photograph.',
        ask_hint='One box — a code, a product link or a description in words — and “Read it” shows the published rate for that line, and for Egypt the customs value from what you enter; the duty itself comes from the declaration and the assessment, not from this page.',
        ask_line='Tariff line',
        ask_desc='Published description',
        ask_estimate='What the border takes',
        ask_reading='Reading it…',
        ask_nolink='That link could not be read: the shop does not answer a request from a server, which is true of AliExpress and Temu. Paste the product title or description you can see on the page and it will read that instead.',
        ask_noanswer='That could not be read as a product. Describe it in words, with the material or the use, and it will try again.',
        ask_choice='Several published lines fit that. Pick one:',
        ask_offline='The reading service did not answer. The code search below still works.',
        ask_country_ready='This country is not priced yet. Its published rates are below; the money is Egypt only for now, because only Egypt has every component a total needs.',
        dest_label='Importing country',
        eg_note='Egypt: 8,868 commodity codes across 97 chapters, carrying 19,303 published rate rows, from the Egyptian Customs Authority, retrieved 17 December 2026. A lookup opens the authority’s own page. Egypt, the United States, Australia, the European Union, the United Kingdom and Canada are in the catalogue.',
        comp_duty='Import duty', comp_vat='VAT',
        scope_as_published='as published', scope_most_favoured_nation='most-favoured-nation',
        loaded_note='Loaded: {n} in {chapters}. Read on {eff}. {extract}. Each rate below carries its own origin, effective date and status, with the publisher and the licence.',
        loaded_partial_note='Loaded so far: {n} in {chapters}, and the rest of the schedule is not read yet. Release effective {eff}. {extract}. Each rate below carries its own origin, effective date and status, with the publisher and the licence.',
        source_tag='Source tag <bdi dir="ltr">{tag}</bdi>.',
        extract_dated='Extract from the published tariff taken {date} at {time}',
        extract_headings='Headings covered: {list}',
        extract_chapters='Chapters covered: {list}',
        extract_named='Published extract: {tag}',
        chapter_not_covered='Chapter {chapter} is not in this store, which holds {n} lines across chapters {chapters}. That is our coverage, not a statement about the tariff: a code outside it is not covered here, and no rate is substituted.',
        not_loaded_title='No schedule loaded for this country',
        not_loaded_body='We have not loaded an official schedule for {country} yet, and we do not show an HS6 rate we may not publish.',
        prefix_note='The duty is set at the eight-digit line {code}; that is the rate shown.',
        no_desc='No description for this line in this extract; the code is the publisher\u2019s identifier.',
        not_found='That code is not in the loaded chapter. No rate is substituted for it.',
        cite_label='Citation',
        store_hint='Type a code, or describe the goods and press “Read it”.',
     drug_list_label='Medicine name suggestions',
     drug_note='Names only. A product dictionary from the U.S. FDA <bdi dir="ltr">openFDA</bdi> drug directory, snapshot <bdi dir="ltr">{coverage}</bdi>. This is not clinical guidance: no dosing, no indications, no interactions, no advice, and nothing here is checked against this case. Brand names are U.S. ones; Egyptian trade names differ, so read the box. <bdi dir="ltr">openFDA</bdi> states its data is not validated for clinical decisions. <bdi dir="ltr">openFDA</bdi> data is public domain under <bdi dir="ltr">CC0 1.0</bdi>, which is what lets us publish it. <bdi dir="ltr">RxCUI</bdi> codes courtesy of the U.S. National Library of Medicine; <bdi dir="ltr">NLM</bdi> is not responsible for this product and does not endorse it.',
     drug_none='No name in the dictionary starts with that. Type it as free text; a product missing from the dictionary is not evidence it does not exist.',
        inv='Invoice value', frt='Freight', ins='Insurance',
        fx_label='Currency',
        fx_reading='Reading the rate\u2026',
        fx_read='read {time}',
        fx_cif='Customs value = {v} EGP, converted at 1 {base} = {rate} EGP.',
        fx_caveat='A reference rate. A declaration uses the rate the authority sets on the day you declare, so the declared value can differ.',
        fx_fail='The live rate could not be read, so the value was not converted. Try again, or enter the value in EGP.',
        rate_title='Published rate for this code', r_code='Code', r_desc='Description', r_rate='Ordinary import rate', r_eff='Gazette effective from', r_seen='Rate read on',
        r_rate_pref='Preferential rate', total_all_markets='(all markets)', confirm_q='You typed words, so this line was matched for you: {code} — {desc}. Is that what you are importing?', confirm_yes='Yes, that is the line', confirm_no='No, that is not the line', excl_title='What this estimate does not cover', estimate_kind='An estimate from the published line. It is not a declaration and it is not a ruling.', sheet_local='Saved in this browser only, on this device. Clear it with the button below when you are done.', sheet_unknown='Market unknown (saved before the sheet recorded markets)', save_failed='This browser refused to save the worksheet, so the line is only on this screen. Download the CSV to keep it.', cleared_all='Worksheet cleared on this device.', bad_number='That is not a number I can use: enter an amount in digits, up to two decimals, not negative.', too_large='That amount is larger than this page will price: the limit is 1,000,000,000.', other_format='That amount is written in another country\u2019s number format. On this page write it like {example}.', rates_one='published rate', rates_many='published rates', r_rate_col2='Column 2 rate (non-normal trade relations)', regime_mfn='General (MFN)', regime_col2='Column 2 (non-normal trade relations)', regime_pref='Preferential', regime_add='Additional duty', r_origin='Origin scope', r_status='Status', r_eff_store='Effective from',
        origin_only='{scope} only', origin_all='All origins', in_force='In force', not_in_force='Not yet in force, from {date}',
        value_title='Customs value (CIF)', value_note='invoice, freight, insurance', v_inv='Invoice', v_frt='Freight', v_ins='Insurance', v_cif='Customs value',
        no_duty='Egypt only. The charges and the total are worked out from the published components on the line. Australia, the European Union and the United States show published rates and no money.',
        missing_title='What a declaration still needs',
        m1='Commercial invoice with the exporter\u2019s details', m2='Bill of lading or airway bill', m3='Packing list with quantities and weights',
        m4='Certificate of origin for any preferential rate', m5='A classification you can defend, not just a heading', download='Line note downloaded.', download_btn='Download this line\u2019s note (.txt)',
        add_line='Add this line', sheet_title='Worksheet', s_total='Total customs value', s_count='Lines',
        sheet_note='Customs value only. The charges and the total are worked out for Egypt; other countries show published rates and no money.',
        s_csv='Download the worksheet (CSV)', s_clear='Clear worksheet',
),
     notes=[('What this does', ['Reads the published import rate for a commodity code from the six schedules loaded here: Egypt, 8,868 codes carrying 19,303 published rates across 97 chapters; the United States, 14,415 codes carrying 37,295 published rates across 98 chapters; Australia, 7,654 codes carrying 9,992 published rates across 96 chapters; the European Union, 9,439 conventional-duty rates across 97 chapters; the United Kingdom, 900,665 lines across 98 chapters; and Canada, 177,954 lines across 98 chapters, the 2026 schedule (the Canadian 2027 schedule takes effect on 1 January 2027 and is not used before then). Each rate carries its own origin scope, status and effective date, with the publisher and the licence it is reused under, and a preferential rate appears only where the authority publishes one, labelled as preferential. Where a schedule prints more than one column for a code, each column is shown under its own name: on a United States line the ordinary rate is the General (MFN) rate, the agreement rate is Special, and Column 2 is the rate for non-normal trade relations.',
        'Adds invoice, freight and insurance to give the customs value, and shows the arithmetic it used.',
        'Keeps the checklist of what a real declaration still needs, on screen, while you fill the numbers.',
        'Collects several lines into one worksheet with the total customs value, and downloads it as a CSV a spreadsheet opens.']),
       ('What it does not do', ['Money is worked out for Egypt only. Egypt\u2019s total combines the published import duty, VAT, schedule tax, fixed charges and the state development levy, each on the base the line states for it, and the page lists what that total does not cover. Australia, the European Union, the United States, the United Kingdom and Canada show published rates and no money, because a total needs every component and those schedules do not carry them here.',
        'No payment step and no simulated checkout.',
        'It is not affiliated with the Egyptian Customs Authority, the U.S. International Trade Commission, or any government body, and it is not a classification opinion.']),
       ('Where the data comes from', ['Egypt: Egyptian Customs Authority tariff, <a class="textlink" href="https://customs.gov.eg/Services/Tarif?type=1" rel="noopener">customs.gov.eg</a>, retrieved 17 December 2026, 8,868 codes carrying 19,303 published rates across 97 chapters. An official document under Egyptian Intellectual Property Law No. 82 of 2002, Article 141, republished whole, in the authority\u2019s own order, with no selection of ours and no claim of rights in it. 28 lines print VAT only and 8 print neither duty nor VAT, and no rate is claimed for those. Agreement rates, table tax and the fee lines printed beside a line are not loaded. Official lookup in Arabic and English: <a class="textlink" href="https://www.nafeza.gov.eg/ar/tariff" rel="noopener">nafeza.gov.eg/ar/tariff</a>.',
        'United States: Harmonized Tariff Schedule of the United States, 2026 Revision 24, effective 1 January 2026, 14,415 lines across 98 chapters, carrying 37,295 published rates (column 2, MFN and preferential printed separately), from the U.S. International Trade Commission. A federal government publication, no copyright claimed in the United States under 17 U.S.C. 105. Chapter 99 lines without a rate of their own are counted and not published, and statistical suffixes inherit their parent line\u2019s rate.',
        'Australia: Australian Border Force Working Tariff, Schedule 3, retrieved 17 December 2026, 7,654 codes carrying 9,992 published rates across 96 chapters (chapter 77 is reserved and has no page). Published by the Australian Border Force, Department of Home Affairs, and reused under Creative Commons Attribution 3.0 Australia per the Department of Home Affairs copyright notice, attributed as "Australian Government Department of Home Affairs". Logos, the Commonwealth Coat of Arms and third-party material are excluded. Preferential rates appear only where the schedule prints them, with their own origin scope.',
        'European Union: Combined Nomenclature 2026, conventional duty, Commission Implementing Regulation (EU) 2025/1926 (OJ L 2025/1926, 31 October 2025), in force 1 January 2026, 9,439 published rates across 97 chapters, from the European Commission, Directorate-General for Taxation and Customs Union. Reused under the Commission reuse policy (Decision 2011/833/EU), standard licence CC BY 4.0, with acknowledgement. National VAT and excise are not part of the schedule and are not shown.'])]),
     ar=dict(name='بوصلة الجمارك', cat='التعريفة المصرية', short='اكتب كود، الزق لينك منتج، أو اوصف السلعة، واقرا سعر استيرادها المنشور.',
     eyebrow='التجارة والجمارك', h1='بوصلة الجمارك', lede='اكتب بند سلعي، الزق لينك منتج، أو اوصف السلعة بكلامك: الصفحة بتقرا اللي انت بتحطه، وبتعرض السعر المنشور مع الناشر وتاريخ القراءة، وبتحدد القيمة الجمركية من الفاتورة والشحن والتأمين. ضيف بنود الشحنة في ورقة عمل واحدة ونزّلها CSV. الرسوم والإجمالي بيتحسبوا لمصر بس؛ مفيش دفع.',
     tags=['بيانات رسمية', 'أسعار منشورة'], t=dict(comp_title='اللي الحدود بتاخده', demo_title='ورقة عمل التعريفة', src='customs.gov.eg',
        code_label='البند السلعي', code_ph='اختار بند متحقَّق منه', code_hint='البنود اللي اتقرا سعرها من التعريفة المنشورة بس.',
        ask_label='بتستورد إيه؟',
        ask_ph='كود، أو لينك، أو وصف المنتج بكلامك — مثلاً: سماعات بلوتوث، 40 دولار، من الصين',
        ask_go='اقراها',
        ask_photo='ارفع صورة',
        ask_photo_hint='الصورة مش هتوضح اللي البضاعة مصنوعة منه.',
        ask_photo_confirm='لو دي البضاعة، أكد وهحسب المبلغ على البند ده.',
        ask_photo_line='اتعرف عليها من صورة: {code} — {desc}.',
        ask_photo_yes='دي البضاعة',
        ask_photo_no='مش دي',
        ask_photo_pick='اختار البند اللي يطابق البضاعة، أو اكتب هي مصنوعة من إيه.',
        ask_photo_fail='الملف ده مقروش. جرب صورة تانية.',
        ask_hint='خانة واحدة — كود، أو لينك منتج، أو وصف بكلامك — واضغط «اقراها» فالصفحة بتعرض السعر المنشور للبند، ولمصر القيمة الجمركية من اللي بتدخله؛ الجمارك نفسها بتتحدد من الإقرار والتقييم، مش من الصفحة دي.',
        ask_line='البند الجمركي',
        ask_desc='الوصف المنشور',
        ask_estimate='اللي الحدود بتاخده',
        ask_reading='بيدوّر…',
        ask_nolink='اللينك ده مقروش: الموقع مش بيرد على طلب من سيرفر، وده حال علي إكسبريس وتيمو. الصق اسم المنتج أو وصفه اللي شايفه في الصفحة وهو هيقرا ده بداله.',
        ask_noanswer='ده مقروش كمنتج. اوصفه بالكلام، بالخامة أو الاستخدام، وهو هيحاول تاني.',
        ask_choice='أكتر من بند منشور ينطبق على ده. اختار واحد:',
        ask_offline='خدمة القراية مردّتش. البحث بالكود تحت لسه شغال.',
        ask_country_ready='البلد ده لسه مش محسوب. رسومه المنشورة تحت؛ الفلوس لمصر بس دلوقتي، لأن مصر هي اللي كل مكوّنات الإجمالي فيها.',
        dest_label='بلد الاستيراد',
        eg_note='مصر: التعريفة المنشورة كاملة، ٨٨٦٨ بند في ٩٧ فصل، فيهم ١٧٧٠٠ سعر منشور، من مصلحة الجمارك المصرية، اتقرت في ١٧ ديسمبر ٢٠٢٦. الاستعلام بيفتح صفحة المصلحة نفسها. مصر وأمريكا وأستراليا والاتحاد الأوروبي وبريطانيا وكندا في الكتالوج.',
     comp_duty='ضريبة الوارد', comp_vat='ضريبة القيمة المضافة',
     scope_as_published='كما نُشر', scope_most_favoured_nation='الدولة الأولى بالرعاية',
        loaded_note='محمّل: {n} في {chapters}. متقرا في {eff}. {extract}. كل رسم تحت بييجي مع منشأه وتاريخ سريانه وحالته، والناشر والرخصة.',
        loaded_partial_note='محمّل لحد دلوقتي: {n} في {chapters}، والباقي من التعريفة لسه ما اتقراش. الإصدار ساري من {eff}. {extract}. كل رسم تحت بييجي مع منشأه وتاريخ سريانه وحالته، والناشر والرخصة.',
        source_tag='وسم المصدر <bdi dir="ltr">{tag}</bdi>.',
        chapter_not_covered='الفصل {chapter} مش في المخزن ده، اللي فيه {n} بند في الفصول {chapters}. دي تغطيتنا، مش كلام عن التعريفة: أي كود براها مش مغطّى هنا، ومش بنحط رسم بديل.',
        not_loaded_title='لا توجد جدولة محمّلة لهذا البلد',
        not_loaded_body='لم نحمّل جدولة رسمية لـ{country} بعد، ولن نعرض بند HS6 قد لا يُسمح لنا بنشره.',
        prefix_note='الرسم معرّف عند البند {code} من ثمانية أرقام، وهو ما نعرضه.',
        no_desc='لا يوجد وصف لهذا البند في هذه النسخة؛ الكود هو المعرّف المنشور.',
        not_found='البند مش موجود في الفصل المحمّل. مش بنحط رسم بديل.',
        cite_label='الاستشهاد',
        store_hint='اكتب كود، أو اوصف البضاعة، وبعدين دوس «اقراها».',
     drug_list_label='اقتراحات أسماء أدوية',
     drug_note='أسماء بس. قاموس منتجات من دليل الأدوية بتاع إدارة الغذاء والدواء الأمريكية <bdi dir="ltr">openFDA</bdi>، نسخة <bdi dir="ltr">{coverage}</bdi>. ده مش إرشاد طبي: مفيش جرعات، ولا دواعي استعمال، ولا تداخلات، ولا نصايح، ومفيش حاجة هنا متطابقة مع الحالة دي. الأسماء التجارية أمريكية؛ الأسماء التجارية المصرية مختلفة، فاقرا العلبة. <bdi dir="ltr">openFDA</bdi> بتقول إن بياناتها مش متحققة عشان قرارات طبية. بيانات <bdi dir="ltr">openFDA</bdi> ملك عام تحت <bdi dir="ltr">CC0 1.0</bdi>، وده اللي بيسمح لنا ننشرها. أكواد <bdi dir="ltr">RxCUI</bdi> من المكتبة الوطنية الأمريكية للطب؛ <bdi dir="ltr">NLM</bdi> مش مسؤولة عن المنتج ده ومش بتوصي بيه.',
     drug_none='مفيش اسم في القاموس بيبدأ بكده. اكتبه نص عادي؛ منتج مش موجود في القاموس مش معناه إنه مش موجود.',
        inv='قيمة الفاتورة', frt='الشحن', ins='التأمين',
        fx_label='العملة',
        fx_reading='بيقرا سعر الصرف…',
        fx_read='اتقرا {time}',
        fx_cif='القيمة الجمركية = {v} جنيه، محوّلة على 1 {base} = {rate} جنيه.',
        fx_caveat='ده سعر مرجعي. الإقرار بيستخدم السعر اللي الجهة بتحدده يوم التخليص، فالقيمة المعلنة ممكن تختلف.',
        fx_fail='سعر الصرف الحي مقروش، فالمبلغ ما اتحولش. جرّب تاني، أو اكتب المبلغ بالجنيه.',
        rate_title='السعر المنشور للبند ده', r_code='البند', r_desc='الوصف', r_rate='سعر الاستيراد العادي', r_eff='الجريدة سارية من', r_seen='السعر اتقرا في',
        r_rate_pref='سعر تفضيلي', total_all_markets='(كل الأسواق)', confirm_q='كتبت كلام، فالبند ده اتطابق معاك: {code} — {desc}. هو ده اللي بتستورده؟', confirm_yes='أيوه، ده البند', confirm_no='لأ، ده مش البند', excl_title='التقدير ده مش مغطي إيه', estimate_kind='تقدير من البند المنشور. مش إقرار ومش رأي في التصنيف.', sheet_local='محفوظة في المتصفح ده بس، على الجهاز ده. امسحها بالزرار اللي تحت لما تخلص.', sheet_unknown='بلد غير معروف (محفوظة قبل ما الورقة تسجل البلد)', save_failed='المتصفح رفض يحفط ورقة العمل، فالبند على الشاشة بس. نزّل الـ CSV عشان تحتفظ بيه.', cleared_all='ورقة العمل اتمسحت من الجهاز ده.', bad_number='ده مش رقم أقدر أستخدمه: اكتب مبلغ بأرقام، بحد أقصى رقمين عشريين، ومش سالب.', too_large='المبلغ ده أكبر من اللي الصفحة بتحسبه: الحد الأقصى ١٬٠٠٠٬٠٠٠٬٠٠٠.', other_format='المبلغ ده مكتوب بصيغة رقم بلد تانية. اكتبه هنا بالشكل ده {example}.', rates_one='سعر منشور', rates_many='أسعار منشورة', r_rate_col2='سعر العمود ٢ (دول مش ليها علاقات تجارية طبيعية)', regime_mfn='الدولة الأولى بالرعاية (MFN)', regime_col2='العمود ٢ (دول مش ليها علاقات تجارية طبيعية)', regime_pref='تفضيلية', regime_add='رسم إضافي', r_origin='نطاق المنشأ', r_status='الحالة', r_eff_store='تاريخ السريان',
        origin_only='{scope} فقط', origin_all='كل المناشئ', in_force='ساري', not_in_force='لم يسري بعد، من {date}',
        value_title='القيمة الجمركية (سيف)', value_note='الفاتورة، الشحن، التأمين', v_inv='الفاتورة', v_frt='الشحن', v_ins='التأمين', v_cif='القيمة الجمركية',
        no_duty='مصر بس. الرسوم والإجمالي بيتحسبوا من المكوّنات المنشورة على البند. أستراليا والاتحاد الأوروبي وأمريكا وبريطانيا وكندا بيعرضوا الأسعار المنشورة من غير فلوس.',
        missing_title='الإقرار لسه محتاج إيه',
        m1='فاتورة تجارية ببيانات المصدّر', m2='بوليصة شحن أو بوليصة جوية', m3='قايمة تعبئة بالكميات والأوزان',
        m4='شهادة منشأ لأي سعر تفضيلي', m5='تصنيف تقدر تدافع عنه، مش مجرد بند', download='مذكرة البند اتنزّلت.', download_btn='نزّل مذكرة البند (نص)',
        add_line='ضيف البند ده', sheet_title='ورقة العمل', s_total='إجمالي القيمة الجمركية', s_count='عدد البنود',
        sheet_note='القيمة الجمركية بس. الرسوم والإجمالي بيتحسبوا لمصر؛ باقي البلاد بتعرض الأسعار المنشورة من غير فلوس.',
        s_csv='نزّل ورقة العمل (CSV)', s_clear='فضّي الورقة',
),
     notes=[('الصفحة دي بتعمل إيه', ['بتقرا سعر الاستيراد المنشور لبند سلعي من الست جداول المحمّلة هنا: مصر، ٨٨٦٨ كود فيهم ١٩٣٠٣ سعر منشور في ٩٧ فصل؛ وأمريكا، ١٤٤١٥ كود فيهم ٣٧٢٩٥ سعر منشور في ٩٨ فصل؛ وأستراليا، ٧٦٥٤ كود فيهم ٩٩٩٢ سعر منشور في ٩٦ فصل؛ والاتحاد الأوروبي، ٩٤٣٩ سعر رسم جمركي في ٩٧ فصل؛ وبريطانيا، ٩٠٠٦٦٥ بند في ٩٨ فصل؛ وكندا، ١٧٧٩٥٤ بند في ٩٨ فصل، جدول ٢٠٢٦ (جدول كندا ٢٠٢٧ بيبدأ في ١ يناير ٢٠٢٧ ومش مستخدم قبله). كل سعر معاه نطاق منشأه وحالته وتاريخ سريانه، مع الناشر والرخصة اللي بيتعاد استخدامه تحتها، والسعر التفضيلي بيظهر بس لما الجهة تنشره، ومكتوب عليه تفضيلي. ولما الجدول يطبع أكتر من عمود لنفس الكود، كل عمود بيظهر باسمه: في البند الأمريكي السعر العادي هو عمود ١ (الدول الطبيعية)، وسعر الاتفاقيات هو العمود الخاص، والعمود ٢ هو سعر الدول اللي مش ليها علاقات تجارية طبيعية.',
     'بتجمع الفاتورة والشحن والتأمين لطلوع القيمة الجمركية، وبتعرض الحسبة اللي استخدمتها.',
     'بتحفظ قايمة اللي الإقرار الحقيقي لسه محتاجه، على الشاشة، وانت بتكتب الأرقام.',
     'بتجمّع كذا بند في ورقة عمل واحدة بإجمالي القيمة الجمركية، وبتنزّلها CSV بيفتح في أي جدول.']),
    ('الصفحة دي مش بتعمل إيه', ['الفلوس بتتحسب لمصر بس. إجمالي مصر بيجمع ضريبة الوارد وضريبة القيمة المضافة وضريبة الجدول والرسوم الثابتة ورسم تنمية الموارد المالية للدولة، كل واحد على الأساس اللي البند بيقوله، والصفحة بتوضح اللي الإجمالي ده مش مغطيه. أستراليا والاتحاد الأوروبي وأمريكا وبريطانيا وكندا بيعرضوا الأسعار المنشورة من غير فلوس، لأن الإجمالي محتاج كل المكوّنات والجداول دي مش شايلة المكوّنات هنا.',
     'مفيش خطوة دفع ولا محاكاة دفع.',
     'مش تابعة لمصلحة الجمارك المصرية ولا للجنة التجارة الدولية الأمريكية ولا لأي جهة حكومية، ومش رأي في التصنيف.']),
    ('البيانات جاية منين', ['مصر: تعريفة مصلحة الجمارك المصرية، <a class="textlink" href="https://customs.gov.eg/Services/Tarif?type=1" rel="noopener">customs.gov.eg</a>، اتقرت في ١٧ ديسمبر ٢٠٢٦، ٨٨٦٨ كود فيهم ١٩٣٠٣ سعر منشور في ٩٧ فصل. مستند رسمي بموجب قانون حماية الملكية الفكرية المصري رقم ٨٢ لسنة ٢٠٠٢، المادة ١٤١، منشور تاني بالكامل، بترتيب المصلحة نفسها، من غير أي اختيار مننا ومن غير أي مطالبة بحقوق فيه. ٢٨ بند فيهم ضريبة قيمة مضافة بس و٨ من غير جمارك ولا ضريبة قيمة مضافة، ومفيش سعر بنقوله عنهم. أسعار الاتفاقيات وضريبة الجدول وبنود الرسوم المطبوعة جانب البند مش محمّلة. الاستعلام الرسمي بالعربي والإنجليزي: <a class="textlink" href="https://www.nafeza.gov.eg/ar/tariff" rel="noopener">nafeza.gov.eg/ar/tariff</a>.',
     'أمريكا: الجدول المنسّق للتعريفة الجمركية الأمريكية، مراجعة ٢٠٢٦ رقم ٢٤، ساري من ١ يناير ٢٠٢٦، ١٤٤١٥ بند في ٩٨ فصل، فيهم ٣٧٢٩٥ سعر منشور (العمود ٢، والدولة الأولى بالرعاية، والتفضيلي، كل واحد لوحده)، من لجنة التجارة الدولية الأمريكية. منشور حكومي فيدرالي، مفيش حقوق نشر مطالب بيها في أمريكا بموجب 17 U.S.C. 105. بنود الفصل ٩٩ اللي ملهاش سعر خاص بتتحسب ومش بتتنشر، واللواحق الإحصائية بتاخد سعر بندها الأصلي.',
     'أستراليا: تعريفة هيئة الجمارك الأسترالية العاملة، الجدول ٣، اتقرت في ١٧ ديسمبر ٢٠٢٦، ٧٦٥٤ كود فيهم ٩٩٩٢ سعر منشور في ٩٦ فصل (الفصل ٧٧ محجوز ومفيش له صفحة). منشورة من هيئة الجمارك الأسترالية، وزارة الشؤون الداخلية، وبيتعاد استخدامها بموجب CC BY 3.0 AU حسب إشعار حقوق النشر بتاع الوزارة، مع النسبة لـ "Australian Government Department of Home Affairs". الشعارات وشعار الكومنولث ومواد الأطراف التالتة مش داخلة. الأسعار التفضيلية بتظهر بس لما الجدول ينشرها، بنطاق منشأ بتاعها.',
     'الاتحاد الأوروبي: التسمية المنسقة ٢٠٢٦، الرسم الجمركي التقليدي، لائحة التنفيذ (EU) 2025/1926 (الجريدة الرسمية L 2025/1926، ٣١ أكتوبر ٢٠٢٥)، سارية من ١ يناير ٢٠٢٦، ٩٤٣٩ سعر منشور في ٩٧ فصل، من المفوضية الأوروبية، المديرية العامة للضرائب والجمارك. بيتعاد استخدامها بموجب سياسة إعادة الاستخدام بتاعة المفوضية (القرار 2011/833/EU)، الرخصة القياسية CC BY 4.0، مع الإشارة للمصدر. ضريبة القيمة المضافة الوطنية والرسوم الداخلية مش جزء من الجدول ومش معروضة.'])]))]

NAV_LABEL = {'customs': {'en': 'Customs', 'ar': 'الجمارك', 'es': 'Aduanas', 'de': 'Zoll',
                          'fr': 'Douane', 'ru': 'Таможня', 'hi': 'सीमा शुल्क',
                          'zh-hans': '海关'}}
NAV = {'en': dict(projects='Projects', sources='Sources', home='Home', theme='Toggle theme', skip='Skip to content', back='All projects'),
       'ar': dict(projects='المشاريع', sources='المصادر', home='الرئيسية', theme='تبديل الوضع', skip='تخطى للمحتوى', back='كل المشاريع', about='عن الأداة')}
NAV['en']['about'] = 'About this tool'
SAMPLE_SUFFIX = {'en': 'sample form', 'ar': 'استمارة نموذج', 'es': 'formulario de muestra',
                 'de': 'Musterformular', 'fr': 'formulaire d’exemple', 'ru': 'образец формы',
                 'hi': 'नमूना फ़ॉर्म', 'zh-hans': '表单样例'}

FOOTER = {
 'en': 'Working tools by Mina Gayid. Not affiliated with any government body. No clinical claim, no binding duty estimate, no payment.',
 'ar': 'أدوات شغالة من عمل مينا جايد. مش تابعة لأي جهة حكومية. مفيش ادعاء إكلينيكي، ولا تقدير جمركي ملزم، ولا دفع.',
}
# The shared footer says "no clinical claim", which is true of the medical pages and reads
# as somebody else's sentence on a customs page: a first-time visitor reading the bottom of
# Customs Compass was told there is no clinical claim, on a tool that never made one. Each
# project keeps its own footer line where the shared one would be wrong, in every language
# the site serves, rather than editing the shared sentence and changing five other sites.
PROJECT_FOOTER = {
 'customs': {
   'en': 'Working tools by Mina Gayid. Not affiliated with any government body. No binding duty estimate, no payment.',
   'ar': 'أدوات شغالة من عمل مينا جايد. مش تابعة لأي جهة حكومية. مفيش تقدير جمركي ملزم، ومفيش دفع.',
   'es': 'Herramientas de trabajo de Mina Gayid. Sin relación con ningún organismo público. Ninguna estimación aduanera vinculante y ningún pago.',
   'de': 'Arbeitswerkzeuge von Mina Gayid. Mit keiner Behörde verbunden. Keine verbindliche Zollschätzung, keine Zahlung.',
   'fr': 'Des outils de travail de Mina Gayid. Sans lien avec un organisme public. Aucune estimation douanière opposable, aucun paiement.',
   'ru': 'Рабочие инструменты Мины Гайид. Не связаны с каким-либо государственным органом. Никакой обязательной таможенной оценки, никакой оплаты.',
   'hi': 'Mina Gayid के बनाए काम के औज़ार। किसी सरकारी निकाय से संबद्ध नहीं। कोई बाध्यकारी सीमा शुल्क अनुमान नहीं, कोई भुगतान नहीं।',
   'zh-hans': 'Mina Gayid 制作的工作工具。与任何政府机构无关。不提供具有约束力的关税估算，不涉及付款。',
 },
 # One footer line, and only that. The per-feature notices are a separate patch
 # (genopedia-feature-notices); this file does not carry them.
 # The sentence is dot's eight-locale copy of 28 December 11:15, verbatim in all
 # eight, with one departure: the attribution clause, "Working tools by Mina
 # Gayid." and its translations, is kept in front of it. dot's copy neither
 # repeats nor removes that clause; it is kept because authorship is not a claim
 # about the tool, and it is flagged on the receipt so dot can reverse it.
 # Nothing else is in the line: no affiliation claim, no payment promise, no list
 # of sources, no paste or upload claim.
 'genopedia': {
   'en': "Working tools by Mina Gayid. Public reference results link to published sources. This tool is not validated for clinical diagnosis. Do not submit identifiable patient data. Some features query external sources; check the feature's notice.",
   'ar': 'أدوات شغالة من عمل مينا جايد. نتائج المراجع العامة مرتبطة بمصادر منشورة. لم يتم التحقق من صلاحية هذه الأداة للتشخيص السريري. لا تدخل بيانات مرضى تكشف هويتهم. تستعلم بعض الوظائف من مصادر خارجية؛ راجع تنبيه الوظيفة.',
   'es': 'Herramientas de trabajo de Mina Gayid. Los resultados de referencias públicas enlazan a fuentes publicadas. Esta herramienta no está validada para el diagnóstico clínico. No introduzca datos identificables de pacientes. Algunas funciones consultan fuentes externas; consulte el aviso de la función.',
   'de': 'Arbeitswerkzeuge von Mina Gayid. Öffentliche Referenzergebnisse verlinken auf veröffentlichte Quellen. Dieses Werkzeug ist nicht für klinische Diagnosen validiert. Geben Sie keine identifizierbaren Patientendaten ein. Einige Funktionen fragen externe Quellen ab; beachten Sie den jeweiligen Hinweis.',
   'fr': 'Des outils de travail de Mina Gayid. Les résultats de référence publics renvoient à des sources publiées. Cet outil n’est pas validé pour le diagnostic clinique. Ne saisissez pas de données permettant d’identifier un patient. Certaines fonctions interrogent des sources externes ; consultez leur notice.',
   'ru': 'Рабочие инструменты Мины Гайид. Результаты поиска по открытым справочным данным содержат ссылки на опубликованные источники. Этот инструмент не валидирован для клинической диагностики. Не вводите данные, позволяющие идентифицировать пациентов. Некоторые функции обращаются к внешним источникам; см. уведомление соответствующей функции.',
   'hi': 'Mina Gayid के बनाए काम के औज़ार। सार्वजनिक संदर्भ परिणाम प्रकाशित स्रोतों से जुड़े हैं। यह उपकरण नैदानिक निदान के लिए सत्यापित नहीं है। रोगी की पहचान बताने वाला डेटा दर्ज न करें। कुछ सुविधाएँ बाहरी स्रोतों से जानकारी लेती हैं; संबंधित सूचना देखें।',
   'zh-hans': 'Mina Gayid 制作的工作工具。公共参考结果链接到已发表的来源。本工具未经临床诊断验证。请勿提交可识别患者身份的数据。部分功能会查询外部来源；请查看相应功能的提示。',
 },
}

# The clinician door carries two labels, because it is two different doors depending on the
# deployment. On a clinic deployment it opens a sign-in, which is what the label has always said.
# On a deployment with no clinic store it opens the queue the pipeline builds from one fictional
# sentence, and there is no sign-in to make: the label said "Clinician sign-in" over a page that
# asked for nothing, which a visitor read in the first minute. The page's own script reads which
# deployment it is on and puts the right label on, in the reader's language.
CLINIC_OPEN = {
 'en': 'Clinician queue', 'ar': 'طابور الدكتور',
 'de': 'Warteschlange für Ärztinnen und Ärzte', 'fr': 'File du soignant',
 'es': 'Cola del médico', 'ru': 'Очередь врача',
 'hi': 'चिकित्सक कतार', 'zh-hans': '医生队列',
}

# Buttons that leave the page for a service page of its own. Those pages are
# English, so every language points at the same URL and only the label changes.
CTA = {
 'en': {'homzdoctor': ('Open the case service', 'Clinician sign-in'), 'procad': ('Build a shape from two radiographs',)},
 'ar': {'homzdoctor': ('افتح خدمة الحالات', 'دخول الدكتور'), 'procad': ('صورتين إشعة لشكل ثلاثي الأبعاد',)},
 'de': {'homzdoctor': ('Fallservice öffnen', 'Anmeldung für Ärztinnen und Ärzte'), 'procad': ('Zwei Röntgenbilder zu einer Form',)},
 'fr': {'homzdoctor': ('Ouvrir le service de dossiers', 'Connexion soignant'), 'procad': ('Deux radiographies vers une forme',)},
 'ru': {'homzdoctor': ('Открыть сервис случаев', 'Вход для врачей'), 'procad': ('Два снимка в одну форму',)},
 'hi': {'homzdoctor': ('केस सेवा खोलें', 'चिकित्सक साइन-इन'), 'procad': ('दो रेडियोग्राफ़, एक फ़ॉर्म',)},
 'zh-hans': {'homzdoctor': ('打开病例服务', '医生登录'), 'procad': ('两张 X 光片变一个形状',)},
}

# A page can be held back in one language while its shape is still moving. The
# Innovator page is getting a feature-extraction and claim-checking flow, so
# Hindi waits for that UI and comes back with the other languages afterwards.
FROZEN = {'hi': ('innovator',), 'zh-hans': ('innovator',)}


def serves(lang, path):
    """Whether this language tree carries a page, given FROZEN holds."""
    return path.strip('/') not in FROZEN.get(lang, ())
SRC = {'innovator': 'api.crossref.org', 'genopedia': 'rest.uniprot.org', 'homzdoctor': '', 'procad': '', 'customs': 'customs.gov.eg'}
SRC = {'innovator': 'api.crossref.org · api.openalex.org · export.arxiv.org · api.datacite.org · api.semanticscholar.org · ebi.ac.uk/europepmc', 'genopedia': 'rest.uniprot.org', 'homzdoctor': '', 'procad': '', 'customs': 'customs.gov.eg'}

# ---------------------------------------------------------------- languages
# English is the default tree at the root, every other language sits under its
# own prefix. The pilot added Spanish; LANGS is the one list that decides which
# trees are built, which alternates each page advertises and what the switcher
# offers.
LANGS = ('en', 'ar', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans')

# The languages the credential screens are read in. The account pages are generated for these and
# for no others, so this is the list the copy catalogue has to cover - not the site's eight. The
# catalogue checker reads this line rather than a list of its own, because a checker with its own
# idea of which locales a page serves either passes on nothing or fails on pages it never saw.
ACCOUNT_LANGS = ('en', 'ar')

# Cloudflare Web Analytics. The site was created with auto_install false, so Cloudflare injects
# nothing: this snippet is the only way the beacon reaches a page, and it reaches a page only by
# being named here. The rule is exact match on the served path - no wildcard, no prefix - so a
# route added later cannot inherit the beacon by accident. The count is 57: the two robotic pages
# came out on 22 December when the page was unpublished, which is the same owner's later word.
# Out on purpose, and they exist: the clinician app and clinic, the visit checklist, the lab and
# anatomy pages in every language, /procad/scan/, and the six account screens in English and
# Arabic. The other locale account routes are 404, not pages, so they are not listed at all.
# The token the beacon posts with is the site's TOKEN, not its tag. Cloudflare's own snippet for
# atlasworkbench.pages.dev carries site_token 9cc18a32d0e340ff85e0e9d86bc487ee while the site's tag
# is b994731f7a3d48bfba7b6a87623cdc48, and this line used to carry the tag. A beacon posting an
# unrecognised token is ingested as nothing, which is what two hours of zeros after a working load
# looked like: not a lack of visitors, but a token the endpoint could not match.
BEACON_TOKEN = '9cc18a32d0e340ff85e0e9d86bc487ee'
BEACON_SNIPPET = (
    '<script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
    "data-cf-beacon='{\"token\":\"" + BEACON_TOKEN + "\"}'></script>")
BEACON_PATHS = frozenset(['/', '/sources/',
    # The hub in each language is the hub: the list that named the hub once named the
    # English one, and a German reader landing on /de/ was not counted. Added 22 December
    # after the QA pass found /ar/ carrying no beacon.
    '/ar/', '/de/', '/es/', '/fr/', '/hi/', '/ru/', '/zh-hans/', '/innovator/', '/genopedia/', '/homzdoctor/', '/procad/', '/customs/', '/dentaloop/', '/ar/innovator/', '/ar/genopedia/', '/ar/homzdoctor/', '/ar/procad/', '/ar/customs/', '/ar/dentaloop/', '/de/innovator/', '/de/genopedia/', '/de/homzdoctor/', '/de/procad/', '/de/customs/', '/de/dentaloop/', '/es/innovator/', '/es/genopedia/', '/es/homzdoctor/', '/es/procad/', '/es/customs/', '/es/dentaloop/', '/fr/innovator/', '/fr/genopedia/', '/fr/homzdoctor/', '/fr/procad/', '/fr/customs/', '/fr/dentaloop/', '/hi/innovator/', '/hi/genopedia/', '/hi/homzdoctor/', '/hi/procad/', '/hi/customs/', '/hi/dentaloop/', '/ru/innovator/', '/ru/genopedia/', '/ru/homzdoctor/', '/ru/procad/', '/ru/customs/', '/ru/dentaloop/', '/zh-hans/innovator/', '/zh-hans/genopedia/', '/zh-hans/homzdoctor/', '/zh-hans/procad/', '/zh-hans/customs/', '/zh-hans/dentaloop/'])

# Eight of the 57 are written by build-atlas.py from committed static trees, not here: the eight
# DentaLoop landings. They are named once, so the count in one place still adds up, and
# build-atlas.py asserts it delivered the beacon to each of them.
BEACON_STATIC = frozenset(
    ['%sdentaloop/' % p for p in ('/', '/ar/', '/de/', '/es/', '/fr/', '/hi/', '/ru/', '/zh-hans/')])


def beacon(text, served):
    """The page with the analytics beacon, or the page untouched. Exact path, nothing else."""
    if served not in BEACON_PATHS:
        return text
    assert text.count('</head>') == 1, served
    return text.replace('</head>', BEACON_SNIPPET + '\n</head>', 1)

# Every language after English and Arabic ships as scripts/atlas_<code>.py and
# is merged in below; this tuple is the only place the list is written down.
LOCALE_MODULES = ('es', 'de', 'fr', 'ru', 'hi', 'zh-hans')
LANG_LABEL = {'en': 'English', 'ar': 'العربية', 'es': 'Español', 'de': 'Deutsch',
              'fr': 'Français', 'ru': 'Русский', 'hi': 'हिन्दी', 'zh-hans': '简体中文'}
# The control's accessible name contains the visible text, so voice control and
# screen readers agree on what to call it.
LANG_ARIA = {'en': 'Language: English', 'ar': 'اللغة: العربية', 'es': 'Idioma: Español',
             'de': 'Sprache: Deutsch', 'fr': 'Langue : français', 'ru': 'Язык: русский',
             'hi': 'भाषा: हिन्दी', 'zh-hans': '语言：简体中文'}
# Names of the languages as they are written inside a sentence of each language,
# so a page never has to spell the list out by hand and never goes stale.
LANG_NAMES = {
 'en': {'en': 'English', 'ar': 'Arabic', 'es': 'Spanish', 'de': 'German', 'fr': 'French', 'ru': 'Russian', 'hi': 'Hindi', 'zh-hans': 'Chinese (Simplified)'},
 'ar': {'en': 'الإنجليزية', 'ar': 'العربية', 'es': 'الإسبانية', 'de': 'الألمانية', 'fr': 'الفرنسية', 'ru': 'الروسية', 'hi': 'الهندية', 'zh-hans': 'الصينية'},
 'es': {'en': 'inglés', 'ar': 'árabe', 'es': 'español', 'de': 'alemán', 'fr': 'francés', 'ru': 'ruso', 'hi': 'hindi', 'zh-hans': 'chino'},
 'de': {'en': 'Englisch', 'ar': 'Arabisch', 'es': 'Spanisch', 'de': 'Deutsch', 'fr': 'Französisch', 'ru': 'Russisch', 'hi': 'Hindi', 'zh-hans': 'Chinesisch'},
 'fr': {'en': 'anglais', 'ar': 'arabe', 'es': 'espagnol', 'de': 'allemand', 'fr': 'français', 'ru': 'russe', 'hi': 'hindi', 'zh-hans': 'chinois'},
 'ru': {'en': 'английском', 'ar': 'арабском', 'es': 'испанском', 'de': 'немецком', 'fr': 'французском', 'ru': 'русском', 'hi': 'хинди', 'zh-hans': 'китайском'},
 'hi': {'en': 'अंग्रेज़ी', 'ar': 'अरबी', 'es': 'स्पेनिश', 'de': 'जर्मन', 'fr': 'फ़्रेंच', 'ru': 'रूसी', 'hi': 'हिन्दी', 'zh-hans': 'चीनी'},
 'zh-hans': {'en': '英语', 'ar': '阿拉伯语', 'es': '西班牙语', 'de': '德语', 'fr': '法语', 'ru': '俄语', 'hi': '印地语', 'zh-hans': '简体中文'},
}
LIST_AND = {'en': 'and', 'ar': 'و', 'es': 'y', 'de': 'und', 'fr': 'et', 'ru': 'и', 'hi': 'और', 'zh-hans': '和'}


def lang_list(lang):
    """The languages the site ships, named inside a sentence of one language."""
    names = [LANG_NAMES[lang][other] for other in LANGS]
    if lang == 'ar':
        return names[0] + ''.join(' و' + n for n in names[1:])
    if len(names) == 1:
        return names[0]
    return ', '.join(names[:-1]) + ' ' + LIST_AND[lang] + ' ' + names[-1]


def fill(text, lang):
    """Replace the two language tokens a page may carry."""
    return text.replace('{LANGS}', lang_list(lang)).replace('{NLANGS}', str(len(LANGS)))

def pref(lang):
    """URL prefix for a language tree; English lives at the root."""
    return '' if lang == 'en' else '/' + lang



# The robotic write-up answers in all eight languages now, so it joins the site navigation.
# The label is written here rather than in each locale module because the page itself is not
# one of PROJECTS: it is a committed tree the generator never renders.
ROBOTIC_LABEL = {'en': 'Robotic surgery', 'ar': 'جراحة روبوتية', 'es': 'Cirugía robótica',
                 'de': 'Robotische Chirurgie', 'fr': 'Chirurgie robotique',
                 'ru': 'Робохирургия', 'hi': 'रोबोटिक सर्जरी', 'zh-hans': '机器人手术'}

def nav_items(lang):
    pre = pref(lang)
    items = [(pre + '/' + p['key'] + '/',
              NAV_LABEL.get(p['key'], {}).get(lang) or p[lang]['name'], None) for p in PROJECTS]
    # DentaLoop is a committed shell rather than a generated project, so it is not in
    # PROJECTS; it belongs in the navigation all the same, in every language.
    items.append((pre + '/dentaloop/', 'DentaLoop', None))
    # Robotic surgery is off the navigation while it is unpublished (22 December, his call).
    items.append((pre + '/sources/', NAV[lang]['sources'], None))
    return items

def chrome(lang, active, body, title, desc, path, extra_head='', noindex=False, langs=None, footer_extra=''):
    t = NAV[lang]
    # A project's own footer line where the shared one would say something untrue of it.
    _slug = path.strip('/').split('/')[0]
    footer_line = PROJECT_FOOTER.get(_slug, {}).get(lang) or FOOTER[lang]
    dir_ = 'rtl' if lang == 'ar' else 'ltr'
    nav = ''
    nav_current = ''                     # the hub is not one of the projects, so it names no page
    for href, label, icon in nav_items(lang):
        cur = ' aria-current="page"' if href == active else ''
        if cur:
            nav_current = label          # the closed control names the set and the page you are on
        ic = I[icon] if icon else ''
        nav += f'<li><a href="{href}"{cur}>{ic}<span>{label}</span></a></li>'
    nav_page = f'<span class="nav-disc-page">{nav_current}</span>' if nav_current else ''
    foot_links = ''.join(
        '<li><a href="%s">%s</a></li>' % (href, label) for href, label, _icon in nav_items(lang))
    canon = SITE + pref(lang) + path
    lang_items = ''.join(
        '<li><a href="%s%s" hreflang="%s" lang="%s"%s><span>%s</span>%s</a></li>'
        % (pref(other), path, other, other,
           ' aria-current="true"' if other == lang else '',
           LANG_LABEL[other], I['check'] if other == lang else '')
        for other in (langs or LANGS))
    # A way in from the site itself. Only the sites that have a credential screen, and only
    # the two languages that screen is written in; the rest link here in English.
    # The slug is the site, not the language. On /de/procad/ the first segment of the path is
    # the language, and reading that as the site is how the chip came to exist in English only.
    _seg = [s for s in (active or '').strip('/').split('/') if s]
    if _seg and _seg[0] in LANGS:
        _seg = _seg[1:]
    slug = _seg[0] if _seg else ''
    signin = ''
    if slug in ('innovator', 'genopedia', 'customs', 'procad', 'homzdoctor', 'dentaloop'):
        # The label is in the reader's language even though the screen is English or Arabic:
        # a Spanish page that offers "Sign in" in English hides the way in behind a word the
        # reader may not know, and a login must never be hidden behind a language.
        label = SIGNIN_LABEL.get(lang, 'Sign in')
        target = ('/ar' if lang == 'ar' else '') + '/' + slug + '/account/'
        # Shipped hidden: the header must not advertise a sign-in that cannot work. The
        # script below reveals it only when the deployment reports a bound account store.
        signin = '<a class="chip-link" id="nav-signin" href="%s" hidden>%s</a>' % (target, label)
    signin_script = ('<script src="/site/signin.js?v=%s" defer></script>' % V) if signin else ''
    switch = ('<details class="langs"><summary class="chip-link" aria-label="%s">'
              '<span>%s</span>%s</summary><ul class="langs-list">%s</ul></details>'
              % (LANG_ARIA[lang], LANG_LABEL[lang], I['chev'], lang_items))
    alternates = ''.join(
        f'<link rel="alternate" hreflang="{other}" href="{SITE}{pref(other)}{path}">\n'
        for other in (langs or LANGS))
    alternates += f'<link rel="alternate" hreflang="x-default" href="{SITE}{path}">'
    robots = '<meta name="robots" content="noindex, nofollow">' if noindex else ''
    return f'''<!doctype html>
<html lang="{lang}" dir="{dir_}" data-page="{active}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{canon}">
{alternates}
{robots}
<meta name="theme-color" content="#0f6b52" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0c1512" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:type" content="website"><meta property="og:site_name" content="Atlas Workbench">
<meta property="og:title" content="{html.escape(title)}"><meta property="og:description" content="{html.escape(desc)}">
<meta property="og:url" content="{canon}"><meta property="og:image" content="{SITE}/og/atlas-workbench.png">
<meta name="twitter:card" content="summary_large_image">
<script src="/site/theme.js?v={V}"></script>
<link rel="stylesheet" href="/site/site.css?v={V}">
<script src="/site/site.js?v={V}" defer></script>
<script src="/site/webmcp.js?v={V}" defer></script>
{signin_script}
{extra_head}
</head>
<body{'' if active in ('/', '/ar/') else ' class="sub"'}>
<a class="skip" href="#main">{t['skip']}</a>
<header class="top"><div class="wrap top-in">
  <a class="wordmark" href="{pref(lang)}/"><img class="brand-mark" src="/favicon-48.png" alt="" width="28" height="28" decoding="async"><span>Atlas Workbench</span></a>
  <div class="top-tools">
    {signin}
    {switch}
    <button class="icon-btn" id="theme-toggle" type="button" aria-label="{t['theme']}" title="{t['theme']}">{I['moon']}{I['sun']}</button>
  </div>
</div>
<nav class="navbar atlas-project-nav" aria-label="{t['projects']}"><details class="nav-disclosure"><summary><span class="nav-disc-kind">{t['projects']}</span>{nav_page}</summary><div class="wrap"><ul>{nav}</ul></div></details><div class="wrap"><ul>{nav}</ul></div></nav></header>
<main id="main" tabindex="-1">
{body}
</main>
<footer class="site"><div class="wrap">
  <ul class="foot-links">
    <li><a href="{pref(lang)}/">{t['projects']}</a></li>
    {foot_links}
  </ul>
  <p class="fine">{footer_line}{footer_extra}</p>
</div></footer>
</body></html>'''

# ---------------------------------------------------------------- home copy
HOME = {
 'en': dict(title='Atlas Workbench · six projects on one workbench',
   desc='Six working tools: a Crossref literature search, UniProt protein records, a structured case intake, tooth measurement from two radiographs, an Egyptian tariff worksheet, and a dental lab loop for crowns.',
   h1='Six working tools, and what each one takes and gives back.',
   lede='Each card names the input it accepts and the result you can take away.',
   p1='<b>3</b> live public sources', p2='{NLANGS} languages',
   list_h='Pick a tool', open='Open',
   more_h='How this is built', less_h='What is not built',
   f1h='Sources on screen', f1p='Every number names the register it came from, with the date it was read.',
   f2h='Limits in writing', f2p='Each tool says what it does not do. The Customs worksheet gives an estimate, not a customs decision.',
   f3h='No dead ends', f3p='Search returns records, forms return a summary, the viewer returns measurements.',
   n1='<strong>No payments.</strong> There is no checkout, no card form and no simulated release anywhere on this site.',
   n4='<strong>No government link.</strong> Atlas Workbench is not affiliated with the Egyptian Customs Authority or any other public body.',
   sixth='A sixth project, DentaLoop, is an early shell and says so: the render is real, the production line is not built yet. <a href="/dentaloop/">Open DentaLoop</a>.'),
 'ar': dict(title='Atlas Workbench · ستة مشاريع على منضدة واحدة',
   desc='ست أدوات للبحث وفحص ملفات السكان وعرض المجسّمات وتحضير حالة تجريبية وتقدير الجمارك.',
   h1='ست أدوات شغالة، وكل واحدة بتاخد إيه وبتدي إيه.',
   lede='كل بطاقة بتقولك المدخل اللي بتقبله والنتيجة اللي تاخدها.',
   p1='<b>٣</b> مصادر عامة شغالة', p2='{NLANGS} لغات',
   list_h='اختار أداة', open='افتح',
   more_h='الموقع مبني إزاي', less_h='اللي مش مبني',
   f1h='المصدر على الشاشة', f1p='كل رقم بيقول جه من أنهي سجل، مع تاريخ القراءة.',
   f2h='الحدود مكتوبة', f2p='كل أداة بتقول هي مش بتعمل إيه. ورقة الجمارك بتديك تقدير، مش قرار جمركي.',
   f3h='مفيش طريق مسدود', f3p='البحث بيرجّع سجلات، الاستمارة بترجّع ملخّص، والعارض بيرجّع مقاسات.',
   n1='<strong>مفيش دفع.</strong> مفيش صفحة دفع ولا فورم كارت ولا إفراج محاكى في الموقع كله.',
   n4='<strong>مفيش صلة حكومية.</strong> Atlas Workbench مش تابع لمصلحة الجمارك المصرية ولا لأي جهة عامة تانية.',
   sixth='فيه مشروع سادس، DentaLoop، نسخة أولية وبيقول كده: الرندر حقيقي، لكن خط الإنتاج نفسه لسه مش مبني. <a href="/ar/dentaloop/">افتح DentaLoop</a>.')}

from atlas_tool_io import tool_io

def home_page(lang):
    h = HOME[lang]; pre = pref(lang)
    rows = ''
    for p in PROJECTS:
        d = p[lang]
        rows += f'''<li><a href="{pre}/{p['key']}/">
  <span class="ico">{I[p['icon']]}</span>
  <span class="tl-main"><b>{d['name']}</b>{tool_io(lang, p['key'])}</span>
  <span class="chev">{I['arrow']}</span>
</a></li>'''
    rows += f'''<li><a href="{pre}/dentaloop/">
  <span class="ico">{I['arrow']}</span>
  <span class="tl-main"><b>DentaLoop</b>{tool_io(lang, 'dentaloop')}</span>
  <span class="chev">{I['arrow']}</span>
</a></li>'''
    body = f'''<div class="wrap">
<section class="hero home">
  <h1>{h['h1']}</h1>
  <p class="lede">{h['lede']}</p>
  <div class="hero-meta"><span class="pill"><span class="dot"></span>{h['p1']}</span><span class="pill">{fill(h['p2'], lang)}</span></div>
</section>
<section class="band" style="padding-top:6px">
  <h2 class="visually-hidden">{h['list_h']}</h2>
  <ul class="tool-list">{rows}</ul>
</section>
<section class="band" style="padding-top:0">
  <details class="about"><summary>{h['more_h']}</summary><div class="about-body">
    <div class="grid3">
      <div class="feat"><span class="n">01</span><h3>{h['f1h']}</h3><p>{h['f1p']}</p></div>
      <div class="feat"><span class="n">02</span><h3>{h['f2h']}</h3><p>{h['f2p']}</p></div>
      <div class="feat"><span class="n">03</span><h3>{h['f3h']}</h3><p>{h['f3p']}</p></div>
    </div>
  </div></details>
  <details class="about" style="margin-top:10px"><summary>{h['less_h']}</summary><div class="about-body">
    <div class="notes" style="border:0;padding:0;background:none"><ul><li>{h['n1']}</li><li>{h['n4']}</li></ul></div>
  </div></details>
</section>
</div>'''
    return chrome(lang, pref(lang) + '/', body, h['title'], h['desc'], '/')

# ---------------------------------------------------------------- i18n for demo scripts
I18N = {
 'innovator': {
   'en': dict(searching='Searching publication sources…', results='{n} records', none='No records matched. Try a broader topic or widen the dates.',
     failed='Crossref did not answer. Check the connection and try again.', offline='No connection. Crossref needs the network.',
     dateorder='The start date is after the end date.', attach='Add to dossier', added='In dossier', remove='Remove',
     copy='Dossier copied.', copyfail='Copy failed. Select the text and copy it by hand.', dossier_empty='Nothing in the dossier yet.',
     took='{n} ms', download='Dossier downloaded.', downloadname='atlas-innovator-dossier.txt',
     count='{n} in dossier', need='Type a topic first.', records='records', absShow='Abstract', absHide='Less',
     log_title='Search log', from_label='from', cut_label='to', mode_title='title only', cited='cited {n}',
     logcopy='Log copied.', logclear='Log cleared.', removed='Removed from the dossier.', log_run='Run again',
     csvdone='Dossier downloaded as CSV.', csvname='atlas-innovator-dossier.csv',
     risdone='Dossier downloaded as RIS.', risname='atlas-innovator-dossier.ris',
     doi_found='That DOI is one record, shown below.',
     retry='Try again',
     search_slow='No answer in {n} seconds. The publication sources did not reply in time, so nothing is shown.',
     search_failed='The search did not come back. The publication sources did not answer. Try again.',
     pd_need='Describe the invention first.', pd_writing='Writing the draft… {n}s', pd_waking='The model is waking up. Trying again in {n}s…',
     pd_ready='Draft ready in {n}s.', pd_serving='Served by {s}.', pd_done='Check every sentence before you use it.',
     pd_english='The model reads English only. Write the brief in English.', pd_long='Keep the brief under 4000 characters.',
     pd_failed='The draft did not come back. Try again.', pd_slow='The model took too long. Try again.',
     pd_offline='No connection. The draft needs the network.',
     date_conflict_line='the registers disagree on this date, so none is printed as agreed', prec_day='day', prec_month='month', prec_year='year', prec_label='precision', date_conflict='the registers disagree on this date', date_unknown='no publication date in the record', state_retracted='retracted: the register reports this finding was withdrawn', state_corrected='corrected: the register reports a correction to this record', ris_note='In the RIS file, M3 (document kind) is empty when the register did not send a kind; the kind is usually the last part of the publication number, such as B1 in EP0328049B1.', src_answered='answered', src_no_answer='did not answer', src_line='Registers on this search', pick_meta='Metadata only: no readable text, so it cannot be selected', pick_retracted='Retracted, so it cannot be selected',
     pick='Select', pick_one='Select {s}', sel_count='{n} selected', sel_none='Tick results to combine them.',
     sel_max='Eight records at a time. Untick one first.', more='Show more', oa='open access copy',
     src_matches='{n} matches', src_returned='{n} on this page', src_failed='did not answer ({s})',
     results_sources='{n} sources answered', results_source_one='1 source answered',
     cc_running='Reading {n} records, then writing the concepts...',
     cc_cost='Pressing this sends {n} records and {chars} characters to one model, which writes three to five concepts in a single call. That call comes out of this site’s free model allowance, which is shared and resets once a day at 02:00 Cairo. This page cannot read how much of it is left. If it is spent, the answer says so and nothing is written.',
     cc_send_preview='Sending {n} records and {chars} characters of text; {k} of them are longer than one record may send, so the end is left out.',
     iv_doi_outside='This record is dated {d}, outside the range you set. It is shown because you asked for it by its number.',
     cc_ready='{n} concepts, built from the ticked prior art.',
     cc_failed='The concepts did not come back. Try again.',
     cc_no_model='The model is not bound to this deployment, so no concepts were written.',
     cc_no_text='These records do not have open full text or an abstract this page can read, so no concept was written. Tick records that have full text, or search again.',
     cc_dropped='{n} concept(s) were dropped because they cited none of the ticked records or were incomplete.',
     cc_based='Built from the prior art above',
     cc_novelty='Novelty not assessed. Freedom to operate not assessed.',
     cc_steps='Build steps', cc_use='Where it is used', cc_parts='Parts',
     cc_schematic='Illustrative schematic. Not to scale. Not a manufacturing drawing.',
     cc_sch_alt='Schematic of the parts named in this concept',
     cc_sources='What the model read', cc_full='full text', cc_abs='abstract only', cc_none='no text found',
     cc_chars='{n} characters', cc_figs='Figures in the source article', cc_fig_open='open figure',
     cc_warn='This concept uses novelty wording. It is not a novelty finding.',
     cc_img_alt='Generated illustration of {s}', cc_img_loading='Drawing an illustration of this concept...',
     cc_img_note='A generated illustration. Not to scale. Not a drawing of the actual device.',
     cc_img_unavailable='The image service is not available today. The labelled schematic is shown instead.',
     cc_img_allowance='The free image allowance for today is used. The labelled schematic is shown instead.',
     iv_interp='Searching for: {s}', iv_interp_done='Searched for: {s}', iv_from_sentence='the words that carry meaning from what you wrote',
     iv_doi='That is a DOI. Opening its record: {s}',
     iv_link_unread_short='the link could not be read, so its words were searched',
     iv_index_checked='Checked at {t}; nothing on the EPO register under this wording.', iv_index_pending='The register needs about a minute for wording it has not read before, so nothing from this visit was kept. Try fewer words, or come back later.',
     doi_missing='No register holds the DOI {s}. Check the number, or paste the article’s link instead.',
     reason_not_found='no record for this DOI',
     iv_patent='That looks like a patent number. Patents are not searched on this page; open it in the register instead.',
     iv_patent_short='No search was run: patents are not searched on this page.',
     iv_future='{n} records were left out because the registry gives them a publication date in the future.',
     tk_h='Talk it through',
     tk_lede='Say the idea in your own words, by typing or by voice. It asks what it still needs, you answer, and when the idea is settled it writes the whole invention with a picture.',
     tk_ph='Describe the idea, or answer its question',
     tk_send='Send',
     tk_mic='Speak',
     tk_compose='Write the whole invention',
     tk_thinking='Thinking...',),
   'ar': dict(searching='بندوّر في فهارس الأبحاث…', results='{n} سجل', none='مفيش سجلات مطابقة. جرّب موضوع أوسع أو وسّع التواريخ.',
     failed='Crossref مجاوبش. اتأكد من الاتصال وجرّب تاني.', offline='مفيش اتصال. Crossref محتاج نت.',
     dateorder='تاريخ البداية بعد تاريخ النهاية.', attach='ضيف للملف', added='في الملف', remove='شيل',
     copy='اتنسخ الملف.', copyfail='النسخ فشل. اختار النص وانسخه بالإيد.', dossier_empty='الملف فاضي لسه.',
     took='{n} مللي ثانية', download='الملف اتنزّل.', downloadname='atlas-innovator-dossier.txt',
     count='{n} في الملف', need='اكتب موضوع الأول.', records='سجل', absShow='الملخص', absHide='أقل',
     log_title='سجل البحث', from_label='من', cut_label='لحد', mode_title='العنوان بس', cited='اتستشهد بيه {n} مرة',
     logcopy='اتنسخ السجل.', logclear='السجل اتمسح.', removed='اتشال من الملف.', log_run='شغّله تاني',
     csvdone='الملف اتنزّل CSV.', csvname='atlas-innovator-dossier.csv',
     risdone='الملف اتنزّل RIS.', risname='atlas-innovator-dossier.ris',
     doi_found='الـ DOI ده سجل واحد، ومعروض تحت.',
     retry='جرّب تاني',
     search_slow='مفيش رد في {n} ثانية. فهارس الأبحاث ما ردّتش في الوقت، فمفيش حاجة معروضة.',
     search_failed='البحث مجاش. فهارس الأبحاث ما ردّتش. جرّب تاني.',
     pd_need='اوصف الاختراع الأول.', pd_writing='بيكتب المسوّدة… {n} ثانية', pd_waking='الموديل بيصحى. هيجرّب تاني بعد {n} ثانية…',
     pd_ready='المسوّدة جاهزة في {n} ثانية.', pd_serving='شغّال من {s}.', pd_done='راجع كل جملة قبل ما تستخدمها.',
     pd_english='الموديل بيقرا إنجليزي بس. اكتب الوصف بالإنجليزي.', pd_long='خلّي الوصف أقل من ٤٠٠٠ حرف.',
     pd_failed='المسوّدة مجتش. جرّب تاني.', pd_slow='الموديل خد وقت أطول من اللازم. جرّب تاني.',
     pd_offline='مفيش اتصال. المسوّدة محتاجة نت.',
     date_conflict_line='السجلات مختلفة على التاريخ ده، فمفيش تاريخ معروض كإنه متفق عليه', prec_day='يوم', prec_month='شهر', prec_year='سنة', prec_label='الدقة', date_conflict='السجلات مختلفة على التاريخ ده', date_unknown='مفيش تاريخ نشر في السجل', state_retracted='مسحوبة: السجل بيقول إن النتيجة دي اتسحبت', state_corrected='مصحّحة: السجل بيقول فيه تصحيح للسجل ده', ris_note='في ملف RIS، خانة M3 (نوع المستند) بتكون فاضية لما السجل مبيبعتش نوع؛ النوع غالبًا آخر جزء من رقم النشر، زي B1 في EP0328049B1.', src_answered='ردّ', src_no_answer='مجاوبش', src_line='السجلات في البحث ده', pick_meta='ميتاداتا بس: مفيش نص مقروء، فمش ممكن تختاره', pick_retracted='مسحوبة، فمش ممكن تختارها',
     pick='اختار', pick_one='اختار {s}', sel_count='{n} متختار', sel_none='أشّر على نتايج عشان تجمعها.',
     sel_max='تمانية سجلات في المرة. شيل علامة واحد الأول.', more='اعرض أكثر', oa='نسخة مفتوحة',
     src_matches='{n} نتيجة', src_returned='{n} في الصفحة دي', src_failed='مجاوبش ({s})',
     results_sources='{n} مصدر ردّ', results_source_one='مصدر واحد ردّ',
     cc_running='بقرا {n} سجل، وبعدين بكتب الأفكار...',
     cc_cost='الضغط على الزرار ده بيبعت {n} سجل و{chars} حرف لموديل واحد، وهو بيكتب من تلاتة لخمسة أفكار في نداء واحد. النداء ده بيتخصم من سماحية الموديل المجانية بتاعة الموقع، وهي مشتركة وبتتجدد مرة في اليوم الساعة 02:00 بتوقيت القاهرة. الصفحة دي مش قادرة تقرا فاضل منها كام. ولو خلصت، الرد بيقول كده ومفيش حاجة بتتكتب.',
     cc_send_preview='ببعت {n} سجل و{chars} حرف من النص؛ {k} منهم أطول من اللي السجل الواحد يبعته، فآخرهم بيتشال.',
     iv_doi_outside='السجل ده تاريخه {d}، برّه المدى اللي انت حددته. ظاهر لأنك طلبته برقمه.',
     cc_ready='{n} فكرة، مبنية من الأعمال السابقة المتختارة.',
     cc_failed='الأفكار مجتش. جرّب تاني.',
     cc_no_model='الموديل مش مربوط بالنسخة دي، فمفيش أفكار اتكتبت.',
     cc_no_text='السجلات دي ملهاش نص كامل أو ملخص مفتوح تقدر الصفحة تقراه، فمفيش فكرة اتكتبت. اختار سجلات ليها نص كامل، أو دوّر تاني.',
     cc_dropped='{n} فكرة اتشالت لأنها مش بتمسّي أي سجل متختار أو كانت ناقصة.',
     cc_based='مبنية من الأعمال السابقة اللي فوق',
     cc_novelty='الحداثة مش متقيّمة. حرية التشغيل مش متقيّمة.',
     cc_steps='خطوات التنفيذ', cc_use='هتتستخدم فين', cc_parts='الأجزاء',
     cc_schematic='رسم توضيحي. مش بمقياس. مش رسم تصنيع.',
     cc_sch_alt='رسم توضيحي لأجزاء الفكرة',
     cc_sources='الموديل قرا إيه', cc_full='النص الكامل', cc_abs='الملخص بس', cc_none='مفيش نص',
     cc_chars='{n} حرف', cc_figs='صور في المقال الأصلي', cc_fig_open='افتح الصورة',
     cc_warn='الفكرة دي فيها كلام عن الحداثة. ده مش نتيجة حداثة.',
     cc_img_alt='رسم توضيحي مولّد لـ{s}', cc_img_loading='بترسم صورة توضيحية للفكرة دي...',
     cc_img_note='رسم توضيحي مولّد. مش بمقياس. ومش رسم للجهاز الفعلي.',
     cc_img_unavailable='خدمة الصور مش متاحة النهاردة. الرسم التوضيحي المتسمّى معروض بدالها.',
     cc_img_allowance='حصّة الصور المجانية للنهاردة خلصت. الرسم التوضيحي المتسمّى معروض بدالها.',
     iv_interp='بندوّر على: {s}', iv_interp_done='دوّرنا على: {s}', iv_from_sentence='الكلمات اللي ليها معنى من اللي كتبته',
     iv_doi='ده DOI. بنفتح سجله: {s}',
     iv_link_unread_short='الرابط ما اتقريش، فاتبحث عن كلماته',
     iv_index_checked='اتفحص الساعة {t}؛ مفيش حاجة على سجل البراءات الأوروبي بالكلمات دي.', iv_index_pending='السجل محتاج دقيقة تقريبًا للكلمات دي لأنه ما قراهاش قبل كده، فمفيش حاجة من الزيارة دي اتحفظت. جرّب كلمات أقل، أو ارجع تاني بعدين.',
     doi_missing='مفيش سجل فيه الـ DOI {s}. راجع الرقم، أو الصق لينك المقال بدالها.',
     reason_not_found='مفيش سجل بالـ DOI ده',
     iv_patent='ده شكله رقم براءة. البراءات مش بتتبحث في الصفحة دي؛ افتحه في السجل بدالها.',
     iv_patent_short='مفيش بحث اتشغّل: البراءات مش بتتبحث في الصفحة دي.',
     iv_future='{n} سجل اتشالوا لأن السجل بيديهم تاريخ نشر في المستقبل.',
     tk_h='اتكلم فيه',
     tk_lede='قول الفكرة بكلامك، بالكتابة أو بالصوت. هيسألك عن اللي ناقص، ترد عليه، ولما الفكرة تبقى جاهزة هيكتب الاختراع كله مع صورة.',
     tk_ph='اوصف الفكرة، أو رد على سؤاله',
     tk_send='ابعت',
     tk_mic='اتكلم',
     tk_compose='اكتب الاختراع كله',
     tk_thinking='بيفكر...',)},
 'genopedia': {
   'en': dict(searching='Searching UniProt…', results='{n} human records', none='No human records matched. Try a gene symbol such as TP53.',
     none_ar='UniProt records are written in English. Try the English protein name, the gene symbol, or an accession such as P04637.',
     failed='UniProt did not answer. Check the connection and try again.', need='Type a protein or gene first.', reviewed='Reviewed', unreviewed='Unreviewed',
     length='{n} aa', open='Open entry', genes='Gene', organism='Organism',
     detail='Loading the record…', detailfail='The full record did not load. Open the entry on uniprot.org.',
     function='Function', disease='Involved in', location='Where it is found', sequence='Sequence', refs='Key references',
     nofield='Not stated in the record', close='Close', detailShow='Read record',
     subunit='Works with', tissue='Where it is expressed', ptm='Modified by', keywords='Keywords',
     cofactor='Needs to work', induction='Switched on by', similarity='Family', caution='Note from UniProt',
     structures='Structures', more='+{n} more', copyseq='Copy sequence', copied='Sequence copied.',
     copyfail='Copy failed.', fasta='Download FASTA', fastadone='FASTA downloaded.',
     retry='Try again', offline='No connection. UniProt needs the network.',
     note_english='Record text is UniProt’s own English text.', copyrec='Copy record', rec_copied='Record copied.', read_on='read',
     reviewed_only='Reviewed only', all_records='Including unreviewed', recent='Recent',
     cmp_title='Compare with another record', cmp_label='Accession', cmp_go='Compare',
     cmp_need='Type an accession to compare with.', cmp_fail='That record did not load.',
     cmp_note='This compares the two records. It does not align their sequences.',
     cmp_gene='Gene', cmp_length='Length', cmp_mass='Molecular weight', cmp_da='{n} Da',
     cmp_status='Record', cmp_function='Function', cmp_location='Where it is found',
     cmp_disease='Linked diseases', cmp_struct='Known structures', cmp_pdb='{n} PDB'),
   'ar': dict(searching='بندوّر في UniProt…', results='{n} سجل بشري', none='مفيش سجلات بشرية مطابقة. جرّب رمز جين زي TP53.',
     none_ar='سجلات UniProt مكتوبة بالإنجليزي. جرّب اسم البروتين بالإنجليزي، أو رمز الجين، أو رقم سجل زي P04637.',
     failed='UniProt مجاوبش. اتأكد من الاتصال وجرّب تاني.', need='اكتب اسم بروتين أو جين الأول.', reviewed='مراجَع', unreviewed='غير مراجَع',
     length='{n} حمض أميني', open='افتح السجل', genes='الجين', organism='الكائن',
     detail='بنجيب السجل…', detailfail='السجل مجاش. افتحه على uniprot.org.',
     function='الوظيفة', disease='مرتبط بـ', location='مكانه في الخلية', sequence='التسلسل', refs='أهم المراجع',
     nofield='مش مذكور في السجل', close='اقفل', detailShow='اقرا السجل',
     subunit='بيشتغل مع', tissue='بيتعبر في', ptm='بيتعدّل بـ', keywords='كلمات مفتاحية',
     cofactor='محتاج عشان يشتغل', induction='بيتفتح بـ', similarity='العائلة', caution='ملاحظة من UniProt',
     structures='التراكيب', more='+{n} كمان', copyseq='انسخ التسلسل', copied='اتنسخ التسلسل.',
     copyfail='النسخ فشل.', fasta='نزّل FASTA', fastadone='FASTA اتنزّل.',
     retry='جرّب تاني', offline='مفيش اتصال. UniProt محتاج نت.',
     note_english='نص السجل من UniProt بالإنجليزي.', copyrec='انسخ السجل', rec_copied='اتنسخ السجل.', read_on='اتقرا في',
     reviewed_only='المراجَعة بس', all_records='مع غير المراجَع', recent='اتفتح قبل كده',
     cmp_title='قارن بسجل تاني', cmp_label='رقم السجل', cmp_go='قارن',
     cmp_need='اكتب رقم سجل عشان تقارن بيه.', cmp_fail='السجل ده ما اتحمّلش.',
     cmp_note='المقارنة دي بتقارن بيانات السجلين، مش بتعمل محاذاة للتسلسل.',
     cmp_gene='الجين', cmp_length='الطول', cmp_mass='الوزن الجزيئي', cmp_da='{n} دالتون',
     cmp_status='حالة السجل', cmp_function='الوظيفة', cmp_location='مكانه في الخلية',
     cmp_disease='أمراض مرتبطة', cmp_struct='تراكيب معروفة', cmp_pdb='{n} في PDB')},
 'homzdoctor': {
   'en': dict(need='Add an age band and a main concern first.', built='Summary built. Nothing left this page.',
     copy='Summary copied.', copyfail='Copy failed. Select the text and copy it by hand.', reset='Cleared.',
     h_age='Age band', h_concern='Main concern', h_dur='Duration', h_notes='Notes', h_have='ATTACHED', h_missing='STILL MISSING',
     none='none given', sample='Sample intake summary. Not a diagnosis and not medical advice.',
     saved='Draft saved on this device.', restored='Draft restored from this device.', download='Summary downloaded.',
     downloadname='atlas-case-summary.txt', questions='Questions to bring', sev_none='not stated',
     h_reason='REASON FOR VISIT', h_history='HISTORY', h_onset='Onset', h_sev='Severity', h_worse='Worse with', h_better='Better with',
     h_symptoms='Other symptoms', h_meds='MEDICINES', h_allergy='ALLERGIES', h_past='PAST HISTORY',
     q1='What is most likely going on?', q2='Do I need any test, and which one?', q3='What should I do if it gets worse before the next visit?',
     open_case='Open', remove='Remove', opened='Case opened on this device.', case_removed='Case removed.', need_build='Build the summary first.',
     case_saved='Case saved on this device.', case_saved_full='Case saved. The oldest of the ten was removed to keep ten.',
     cases_empty='No saved cases yet.', cases_done='Cases downloaded.', cases_filename='atlas-homzdoctor-cases.txt',
     cases_footer='Saved in one browser only. Not a diagnosis and not medical advice.',
     hint_missing='Still needed for a summary: {v}', hint_ready='Everything a summary needs is filled in.',
     drug_list_label='Medicine name suggestions', drug_note='Names only. A product dictionary from the U.S. FDA <bdi dir="ltr">openFDA</bdi> drug directory, snapshot <bdi dir="ltr">{coverage}</bdi>. This is not clinical guidance: no dosing, no indications, no interactions, no advice, and nothing here is checked against this case. Brand names are U.S. ones; Egyptian trade names differ, so read the box. <bdi dir="ltr">openFDA</bdi> states its data is not validated for clinical decisions. <bdi dir="ltr">openFDA</bdi> data is public domain under <bdi dir="ltr">CC0 1.0</bdi>, which is what lets us publish it. <bdi dir="ltr">RxCUI</bdi> codes courtesy of the U.S. National Library of Medicine; <bdi dir="ltr">NLM</bdi> is not responsible for this product and does not endorse it.',
     drug_none='No name in the dictionary starts with that. Type it as free text; a product missing from the dictionary is not evidence it does not exist.'),
   'ar': dict(need='ضيف الفئة العمرية والشكوى الأساسية الأول.', built='الملخّص جاهز. مفيش حاجة طلعت من الصفحة دي.',
     copy='اتنسخ الملخّص.', copyfail='النسخ فشل. اختار النص وانسخه بالإيد.', reset='اتفضّى.',
     h_age='الفئة العمرية', h_concern='الشكوى الأساسية', h_dur='المدة', h_notes='ملاحظات', h_have='المرفق', h_missing='لسه ناقص',
     none='مفيش', sample='ملخّص استمارة نموذج. مش تشخيص ومش نصيحة طبية.',
     saved='المسودة اتحفظت على الجهاز ده.', restored='المسودة اترجعت من الجهاز ده.', download='الملخّص اتنزّل.',
     downloadname='atlas-case-summary.txt', questions='أسئلة تاخدها معاك', sev_none='مش محدد',
     h_reason='سبب الزيارة', h_history='القصة المرضية', h_onset='البداية', h_sev='الشدة', h_worse='بيزيد مع', h_better='بيخف مع',
     h_symptoms='أعراض تانية', h_meds='الأدوية', h_allergy='الحساسية', h_past='التاريخ المرضي',
     q1='إيه اللي غالباً بيحصل؟', q2='محتاج تحليل؟ وإيه هو؟', q3='أعمل إيه لو الحالة زادت قبل الزيارة الجاية؟',
     open_case='افتح', remove='شيل', opened='الحالة اتفتحت على الجهاز ده.', case_removed='الحالة اتشالت.', need_build='طلّع الملخّص الأول.',
     case_saved='الحالة اتحفظت على الجهاز ده.', case_saved_full='الحالة اتحفظت. أقدم واحدة من العشر اتشالت عشان يفضلوا عشرة.',
     cases_empty='مفيش حالات محفوظة لسه.', cases_done='الحالات اتنزّلت.', cases_filename='atlas-homzdoctor-cases.txt',
     cases_footer='محفوظة في متصفح واحد بس. مش تشخيص ولا نصيحة طبية.',
     hint_missing='لسه محتاج للملخّص: {v}', hint_ready='كل اللي الملخّص محتاجه متملّي.',
     drug_list_label='اقتراحات أسماء أدوية', drug_note='أسماء بس. قاموس منتجات من دليل الأدوية بتاع إدارة الغذاء والدواء الأمريكية <bdi dir="ltr">openFDA</bdi>، نسخة <bdi dir="ltr">{coverage}</bdi>. ده مش إرشاد طبي: مفيش جرعات، ولا دواعي استعمال، ولا تداخلات، ولا نصايح، ومفيش حاجة هنا متطابقة مع الحالة دي. الأسماء التجارية أمريكية؛ الأسماء التجارية المصرية مختلفة، فاقرا العلبة. <bdi dir="ltr">openFDA</bdi> بتقول إن بياناتها مش متحققة عشان قرارات طبية. بيانات <bdi dir="ltr">openFDA</bdi> ملك عام تحت <bdi dir="ltr">CC0 1.0</bdi>، وده اللي بيسمح لنا ننشرها. أكواد <bdi dir="ltr">RxCUI</bdi> من المكتبة الوطنية الأمريكية للطب؛ <bdi dir="ltr">NLM</bdi> مش مسؤولة عن المنتج ده ومش بتوصي بيه.',
     drug_none='مفيش اسم في القاموس بيبدأ بكده. اكتبه نص عادي؛ منتج مش موجود في القاموس مش معناه إنه مش موجود.')},
 'procad': {
   'en': dict(reset='View reset.', spin_on='Rotating.', spin_off='Stopped.',
     closed_yes='closed mesh', closed_no='open edges · volume is approximate', yes='yes', no='no', open_edges='open edges',
     slice_label='Slice height', slice_area='Area at the slice', slice_perim='Perimeter at the slice', slice_wd='Width × depth at the slice',
     m1='Crown width', m2='Crown height', m3='Depth', m4='Triangles', m5='Mesh volume', m6='Surface area', ang_label='Angulation',
     # Three sentences the page asks for and no table carried, so every language showed the English
     # literal in the script. English and Arabic written here; the other six are marked for the
     # translator rather than invented.
     badfile='That file could not be read.', example='Example mesh restored.', loaded='{name}: {n} triangles', ang_withheld='withheld', ang_reason='Angulation is not reported from this model: the mesh here is an example or comes from two radiographs, and neither carries a calibrated orientation, so an angulation figure would be invented. It is left out, not estimated.', unit_model='model units', unit_note='Model units, not millimetres; this model carries no absolute size.',
     example_name='example crown mesh', exported='Measurements downloaded.', section_at='section at',
     svgdone='Section downloaded as SVG.', svgnone='Choose a height inside the mesh first.', svgname='atlas-section.svg',
     export_note='Measured from the triangles in this file, in this browser. Not a clinical measurement: a dentist\u2019s own software and judgement decide fit.',
     verify='Run the benchmark on known shapes', verify_title='Benchmark: shapes with an exact answer',
     verify_cube='Cube, 20 mm side', verify_sphere='Sphere, 10 mm radius',
     verify_vol='Volume {vol} measured, {exact} exact, {pct} off',
     verify_area='Surface {area} measured, {areaexact} exact',
     verify_note='This tests the page’s own arithmetic against two shapes whose answer is exact: a 20 mm cube and a 10 mm sphere. It says nothing about the accuracy of a file you open.'),
   'ar': dict(reset='اترجّع العرض.', spin_on='بيلف.', spin_off='وقف.',
     closed_yes='مجسم مقفول', closed_no='حواف مفتوحة · الحجم تقديري', yes='أيوه', no='لأ', open_edges='حواف مفتوحة',
     slice_label='ارتفاع القطع', slice_area='المساحة عند القطع', slice_perim='المحيط عند القطع', slice_wd='العرض × العمق عند القطع',
     badfile='مش قدرنا نقرا الملف ده.', example='مثال المجسم رجع.', loaded='{name}: عدد {n} مثلث',
     m1='عرض التاج', m2='ارتفاع التاج', m3='العمق', m4='عدد المثلثات', m5='حجم الشكل', m6='مساحة السطح', ang_label='زاوية الميل', ang_withheld='محجوب', ang_reason='زاوية الميل مش بتتحسب من النموذج ده: المجسم هنا إما مثال أو جاي من صورتين أشعة، ومفيش فيهم اتجاه معاير، فأي رقم لزاوية الميل يبقى مُختلَق. بنسيبها من غير رقم، مش بنقدّرها.', unit_model='وحدات النموذج', unit_note='وحدات النموذج، مش ملليمترات؛ المجسم ده مفيهوش حجم مطلق.',
     example_name='شكل التاج النموذجي', exported='القياسات اتنزّلت.', section_at='القطع على',
     svgdone='القطع اتنزّل SVG.', svgnone='اختار ارتفاع جوه المجسم الأول.', svgname='atlas-section.svg',
     export_note='مقاسة من مثلثات الملف ده، جوه المتصفح. مش قياس إكلينيكي: برنامج الطبيب وحكمه هما اللي بيقرروا المطابقة.',
     verify='شغّل المقارنة على أشكال معروفة', verify_title='مقارنة: أشكال إجابتها مضبوطة',
     verify_cube='مكعب ضلعه ٢٠ مليمتر', verify_sphere='كرة نصف قطرها ١٠ مليمتر',
     verify_vol='الحجم: المقاس {vol}، والمظبوط {exact}، فرق {pct}',
     verify_area='السطح: المقاس {area}، والمظبوط {areaexact}',
     verify_note='الشكلين مبنيين من نفس نوع المثلثات اللي الصفحة بتقيس بيها أي ملف. الكرة المبنيّة من مثلثات مسطّحة بتطلع أصغر شوية، والفرق ده هو مقدار قرب المجسم من الانحناء.')},
 'customs': {
   'en': dict(r_desc_store='Description (as published by the Egyptian Customs Authority, in Arabic)', pick='Choose a code to read its published rate.', cif='Customs value = invoice + freight + insurance = {v} EGP.',
     partial='Fill invoice, freight and insurance to see the customs value.', missing='{n} items still open', allset='Every item on the checklist is ticked.',
     egp='{v} EGP', nomatch='No line in the recorded set matches that.', count='{n} recorded', picked='{code} selected.',
     show_all='Show all {n}', matches='{n}',
     download='Line note downloaded.', downloadname='atlas-tariff-line.txt',
     added='Line added to the worksheet.', added_after_reprice='Added at {v} EGP, the amount you last typed.', removed='Line removed.', csvdone='Worksheet downloaded as CSV.',
     csvname='atlas-tariff-worksheet.csv', remove='Remove',
     dest_label='Importing country',
     eg_note='Egypt: the full published schedule, 8,868 lines across 97 chapters, carrying 19,303 published rates, from the Egyptian Customs Authority, retrieved 17 December 2026. A lookup opens the authority’s own page.',
     loaded_note='Loaded: {n} in {chapters}. Read on {eff}. {extract}. Each rate below carries its own origin, effective date and status, with the publisher and the licence.',
     loaded_partial_note='Loaded so far: {n} in {chapters}, and the rest of the schedule is not read yet. Release effective {eff}. {extract}. Each rate below carries its own origin, effective date and status, with the publisher and the licence.',
     source_tag='Source tag <bdi dir="ltr">{tag}</bdi>.',
     extract_dated='Extract from the published tariff taken {date} at {time}',
     extract_headings='Headings covered: {list}',
     extract_chapters='Chapters covered: {list}',
     extract_named='Published extract: {tag}',
     chapter_not_covered='Chapter {chapter} is not in this store, which holds {n} lines across chapters {chapters}. That is our coverage, not a statement about the tariff: a code outside it is not covered here, and no rate is substituted.',
     not_loaded_title='No schedule loaded for this country',
     not_loaded_body='We have not loaded an official schedule for {country} yet, and we do not show an HS6 rate we may not publish.',
     prefix_note='The duty is set at the eight-digit line {code}; that is the rate shown.',
     no_desc='No description for this line in this extract; the code is the publisher\u2019s identifier.',
     not_found='That code is not in the loaded chapter. No rate is substituted for it.',
     store_hint='Type a code, or describe the goods and press “Read it”.',
     drug_list_label='Medicine name suggestions',
     drug_note='Names only. A product dictionary from the U.S. FDA <bdi dir="ltr">openFDA</bdi> drug directory, snapshot <bdi dir="ltr">{coverage}</bdi>. This is not clinical guidance: no dosing, no indications, no interactions, no advice, and nothing here is checked against this case. Brand names are U.S. ones; Egyptian trade names differ, so read the box. <bdi dir="ltr">openFDA</bdi> states its data is not validated for clinical decisions. <bdi dir="ltr">openFDA</bdi> data is public domain under <bdi dir="ltr">CC0 1.0</bdi>, which is what lets us publish it. <bdi dir="ltr">RxCUI</bdi> codes courtesy of the U.S. National Library of Medicine; <bdi dir="ltr">NLM</bdi> is not responsible for this product and does not endorse it.',
     drug_none='No name in the dictionary starts with that. Type it as free text; a product missing from the dictionary is not evidence it does not exist.',
     r_rate_pref='Preferential rate', total_all_markets='(all markets)', confirm_q='You typed words, so this line was matched for you: {code} — {desc}. Is that what you are importing?', confirm_yes='Yes, that is the line', confirm_no='No, that is not the line', excl_title='What this estimate does not cover', estimate_kind='An estimate from the published line. It is not a declaration and it is not a ruling.', sheet_local='Saved in this browser only, on this device. Clear it with the button below when you are done.', sheet_unknown='Market unknown (saved before the sheet recorded markets)', save_failed='This browser refused to save the worksheet, so the line is only on this screen. Download the CSV to keep it.', cleared_all='Worksheet cleared on this device.', bad_number='That is not a number I can use: enter an amount in digits, up to two decimals, not negative.', too_large='That amount is larger than this page will price: the limit is 1,000,000,000.', other_format='That amount is written in another country\u2019s number format. On this page write it like {example}.', rates_one='published rate', rates_many='published rates', r_rate_col2='Column 2 rate (non-normal trade relations)', regime_mfn='General (MFN)', regime_col2='Column 2 (non-normal trade relations)', regime_pref='Preferential', regime_add='Additional duty', r_origin='Origin scope', r_status='Status', r_eff_store='Effective from',
     origin_only='{scope} only', origin_all='All origins', in_force='In force',
     not_in_force='Not yet in force, from {date}',
     comp_duty='Import duty', comp_vat='VAT',
     scope_as_published='as published',
     fx_reading='Reading the rate\u2026', fx_read='read {time}',
     fx_cif='Customs value = {v} EGP, converted at 1 {base} = {rate} EGP.',
     fx_caveat='A reference rate. A declaration uses the rate the authority sets on the day you declare, so the declared value can differ.',
     fx_fail='The live rate could not be read, so the value was not converted. Try again, or enter the value in EGP.',
     ask_country_ready='This country is not priced yet. Its published rates are below; the money is Egypt only for now, because only Egypt has every component a total needs.'),
   'ar': dict(r_desc_store='الوصف (كما نشرته مصلحة الجمارك المصرية، بالعربي)', pick='اختار بند عشان تقرا سعره المنشور.', cif='القيمة الجمركية = الفاتورة + الشحن + التأمين = {v} جنيه.',
     partial='املا الفاتورة والشحن والتأمين عشان تشوف القيمة الجمركية.', missing='{n} بند لسه مفتوح', allset='كل بنود القايمة متأشّرة.',
     egp='{v} جنيه', nomatch='مفيش بند في المسجّل بيطابق ده.', count='{n} مسجّل', picked='اتختار {code}.',
     show_all='اعرض كل الـ {n}', matches='{n}',
     download='مذكرة البند اتنزّلت.', downloadname='atlas-tariff-line.txt',
     added='البند اتضاف لورقة العمل.', added_after_reprice='أُضيف بقيمة {v} جنيه مصري، وهو المبلغ الذي كتبته أخيرًا.', removed='البند اتشال.', csvdone='ورقة العمل اتنزّلت CSV.',
     csvname='atlas-tariff-worksheet.csv', remove='شيل',
     dest_label='بلد الاستيراد',
     eg_note='مصر: التعريفة المنشورة كاملة، ٨٨٦٨ بند في ٩٧ فصل، فيهم ١٧٧٠٠ سعر منشور، من مصلحة الجمارك المصرية، اتقرت في ١٧ ديسمبر ٢٠٢٦. الاستعلام بيفتح صفحة المصلحة نفسها. مصر وأمريكا وأستراليا والاتحاد الأوروبي وبريطانيا وكندا في الكتالوج.',
     loaded_note='محمّل: {n} في {chapters}. متقرا في {eff}. {extract}. كل رسم تحت بييجي مع منشأه وتاريخ سريانه وحالته، والناشر والرخصة.',
     loaded_partial_note='محمّل لحد دلوقتي: {n} في {chapters}، والباقي من التعريفة لسه ما اتقراش. الإصدار ساري من {eff}. {extract}. كل رسم تحت بييجي مع منشأه وتاريخ سريانه وحالته، والناشر والرخصة.',
     source_tag='وسم المصدر <bdi dir="ltr">{tag}</bdi>.',
     extract_dated='مقتطف من التعريفة المنشورة بتاريخ {date} الساعة {time}',
     extract_headings='البنود الرئيسية المغطّاة: {list}',
     extract_chapters='الفصول المغطّاة: {list}',
     extract_named='المقتطف المنشور: {tag}',
     chapter_not_covered='الفصل {chapter} مش في المخزن ده، اللي فيه {n} بند في الفصول {chapters}. دي تغطيتنا، مش كلام عن التعريفة: أي كود براها مش مغطّى هنا، ومش بنحط رسم بديل.',
     not_loaded_title='لا توجد جدولة محمّلة لهذا البلد',
     not_loaded_body='لم نحمّل جدولة رسمية لـ{country} بعد، ولن نعرض بند HS6 قد لا يُسمح لنا بنشره.',
     prefix_note='الرسم معرّف عند البند {code} من ثمانية أرقام، وهو ما نعرضه.',
     no_desc='لا يوجد وصف لهذا البند في هذه النسخة؛ الكود هو المعرّف المنشور.',
     not_found='البند مش موجود في الفصل المحمّل. مش بنحط رسم بديل.',
     store_hint='اكتب كود، أو اوصف البضاعة، وبعدين دوس «اقراها».',
     drug_list_label='اقتراحات أسماء أدوية',
     drug_note='أسماء بس. قاموس منتجات من دليل الأدوية بتاع إدارة الغذاء والدواء الأمريكية <bdi dir="ltr">openFDA</bdi>، نسخة <bdi dir="ltr">{coverage}</bdi>. ده مش إرشاد طبي: مفيش جرعات، ولا دواعي استعمال، ولا تداخلات، ولا نصايح، ومفيش حاجة هنا متطابقة مع الحالة دي. الأسماء التجارية أمريكية؛ الأسماء التجارية المصرية مختلفة، فاقرا العلبة. <bdi dir="ltr">openFDA</bdi> بتقول إن بياناتها مش متحققة عشان قرارات طبية. بيانات <bdi dir="ltr">openFDA</bdi> ملك عام تحت <bdi dir="ltr">CC0 1.0</bdi>، وده اللي بيسمح لنا ننشرها. أكواد <bdi dir="ltr">RxCUI</bdi> من المكتبة الوطنية الأمريكية للطب؛ <bdi dir="ltr">NLM</bdi> مش مسؤولة عن المنتج ده ومش بتوصي بيه.',
     drug_none='مفيش اسم في القاموس بيبدأ بكده. اكتبه نص عادي؛ منتج مش موجود في القاموس مش معناه إنه مش موجود.',
     r_rate_pref='سعر تفضيلي', total_all_markets='(كل الأسواق)', confirm_q='كتبت كلام، فالبند ده اتطابق معاك: {code} — {desc}. هو ده اللي بتستورده؟', confirm_yes='أيوه، ده البند', confirm_no='لأ، ده مش البند', excl_title='التقدير ده مش مغطي إيه', estimate_kind='تقدير من البند المنشور. مش إقرار ومش رأي في التصنيف.', sheet_local='محفوظة في المتصفح ده بس، على الجهاز ده. امسحها بالزرار اللي تحت لما تخلص.', sheet_unknown='بلد غير معروف (محفوظة قبل ما الورقة تسجل البلد)', save_failed='المتصفح رفض يحفط ورقة العمل، فالبند على الشاشة بس. نزّل الـ CSV عشان تحتفظ بيه.', cleared_all='ورقة العمل اتمسحت من الجهاز ده.', bad_number='ده مش رقم أقدر أستخدمه: اكتب مبلغ بأرقام، بحد أقصى رقمين عشريين، ومش سالب.', too_large='المبلغ ده أكبر من اللي الصفحة بتحسبه: الحد الأقصى ١٬٠٠٠٬٠٠٠٬٠٠٠.', other_format='المبلغ ده مكتوب بصيغة رقم بلد تانية. اكتبه هنا بالشكل ده {example}.', rates_one='سعر منشور', rates_many='أسعار منشورة', r_rate_col2='سعر العمود ٢ (دول مش ليها علاقات تجارية طبيعية)', regime_mfn='الدولة الأولى بالرعاية (MFN)', regime_col2='العمود ٢ (دول مش ليها علاقات تجارية طبيعية)', regime_pref='تفضيلية', regime_add='رسم إضافي', r_origin='نطاق المنشأ', r_status='الحالة', r_eff_store='تاريخ السريان',
     origin_only='{scope} فقط', origin_all='كل المناشئ', in_force='ساري',
     not_in_force='لم يسري بعد، من {date}',
     comp_duty='ضريبة الوارد', comp_vat='ضريبة القيمة المضافة',
     scope_as_published='كما نُشر',
     fx_reading='بيقرا سعر الصرف…', fx_read='اتقرا {time}',
     fx_cif='القيمة الجمركية = {v} جنيه، محوّلة على 1 {base} = {rate} جنيه.',
     fx_caveat='ده سعر مرجعي. الإقرار بيستخدم السعر اللي الجهة بتحدده يوم التخليص، فالقيمة المعلنة ممكن تختلف.',
     fx_fail='سعر الصرف الحي مقروش، فالمبلغ ما اتحولش. جرّب تاني، أو اكتب المبلغ بالجنيه.',
     ask_country_ready='البلد ده لسه مش محسوب. رسومه المنشورة تحت؛ الفلوس لمصر بس دلوقتي، لأن مصر هي اللي كل مكوّنات الإجمالي فيها.')},
}

# The Innovator claims panel is built on feat/innovator-groq. Its strings sit in the
# same dict as the rest of the page, so the panel is translated the day it lands and the
# L() default check finds no English default without a dict entry behind it.
I18N['innovator']['en'].update(dict(
    cl_title='Claims from a brief',
    cl_note='Write the brief, read the parts it names, check and edit that list, then write the claims from it. Nothing is claimed from a part that is not on the list.',
    cl_rule='English only: the model reads English, and the claims come back in English for a human to check.',
    cl_limit='Free plan: about 50 runs a day, then it stops until 00:00 UTC.',
    cl_label='The brief (write in English)',
    cl_ph='A solar dryer with a passive air channel and a chimney that sets the flow',
    cl_read='Read the parts',
    cl_clear='Clear',
    cl_features='Parts the brief names',
    cl_features_hint='Each part carries the words it came from. Fix a name, remove a part the brief does not name, add one it missed, then write the claims.',
    cl_write='Write claims from this list',
    cl_claims='Claims',
    cl_checks='Checks',
    cl_legal='A draft for a human to check. Not a filing, not a novelty search, and not legal advice.',
    cl_need='Write the brief first.',
    cl_short='That is too short to read parts from. Describe the device in a few sentences.',
    cl_reading='Reading the parts...',
    cl_refused='No claims were written. {r}',
    cl_noparts='No parts were read from this brief, so no claims were written.',
    cl_failed='The model did not answer, so nothing was written. Try again.',
    cl_writing='Writing claims from your list...',
    cl_ready='Claims written in {n}s.',
    cl_unchecked='Some checks did not pass, and what failed is marked below.',
    cl_unsourced='named in the claims but not in the brief: {l}',
    cl_truncated='stops before the end',
    cl_covers='recited in claim {l}',
    cl_recites='recites: {l}',
    cl_nocover='not recited in any claim',
    cl_allgood='Every part on the list is recited, and nothing in the claims is outside the brief.',
    cl_src_title='Related research',
    cl_src_note='Search public databases with a few public search words. Do not paste the brief: an unfiled invention is not public, and a search box is a disclosure.',
    cl_src_label='Search words (public)',
    cl_src_ph='photovoltaic panel dust cleaning rotating brush',
    cl_src_run='Search sources',
    cl_src_busy='Searching...',
    cl_src_patents='Patent grants',
    cl_src_papers='Papers',
    cl_src_sources='Sources',
    cl_src_nopatents='No matches in the local pilot. It holds {n} photovoltaic panel-cleaning grants, {a} to {b}, and it is not a search of all patents.',
    cl_src_nopapers='No papers matched those words.',
    cl_src_papersfail='The paper sources did not answer, so this is not a zero result.',
    cl_src_ok='answered',
    cl_src_failed='did not answer: {r}',
    cl_src_notconf='not configured yet',
    cl_src_coverage='{n} records, {a} to {b}',
    cl_src_needed='Type a few public search words first.',
    cl_src_short='Use two to eight short words, not a description of the invention.',
    cl_src_fail='The source lookup did not answer, so nothing was added.',
))
I18N['innovator']['ar'].update(dict(
    cl_title='مطالبات من وصف',
    cl_note='اكتب الوصف، اقرا الأجزاء اللي بيسمّيها، راجع القائمة وعدّلها، وبعدين اكتب المطالبات منها. مفيش جزء بيتطالب بيه وهو مش في القائمة.',
    cl_rule='إنجليزي بس: الموديل بيقرا إنجليزي، والمطالبات بترجع بالإنجليزي لمراجعة إنسان.',
    cl_limit='مجاني: حوالي 50 مرة في اليوم، وبعد كده بيقف لحد 00:00 بتوقيت UTC.',
    cl_label='الوصف (اكتب بالإنجليزي)',
    cl_ph='A solar dryer with a passive air channel and a chimney that sets the flow',
    cl_read='اقرا الأجزاء',
    cl_clear='فضّي',
    cl_features='الأجزاء اللي الوصف سمّاها',
    cl_features_hint='كل جزء جنبه الكلام اللي جه منه. صلّح الاسم، شيل جزء الوصف مش سمّاه، ضيف جزء فاته، وبعدين اكتب المطالبات.',
    cl_write='اكتب المطالبات من القائمة دي',
    cl_claims='المطالبات',
    cl_checks='الفحص',
    cl_legal='مسوّدة لمراجعة إنسان. مش تقديم براءة، ولا بحث حداثة، ولا رأي قانوني.',
    cl_need='اكتب الوصف الأول.',
    cl_short='ده قصير أوي على قراءة أجزاء. اوصف الجهاز في كام جملة.',
    cl_reading='بندوّر على الأجزاء...',
    cl_refused='مفيش مطالبات اتكتبت. {r}',
    cl_noparts='مفيش أجزاء اتقرت من الوصف، فمفيش مطالبات اتكتبت.',
    cl_failed='الموديل مجاوبش، فمفيش حاجة اتكتبت. جرّب تاني.',
    cl_writing='بيكتب المطالبات من قائمتك...',
    cl_ready='المطالبات اتكتبت في {n} ثانية.',
    cl_unchecked='في فحص ما عدّاش، واللي فشل متعلّم تحت.',
    cl_unsourced='مذكور في المطالبات ومش في الوصف: {l}',
    cl_truncated='واقف قبل الآخر',
    cl_covers='مذكور في المطالبة {l}',
    cl_recites='بيذكر: {l}',
    cl_nocover='مش مذكور في أي مطالبة',
    cl_allgood='كل جزء في القائمة مذكور، ومفيش حاجة في المطالبات برّه الوصف.',
    cl_src_title='أبحاث قريبة',
    cl_src_note='دوّر في قواعد بيانات عامة بكام كلمة بحث عامة. ما تلزقش الوصف: الاختراع اللي ما اتسجلش مش عام، وخانة البحث إفصاح.',
    cl_src_label='كلمات البحث (عامة)',
    cl_src_ph='photovoltaic panel dust cleaning rotating brush',
    cl_src_run='دوّر في المصادر',
    cl_src_busy='بندوّر...',
    cl_src_patents='براءات ممنوحة',
    cl_src_papers='أبحاث',
    cl_src_sources='المصادر',
    cl_src_nopatents='مفيش نتايج في العيّنة المحلية. فيها {n} براءة ممنوحة لتنضيف ألواح شمسية، من {a} لـ {b}، ودي مش بحث في كل البراءات.',
    cl_src_nopapers='مفيش أبحاث طابقت الكلمات دي.',
    cl_src_papersfail='مصادر الأبحاث مجاوبتش، فده مش معناه إن مفيش نتايج.',
    cl_src_ok='جاوب',
    cl_src_failed='مجاوبش: {r}',
    cl_src_notconf='لسه مش متظبّط',
    cl_src_coverage='{n} سجل، من {a} لـ {b}',
    cl_src_needed='اكتب كام كلمة بحث عامة الأول.',
    cl_src_short='استخدم من كلمتين لتمانية كلمات قصيرة، مش وصف للاختراع.',
    cl_src_fail='بحث المصادر مجاوبش، فمفيش حاجة اتضافت.',
))

# The customs store prints five components; these name them for the reader.
I18N['customs']['en'].update(dict(
    comp_title='What the border takes',
    comp_pref='Preferential duty',
    comp_table='Schedule tax',
    comp_fixed='Fixed charge',
    comp_safeguard='Safeguard duty',
    comp_excluded='This line’s rate is not in the tariff we hold, so there is no total. Excluded: ',
    comp_needs='This line needs {v} before any number can be given.',
))
I18N['customs']['ar'].update(dict(
    comp_title='اللي الحدود بتاخده',
    comp_pref='ضريبة وارد تفضيلية',
    comp_table='ضريبة الجدول',
    comp_fixed='رسم ثابت',
    comp_safeguard='رسم وقائي',
    comp_excluded='سعر البند ده مش في التعريفة اللي معانا، فمفيش إجمالي. المستبعد: ',
    comp_needs='البند ده محتاج {v} قبل أي رقم.',
))

# Inline clause and the disclosure label.
# Inline clause and the disclosure label.
I18N['customs']['en'].update(dict(comp_outside='outside the levy and VAT base', comp_why='Why this number'))
I18N['customs']['en'].update(dict(desc_lang_en='published in English', desc_missing='no published description for this line'))
I18N['customs']['en'].update(dict(desc_lang_ar='published in Arabic'))
I18N['customs']['ar'].update(dict(comp_outside='خارج قاعدة الضريبة', comp_why='ليه الرقم ده'))
I18N['customs']['ar'].update(dict(desc_lang_en='الوصف المنشور بالإنجليزية', desc_missing='مفيش وصف منشور للبند ده'))
I18N['customs']['ar'].update(dict(desc_lang_ar='الوصف المنشور بالعربية'))
# The licence paragraph is the law's own wording and stays in English on the Arabic page.
# One Arabic sentence above it says what it means, so a reader who does not read English
# is not left facing a citation with no explanation.
I18N['customs']['ar'].update(dict(licence_ar_lead='التعريفة هنا مستند رسمي منشور زي ما هو، مش نص من عندنا، والاقتباس اللي بعده سايب بالإنجليزي زي ما القانون صاغه.'))
I18N['customs']['en'].update(dict(comp_needs_cc='depends on engine capacity (cc)'))

I18N['customs']['en'].update(dict(
    ask_label='What are you importing?',
    ask_ph='A code, a link, or the product in your own words — for example: wireless earbuds, 40 dollars, from China',
    ask_go='Read it',
    ask_photo='Upload a photo',
    ask_photo_hint='A photo cannot show what the goods are made of.',
    ask_photo_confirm='If this is the goods, confirm and the amount is worked out for this line.',
    ask_photo_line='Recognised from a photograph: {code} — {desc}.',
    ask_photo_yes='This is the goods',
    ask_photo_no='Not this one',
    ask_photo_pick='Pick the line that matches the goods, or type what it is made of.',
    ask_photo_fail='That file could not be read. Try another photograph.',
    ask_hint='One box — a code, a product link or a description in words — and “Read it” shows the published rate for that line, and for Egypt the customs value from what you enter; the duty itself comes from the declaration and the assessment, not from this page.',
    ask_line='Tariff line',
    ask_desc='Published description',
    ask_estimate='What the border takes',
    ask_reading='Reading it…',
    ask_nolink='That link could not be read: the shop does not answer a request from a server, which is true of AliExpress and Temu. Paste the product title or description you can see on the page and it will read that instead.',
    ask_noanswer='That could not be read as a product. Describe it in words, with the material or the use, and it will try again.',
    ask_choice='Several published lines fit that. Pick one:',
    ask_offline='The reading service did not answer. The code search below still works.'))
I18N['customs']['en'].update(dict(comp_input_cc='engine capacity (cc)', comp_brackets='Brackets by engine capacity: {v}'))
I18N['customs']['en'].update(dict(ask_total='{total} on a customs value of {value} ({pct}%)'))
I18N['customs']['en'].update(dict(confirm_gate='Nothing is added to the worksheet until you answer.'))
I18N['customs']['en'].update(dict(
    total_not_added='not added up: {list} are priced in different currencies. Each market’s subtotal is above its rows.',
    total_stale='not updated: a value above is not a number',
    csv_not_added='No grand total: {list} are priced in different currencies. The subtotals above are per market.',
))
I18N['customs']['en'].update(dict(dup_line='That line is already in the worksheet at {v} EGP, so it was not added again. Change that row’s value, or remove it first.'))
I18N['customs']['en'].update(dict(
    csv_subtotal='Subtotal',
    csv_market_note='{market} only',
    csv_span_note='spans {list}',
    csv_nomarket='Rows with no market, not in any total',
    csv_total='TOTAL customs value (duties are not summed here)',
))
I18N['customs']['en'].update(dict(
    store_loading='Reading the chapter\u2026',
    total_excl_unknown='\u00b7 {n} with no market, not counted',
    not_in_total='not in the total',
    rows_one='row', rows_many='rows',
    in_force_short='Not yet in force',
    ask_head_line='Line {code}: {list}.',
    ask_head_none='Line {code}. No rate on it can be expressed as a percentage of the value.',
    ask_other_code='{country}: the published rate for this code is read below. The charges and the total are worked out for Egypt only.',
    ask_other_words='{country} reads a code in this box, and words or a link too. Words and links are read for {words}: type the code, paste a product link, or describe the goods.',
    confirm_no_done='Nothing was accepted. Type the code if you know it, or describe the product again in different words.',
    csv_total='TOTAL customs value (duties are not summed here)'))
I18N['customs']['en'].update(dict(ask_partial='Some charges on this line could not be priced, so this is what is worked out so far.'))
I18N['customs']['en'].update(dict(ask_charges_total='Total charges'))
I18N['customs']['en'].update(dict(ask_landed_total='Customs value plus charges'))
I18N['customs']['en'].update(dict(ask_not_priced='not priced in this answer'))
I18N['customs']['en'].update(dict(origin_under='rate under'))
I18N['customs']['ar'].update(dict(origin_under='بموجب'))

# A reading that fails says so in the page's own language. The engine sends a
# code, and for a photograph a cause; its English `message` is for a reader of
# the route, never for the page.
I18N['customs']['en'].update(dict(
    ask_photo_bad='That file is not an image this page can read. Use a JPEG, PNG or WebP photograph of 2 MiB or less, or describe the product in words.',
    ask_photo_none='The photograph did not show a product, so no line was searched. Describe it in words.',
    ask_invalid_code="That tariff code is not valid. Check its digits and try again.",
    ask_chapter_unavailable="The chapter for that code could not be loaded. No rate was substituted.",
    ask_read_failed="This request could not be read. Check the input, or search by code below.",
    ask_photo_off="Photo reading is not available right now. Try describing the product in words."))
I18N['customs']['ar'].update(dict(
    ask_photo_bad='الملف ده مش صورة الصفحة تقدر تقراها. استخدم صورة JPEG أو PNG أو WebP بحجم 2 ميبيبايت (MiB) أو أقل، أو اوصف المنتج بالكلام.',
    ask_photo_none='الصورة مش فيها منتج واضح، فمفيش بند اتقرا. اوصفه بالكلام.',
    ask_invalid_code="كود التعريفة ده مش صالح. راجع أرقامه وجرّب تاني.",
    ask_chapter_unavailable="تعذّر تحميل الفصل الخاص بالكود ده. ما اتحطّش أي رسم بديل.",
    ask_read_failed="مقدرناش نقرا الطلب ده. راجع اللي كتبته أو ابحث بالكود تحت.",
    ask_photo_off="قراية الصور مش متاحة دلوقتي. جرّب توصف المنتج بالكلام."))
I18N['customs']['ar'].update(dict(comp_needs_cc='بيتوقف على سعة الموتور (cc)'))
I18N['customs']['ar'].update(dict(
    ask_label='بتستورد إيه؟',
    ask_ph='كود، أو لينك، أو وصف المنتج بكلامك — مثلاً: سماعات بلوتوث، 40 دولار، من الصين',
    ask_go='اقراها',
    ask_photo='ارفع صورة',
    ask_photo_hint='الصورة مش هتوضح اللي البضاعة مصنوعة منه.',
    ask_photo_confirm='لو دي البضاعة، أكد وهحسب المبلغ على البند ده.',
    ask_photo_line='اتعرف عليها من صورة: {code} — {desc}.',
    ask_photo_yes='دي البضاعة',
    ask_photo_no='مش دي',
    ask_photo_pick='اختار البند اللي يطابق البضاعة، أو اكتب هي مصنوعة من إيه.',
    ask_photo_fail='الملف ده مقروش. جرب صورة تانية.',
    ask_hint='خانة واحدة — كود، أو لينك منتج، أو وصف بكلامك — واضغط «اقراها» فالصفحة بتعرض السعر المنشور للبند، ولمصر القيمة الجمركية من اللي بتدخله؛ الجمارك نفسها بتتحدد من الإقرار والتقييم، مش من الصفحة دي.',
    ask_line='البند الجمركي',
    ask_desc='الوصف المنشور',
    ask_estimate='اللي الحدود بتاخده',
    ask_reading='بيدوّر…',
    ask_nolink='اللينك ده مقروش: الموقع مش بيرد على طلب من سيرفر، وده حال علي إكسبريس وتيمو. الصق اسم المنتج أو وصفه اللي شايفه في الصفحة وهو هيقرا ده بداله.',
    ask_noanswer='ده مقروش كمنتج. اوصفه بالكلام، بالخامة أو الاستخدام، وهو هيحاول تاني.',
    ask_choice='أكتر من بند منشور ينطبق على ده. اختار واحد:',
    ask_offline='خدمة القراية مردّتش. البحث بالكود تحت لسه شغال.'))
I18N['customs']['ar'].update(dict(comp_input_cc='سعة الموتور (cc)', comp_brackets='الشرائح حسب سعة الموتور: {v}'))
I18N['customs']['ar'].update(dict(ask_total='{total} على قيمة جمركية {value} ({pct}%)'))
I18N['customs']['ar'].update(dict(confirm_gate='مفيش حاجة بتتضاف لورقة العمل قبل ما ترد.'))
I18N['customs']['ar'].update(dict(
    total_not_added='مش بيتجمعوا: {list} أسعارهم بعملات مختلفة. إجمالي كل سوق فوق بنوده.',
    total_stale='مش متحدّث: فيه قيمة فوق مش رقم',
    csv_not_added='مفيش إجمالي عام: {list} أسعارهم بعملات مختلفة. الإجماليات اللي فوق لكل سوق.',
))
I18N['customs']['ar'].update(dict(dup_line='البند ده موجود في ورقة العمل بقيمة {v} جنيه، فماتضافش تاني. غيّر قيمة الصف ده، أو شيله الأول.'))
I18N['customs']['ar'].update(dict(
    csv_subtotal='إجمالي فرعي',
    csv_market_note='{market} بس',
    csv_span_note='بيغطي {list}',
    csv_nomarket='بنود من غير بلد، مش داخلة في أي إجمالي',
    csv_total='إجمالي القيمة الجمركية (الرسوم مش بتتجمع هنا)',
))
I18N['customs']['ar'].update(dict(
    store_loading='بنقرا الفصل\u2026',
    total_excl_unknown='\u00b7 {n} من غير بلد، مش محسوبين',
    not_in_total='مش داخلين في الإجمالي',
    rows_one='بند', rows_many='بنود',
    in_force_short='لم يسري بعد',
    ask_head_line='البند {code}: {list}.',
    ask_head_none='البند {code}. مفيش سعر عليه ينفع كنسبة من القيمة.',
    ask_other_code='{country}: السعر المنشور للبند ده تحت. الرسوم والإجمالي بيتحسبوا لمصر بس.',
    ask_other_words='{country} بتقرا الكود في الخانة دي، والكلام واللينك كمان. الكلام واللينكات بتتقرا في {words}: اكتب الكود، الزق لينك المنتج، أو اوصف السلعة.',
    confirm_no_done='مفيش حاجة اتقبلت. اكتب الكود لو عارفه، أو اوصف المنتج تاني بكلام تاني.',
    csv_total='إجمالي القيمة الجمركية (الرسوم مش بتتجمع هنا)'))
I18N['customs']['ar'].update(dict(ask_partial='في رسوم على البند ده محسوبة ناقصة، فالرقم ده اللي اتحسب لحد دلوقتي.'))
I18N['customs']['ar'].update(dict(ask_charges_total='إجمالي الرسوم'))
I18N['customs']['ar'].update(dict(ask_landed_total='القيمة الجمركية زائد الرسوم'))
I18N['customs']['ar'].update(dict(ask_not_priced='مش محسوب في الإجابة دي'))

# The defaults these pages fall back to when a dictionary is short. They are the
# same words the page already shows, so the fallback can never disagree with it.
I18N['customs']['en'].update(dict(r_desc='Description', r_eff='Gazette effective from', r_rate='Ordinary import rate', s_cif='Customs value'))
I18N['homzdoctor']['en'].update(dict(cases_title='Saved cases'))
I18N['homzdoctor']['en'].update(dict(one_link='Open the full case service', one_label='Say it in your own words',
  one_ph='sore throat and fever for three days, worse when swallowing',
  one_example='The example in the box is only an example: it is not read, and it does not change what this page decides about your words.',
    marker_note='Writing a marker like "training example:" in front of a sentence does not change the assessment: the words after it are still read as words.',
  one_go='Prepare the case',
  one_btn='Start',
  one_note='One sentence is enough. This page reads it, checks it for warning signs, and builds the case below. Nothing is stored, and nothing is sent anywhere until you press that button.'))
I18N['procad']['en'].update(dict(svg_title='ProCAD section', svg_desc='Outline of the cut, 1 mm = 1 unit, seen from above.'))
I18N['customs']['ar'].update(dict(r_desc='الوصف', r_eff='الجريدة سارية من', r_rate='سعر الاستيراد العادي', s_cif='القيمة الجمركية'))
I18N['homzdoctor']['ar'].update(dict(cases_title='حالات محفوظة'))
I18N['homzdoctor']['ar'].update(dict(one_link='افتح خدمة الحالات كاملة', one_label='قولها بكلامك',
  one_ph='التهاب في الزور وحرارة بقالهم تلات أيام، بيسوءوا وقت البلع',
  one_example='المثال اللي في الخانة مجرد مثال: مش بيتقري، ومش بيغيّر اللي الصفحة بتقرره عن كلامك.',
    marker_note='كتابة علامة زي «مثال تدريبي:» قبل الجملة ما بتغيّرش التقييم: الكلام اللي بعدها بيتقري عادي.',
  one_go='جهّز الحالة',
  one_btn='ابدأ',
  one_note='جملة واحدة تكفي. الصفحة دي بتقراها، وبتدوّر فيها على علامات إنذار، وبتجهّز الحالة تحت. مفيش حاجة بتتخزن، ومفيش حاجة بتتبعت لحد قبل ما تدوس الزرار ده.'))
I18N['procad']['ar'].update(dict(svg_title='مقطع ProCAD', svg_desc='حدود القطع، 1 mm = وحدة واحدة، من الأعلى.'))




# A held-back page is never a silent redirect: the reader is told, in their own
# language, where the tool is, and every other part of the site stays in that
# language. That is what makes an empty FROZEN table an honest state to ship.
NOTICE = {
 'hi': dict(title='Innovator अभी हिन्दी में नहीं है',
            lede='यह टूल अभी हिन्दी में उपलब्ध नहीं है। यह अंग्रेज़ी में खुलता है; बाकी साइट हिन्दी में ही रहती है।',
            cta='Innovator अंग्रेज़ी में खोलें'),
 'zh-hans': dict(title='Innovator 暂无简体中文版',
            lede='这个工具目前还没有简体中文版。它在英文页面打开，站点其余部分仍是简体中文。',
            cta='在英文页面打开 Innovator'),
}


def notice_page(lang, p):
    n = NOTICE[lang]
    # The hero carries a marker so the route checker can tell a notice from the
    # tool itself: the same route answered in a language is two different facts.
    body = ('<div class="wrap">\n<section class="hero notice-page"><span class="eyebrow">%s</span>'
            '<h1>%s</h1><p class="lede">%s</p>'
            '<div class="actions"><a class="btn" href="/innovator/">%s</a>'
            '<a class="btn ghost" href="%s/">%s</a></div>\n</section></div>'
            % (p[lang]['name'], n['title'], n['lede'], n['cta'], pref(lang) or '', NAV[lang]['home']))
    # The active href is the locale's own route: the nav links are prefixed, so an
    # unprefixed active matched nothing and the notice page marked no nav link at all.
    return chrome(lang, pref(lang) + '/' + p['key'] + '/', body, n['title'] + ' · Atlas Workbench',
                  n['lede'], '/' + p['key'] + '/')


HOMZ_PUBLIC_INFO = {'en': ('Public symptom assessment is unavailable', 'No symptoms, laboratory values or patient information are accepted here. Nothing is assessed, and no diagnosis, prescription or reassurance is provided. For personal medical concerns, contact a qualified healthcare professional.', 'If you think there may be an emergency or someone is in immediate danger, call your local emergency number or go to the nearest emergency department now. Do not wait for a reply on this page.', 'Open the research lab — fixed fictional cases only'), 'ar': ('التقييم العام للأعراض غير متاح', 'الصفحة دي مش بتستقبل أعراض أو نتائج تحاليل أو بيانات مرضى. مفيش تقييم أو تشخيص أو وصفة أو تطمين. لو عندك مشكلة صحية تواصل مع طبيب مؤهل.', 'لو شايف إن فيه حالة طارئة أو حد في خطر فوري، اتصل برقم الطوارئ في بلدك أو روح أقرب قسم طوارئ دلوقتي. ما تستناش رد على الصفحة دي.', 'افتح مختبر البحث — حالات وهمية ثابتة فقط'), 'de': ('Öffentliche Symptombeurteilung nicht verfügbar', 'Hier werden keine Symptome, Laborwerte oder Patientendaten angenommen. Es erfolgt keine Beurteilung, Diagnose, Verschreibung oder Entwarnung. Wenden Sie sich bei persönlichen Gesundheitsfragen an medizinisches Fachpersonal.', 'Wenn Sie einen Notfall vermuten oder jemand unmittelbar in Gefahr ist, rufen Sie jetzt den örtlichen Notruf an oder gehen Sie in die nächste Notaufnahme. Warten Sie nicht auf eine Antwort auf dieser Seite.', 'Forschungslabor öffnen – nur feste fiktive Fälle'), 'es': ('Evaluación pública de síntomas no disponible', 'Aquí no se aceptan síntomas, resultados de laboratorio ni datos de pacientes. No se realiza ninguna evaluación, diagnóstico, prescripción ni se ofrece tranquilidad clínica. Para problemas de salud personales, consulte a un profesional sanitario cualificado.', 'Si cree que puede haber una emergencia o alguien está en peligro inmediato, llame ahora al número local de emergencias o acuda a urgencias. No espere una respuesta en esta página.', 'Abrir el laboratorio de investigación — solo casos ficticios fijos'), 'fr': ('Évaluation publique des symptômes indisponible', 'Aucun symptôme, résultat de laboratoire ni donnée de patient n’est accepté ici. Aucune évaluation, aucun diagnostic, aucune prescription ni réassurance clinique ne sont fournis. Pour un problème de santé personnel, consultez un professionnel de santé qualifié.', 'Si vous pensez à une urgence ou si quelqu’un est en danger immédiat, appelez maintenant le numéro d’urgence local ou allez aux urgences les plus proches. N’attendez pas de réponse sur cette page.', 'Ouvrir le laboratoire de recherche — uniquement des cas fictifs prédéfinis'), 'ru': ('Общедоступная оценка симптомов недоступна', 'Здесь не принимаются симптомы, результаты анализов и сведения о пациентах. Оценка, диагноз, назначение лечения и подтверждение безопасности не предоставляются. По личным вопросам здоровья обратитесь к квалифицированному медицинскому специалисту.', 'Если вы полагаете, что возникла экстренная ситуация или кто-либо в непосредственной опасности, немедленно позвоните в местную экстренную службу или ближайшее отделение неотложной помощи. Не ждите ответа на этой странице.', 'Открыть исследовательскую лабораторию — только заданные вымышленные случаи'), 'hi': ('सार्वजनिक लक्षण आकलन उपलब्ध नहीं है', 'यहाँ लक्षण, लैब परिणाम या रोगी की जानकारी स्वीकार नहीं की जाती। कोई आकलन, निदान, दवा का पर्चा या आश्वासन नहीं दिया जाता। व्यक्तिगत स्वास्थ्य समस्या के लिए योग्य स्वास्थ्य पेशेवर से संपर्क करें।', 'अगर आपको लगता है कि आपात स्थिति हो सकती है या कोई तत्काल खतरे में है, तो अभी स्थानीय आपातकालीन नंबर पर कॉल करें या नज़दीकी आपातकालीन विभाग जाएँ। इस पेज पर उत्तर का इंतज़ार न करें।', 'शोध प्रयोगशाला खोलें — केवल तय काल्पनिक मामले'), 'zh-hans': ('公开症状评估不可用', '本页面不接受症状、化验结果或患者信息，不提供评估、诊断、处方或安全保证。个人健康问题请咨询合格的医疗专业人员。', '如果您认为可能发生紧急情况，或有人正面临即时危险，请立即拨打当地急救电话或前往最近的急诊科。请勿等待本页面回复。', '打开研究实验室 — 仅限预设虚构病例')}

def homz_public_info(lang):
    heading, scope, help_text, lab = HOMZ_PUBLIC_INFO[lang]
    pre = pref(lang)
    body = f'''<div class="wrap narrow"><section class="page-head"><p class="eyebrow">HomzDoctor</p><h1>{html.escape(heading)}</h1>
<p class="hd-standing-help" data-standing-help="1">{html.escape(help_text)}</p>
<p class="lede" data-homz-nonassessment="1">{html.escape(scope)}</p>
<p><a class="btn" href="{pre}/homzdoctor/model-lab/">{html.escape(lab)}</a></p></section></div>'''
    return chrome(lang, pre + "/homzdoctor/", body, "HomzDoctor · Atlas Workbench", scope, "/homzdoctor/", extra_head=f'<link rel="stylesheet" href="/homzdoctor/homz.css?v={V}">')


def project_page(lang, p):
    if p['key'] == 'homzdoctor':
        return homz_public_info(lang)
    d = p[lang]; t = d['t']; pre = pref(lang)
    head_extra = ''
    if p['key'] == 'genopedia':
        # The live protein lookup owns this route: a mount point, its stylesheet
        # and its module. The stylesheet goes in the head, not in the body: a
        # stylesheet fetched from the body flashes the page unstyled on a slow
        # connection, which is a defect nobody sees on a fast one.
        head_extra = '<link rel="stylesheet" href="/genopedia/profile.css">'
        demo = ('<div id="profile"></div>'
                '<script type="module" src="/genopedia/profile.mjs"></script>')
    elif p['key'] == 'customs':
        demo = demo_customs(t, lang)
    elif p['key'] == 'homzdoctor':
        # The form needs the field labels from the project copy and the button and
        # note from the page strings, so it reads both rather than guessing which
        # dictionary a key landed in.
        demo = demo_homzdoctor({**t, **I18N['homzdoctor'][lang]}, lang)
    else:
        # The innovator demo needs the page strings as well as the project copy,
        # because its upload row sits among the page's own controls.
        if p['key'] == 'innovator':
            t = {**t, **I18N['innovator'][lang]}
        demo = {'innovator': demo_innovator, 'procad': demo_procad}[p['key']](t)
    if p['key'] == 'homzdoctor':
        # The case view rendered on the landing page is the same markup the case page
        # renders, so it needs the same stylesheet; without it the output lands unstyled.
        head_extra += f'<link rel="stylesheet" href="/homzdoctor/homz.css?v={V}">'
    if p['key'] == 'procad':
        head_extra += f'<link rel="stylesheet" href="/site/anatomy-gallery.css?v={V}">'
        # The library browser is the reference the measurements are read against, so
        # ProCAD carries it under the samples it already shows.
        head_extra += f'<link rel="stylesheet" href="/site/anatomy-library.css?v={V}">'
        # The mesh tool is the reason this page exists, so it comes first and it
        # is not folded away behind a disclosure: a visitor reads "open a dental
        # mesh" and the control to do it is right there. The Atlas Form gallery
        # follows it, with its own heading and disclaimer, and only the slice and
        # full measurements stay collapsed, inside demo_procad's own details.
        demo = (demo + atlas_form_gallery(lang, V)
                + f'<script type="module" src="/site/anatomy-gallery.js?v={V}"></script>'
                + anatomy_library_panel(lang)
                + f'<script type="module" src="/site/anatomy-library.js?v={V}"></script>')
    tags = ''.join(f'<span class="tag {"sample" if p["key"]=="homzdoctor" else ""}">{x}</span>' for x in d['tags'])
    host = SRC.get(p['key'], '')
    notes = ''
    for h3, items in d['notes']:
        notes += f'<div class="notes"><h3>{h3}</h3><ul>' + ''.join(f'<li>{x}</li>' for x in items) + '</ul></div>'
    i18n = json.dumps(I18N[p['key']][lang], ensure_ascii=False)
    cta = ''
    # The case service and the scan page are English pages of their own, so every
    # language links to them where they are.
    if p['key'] == 'homzdoctor':
        a1, a2 = CTA[lang]['homzdoctor']
        hd_prefix = '/ar' if lang == 'ar' else ''
        # The app is English and Arabic only, so the reader is told before they
        # land there rather than after.
        checklist = {
            'en': 'Print a visit checklist', 'ar': 'اطبع ورقة التحضير للزيارة',
            'de': 'Checkliste für den Arzttermin drucken (Englisch)',
            'es': 'Imprimir la lista para la consulta (en inglés)',
            'fr': 'Imprimer la fiche de consultation (en anglais)',
            'hi': 'डॉक्टर से मुलाक़ात की सूची प्रिंट करें (अंग्रेज़ी में)',
            'ru': 'Распечатать памятку к приёму (на английском)',
            'zh-hans': '打印就诊准备清单（英语）'
        }[lang]
        cta = (f'<div class="actions" style="margin-top:16px">'
               f'<a class="btn" href="{hd_prefix}/homzdoctor/visit-checklist.html">{checklist}</a>'
               f'<a class="btn ghost" href="/homzdoctor/enter?lang={lang}">{a1}</a>'
               f'<a class="btn ghost" href="{hd_prefix}/homzdoctor/clinic/" id="homz-clinic-link"'
               f' data-gated="{html.escape(a2, quote=True)}"'
               f' data-open="{html.escape(CLINIC_OPEN[lang], quote=True)}">{a2}</a></div>'
               f'<p class="note-inline" style="margin-top:8px">{t["app_note"]}</p>')
    elif p['key'] == 'procad':
        # The second button is the radiograph path, and its label has to say which
        # input it takes. It used to read as a licence note ("X-ray research only"),
        # which named the restriction and not the input, so a reader holding two
        # films had no way to tell that this was the door for them.
        mesh_labels = {
            'en': ('Open the local mesh inspector', 'Start from two radiographs (research only)'),
            'ar': ('افتح فاحص المجسمات المحلي', 'ابدأ من أشعتين (بحثي فقط)'),
            'de': ('Lokale Mesh-Prüfung öffnen', 'Mit zwei Röntgenbildern beginnen (nur Forschung)'),
            'es': ('Abrir el inspector local de mallas', 'Empezar con dos radiografías (solo investigación)'),
            'fr': ('Ouvrir l’inspecteur local de maillages', 'Partir de deux radiographies (recherche uniquement)'),
            'hi': ('स्थानीय मेश निरीक्षक खोलें', 'दो रेडियोग्राफ़ से शुरू करें (केवल शोध)'),
            'ru': ('Открыть локальную проверку сетки', 'Начать с двух рентгенограмм (только исследование)'),
            'zh-hans': ('打开本地网格检查器', '从两张 X 光片开始（仅供研究）')
        }
        mesh, research = mesh_labels[lang]
        cta = (f'<div class="actions" style="margin-top:16px">'
               f'<a class="btn" href="#pc-inspector">{mesh}</a>'
               f'<a class="btn ghost" href="{pre}/procad/scan/">{research}</a></div>')
    elif p['key'] == 'customs':
        cta = (f'<div class="actions" style="margin-top:16px">'
               f'<a class="btn ghost" href="{pre}/customs/check/">{CHECK_COPY[lang]["h1"]}</a>'
               f'<a class="btn ghost" href="{pre}/customs/origin/">{ORIGIN_COPY[lang]["h1"]}</a></div>')
    # The homzdoctor lede is the public-demo notice, printed under the heading, so About
    # does not print the same sentence again; every other project keeps its paragraph.
    about_lead = ('' if p['key'] == 'homzdoctor'
                  else f'<p class="sub" style="margin-top:12px">{d["lede"]}</p>')
    # One implementation per function. The GenoPedia route is the viewer module
    # mounted above; site/genopedia.js is the retired atlas-pages widget and is not
    # loaded here, because two copies of the same functions is how a fix lands in
    # the copy that is not served.
    # procad.js is an ES module, because it imports the OBJ reader it shares with the anatomy
    # gallery (atlas-pages/mesh-obj.js): a fix to mesh reading lands on both pages or neither.
    # A module is deferred already, so the page's timing does not change.
    page_script = '' if p['key'] == 'genopedia' else (
        f'<script type="module" src="/site/{p["js"]}?v={V}"></script>' if p['key'] == 'procad'
        else f'<script src="/site/{p["js"]}?v={V}" defer></script>')
    # The customs page states the number and where it comes from, in the About block, so a reader
    # can check it instead of taking it.
    about_bench = (f'<p class="sub" id="cc-bench-version" style="margin-top:12px">{bench_version_line(lang)}</p>'
                   f'<p class="sub" id="cc-benchmark" style="margin-top:4px">{BENCH_NOTE.get(lang, BENCH_NOTE["en"])}</p>'
                   if p['key'] == 'customs' else '')
    body = f'''<div class="wrap narrow">
<section class="page-head">
  <p class="eyebrow">{d['eyebrow']}</p>
  <h1>{d['h1']}</h1>
  <p class="lede">{d['short']}</p>
  <div class="src-line">{tags}{f'<span class="host" id="cc-host">{host}</span>' if host else ''}</div>
  {cta}
</section>
<section class="tool-wrap">{demo}</section>
<section class="band" style="padding-top:18px">
  <details class="about"><summary>{NAV[lang]['about']}</summary><div class="about-body">
    {about_lead}
    {about_bench}
    {notes}
  </div></details>
  <p class="backlink"><a class="textlink" href="{pre}/">{NAV[lang]['back']}</a></p>
</section>
</div>
<script type="application/json" id="i18n">{i18n}</script>
{page_script}'''
    title = f"{d['name']} · Atlas Workbench"
    # Only the customs page calls the vision model, so only it carries the mark its licence asks
    # for; putting it in the shared footer would claim the other pages use a model they do not.
    # The pages that call a Llama model carry the mark its licence asks for, each with a sentence
    # saying what that model does there; a page that does not call one must not claim it.
    footer_extra = LLAMA_FOOTERS.get(p['key'], {}).get(lang, '')
    return chrome(lang, pre + '/' + p['key'] + '/', body, title, d['lede'], '/' + p['key'] + '/',
                  extra_head=head_extra, footer_extra=footer_extra)

# The fixture's identity, read from its manifest rather than typed here, so it cannot drift from the
# file the numbers were measured on. One short line: a reader who sees a percentage should see which
# fixture it came from in the same glance, and a version they can compare against a later one is enough.
BENCH_MANIFEST = json.loads((Path(__file__).resolve().parent.parent / 'data' / 'customs' / 'benchmark' / 'manifest.json').read_text(encoding='utf-8'))
BENCH_VERSION = {
 'en': 'Fixture version {v}: {rows} titles, {held} held out',
 'ar': 'نسخة الملف {v}: {rows} عنوان، منهم {held} محجوزين للاختبار',
 'de': 'Version des Datensatzes {v}: {rows} Titel, davon {held} zurückgehalten',
 'es': 'Versión del conjunto {v}: {rows} títulos, {held} reservados',
 'fr': 'Version du jeu {v} : {rows} titres, dont {held} mis de côté',
 'ru': 'Версия набора {v}: {rows} названий, {held} отложено',
 'hi': 'सेट संस्करण {v}: {rows} शीर्षक, {held} अलग रखे गए',
 'zh-hans': '样本版本 {v}：{rows} 条标题，其中 {held} 条留出',
}
def bench_version_line(lang):
    tpl = BENCH_VERSION.get(lang, BENCH_VERSION['en'])
    return tpl.format(v=BENCH_MANIFEST['version'], rows=BENCH_MANIFEST['rows'],
                      held=BENCH_MANIFEST['held_out']['count'])

# The fixture behind the accuracy figures, said on the page rather than only in a report. A number
# nobody can reproduce is a claim; the titles are public supplier product names, so there is no
# reason to keep them back.
BENCH_NOTE = {
 'en': 'The accuracy figures on this page are measured on a fixture anyone can download: <a href="/data/customs/benchmark/supplier-titles.jsonl">603 real supplier product titles</a>, each with the code the supplier prints on its own page, and <a href="/data/customs/benchmark/rejected.json">167 titles left out</a> with the reason for each. The figure is the share of those titles where the line the schedule prints appears in the answer or in the list offered, and <code>node scripts/customs-benchmark.mjs</code> in the repository reproduces it.',
 'ar': 'أرقام الدقة في الصفحة دي متقاسة على ملف حد يقدر ينزّله: <a href="/data/customs/benchmark/supplier-titles.jsonl">603 عنوان منتج حقيقي من صفحات المورّدين</a>، كل واحد معاه الكود اللي المورّد نفسه كاتبه على صفحته، و<a href="/data/customs/benchmark/rejected.json">167 عنوان اتشالوا</a> ومعاه سبب شيل كل واحد. الرقم هو نسبة العناوين اللي السطر اللي الجدول بيطبعه ظهر فيها في الإجابة أو في القايمة المعروضة، و<code>node scripts/customs-benchmark.mjs</code> في المستودع بيعيد نفس القياس.',
 'es': 'Las cifras de precisión de esta página se miden sobre un conjunto que cualquiera puede descargar: <a href="/data/customs/benchmark/supplier-titles.jsonl">603 títulos reales de productos de proveedores</a>, cada uno con el código que el proveedor imprime en su propia página, y <a href="/data/customs/benchmark/rejected.json">167 títulos descartados</a> con el motivo de cada uno. La cifra es la proporción de esos títulos en la que la línea que publica el arancel aparece en la respuesta o en la lista ofrecida, y <code>node scripts/customs-benchmark.mjs</code> en el repositorio la reproduce.',
 'de': 'Die Genauigkeitsangaben auf dieser Seite werden an einem Datensatz gemessen, den jeder herunterladen kann: <a href="/data/customs/benchmark/supplier-titles.jsonl">603 echte Produkttitel von Lieferanten</a>, jeweils mit dem Code, den der Lieferant auf seiner eigenen Seite angibt, und <a href="/data/customs/benchmark/rejected.json">167 nicht verwendete Titel</a> mit dem Grund für jeden. Die Zahl ist der Anteil dieser Titel, bei denen die im Tarif gedruckte Position in der Antwort oder in der angebotenen Liste erscheint; <code>node scripts/customs-benchmark.mjs</code> im Repository reproduziert sie.',
 'fr': 'Les chiffres de précision de cette page sont mesurés sur un jeu que chacun peut télécharger : <a href="/data/customs/benchmark/supplier-titles.jsonl">603 titres réels de produits fournisseurs</a>, chacun avec le code que le fournisseur imprime sur sa propre page, et <a href="/data/customs/benchmark/rejected.json">167 titres écartés</a> avec le motif de chacun. Le chiffre est la part de ces titres où la ligne imprimée par le tarif apparaît dans la réponse ou dans la liste proposée, et <code>node scripts/customs-benchmark.mjs</code> dans le dépôt le reproduit.',
 'ru': 'Показатели точности на этой странице измерены на наборе, который может скачать каждый: <a href="/data/customs/benchmark/supplier-titles.jsonl">603 реальных названий товаров от поставщиков</a>, каждое с кодом, который поставщик печатает на своей странице, и <a href="/data/customs/benchmark/rejected.json">167 отброшенных названий</a> с причиной по каждому. Число — доля этих названий, где строка, напечатанная в тарифе, появляется в ответе или в предложенном списке; <code>node scripts/customs-benchmark.mjs</code> в репозитории воспроизводит его.',
 'hi': 'इस पृष्ठ की सटीकता के आँकड़े ऐसे सेट पर नापे गए हैं जिसे कोई भी डाउनलोड कर सकता है: <a href="/data/customs/benchmark/supplier-titles.jsonl">आपूर्तिकर्ताओं के 603 असली उत्पाद शीर्षक</a>, हर एक के साथ वह कोड जो आपूर्तिकर्ता अपने पृष्ठ पर छापता है, और <a href="/data/customs/benchmark/rejected.json">167 छोड़े गए शीर्षक</a> हर एक के कारण के साथ। संख्या उन शीर्षकों का हिस्सा है जिनमें टैरिफ़ की छपी पंक्ति उत्तर में या दी गई सूची में आती है; रिपॉज़िटरी में <code>node scripts/customs-benchmark.mjs</code> इसे दोबारा नापता है।',
 'zh-hans': '本页的准确率数字建立在一份任何人都能下载的样本上：<a href="/data/customs/benchmark/supplier-titles.jsonl">603 条真实的供应商产品标题</a>，每条都附有供应商在自己页面上标明的编码，以及 <a href="/data/customs/benchmark/rejected.json">167 条被剔除的标题</a>及各自原因。这个数字是这些标题中，税则所印条目出现在答案或候选列表里的比例；仓库中的 <code>node scripts/customs-benchmark.mjs</code> 可以复现它。',
}

# The photo reader on the customs page calls Llama 3.2 through Workers AI, and the Llama 3.2
# Community License asks for the mark "Built with Llama" wherever a service that uses the model is
# offered. The mark is Meta's and stays in English in every language, exactly as written; the
# sentence beside it is in the reader's own language and says what the mark refers to. It sits in
# the footer notice, with the other notices, rather than in a line of its own.
LLAMA_NOTE = {
 'en': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. The photo reader on this page runs Llama 3.2, a model by Meta, and this is the attribution its licence asks for.',
 'ar': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. قارئ الصور في الصفحة دي بيشتغل على Llama 3.2، موديل من ميتا، والسطر ده هو الإسناد اللي رخصته بتطلبه.',
 'de': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. Der Fotoleser auf dieser Seite läuft mit Llama 3.2, einem Modell von Meta; das ist die Namensnennung, die seine Lizenz verlangt.',
 'es': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. el lector de fotos de esta página funciona con Llama 3.2, un modelo de Meta, y esta es la atribución que exige su licencia.',
 'fr': ' <span class="llama-mark">Built with Llama</span> : le lecteur de photos de cette page fonctionne avec Llama 3.2, un modèle de Meta, et c’est la mention que sa licence exige.',
 'hi': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. इस पृष्ठ का फ़ोटो पढ़ने वाला हिस्सा Llama 3.2 पर चलता है, जो Meta का मॉडल है, और यह उसके लाइसेंस की माँगी हुई श्रेय-सूचना है।',
 'ru': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. распознавание фото на этой странице работает на Llama 3.2, модели Meta, и это указание авторства, которого требует её лицензия.',
 'zh-hans': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. 本页的照片识别使用 Meta 的 Llama 3.2 模型，这行文字即其许可证要求的署名。',
}

# The two other pages that call a Llama model. The mark is Meta's and stays in English, exactly as
# written, in an ltr span so the Arabic footer does not reorder it; the sentence beside it is in the
# reader's language and says what that model does ON THIS PAGE, which is not the photo reader.
LLAMA_NOTE_INNOVATOR = {
 'en': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. The second model that writes the concepts on this page is Llama 3.3, run by Cloudflare Workers AI, and this is the attribution its licence asks for.',
 'ar': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. الموديل التاني اللي بيكتب الأفكار في الصفحة دي هو Llama 3.3 اللي بيشتغل على Cloudflare Workers AI، والسطر ده هو الإسناد اللي رخصته بتطلبه.',
 'de': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. Das zweite Modell, das die Konzepte auf dieser Seite schreibt, ist Llama 3.3, betrieben von Cloudflare Workers AI; das ist die Namensnennung, die seine Lizenz verlangt.',
 'es': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. el segundo modelo que escribe los conceptos de esta página es Llama 3.3, ejecutado por Cloudflare Workers AI, y esta es la atribución que exige su licencia.',
 'fr': ' <span class="llama-mark" dir="ltr">Built with Llama</span> : le second modèle qui écrit les concepts de cette page est Llama 3.3, exécuté par Cloudflare Workers AI, et c’est la mention que sa licence exige.',
 'hi': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. इस पृष्ठ पर अवधारणाएँ लिखने वाला दूसरा मॉडल Llama 3.3 है, जो Cloudflare Workers AI पर चलता है, और यह उसके लाइसेंस की माँगी हुई श्रेय-सूचना है।',
 'ru': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. Вторая модель, которая пишет концепции на этой странице, — Llama 3.3 под управлением Cloudflare Workers AI, и это указание авторства, которого требует её лицензия.',
 'zh-hans': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. 本页撰写概念时使用的第二个模型是运行在 Cloudflare Workers AI 上的 Llama 3.3，这行文字即其许可证要求的署名。',
}
LLAMA_NOTE_HOMZ = {
 'en': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. The clinical check falls back to Llama 3.3, run by Cloudflare Workers AI, when the first model does not answer, and this is the attribution its licence asks for.',
 'ar': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. الفحص السريري بيرجع لـ Llama 3.3 اللي بيشتغل على Cloudflare Workers AI لو الموديل الأول ما ردش، والسطر ده هو الإسناد اللي رخصته بتطلبه.',
 'de': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. Die klinische Prüfung weicht auf Llama 3.3 aus, betrieben von Cloudflare Workers AI, wenn das erste Modell nicht antwortet; das ist die Namensnennung, die seine Lizenz verlangt.',
 'es': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. la comprobación clínica recurre a Llama 3.3, ejecutado por Cloudflare Workers AI, cuando el primer modelo no responde, y esta es la atribución que exige su licencia.',
 'fr': ' <span class="llama-mark" dir="ltr">Built with Llama</span> : la vérification clinique se rabat sur Llama 3.3, exécuté par Cloudflare Workers AI, lorsque le premier modèle ne répond pas, et c’est la mention que sa licence exige.',
 'hi': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. जब पहला मॉडल उत्तर नहीं देता, तब नैदानिक जाँच Llama 3.3 पर चली जाती है, जो Cloudflare Workers AI पर चलता है, और यह उसके लाइसेंस की माँगी हुई श्रेय-सूचना है।',
 'ru': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. Клиническая проверка переходит на Llama 3.3 под управлением Cloudflare Workers AI, когда первая модель не отвечает, и это указание авторства, которого требует её лицензия.',
 'zh-hans': ' <span class="llama-mark" dir="ltr">Built with Llama</span>. 当第一个模型没有回应时，临床检查会改用运行在 Cloudflare Workers AI 上的 Llama 3.3，这行文字即其许可证要求的署名。',
}
LLAMA_FOOTERS = {'customs': LLAMA_NOTE, 'innovator': LLAMA_NOTE_INNOVATOR, 'homzdoctor': LLAMA_NOTE_HOMZ}

# ---------------------------------------------------------------- sources page
SOURCES = {
 'en': dict(h1='Where the data comes from', lede='Every live figure on this site comes from one of the sources below. Read dates are the dates the pages were checked, not the date the source last changed. Three of them are not registers: the model that writes the concepts, the image service that draws the illustrations, and the tariff files the Customs page prices against.',
   th=['Source', 'Used for', 'Access', 'Checked'],
   rows=[
    ('Crossref REST API', 'Paper search on Innovator', 'api.crossref.org/works, no key', '17 Dec 2026', 'https://api.crossref.org/works'),
    ('OpenAlex API', 'Second paper search on Innovator. It answers only while the free daily budget shared per network lasts, and the page says when it did not', 'api.openalex.org/works, no key, shared daily budget', '17 Dec 2026', 'https://api.openalex.org/works'),
    ('Semantic Scholar API', 'Paper search on Innovator, asked only when OpenAlex has nothing or is out of its budget. Its keyless pool is shared and often answers 429, so Europe PMC is asked after it', 'api.semanticscholar.org/graph/v1/paper/search, no key, shared pool', '21 Dec 2026', 'https://api.semanticscholar.org/'),
    ('arXiv API', 'Preprints on Innovator, so a search still answers when OpenAlex is out of budget', 'export.arxiv.org/api/query, no key', '17 Dec 2026', 'https://info.arxiv.org/help/api/index.html'),
    ('Europe PMC', 'Paper search on Innovator when OpenAlex and Semantic Scholar do not answer, and full text and figures behind a concept where an open-access copy exists', 'ebi.ac.uk/europepmc/webservices/rest, no key', '17 Dec 2026', 'https://europepmc.org/'),
    ('Groq', 'The first model that writes the concepts and the conversation on Innovator, used when this deployment holds its key. Not a register: it is the model, and its free tier needs no card', 'openai/gpt-oss-120b, Groq free tier', '21 Dec 2026', 'https://console.groq.com/docs/'),
    ('Cloudflare Workers AI', 'The second model that writes the concepts and the conversation on Innovator, used when Groq is not configured or does not answer. Not a register: it is the model, and it runs on the deployment\u2019s own binding, no card', 'llama-3.3-70b-instruct, Workers AI binding', '17 Dec 2026', 'https://developers.cloudflare.com/workers-ai/'),
    ('Pollinations image service', 'The pictures on Innovator when the deployment\u2019s own image model does not answer. Not a register: it draws an illustration from the concept\u2019s own parts, and the page says so on every figure', 'image.pollinations.ai, no key, one image every 45 seconds per network', '18 Dec 2026', 'https://pollinations.ai/'),
    ('UniProt REST API', 'Human protein records on GenoPedia', 'rest.uniprot.org/uniprotkb, no key', '17 Dec 2026', 'https://www.uniprot.org/help/api'),
    ('PDB', 'Experimental structures on GenoPedia, read through its own gate', 'rcsb.org, no key', '17 Dec 2026', 'https://www.rcsb.org/'),
    ('AlphaFold DB', 'Predicted structures on GenoPedia, read through its own gate', 'alphafold.ebi.ac.uk, no key', '17 Dec 2026', 'https://alphafold.ebi.ac.uk/'),
    ('RefSeq (NCBI)', 'The transcript map on GenoPedia, read through its own gate', 'ncbi.nlm.nih.gov/refseq, no key', '17 Dec 2026', 'https://www.ncbi.nlm.nih.gov/refseq/'),
    ('Egyptian Customs tariff', 'Published import rates on Customs Compass', 'customs.gov.eg/Services/Tarif, no API', '17 Dec 2026', 'https://www.customs.gov.eg/Services/Tarif'),
    ('Nafeza tariff lookup', 'Official lookup link, Arabic and English', 'nafeza.gov.eg/ar/tariff, no API', '17 Dec 2026', 'https://www.nafeza.gov.eg/ar/tariff'),
    ('Central Bank of Egypt exchange rates', 'The rate Customs Compass converts at, read through Frankfurter, which republishes the bank\u2019s own quote', 'api.frankfurter.dev/v2/rates with providers=cbe, no key', '19 Dec 2026', 'https://api.frankfurter.dev/v2/rates'),
    ('United States HTS', 'The US rates Customs Compass prices against, loaded as published files', 'hts.usitc.gov, no API', '17 Dec 2026', 'https://hts.usitc.gov/'),
    ('European Union TARIC', 'The EU rates Customs Compass prices against, loaded as published files', 'taxation-customs.ec.europa.eu, no API', '17 Dec 2026', 'https://taxation-customs.ec.europa.eu/online-services/online-services-and-databases-customs/eu-customs-tariff-taric_en'),
    ('Australian customs tariff', 'The Australian rates Customs Compass prices against, loaded as published files', 'abf.gov.au, no API', '17 Dec 2026', 'https://www.abf.gov.au/importing-exporting-and-manufacturing/tariff-classification/current-tariff'),
    ('EPO European Publication Server', 'Patent lookup by publication number', 'Public, no key; linked for a manual lookup, not called', '17 Dec 2026', 'https://data.epo.org/publication-server/'),
   ],
   note_h='What is deliberately missing',
   notes=['Two small server functions exist: the clinician case service, and a tariff lookup proxy that the duty reference page uses. The customs search uses neither; your browser reads the published tariff files under /data/tariffs/ directly, so no proxy sees the code you look up.',
     'Patent registers need a registered key, and the free ones refuse automated queries. Rather than fake a search, the Innovator page links to the public register and says patents are not searched.', 'OpenAlex answers only while the free daily budget shared per network lasts. A free key would give it its own budget, and that needs an account, so it is a decision rather than a fix.'],
   back='All projects'),
 'ar': dict(h1='البيانات جاية منين', lede='كل رقم حي في الموقع ده جاي من واحد من المصادر دي. تواريخ القراءة هي تواريخ فحص الصفحات، مش تاريخ آخر تعديل في المصدر. تلاتة منهم مش سجلات: الموديل اللي بيكتب الأفكار، وخدمة الصور اللي بترسم الرسومات، وملفات التعريفة اللي صفحة الجمارك بتحسب بيها.',
   th=['المصدر', 'بيستخدم في', 'الوصول', 'اتفحص في'],
   rows=[
    ('واجهة Crossref', 'بحث الأبحاث في Innovator', 'api.crossref.org/works، من غير مفتاح', '١٧ ديسمبر ٢٠٢٦', 'https://api.crossref.org/works'),
    ('واجهة OpenAlex', 'بحث تاني للأبحاث في Innovator. بيجاوب بس طول ما الحصة اليومية المجانية المشتركة على الشبكة فاضلة، والصفحة بتقول لما مجاوبش', 'api.openalex.org/works، من غير مفتاح، حصة يومية مشتركة', '١٧ ديسمبر ٢٠٢٦', 'https://api.openalex.org/works'),
    ('واجهة Semantic Scholar', 'بحث الأبحاث في Innovator، بيتسأل بس لما OpenAlex مالاقيش حاجة أو حصته خلصت. الحصة من غير مفتاح مشتركة وكتير بترد 429، فبعدها بيتسأل Europe PMC', 'api.semanticscholar.org/graph/v1/paper/search، من غير مفتاح، حصة مشتركة', '٢١ ديسمبر ٢٠٢٦', 'https://api.semanticscholar.org/'),
    ('واجهة arXiv', 'أبحاث مبدئية (preprints) في Innovator، عشان البحث يفضل يجاوب لما OpenAlex تخلص حصته', 'export.arxiv.org/api/query، من غير مفتاح', '١٧ ديسمبر ٢٠٢٦', 'https://info.arxiv.org/help/api/index.html'),
    ('Europe PMC', 'بحث الأبحاث في Innovator لما OpenAlex و Semantic Scholar مايجاوبوش، والنص الكامل والصور اللي الفكرة بتتبني عليها لو فيه نسخة مفتوحة', 'ebi.ac.uk/europepmc/webservices/rest، من غير مفتاح', '١٧ ديسمبر ٢٠٢٦', 'https://europepmc.org/'),
    ('Groq', 'أول موديل بيكتب الأفكار والمحادثة في Innovator، بيستخدم لو النشر ده عنده المفتاح. مش سجل: ده الموديل، وحصته المجانية مش محتاجة كارت', 'openai/gpt-oss-120b، الحصة المجانية من Groq', '21 ديسمبر 2026', 'https://console.groq.com/docs/'),
    ('Cloudflare Workers AI', 'تانى موديل بيكتب الأفكار والمحادثة في Innovator، بيستخدم لما Groq مش متظبط أو مايردش. مش سجل بيانات: ده الموديل نفسه، وبيشتغل على ربط النشر، من غير كارت', 'llama-3.3-70b-instruct على Workers AI', '١٧ ديسمبر ٢٠٢٦', 'https://developers.cloudflare.com/workers-ai/'),
    ('خدمة صور Pollinations', 'الصور في Innovator لما موديل الصور بتاع النشر مجاوبش. مش سجل بيانات: بترسم رسمة توضيحية من أجزاء الفكرة نفسها، والصفحة بتقول ده على كل صورة', 'image.pollinations.ai، من غير مفتاح، صورة كل ٤٥ ثانية لكل شبكة', '١٨ ديسمبر ٢٠٢٦', 'https://pollinations.ai/'),
    ('واجهة UniProt', 'سجلات بروتين الإنسان في GenoPedia', 'rest.uniprot.org/uniprotkb، من غير مفتاح', '١٧ ديسمبر ٢٠٢٦', 'https://www.uniprot.org/help/api'),
    ('PDB', 'التراكيب التجريبية في GenoPedia، بتتقري من بوابتها', 'rcsb.org، من غير مفتاح', '١٧ ديسمبر ٢٠٢٦', 'https://www.rcsb.org/'),
    ('AlphaFold DB', 'التراكيب المتوقعة في GenoPedia، بتتقري من بوابتها', 'alphafold.ebi.ac.uk، من غير مفتاح', '١٧ ديسمبر ٢٠٢٦', 'https://alphafold.ebi.ac.uk/'),
    ('RefSeq (NCBI)', 'خريطة النسخ في GenoPedia، بتتقري من بوابتها', 'ncbi.nlm.nih.gov/refseq، من غير مفتاح', '١٧ ديسمبر ٢٠٢٦', 'https://www.ncbi.nlm.nih.gov/refseq/'),
    ('التعريفة الجمركية المصرية', 'أسعار الاستيراد المنشورة في بوصلة الجمارك', 'customs.gov.eg/Services/Tarif، مفيش API', '١٧ ديسمبر ٢٠٢٦', 'https://www.customs.gov.eg/Services/Tarif'),
    ('بحث التعريفة في نافذة', 'رابط البحث الرسمي بالعربي والإنجليزي', 'nafeza.gov.eg/ar/tariff، مفيش API', '١٧ ديسمبر ٢٠٢٦', 'https://www.nafeza.gov.eg/ar/tariff'),
    ('أسعار صرف البنك المركزي المصري', 'السعر اللي بوصلة الجمارك بتحوّل بيه، بيتقري من Frankfurter اللي بينشر اقتباس البنك نفسه', 'api.frankfurter.dev/v2/rates مع providers=cbe، من غير مفتاح', '١٩ ديسمبر ٢٠٢٦', 'https://api.frankfurter.dev/v2/rates'),
    ('تعريفة الولايات المتحدة HTS', 'أسعار أمريكا اللي بوصلة الجمارك بتحسب بيها، محمّلة كملفات منشورة', 'hts.usitc.gov، مفيش API', '١٧ ديسمبر ٢٠٢٦', 'https://hts.usitc.gov/'),
    ('تعريفة الاتحاد الأوروبي TARIC', 'أسعار الاتحاد الأوروبي اللي بوصلة الجمارك بتحسب بيها، محمّلة كملفات منشورة', 'taxation-customs.ec.europa.eu، مفيش API', '١٧ ديسمبر ٢٠٢٦', 'https://taxation-customs.ec.europa.eu/online-services/online-services-and-databases-customs/eu-customs-tariff-taric_en'),
    ('تعريفة أستراليا', 'أسعار أستراليا اللي بوصلة الجمارك بتحسب بيها، محمّلة كملفات منشورة', 'abf.gov.au، مفيش API', '١٧ ديسمبر ٢٠٢٦', 'https://www.abf.gov.au/importing-exporting-and-manufacturing/tariff-classification/current-tariff'),
    ('سجل النشر الأوروبي EPO', 'البحث برقم النشر', 'عام ومن غير مفتاح؛ بنحيل عليه للبحث اليدوي، ومبنتصلش بيه', '١٧ ديسمبر ٢٠٢٦', 'https://data.epo.org/publication-server/'),
   ],
   note_h='اللي ناقص عن قصد',
   notes=['في دالتين سيرفر صغيرين: خدمة حالات الأطباء، ووسيط بحث عن التعريفة بتستخدمه صفحة مرجع الرسوم. بحث الجمارك مش بيستخدم ولا واحدة منهم؛ متصفحك بيقرا ملفات التعريفة المنشورة تحت /data/tariffs/ على طول، فمفيش وسيط بيشوف الكود اللي بتدوّر عليه.',
     'سجلات البراءات محتاجة مفتاح مسجّل، والمجانية منها بترفض الاستعلامات الآلية. بدل ما نعمل بحث وهمي، صفحة Innovator بتحيل على السجل العام.'],
   back='كل المشاريع')}

def sources_page(lang):
    s = SOURCES[lang]; pre = pref(lang)
    def _row(a, b, c, d, url=''):
        name = (f'<a href="{html.escape(url)}" rel="noopener">{a}</a>' if url else a)
        return (f'<li><b>{name}</b><span class="src-use">{b}</span>'
                f'<span class="src-access mono">{c}</span>'
                f'<span class="src-checked">{"" if d in _NOT_RECORDED.values() else s["th"][3] + " "}{d}</span></li>')
    rows = ''.join(_row(*r) for r in s['rows'])
    body = f'''<div class="wrap narrow">
<section class="page-head"><p class="eyebrow">{NAV[lang]['sources']}</p><h1>{s['h1']}</h1><p class="lede">{s['lede']}</p></section>
<section class="band" style="padding-top:6px">
  <ul class="src-list">{rows}</ul>
</section>
<section class="band">
  <div class="notes"><h3>{s['note_h']}</h3><ul>{''.join(f'<li>{x}</li>' for x in s['notes'])}</ul></div>
  <p class="backlink"><a class="textlink" href="{pre}/">{s['back']}</a></p>
</section>
</div>'''
    return chrome(lang, pre + '/sources/', body, (s['h1'] + ' · Atlas Workbench'), s['lede'], '/sources/')

# ---------------------------------------------------------------- 404
# ---------------------------------------------------------------- investor brief
# Unindexed and unlinked, like the hub pages. Every figure here was measured:
# the five browser demos on the live site on 15 and 16 December 2026 at a
# 390-pixel phone width, and the robotic surgery numbers from the training runs
# recorded in that project’s repository on 16 December 2026. Nothing is
# estimated, and where something was not verified the page says so.
BRIEF = {
 'en': dict(
   title='Atlas Workbench · investor brief',
   desc='What the six projects do today, the figures measured on 15 and 16 December 2026, and what is missing.',
   eyebrow='Investor brief',
   h1='What the six projects do today, measured',
   lede='Five working demos that run in a browser, and a sixth project that trains on public surgical video: the number each one produced on 15 and 16 December 2026, and what is honestly missing.',
   how='How to read this',
   how_items=[
     'Every figure below was measured, not estimated. The five demos were measured on the live site at atlasworkbench.pages.dev on 15 and 16 December 2026 at a phone width of 390 pixels; the robotic surgery numbers come from the training runs recorded in that project\u2019s repository on 16 December 2026. Where something was not verified, the page says which part.',
     'The problem statements are written from the user\u2019s side. They are not interview transcripts: no user interviews have been run yet, and this page does not pretend otherwise.',
     'There is no market size, no revenue model, no pricing and no roadmap on this page, because none of them exist yet.',
     'The five browser tools run in the page, in {LANGS}, without signing in. The clinician review page is the exception: it keeps a clinician account and the cases sent to it on the site server, and cases expire after 120 days. The sixth, robotic surgery, now has one page of its own, in English: it states what that project runs on real input today and what is still a stub, and it offers the printed target sheet a visitor can photograph to turn a render into a measurement. It has no live demo and it drives no hardware.',
     'A project page\u2019s own files, the HTML with its CSS and its script, come to 14 to 18 KB compressed (measured on the built bundle on 15 December 2026), and none of them loads a framework or a web font.',
     'All 20 pages, in both languages, were opened at a phone width of 390 pixels on 16 December 2026 with no console error and no sideways scrolling; the slowest of them finished loading in 0.7 seconds. The pages in every other language were opened at 390 and 1280 pixels on 16 December 2026, also with no console error and no sideways scrolling.',
     'Text on all 20 pages measures at least 4.8 to 1 against its background in the light theme and 5.9 to 1 in the dark, checked element by element on 16 December 2026; the AA threshold for body text is 4.5 to 1.',
     'The 228 buttons, links and fields on the seven main pages all carry a name a screen reader can read (checked on 16 December 2026).'],
   labels=dict(problem='The problem, from the user\u2019s side', does='What it does today',
               measured='What was measured on 15 and 16 December 2026', missing='What is missing'),
   items=[
    dict(name='Innovator', kind='Prior-art search over the Crossref register',
      problem='Before I spend months on an idea I have to know what already exists. The register is free but clumsy, and what I keep is a folder of PDFs I cannot search again. What I need is a search I can narrow by date and type, and a list of the papers I picked with a note of how I found them.',
      does=['Searches the whole Crossref register from the page, 189,934,018 records when it was checked on 16 December 2026, with a publication-date range, a record type, a sort (newest, oldest, most relevant, most cited) and 20, 50 or 100 results per search.',
            'Shows how often each record has been cited, and opens a single record from a pasted DOI.',
            'Keeps a dossier across visits, with per-line removal, and records every search in a log that goes into the .txt download with the dossier; any line in the log runs again with one tap.',
            'Downloads the dossier as plain text, as CSV, or as a .ris file that a reference manager opens.',
            'Re-runs a search from its link, and reads it again when the link is opened.'],
      measured=['20 records returned in 448 ms in English and 235 ms in Arabic; 50 records returned in 698 ms.',
                'On a citation-sorted search, 20 of 20 results carried a citation count, and the top three held 5,994, 4,474 and 3,693 citations.',
                'A pasted DOI resolved to its one record; a DOI that does not exist returned an error message and left the search usable.',
                'A search link re-ran the same query after the page was opened from a different page.',
                'In a 50-record sample, newest first, every record carried a DOI, 2 carried an abstract from Crossref and 1 had a citation count: abstracts and citation counts appear where the register has them, not everywhere.'],
      missing=['No patent registers. The automated routes need a registered key and the free ones refuse automated queries, so the page links to the public one instead of faking a search.',
               'No full text and no claim comparison, so it cannot give a novelty opinion. It reads Crossref metadata only.',
               'Up to 100 results per search and no paging beyond that; no saved lists and no sync between devices.']),
    dict(name='GenoPedia', kind='Human protein records from UniProt',
      problem='I need to know what a protein does, where it sits and what its sequence looks like, and I need it in one place instead of six tabs. The register is authoritative; reading it is the slow part.',
      does=['Searches reviewed human protein records on UniProt, with a switch to include unreviewed entries and 10, 25 or 50 results per search.',
            'Reads a record inside the page: function, subunit, location, disease involvement, tissue, cofactor, induction, modifications, family, UniProt\u2019s own caution, keywords, the numbered sequence, PDB structures, AlphaFold and key references.',
            'Copies the sequence and downloads it as FASTA, copies the whole record as plain text, opens a record directly from an accession, and keeps the last six records opened as chips.',
            'Compares the open record with a second accession, field by field: gene, length, molecular weight, review status, function, where it is found, linked diseases and known structures.'],
      measured=['The p53 record rendered 13 sections, 6 references with titles, 161 PubMed links, 8 PDB structures and 1 AlphaFold entry, for a 393-amino-acid sequence.',
                'The haemoglobin beta record rendered 11 labelled sections on the Arabic page.',
                'A search for "hemoglobin" returned 10 human records; an accession typed into the box opened its record in about three seconds.',
                'Comparing haemoglobin alpha (P69905) with beta (P68871) filled eight rows in one step: HBA1, HBA2 against HBB; 142 against 147 amino acids; 15,258 against 15,998 Da; 356 PDB structures against 350, an AlphaFold model for each; and the linked diseases listed for both.'],
      missing=['No variant interpretation, no structure viewer, no pathway cross-references, and no clinical claim of any kind.',
               'The record text stays English because that is how UniProt publishes it; the labels are translated.',
               'Up to 50 results per search and no paging beyond that; no saved lists.'],),
    dict(name='HomzDoctor', kind='A structured intake that ends in one page for a clinician',
      problem='I know my story but I cannot tell it in the order a doctor needs it, so the first minutes of a visit go on questions I could have answered before I arrived.',
      does=['Asks the fields a clinician asks for: age band, sex, main concern, duration, onset, severity, what makes it worse or better, other symptoms, medicines, allergies, long-term conditions, and what the patient already has.',
            'Builds one ordered summary and prints it on a single page; the draft comes back after the page is closed, and up to ten cases stay saved in the browser and download as one text file.'],
      measured=['A filled intake produced a 27-line summary in English and 27 lines in Arabic.',
                'The draft returned after a page reload with the age band and the concern intact.',
                'The summary carries eight parts and ends with three questions to bring to the visit.'],
      missing=['No diagnosis, no triage and no severity scoring; the page says so on every screen.',
               'No clinician directory in the form; ten cases at most, and they stay in this browser until you download the file yourself. Sending a case to the review page is the one step that stores it on the server, and cases expire after 120 days.',
               'The print button is wired, and every selector in the print stylesheet matches the summary when it is built (checked on the live page, 15 December 2026); the paper layout itself has not been seen in a print preview.']),
    dict(name='ProCAD', kind='Measurement and sectioning of a dental mesh in the browser',
      problem='When someone sends me a crown file I need its dimensions, its volume and a cross-section at a height I choose. A viewer shows me the shape and stops there.',
      does=['Opens your own .stl (binary or ASCII) or .obj and measures extent, volume, surface area and triangle count from the file.',
            'Says whether the mesh is closed, because an open mesh has only an approximate volume.',
            'Slices at any height, reports the area, perimeter, width and depth of the cut, draws the cut on the mesh and again from above to scale, downloads the numbers as a text file and the outline as a 1:1 SVG in millimetres.',
            'Checks its own arithmetic against a cube and a sphere, whose answers are known exactly, and shows how far off it is.'],
      measured=['The example crown measured 9.3 \u00d7 8.6 \u00d7 9.3 mm, 2,944 triangles, 425 mm\u00b3 and 288 mm\u00b2, on a closed mesh with no open edges.',
                'A slice at 2.1 mm gave 56.5 mm\u00b2 of area and 26.7 mm of perimeter; at 30 percent of the height, 59.5 mm\u00b2 and 27.4 mm.',
                'An uploaded binary STL was measured at 4 triangles and 167 mm\u00b3; a file that is not a mesh was refused with a message and the previous mesh stayed on screen.',
                'A 51,200-triangle STL of a 10 mm sphere (2.5 MB) opened and was measured in 393 ms: volume 4,187 mm\u00b3 against 4,189 for the exact sphere, surface 1,256 mm\u00b2 against 1,257, mid-slice 314.1 mm\u00b2 against 314.2. The closed-mesh check flagged the four open edges that the generated sphere has, and the page called the volume approximate.',
                'The check inside the page measured a 20 mm cube at exactly 8,000 mm\u00b3 and 2,400 mm\u00b2, and a 3,968-triangle sphere of 10 mm radius at 4,132 mm\u00b3 against 4,189 for the exact sphere (1.4% low), 1,254 mm\u00b2 against 1,257.',
                'The widest cut exported as a 1:1 SVG: 11.3 mm square with 1 mm of margin (the 9.3 mm cut plus 2), 129 points, and an outline area that matched the 62.8 mm\u00b2 the page reported for the same cut to 0.01%.'],
      missing=['No editing, no boolean operations, no STL export and no tooth library. The SVG carries the outline of one cut, not the solid.',
               'No fit or clinical assessment: the measurements are in model millimetres, and the page says they are not a clinical measurement.',
               'No scanner and no patient data.']),
    dict(name='Customs Compass', kind='Published Egyptian tariff rates, with a worksheet',
      problem='Before I quote a shipment I need the published rate for the right code, with the page of the gazette it came from, and I need to keep the lines of a shipment together. I do not need another number I cannot defend.',
      does=['Searches a recorded set of tariff lines by code, in Arabic and English, and shows the rate with its gazette page, its effective date and the date the rate was read.',
            'Works out the customs value from invoice, freight and insurance, and shows the arithmetic.',
            'Collects lines into one worksheet with the total customs value, and downloads it as a CSV.'],
      measured=['21 recorded tariff lines, each with its gazette page and effective date; the rates were read from the tariff on 12 December 2026.',
                'On the Arabic page, "\u0642\u0647\u0648\u0629" returned the six coffee lines, "\u0660\u0669\u0660\u0661" returned heading 09.01, and "\u0634\u0627\u0634\u0629" returned the laptop and the two display-module lines.',
                'A two-line worksheet totalled 37,000.00 EGP of customs value and downloaded as a CSV.'],
      missing=['No duty, VAT or landed cost, by design: the amount owed comes from the declaration and the assessment.',
               '21 recorded lines, not the tariff schedule, and no live Nafeza lookup because there is no public API.',
               'No classification advice, and no affiliation with the Egyptian Customs Authority or any government body.']),
    dict(name='Robotic Surgery', kind='Tissue and instrument segmentation, trained on public surgical video and measured',
      problem='I have a safety and simulation codebase with no learning half: the adapters read no files, the pretrainer computed a statistic and never optimised, and the pipeline scored 0.0 against its own 0.60 gate. I cannot tell whether any of it is worth anything until a model is trained on real surgical video and there is a number attached to it, and a distance.',
      does=['Trains one small segmentation network, a U-Net of 535,997 parameters whose every layer is a convolution, a pooling or a nearest-neighbour upsample, on three public datasets under their recorded licences: 8,080 laparoscopic frames from 17 cholecystectomy videos with 13-class masks (CholecSeg8k, CC BY-NC-SA 4.0), 590 GI-endoscopy frames with tool masks (Kvasir-Instrument), and 598 panoramic dental radiographs with per-tooth polygons (CC0).',
            'Splits by video for the laparoscopic set, so the two test videos were never seen in training, and by image for the two single-source sets.',
            'Exports the trained model as int8 weights and runs it again in NumPy with no framework, then checks that the two paths give the same answer.',
            'Trains a reinforcement-learning reaching policy on a planar two-link arm in simulation, because the only public set with real robot kinematics needs a signed academic-use declaration.'],
      measured=['All of it recorded in the project\u2019s repository on 16 December 2026, from one Tesla T4: the run of record took 1 hour 35 minutes for 4,240 training frames at 320 by 320 over 60 epochs.',
                'Laparoscopic 13-class segmentation on the two held-out videos: mean IoU 0.2209, pixel accuracy 0.6215. Labelling background everywhere would score 0.8524 pixel accuracy, so on that measure the model is worse than doing nothing; its mean IoU is above the trivial predictor\u2019s (about 0.07), which is the number that says it learned something. Neither number is good.',
                'Three runs on the same split: 1,430 frames at 160 pixels scored 0.1608, 3,250 frames at 160 scored 0.1979, 4,240 frames at 320 with class-balanced sampling scored 0.2209. Resolution and sampling moved it; schedule length did not. Run-to-run spread is about plus or minus 0.01.',
                'GI-endoscopy instrument: IoU 0.473 and Dice 0.642. Dental teeth: IoU 0.507 and Dice 0.673.',
                'Torch against the int8 NumPy path on four held-out frames: 95.0%, 95.2%, 95.9% and 95.1% of pixels get the identical class, mean 95.32%. The weights are 720,215 bytes in 36 tensors, and the hash check was run in a clean container with every socket disabled.',
                'Reinforcement learning over 200 evaluation episodes: the learned policy reaches the target in 3.5% of episodes against 2.0% for random actions, earns a mean return of -79.1 against -123.7, and cuts the final distance to the target by 35%. With 200 episodes the difference in success rate is not statistically meaningful.'],
      missing=['The distance to a theatre, in one sentence: a segmentation model used to inform a surgeon has to be right in the high nineties rather than a fifth of the way there, and nothing here has ever been scored against a clinical endpoint, only against pixel overlap on held-out videos.',
               'Two stated gaps rather than filled rows: no labelled public veterinary surgical corpus of usable size exists, and JIGSAWS, the only public set with real da Vinci kinematics, needs an academic-use declaration signed by the researcher, which is why the learning-to-move half trains on a toy arm with no tissue, no force and no contact model.',
               'Nothing here drives hardware, and the learned model sits outside any control loop by design: a robot would need a deterministic motion layer with hard limits and an independent safety controller that can stop the arm without asking the model.',
               'No multi-site data, no consent or ethics approval, no inter-annotator agreement and no regulatory file. The surgical datasets are non-commercial or author-held, and the weights sit in a private repository because nothing about publication has been decided.'])]),
 'ar': dict(
   title='Atlas Workbench · investor brief',
   desc='What the six projects do today, the figures measured on 15 and 16 December 2026, and what is missing.',
   eyebrow='ملف للمستثمر',
   h1='الست مشاريع بتعمل إيه النهاردة، بالأرقام',
   lede='خمس أدوات شغالة جوه المتصفح، ومشروع سادس بيتدرّب على فيديو عمليات عام: الأرقام اللي كل واحد طلّعها في ١٥ و١٦ ديسمبر ٢٠٢٦، والناقص بصراحة.',
   how='إزاي تقرا الصفحة دي',
   how_items=[
     'كل رقم هنا اتقاس، مش تقدير. الخمس أدوات اتقاست على الموقع الحقيقي على atlasworkbench.pages.dev في ١٥ و١٦ ديسمبر ٢٠٢٦ على عرض موبايل ٣٩٠ بكسل؛ وأرقام جراحة الروبوت جاية من تشغيلات التدريب المسجّلة في ريبو المشروع في ١٦ ديسمبر ٢٠٢٦. وأي حاجة ما اتأكدتش، الصفحة بتقول الجزء اللي ما اتأكدش.',
     'وصف المشكلة مكتوب من ناحية المستخدم. مش نص مقابلة: مفيش مقابلات مستخدمين اتعملت لسه، والصفحة مش بتدّعي غير كده.',
     'مفيش حجم سوق ولا نموذج إيراد ولا تسعير ولا خطة طريق على الصفحة دي، لأن ولا واحد منهم موجود لسه.',
     'الخمس أدوات بتشتغل جوه الصفحة، بـ{LANGS}، من غير تسجيل دخول. الاستثناء صفحة مراجعة الدكتور: بتحتفظ بحساب الدكتور والحالات اللي بتبعت لها على سيرفر الموقع، والحالات بتتمسح بعد ١٢٠ يوم. والسادس، جراحة الروبوت، مش صفحة ومش أداة تتكلم معاها: نتايجه جاية من تشغيلات تدريب مسجّلة في ريبو تاني، ومفيش في القسم ده حاجة تتضغط، ومفيش فيه حاجة بتشغّل هاردوير.',
     'ملفات صفحة المشروع نفسها، الـHTML مع الـCSS والسكربت بتاعها، بتيجي في ١٤ لـ ١٨ كيلوبايت مضغوطة (اتقاس على النسخة اللي بترفع في ١٥ ديسمبر ٢٠٢٦)، ومفيش فيها فريمورك ولا خط ويب.',
     'العشرين صفحة كلها، بالعربي والإنجليزي، اتفتحت على عرض موبايل ٣٩٠ بكسل في ١٦ ديسمبر ٢٠٢٦ من غير أي خطأ في المتصفح ومن غير سحب أفقي؛ وأبطأ واحدة فيهم خلّصت التحميل في ٠.٧ ثانية. وصفحات اللغات التانية كلها اتفتحت على ٣٩٠ و١٢٨٠ بكسل في نفس اليوم، برضه من غير أخطاء ومن غير سحب أفقي.',
     'الكلام في العشرين صفحة كلها مقاس على ٤.٨ لـ ١ على الأقل مع خلفيته في الوضع الفاتح، و٥.٩ لـ ١ في الوضع الغامق، عنصر عنصر في ١٦ ديسمبر ٢٠٢٦؛ والحد المقبول للنص العادي ٤.٥ لـ ١.',
     'الـ٢٢٨ زرار ولينك وحقل في السبع صفحات الرئيسية كلهم ليهم اسم يقدر قارئ الشاشة يقراه (اتأكد في ١٦ ديسمبر ٢٠٢٦).'],
   labels=dict(problem='المشكلة، من ناحية المستخدم', does='بيعمل إيه النهاردة',
               measured='اللي اتقاس في ١٥ و١٦ ديسمبر ٢٠٢٦', missing='الناقص'),
   items=[
    dict(name='Innovator', kind='بحث في الأعمال السابقة على سجل Crossref',
      problem='قبل ما أصرف شهور على فكرة، لازم أعرف إيه اللي موجود بالفعل. السجل مجاني بس متعب، واللي بجمعه بيبقى فولدر PDF مش عارف أدوّر فيه تاني. اللي محتاجه بحث أقدر أضيّقه بالتاريخ والنوع، وقايمة بالأبحاث اللي اخترتها ومعاها إزاي وصلتلها.',
      does=['بتبحث في سجل Crossref كله من الصفحة، <span class="nowrap">١٨٩٬٩٣٤٬٠١٨</span> سجل وقت الفحص في ١٦ ديسمبر ٢٠٢٦، بمدى تواريخ ونوع سجل وترتيب (الأحدث، الأقدم، الأكثر صلة، الأكثر استشهادًا)، و٢٠ أو ٥٠ أو ١٠٠ نتيجة في البحث.',
            'بتوضّح كل سجل اتستشهد بيه كام مرة، وبتفتح سجل واحد من DOI ملزوق.',
            'بتحفظ ملف عبر الزيارات، بشيل سطر سطر، وبتسجّل كل بحث في سجل بينزل مع الملف في ملف نصي، وأي سطر في السجل بيتشغّل تاني بضغطة.',
            'والملف بينزل نص عادي، أو CSV، أو ملف .ris بيفتحه برنامج المراجع.',
            'بتعيد نفس البحث من رابطه، وبتقراه تاني لما الرابط يتفتح.'],
      measured=['٢٠ سجل في ٤٤٨ مللي ثانية بالإنجليزي و٢٣٥ مللي ثانية بالعربي؛ و٥٠ سجل في ٦٩٨ مللي ثانية.',
                'في بحث مرتّب بالاستشهادات، ٢٠ من ٢٠ نتيجة كان معاها عدد استشهادات، والتلاتة الأوائل كانوا ٥٩٩٤ و٤٤٧٤ و٣٦٩٣.',
                'DOI ملزوق فتح سجله الواحد؛ وDOI مش موجود رجّع رسالة خطأ وساب البحث شغال.',
                'رابط البحث رجّع نفس النتيجة بعد ما الصفحة اتفتحت من صفحة تانية.',
                'من ٥٠ سجل، الأحدث الأول، كل سجل كان معاه DOI، و٢ معاهم ملخّص من Crossref، وواحد معاه عدد استشهادات: الملخّصات وأعداد الاستشهادات بتظهر لما السجل يكون معاه، مش في كل سجل.'],
      missing=['مفيش سجلات براءات. الطرق الآلية محتاجة مفتاح مسجّل والمجانية بترفض الاستعلامات الآلية، فالصفحة بتحيل على السجل العام بدل ما تعمل بحث وهمي.',
               'مفيش نص كامل ولا مقارنة مطالبات، فمش بتقدر تدّي رأي في الجِدّة. بتقرا بيانات Crossref بس.',
               'لحد ١٠٠ نتيجة في البحث ومن غير تنقّل بعدها؛ مفيش قوايم محفوظة، ولا حسابات، ولا مزامنة بين الأجهزة.']),
    dict(name='GenoPedia', kind='سجلات بروتينات الإنسان من UniProt',
      problem='محتاج أعرف البروتين بيعمل إيه، وفين مكانه، وشكل تسلسله، ومحتاج ده في مكان واحد بدل ستة تابات. السجل موثوق؛ القراءة هي البطيئة.',
      does=['بتبحث في سجلات بروتينات الإنسان المراجَعة على UniProt، ومفتاح بيوسّع البحث لو عايز يشمل غير المراجَع كمان، و١٠ أو ٢٥ أو ٥٠ نتيجة في البحث.',
            'بتقرا السجل جوه الصفحة: الوظيفة، الشركاء، المكان، الأمراض، الأنسجة، العامل المساعد، التحفيز، التعديلات، العائلة، ملاحظة UniProt، الكلمات المفتاحية، التسلسل المرقّم، تراكيب PDB، AlphaFold، وأهم المراجع.',
            'بتنسخ التسلسل وتنزّله FASTA، وبتنسخ السجل كله كنص عادي، وبتفتح سجل من رقمه مباشرة، وبتفضل آخر ستة سجلات فتحتها كأزرار.',
            'بتقارن السجل المفتوح بسجل تاني حقلاً بحقل: الجين، الطول، الوزن الجزيئي، حالة المراجعة، الوظيفة، المكان، الأمراض المرتبطة، والتراكيب المعروفة.'],
      measured=['سجل p53 عرض ١٣ قسم، و٦ مراجع بعناوينها، و١٦١ رابط PubMed، و٨ تراكيب PDB، ومدخل AlphaFold واحد، لتسلسل ٣٩٣ حمض أميني.',
                'سجل هيموجلوبين بيتا عرض ١١ قسم بعناوين عربية على الصفحة العربية.',
                'بحث "hemoglobin" رجّع ١٠ سجلات بشرية؛ ورقم سجل مكتوب في الخانة فتح سجله في حوالي تلات ثواني.',
                'مقارنة هيموجلوبين ألفا (P69905) ببيتا (P68871) ملات تمان صفوف في خطوة واحدة: HBA1 وHBA2 مقابل HBB؛ و١٤٢ مقابل ١٤٧ حمض أميني؛ و١٥٢٥٨ مقابل ١٥٩٩٨ دالتون؛ و٣٥٦ تركيب في PDB مقابل ٣٥٠، وموديل AlphaFold لكل واحد؛ والأمراض المرتبطة لكل منهم.'],
      missing=['مفيش تفسير للطفرات، ولا عارض تراكيب، ولا روابط لمسارات، ومفيش أي ادعاء إكلينيكي.',
               'نص السجل بيفضل إنجليزي لأن ده اللي UniProt بتنشره؛ والعناوين مترجمة.',
               'لحد ٥٠ نتيجة في البحث ومن غير تنقّل بعدها؛ ومفيش قوايم محفوظة.'],),
    dict(name='HomzDoctor', kind='استمارة منظّمة بتخلص لصفحة واحدة للطبيب',
      problem='أنا عارف حكايتي بس مش عارف أحكيها بالترتيب اللي الدكتور محتاجه، فأول دقايق الزيارة بتروح على أسئلة كنت أقدر أجاوبها قبل ما أوصل.',
      does=['بتسأل عن الحقول اللي الطبيب بيسأل عنها: الفئة العمرية، النوع، الشكوى، المدة، البداية، الشدة، إيه اللي بيزيد أو بيخف، أعراض تانية، الأدوية، الحساسية، الأمراض المزمنة، وإيه اللي معاك.',
            'بتطلّع ملخّص مرتّب واحد وبتطبعه في صفحة واحدة؛ والمسودة بترجع بعد ما الصفحة تتقفل، ولحد عشر حالات بيفضلوا محفوظين في المتصفح وبتنزّل كلهم في ملف نصي واحد.'],
      measured=['استمارة متملية طلّعت ملخّص ٢٧ سطر بالإنجليزي و٢٧ سطر بالعربي.',
                'المسودة رجعت بعد إعادة تحميل الصفحة بالفئة العمرية والشكوى زي ما هي.',
                'الملخّص فيه تمن أجزاء وبيخلص بتلات أسئلة تاخدها معاك للزيارة.'],
      missing=['مفيش تشخيص ولا تصنيف خطورة ولا حساب شدة؛ والصفحة بتقول كده في كل شاشة.',
               'مفيش دليل أطباء جوه الاستمارة؛ عشر حالات بحد أقصى، ومكانها المتصفح ده لحد ما تنزّل الملف بنفسك. الخطوة الوحيدة اللي بتخزّن الحالة على السيرفر هي بعتها لصفحة المراجعة، والحالات بتتمسح بعد ١٢٠ يوم.',
               'زرار الطباعة شغال، وقواعد الطباعة كلها بتلاقي عناصرها لما الملخّص يتبني (اتأكد على الصفحة الحقيقية في ١٥ ديسمبر ٢٠٢٦)؛ لكن شكل الورق نفسه ما اتشافش في معاينة طباعة.']),
    dict(name='ProCAD', kind='قياس وتقطيع مجسم أسنان جوه المتصفح',
      problem='لما حد يبعتلي ملف تاج، محتاج أبعاده وحجمه ومقطع على الارتفاع اللي أنا اختاره. العارض بيوريني الشكل وبس.',
      does=['بتفتح ملف stl (ثنائي أو نصي) أو obj من عندك وبتقيس الأبعاد والحجم ومساحة السطح وعدد المثلثات من الملف.',
            'بتقول لو المجسم مقفول ولا لأ، لأن المجسم المفتوح حجمه تقديري.',
            'بتقطع على أي ارتفاع، وبتقول مساحة ومحيط وعرض وعمق القطع، وبترسم القطع على المجسم ومن فوق بمقياس، وبتنزّل الأرقام في ملف نصي والحد الخارجي في SVG بمقياس ١:١ بالمليمتر.',
            'بتختبر حسابها على مكعب وكرة إجابتهم معروفة بالمظبوط، وبتوريك الفرق.'],
      measured=['التاج النموذجي اتقاس ٩.٣‎ × ‎٨.٦ × ٩.٣ مليمتر، و٢٩٤٤ مثلث، و٤٢٥ مليمتر مكعب، و٢٨٨ مليمتر مربع، على مجسم مقفول من غير حواف مفتوحة.',
                'قطع على ٢.١ مليمتر طلّع ٥٦.٥ مليمتر مربع مساحة و٢٦.٧ مليمتر محيط؛ وعلى ٣٠٪ من الارتفاع ٥٩.٥ و٢٧.٤.',
                'ملف STL ثنائي مرفوع اتقاس ٤ مثلثات و١٦٧ مليمتر مكعب؛ وملف مش مجسم اترفض برسالة، والمجسم القديم فضل على الشاشة.',
                'ملف STL بكرة ١٠ مليمتر فيه ٥١٢٠٠ مثلث (٢.٥ ميجا) اتفتح واتقاس في ٣٩٣ مللي ثانية: الحجم ٤١٨٧ مليمتر مكعب مقابل ٤١٨٩ للكرة المضبوطة، والمساحة ١٢٥٦ مقابل ١٢٥٧، والقطع في النص ٣١٤.١ مقابل ٣١٤.٢. وفحص الإغلاق نبّه على الأربع حواف المفتوحة اللي في الكرة المتولّدة، والصفحة قالت إن الحجم تقديري.',
                'الاختبار اللي جوه الصفحة قاس مكعب ضلعه ٢٠ مليمتر بـ ٨٠٠٠ مليمتر مكعب و٢٤٠٠ مليمتر مربع بالمظبوط، وكرة نصف قطرها ١٠ مليمتر من ٣٩٦٨ مثلث بـ ٤١٣٢ مليمتر مكعب مقابل ٤١٨٩ للكرة المضبوطة (أقل ١.٤٪)، و١٢٥٤ مليمتر مربع مقابل ١٢٥٧.',
                'أوسع قطع اتنزّل SVG بمقياس ١:١: مربع ١١.٣ مليمتر بهامش ١ مليمتر (القطع ٩.٣ زائد ٢)، ١٢٩ نقطة، ومساحة الحد طابقت ٦٢.٨ مليمتر مربع اللي الصفحة قالتها لنفس القطع بفرق ٠.٠١٪.'],
      missing=['مفيش تعديل ولا عمليات منطقية ولا تصدير STL ولا مكتبة أسنان. الـSVG فيه حد القطع الواحد، مش المجسم.',
               'مفيش تقييم مطابقة ولا تقييم إكلينيكي: المقاسات بمليمتر مساحة النموذج، والصفحة بتقول إنها مش قياس إكلينيكي.',
               'مفيش ماسح ولا بيانات مرضى.']),
    dict(name='بوصلة الجمارك', kind='أسعار التعريفة المصرية المنشورة، مع ورقة عمل',
      problem='قبل ما أقول سعر شحنة، محتاج السعر المنشور للبند الصح، مع صفحة الجريدة اللي جه منها، ومحتاج أجمّع بنود الشحنة مع بعض. مش محتاج رقم تاني مش عارف أدافع عنه.',
      does=['بتبحث في مجموعة مسجّلة من بنود التعريفة بالكود، بالعربي والإنجليزي، وبتعرض السعر مع صفحة الجريدة وتاريخ السريان وتاريخ قراءة السعر.',
            'بتحسب القيمة الجمركية من الفاتورة والشحن والتأمين، وبتعرض الحسبة.',
            'بتجمّع البنود في ورقة عمل واحدة بإجمالي القيمة الجمركية، وبتنزّلها CSV.'],
      measured=['٢١ بند تعريفة مسجّل، كل واحد بصفحة الجريدة وتاريخ السريان؛ والأسعار اتقرت من التعريفة في ١٢ ديسمبر ٢٠٢٦.',
                'على الصفحة العربية، "قهوة" رجّعت ست بنود بن، و"٠٩٠١" رجّعت البند ٠٩.٠١، و"شاشة" رجّعت اللابتوب وبندين شاشات.',
                'ورقة عمل ببندين إجماليها ٣٧٠٠٠.٠٠ جنيه قيمة جمركية، واتنزّلت CSV.'],
      missing=['مفيش جمارك ولا ضريبة قيمة مضافة ولا تكلفة نهائية، وده بالتصميم: المبلغ المستحق بييجي من الإقرار والتقييم.',
               '٢١ بند مسجّل، مش جدول التعريفة، ومفيش استعلام مباشر من نافذة لأن مفيش واجهة برمجية عامة.',
               'مفيش رأي في التصنيف، ومفيش تبعية لمصلحة الجمارك المصرية ولا لأي جهة حكومية.']),
    dict(name='جراحة الروبوت', kind='تقطيع للأنسجة والأدوات، بتدريب على فيديو عمليات عام وقياس',
      problem='عندي كود للسلامة والمحاكاة من غير نص تعلّم: الوصلات البرمجية مش بتقرا أي ملف، والمدرّب المبدئي بيحسب إحصائية ومش بيتدرّب فعلاً، وخط المعالجة طلّع ٠.٠ مقابل الحد اللي هو حاطه لنفسه ٠.٦٠. مش هعرف إذا كان فيه أي قيمة قبل ما موديل يتدرّب على فيديو عمليات حقيقي ويبقى معاه رقم، ومسافة، أقدر أقيسها.',
      does=['بتدرّب شبكة تقطيع صغيرة واحدة من نوع U-Net فيها ٥٣٥٬٩٩٧ بارامتر، وكل طبقة فيها التفاف أو تجميع أو تكبير لأقرب بكسل، على تلات مجموعات بيانات عامة بتراخيصها المسجّلة: ٨٠٨٠ فريم لاباروسكوبي من ١٧ فيديو استئصال مرارة بماسكات ١٣ فئة (CholecSeg8k، رخصة CC BY-NC-SA 4.0)، و٥٩٠ فريم منظار جهاز هضمي بماسكات للأداة (Kvasir-Instrument)، و٥٩٨ أشعة بانورامية للأسنان بحدود لكل سن (CC0).',
            'التقسيم بالفيديو في مجموعة اللاباروسكوبي، فالفيديوهين اللي اتختبرت عليهم ما اتشافوش في التدريب؛ وبالصورة في المجموعتين التانيين.',
            'بتصدّر الموديل المدرّب كأوزان int8 وبتشغّله تاني بـNumPy من غير فريمورك، وبعدها بتتأكد إن الاتنين بيدّوا نفس الإجابة.',
            'بتدرّب سياسة تعلّم معزّز توصل لهدف بدراع بمفصلين في المحاكاة، لأن المجموعة العامة الوحيدة اللي فيها حركة ذراع روبوت حقيقية محتاجة إقرار استخدام أكاديمي بتوقيع الباحث.'],
      measured=['كله مسجّل في ريبو المشروع في ١٦ ديسمبر ٢٠٢٦، من كارت T4 واحد: التشغيل المرجعي خد ساعة و٣٥ دقيقة لـ٤٢٤٠ فريم تدريب بمقاس ٣٢٠‎ × ‎٣٢٠ على ٦٠ دورة تدريب.',
                'تقطيع ١٣ فئة في اللاباروسكوبي على الفيديوهين المحجوزين: متوسط التداخل ٠.٢٢٠٩، ودقة البيكسل ٠.٦٢١٥. لو الموديل قال "خلفية" في كل حاجة كان هيجيب ٠.٨٥٢٤، يعني بالمقياس ده هو أسوأ من إنه ميعملش حاجة؛ ومتوسط التداخل بتاعه أعلى من خط الأساس اللي مبيتعلّمش (حوالي ٠.٠٧)، وده الرقم اللي بيقول إنه اتعلّم حاجة. ولا رقم منهم كويس.',
                'تلات تشغيلات على نفس التقسيم: ١٤٣٠ فريم على ١٦٠ بكسل جاب ٠.١٦٠٨، و٣٢٥٠ فريم على ١٦٠ جاب ٠.١٩٧٩، و٤٢٤٠ فريم على ٣٢٠ مع سحب متوازن للفئات جاب ٠.٢٢٠٩. اللي حرّكه هو الدقة وسحب العينات، مش طول التدريب. والفرق بين تشغيل وتشغيل حوالي ±٠.٠١.',
                'أداة المنظار: تداخل ٠.٤٧٣ وDice ٠.٦٤٢. الأسنان: تداخل ٠.٥٠٧ وDice ٠.٦٧٣.',
                'مكتبة Torch مقابل مسار int8 بـNumPy على أربع فريمات محجوزة: ٩٥.٠٪ و٩٥.٢٪ و٩٥.٩٪ و٩٥.١٪ من البكسلات بتاخد نفس الفئة، المتوسط ٩٥.٣٢٪. والأوزان ٧٢٠٢١٥ بايت في ٣٦ مصفوفة، وفحص الهاش اتشغّل في كونتينر نضيف وكل السوكيتس مقفولة.',
                'التعلّم المعزّز على ٢٠٠ حلقة تقييم: السياسة المتعلّمة بتوصل للهدف في ٣.٥٪ من الحلقات مقابل ٢.٠٪ للحركة العشوائية، وبتاخد عائد -٧٩.١ مقابل -١٢٣.٧، وبتقلل المسافة النهائية للهدف ٣٥٪. والفرق في نسبة النجاح مش معنوي إحصائياً على ٢٠٠ حلقة.'],
      missing=['المسافة لغرفة العمليات في جملة واحدة: موديل تقطيع بيساعد جرّاح لازم يبقى صح في التسعينات العالية، مش خُمس الطريق، ومفيش حاجة هنا اتقيّمت على نتيجة إكلينيكية أصلاً، بس على تداخل البكسل في فيديوهات محجوزة.',
               'فجوتين معلنتين مش صفوف متملّية: مفيش مجموعة بيانات بيطرية موسومة ومتاحة للعام بحجم ينفع، وJIGSAWS، المجموعة العامة الوحيدة اللي فيها حركة ذراع روبوت حقيقية، محتاجة إقرار استخدام أكاديمي بتوقيع الباحث، وعشان كده نص التعلّم الحركي بيتدرّب على دراع لعبة من غير أنسجة ولا قوة ولا نموذج تلامس.',
               'مفيش حاجة هنا بتشغّل هاردوير، والموديل المتعلّم بره أي حلقة تحكم بالتصميم: الروبوت محتاج طبقة حركة حتمية بحدود صلبة وكونترولر سلامة مستقل يقدر يوقف الدراع من غير ما يسأل الموديل.',
               'مفيش بيانات من أكتر من موقع، ولا موافقات أو لجنة أخلاقيات، ولا اتفاق بين مقيّمين، ولا ملف تنظيمي. ومجموعات بيانات العمليات تجارية-غير-كده أو ملك مؤلفيها، والأوزان في ريبو خاص، لأن مفيش قرار اتنزل بالنشر.'])]),
 'closing_en': dict(title='What this page does not show',
   items=['No user interviews. The problem statements are our reading of the user\u2019s side, and the page says so rather than presenting them as research.',
          'No market size, no pricing, no revenue model and no roadmap.',
          'No customer database and no usage tracking. One small store holds the clinician account and the cases sent for review, and cases expire after 120 days.',
          'No clinical claim anywhere. The robotic surgery figures are pixel overlap on held-out public video and a simulated reaching task, and the page states how far that is from a theatre rather than implying it is close.']),
 'closing_ar': dict(title='اللي الصفحة دي مش بتعرضه',
   items=['مفيش مقابلات مستخدمين. وصف المشكلة هو اللي إحنا فاهمينه من ناحية المستخدم، والصفحة بتقول كده بدل ما تقدّمه كأنه بحث.',
          'مفيش حجم سوق ولا تسعير ولا نموذج إيراد ولا خطة للمراحل الجاية.',
          'مفيش قاعدة بيانات عملاء ولا تتبع استخدام. في مخزن صغير واحد فيه حساب الدكتور والحالات اللي بتبعت للمراجعة، والحالات بتتمسح بعد ١٢٠ يوم.',
          'مفيش أي ادعاء إكلينيكي في أي حتة. أرقام جراحة الروبوت هي تداخل بكسل في فيديو عام محجوز ومهمة وصول في محاكاة، والصفحة بتقول المسافة بين ده وغرفة العمليات بدل ما تلمّح إنه قريب.']),
}


def brief_page(lang):
    b = BRIEF[lang]
    lab = b['labels']
    pre = pref(lang)
    how = ''.join(f'<li>{fill(x, lang)}</li>' for x in b['how_items'])
    blocks = ''
    for it in b['items']:
        does = ''.join(f'<li>{x}</li>' for x in it['does'])
        measured = ''.join(f'<li>{x}</li>' for x in it['measured'])
        missing = ''.join(f'<li>{x}</li>' for x in it['missing'])
        blocks += f'''
<section class="band" style="padding-top:26px">
  <h2 style="margin:0 0 4px">{it['name']}</h2>
  <p class="sub" style="margin:0 0 14px">{it['kind']}</p>
  <div class="notes"><h3>{lab['problem']}</h3>
    <p class="quote">{it['problem']}</p></div>
  <div class="notes" style="margin-top:14px"><h3>{lab['does']}</h3><ul>{does}</ul></div>
  <div class="notes" style="margin-top:14px"><h3>{lab['measured']}</h3><ul>{measured}</ul></div>
  <div class="notes" style="margin-top:14px"><h3>{lab['missing']}</h3><ul>{missing}</ul></div>
</section>'''
    c = BRIEF['closing_' + lang]
    closing = ''.join(f'<li>{x}</li>' for x in c['items'])
    body = f'''<div class="wrap">
<section class="hero">
  <span class="eyebrow">{b['eyebrow']}</span>
  <h1>{b['h1']}</h1>
  <p class="lede">{b['lede']}</p>
</section>
<section class="band" style="padding-top:8px">
  <div class="notes"><h3>{b['how']}</h3><ul>{how}</ul></div>
</section>
{blocks}
<section class="band">
  <div class="notes"><h3>{c['title']}</h3><ul>{closing}</ul></div>
  <p style="margin-top:18px"><a class="textlink" href="{pre}/">{NAV[lang]['back']}</a></p>
</section>
</div>'''
    return chrome(lang, '', body,
                  b.get('title') or 'Atlas Workbench · investor brief',
                  b.get('desc') or 'What the six projects do today, the figures measured on 15 and 16 December 2026, and what is missing.',
                  '/brief/', noindex=True)


def not_found():
    body = '''<div class="wrap">
<section class="hero"><span class="eyebrow">404</span><h1>This page does not exist.</h1>
<p class="lede">The link is broken or the page moved. The six projects are one tap away.</p>
<div class="actions"><a class="btn" href="/">Back to the six</a><a class="btn ghost" href="/sources/">Data sources</a></div>
</section></div>'''
    page = chrome('en', '/', body, 'Page not found · Atlas Workbench', 'This page does not exist.', '/')
    return page.replace('</title>', '</title>\n<meta name="robots" content="noindex">')


ASSET_FILES = ('theme.js', 'site.css', 'site.js', 'webmcp.js', 'signin.js', 'account.js', 'account.css', 'innovator.js', 'genopedia.js', 'homzdoctor.js', 'procad.js', 'mesh-obj.js', 'customs.js', 'customs-photo.js', 'customs-check.js', 'customs-origin.js', 'anatomy-gallery.css', 'anatomy-gallery.js', 'anatomy-library.css', 'anatomy-library.js', 'three.module.js', 'three.core.js')


def asset_version(root):
    """The build token: the commit, so it moves whenever the bytes can.

    It used to be a hash over the shared assets, which moved only when one of those changed. On
    25 December it sat at 2fbe3389 across two deployments while the commit and the bundle moved,
    so every asset URL was cache-stable across a deploy and a page and a data file from different
    deployments could be served under one token that claimed to be current. The commit is the one
    value that moves with the build, so a deploy busts every asset cache: a cache miss costs a
    request, a stale asset costs a wrong answer.

    Outside a checkout there is no commit, and the asset hash is still the best answer available;
    a build from a tarball keeps the old behaviour rather than inventing a token.
    """
    try:
        import subprocess
        head = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=str(root), capture_output=True,
                              text=True, timeout=10).stdout.strip()
        if head:
            return head[:8]
    except Exception:
        pass
    h = hashlib.sha1()
    for f in sorted((Path(root) / 'atlas-pages').iterdir()):
        if f.suffix in ('.css', '.js'):
            h.update(f.name.encode('utf-8'))
            h.update(f.read_bytes())
    root = Path(root)
    # The site's own stylesheets and scripts, and the install half's, are served to every
    # page that links them. They were outside this hash, so a change to install.js moved
    # the page without moving the token, and the token is what both of us use to decide
    # whether a deploy is current.
    for folder, pattern in (('site', '*.css'), ('site', '*.js'),
                            ('site/install', '*.css'), ('site/install', '*.js'),
                            ('atlas-dentaloop/assets', 'anatomy-v1.*'), ('atlas-dentaloop/assets', 'crown-studio.js'), ('atlas-dentaloop/assets', 'prepared-36-*.stl'), ('atlas-dentaloop/assets', 'practice-*.mjs'), ('atlas-dentaloop/assets', 'practice-*.css'), ('site-static/assets/anatomy', '*')):
        for asset in sorted((root / folder).glob(pattern)):
            h.update(asset.relative_to(root).as_posix().encode('utf-8'))
            h.update(asset.read_bytes())
    return h.hexdigest()[:8]


# ---------------------------------------------------------------- translated trees
# Each language after English and Arabic lives in scripts/atlas_<code>.py, one
# reviewable file of copy, and is merged here so every language goes through the
# same layout, the same demos and the same checks.
import importlib


def _same_keys(where, en, other):
    missing = set(en) - set(other)
    extra = set(other) - set(en)
    assert not missing, '%s is missing %s' % (where, sorted(missing))
    assert not extra, '%s has extra keys %s' % (where, sorted(extra))


# The patent-draft panel and its keys are gone from the page; the claims strings
# that no markup renders are gone too, in every language, so the parity check
# below compares the same set of keys everywhere.
_INN = next(x for x in PROJECTS if x['key'] == 'innovator')
_INN['en']['t'].update(dict(
    tk_h='Talk it through',
    tk_lede='Say the idea in your own words, by typing or by voice. It asks what it still needs, you answer, and when the idea is settled it writes the whole invention with a picture.',
    tk_ph='Describe the idea, or answer its question',
    tk_send='Send',
    tk_mic='Speak',
    tk_compose='Write the whole invention',
    tk_thinking='Thinking...',
    tk_you='You',
    tk_it='It',
    tk_ready='The idea has what it needs. Write it up when you are ready.',
    tk_still='Still open: ',
    tk_err='It did not answer. Try again.',
    tk_measure='Measure or choose before building',
    tk_limits='What this does not settle',
    tk_label='Written from your description. Not a novelty search.',
    tk_incomplete='It could not write the whole invention yet. Answer one more question.',
    tk_listening='Listening...',
    tk_mic_err='The microphone did not answer. Type instead.',
    tk_changed='Changed: ',
    tk_revised='Revised.',
    tk_written='Written. Say what to change and it changes.',
))
_INN['ar']['t'].update(dict(
    tk_h='اتكلم فيه',
    tk_lede='قول الفكرة بكلامك، بالكتابة أو بالصوت. هيسألك عن اللي ناقص، ترد عليه، ولما الفكرة تبقى جاهزة هيكتب الاختراع كله مع صورة.',
    tk_ph='اوصف الفكرة، أو رد على سؤاله',
    tk_send='ابعت',
    tk_mic='اتكلم',
    tk_compose='اكتب الاختراع كله',
    tk_thinking='بيفكر...',
    tk_you='انت',
    tk_it='هو',
    tk_ready='الفكرة بقى فيها اللي محتاجاه. اكتبها لما تكون جاهز.',
    tk_still='لسه ناقص: ',
    tk_err='مجاوبش. جرّب تاني.',
    tk_measure='اتقاس أو اتختار قبل التنفيذ',
    tk_limits='اللي الوصف ده مش بيحدده',
    tk_label='مكتوب من وصفك انت. مش بحث حداثة.',
    tk_incomplete='مقدرش يكتب الاختراع كله لسه. رد على سؤال كمان.',
    tk_listening='بسمع...',
    tk_mic_err='المايك مجاوبش. اكتب بداله.',
    tk_changed='اتغير: ',
    tk_revised='اتعدل.',
    tk_written='اتكتب. قول عايز تغير إيه وهو هيتغير.',
))

for _d in (_INN['en']['t'], _INN['ar']['t'], I18N['innovator']['en'], I18N['innovator']['ar']):
    for _k in [k for k in list(_d) if k.startswith(('pd_', 'cl_'))]:
        del _d[_k]

I18N['innovator']['en'].update(dict(
    tk_you='You',
    tk_it='It',
    tk_ready='The idea has what it needs. Write it up when you are ready.',
    tk_still='Still open: ',
    tk_err='It did not answer. Try again.',
    tk_measure='Measure or choose before building',
    tk_limits='What this does not settle',
    tk_label='Written from your description. Not a novelty search.',
    tk_incomplete='It could not write the whole invention yet. Answer one more question.',
    tk_listening='Listening...',
    tk_mic_err='The microphone did not answer. Type instead.',
))
I18N['innovator']['ar'].update(dict(
    tk_you='انت',
    tk_it='هو',
    tk_ready='الفكرة بقى فيها اللي محتاجاه. اكتبها لما تكون جاهز.',
    tk_still='لسه ناقص: ',
    tk_err='مجاوبش. جرّب تاني.',
    tk_measure='اتقاس أو اتختار قبل التنفيذ',
    tk_limits='اللي الوصف ده مش بيحدده',
    tk_label='مكتوب من وصفك انت. مش بحث حداثة.',
    tk_incomplete='مقدرش يكتب الاختراع كله لسه. رد على سؤال كمان.',
    tk_listening='بسمع...',
    tk_mic_err='المايك مجاوبش. اكتب بداله.',
))

I18N['innovator']['en'].update(dict(
    tk_changed='Changed: ',
    tk_revised='Revised.',
    tk_written='Written. Say what to change and it changes.',
))
I18N['innovator']['ar'].update(dict(
    tk_changed='اتغير: ',
    tk_revised='اتعدل.',
    tk_written='اتكتب. قول عايز تغير إيه وهو هيتغير.',
))

I18N['innovator']['en'].update(dict(cc_secs='{n}s'))
I18N['innovator']['ar'].update(dict(cc_secs='{n} ث'))

I18N['innovator']['en'].update(dict(ai_fail='The model did not answer. Nothing was written.'))
I18N['innovator']['ar'].update(dict(ai_fail='الموديل مجاوبش. مفيش حاجة اتكتبت.'))

I18N['innovator']['en'].update(dict(cc_too_few='Only {n} concepts cited the records you ticked and three are needed. Tick records with full text and try again.'))
I18N['innovator']['ar'].update(dict(cc_too_few='عدد {n} فكرة بس اللي استشهدت بالسجلات اللي اخترتها، ومحتاجين تلاتة. اختار سجلات ليها نص كامل وجرّب تاني.'))

I18N['innovator']['en'].update(dict(cc_model_failed='The model call failed, so no concepts were written. Try again in a moment.'))
I18N['innovator']['en'].update(dict(cc_unused='{n} of the {total} ticked records had no readable text and were not used: {list}. The concepts below are built only from the records that were read.'))
I18N['innovator']['en'].update(dict(cc_img_placeholder='The free image service answered with a limit notice instead of a picture, so this keeps the labelled schematic. Try again in a minute.'))
I18N['innovator']['en'].update(dict(iv_window='{n} records were left out because their date is outside the dates you chose; {m} had no date and could not be placed.'))
I18N['innovator']['en'].update(dict(tk_grounded_one='Grounded in the 1 record you ticked ({s}).', tk_render_failed='The reply arrived but could not be shown. Try again.'))
I18N['innovator']['en'].update(dict(tk_grounded='Grounded in the {n} records you ticked ({s}).', tk_general='General conversation: no records ticked, so nothing here is grounded in a source. Tick records in Sources to ground it.', tk_no_register='register not given', type_journal='Journal article', type_proc='Conference paper', type_chapter='Book chapter', type_preprint='Preprint'))
I18N['innovator']['en'].update(dict(tk_cited='From the records you ticked: '))
I18N['innovator']['en'].update(dict(tk_clear='Clear', tk_cleared='Cleared. Start again in your own words.'))
I18N['innovator']['en'].update(dict(tk_need_text='Type a question first, then send.'))
# Fewer than three concepts is shown, not refused, so the page has to say how many
# came back and that a retry may add the rest, in every language it serves.
I18N['innovator']['en'].update(dict(cc_partial='{n} of {need} concepts came back and are shown below. Run it again for more.'))
I18N['innovator']['ar'].update(dict(cc_partial='رجع {n} من {need} أفكار، ومعروضين تحت. جرّب تاني عشان تيجي أفكار أكتر.'))

# A field no source carried is said once for the search, not on every card.
# A patent in the dossier is shown with its number and its register state, and the
# panel says it is not what the model reads.
I18N['innovator']['en'].update(dict(cc_patents_head='Patents in the dossier', cc_patents_not_sent='Patents are listed with their number and status. They are not sent to the model: concepts are built from the publications you tick.'))
I18N['innovator']['ar'].update(dict(cc_patents_head='البراءات في الملف', cc_patents_not_sent='البراءات معروضة برقمها وحالتها. مش بتبعت للموديل: الأفكار بتتبني من المنشورات اللي بتعلّم عليها.'))

I18N['innovator']['en'].update(dict(iv_no_abstract='{n} of the {m} records on this page came back without an abstract; the sources that carry one did not have it for those.', iv_no_venue='{n} of the {m} records on this page came back without a journal or venue.'))
I18N['innovator']['ar'].update(dict(iv_no_abstract='{n} من {m} سجل في الصفحة دي رجعوا من غير ملخص؛ المصادر اللي بتحمل ملخص مكانش عندها ملخص للسجلات دي.', iv_no_venue='{n} من {m} سجل في الصفحة دي رجعوا من غير مجلة أو مكان نشر.'))

I18N['innovator']['en'].update(dict(none_but_failed='No records came back, and {n} of the sources did not answer: {list}. This is not a statement that nothing exists.', reason_rate_limited='out of its free daily budget', reason_shared_pool='its shared free pool is exhausted; it does not say when it refills', reason_timeout='too slow to answer', reason_upstream='answered with an error', reason_request='could not be reached', iv_relevance='{n} records were left out because they carried too few of your words, so what is shown answers the question you asked.', reason_unknown='no answer', cc_model_failed_named='{p} did not write the concepts, so nothing was shown. Run it again, or read what it answered in the notice above.', cc_model_unknown='the model'))
I18N['innovator']['en'].update(dict(tk_no_model='The model is not bound to this deployment, so nothing was written.', tk_model_failed='The model call failed, so nothing was written.', tk_incomplete_detail='The answer came back short: {parts} parts and {steps} build steps, and at least 3 parts and 6 steps are needed.', tk_unreadable='The model answered in a shape this page cannot read.'))
I18N['innovator']['en'].update(dict(iv_src_all='All', iv_src_epo='EPO Linked Open Data', iv_src_uspto='USPTO Open Data Portal', iv_src_needs_key='This register is waiting for a free USPTO key: the site owner has to set it up with an identity check. Until then it returns nothing here.', iv_src_waiting='waiting for a free key, which the site owner sets up with an identity check', iv_src_none='no answer', iv_src_timeout='This register did not answer in time.', iv_src_failed='This register did not answer.'))
I18N['innovator']['ar'].update(dict(iv_src_all='الكل', iv_src_epo='EPO Linked Open Data', iv_src_uspto='USPTO Open Data Portal', iv_src_needs_key='السجل ده مستني مفتاح USPTO مجاني: صاحب الموقع لازم يظبطه بتأكيد هويته. لحد ساعتها مش بيرجع حاجة هنا.', iv_src_waiting='مستني مفتاح مجاني، وصاحب الموقع بيظبطه بتأكيد هويته', iv_src_none='مفيش رد', iv_src_timeout='السجل ده مجاوبش في الوقت.', iv_src_failed='السجل ده مجاوبش.'))
I18N['innovator']['en'].update(dict(iv_also_published='Also published as', iv_families='Families are collapsed: one row per invention, with the other publication numbers on the row.'))
I18N['innovator']['ar'].update(dict(iv_also_published='اتنشرت كمان باسم', iv_families='العائلات مضغوطة: سطر واحد لكل اختراع، وباقي أرقام النشر على السطر.'))
I18N['innovator']['en'].update(dict(iv_searched_on='The register was searched on one word, {w}; the rest of your query ranks what came back.'))
I18N['innovator']['ar'].update(dict(iv_searched_on='السجل اتبحث بكلمة واحدة، {w}؛ وباقي كلماتك بترتّب اللي رجع.'))
I18N['innovator']['en'].update(dict(iv_searched_on='The register was searched on {w}.', iv_index_fetched='These rows were read from the register on {d}; they are kept so the next search of this topic is instant.'))
I18N['innovator']['ar'].update(dict(iv_searched_on='السجل اتبحث على {w}.', iv_index_fetched='السطور دي اتقرت من السجل يوم {d}، ومحفوظة عشان البحث الجاي عن الموضوع ده يبقى فوري.'))
I18N['innovator']['en'].update(dict(cc_img_retry='Draw this picture', cc_img_queue='The free image service draws one picture at a time, so this one keeps the labelled schematic. Draw it on its own when the service frees up.', cc_img_waiting='The free image service is busy. Asking again in {s} seconds.'))
I18N['innovator']['ar'].update(dict(cc_model_failed='نداء الموديل فشل، فمفيش أفكار اتكتبت. جرّب تاني بعد شوية.'))
I18N['innovator']['ar'].update(dict(cc_unused='{n} من {total} سجل اللي أشّرت عليهم ملهومش نص مقروء ومستخدمهناش: {list}. الأفكار اللي تحت مبنية بس من السجلات اللي اتقرت.'))
I18N['innovator']['ar'].update(dict(cc_img_placeholder='خدمة الصور المجانية ردّت بإشعار حد أقصى بدل صورة، فالصورة دي بتفضل بالرسم التوضيحي. جرّب تاني بعد دقيقة.'))
I18N['innovator']['ar'].update(dict(iv_window='استبعدنا {n} سجل لأن تاريخهم برة التواريخ اللي اخترتها؛ و{m} مالهمش تاريخ ومش عارفين نحطهم فين.'))
I18N['innovator']['ar'].update(dict(tk_grounded_one='مبني على سجل واحد أشّرت عليه ({s}).', tk_render_failed='الرد وصل بس مش قادرين نعرضه. جرّب تاني.'))
I18N['innovator']['ar'].update(dict(tk_grounded='مبني على {n} سجل أشّرت عليهم ({s}).', tk_general='محادثة عامة: مفيش سجلات متأشرة، فمفيش حاجة هنا مبنية على مصدر. أشّر على سجلات في المصادر عشان تبقى مبنية على مصدر.', tk_no_register='السجل مش محدد', type_journal='مقالة في مجلة', type_proc='ورقة مؤتمر', type_chapter='فصل في كتاب', type_preprint='نسخة أولية'))
I18N['innovator']['ar'].update(dict(tk_cited='من السجلات اللي أشّرت عليها: '))
I18N['innovator']['ar'].update(dict(tk_clear='امسح', tk_cleared='اتمسح. ابدأ تاني بكلامك.'))
I18N['innovator']['ar'].update(dict(tk_need_text='اكتب سؤالك الأول، وبعدين ابعت.'))
I18N['innovator']['ar'].update(dict(none_but_failed='مفيش سجلات رجعت، و{n} من المصادر مجاوبتش: {list}. ده مش معناه إن مفيش حاجة موجودة.', reason_rate_limited='خلصت حصته اليومية المجانية', reason_shared_pool='الحصة المجانية المشتركة خلصت؛ ومش بيقول إمتى هترجع', reason_timeout='اتأخر عن الرد', reason_upstream='رد بخطأ', reason_request='مش قادر أوصله', iv_relevance='{n} سجل اتشالوا لأنهم ما جمعوش كلامك كفاية، فاللي معروض بيجاوب على اللي سألت عنه.', reason_unknown='مفيش رد', cc_model_failed_named='{p} ما كتبش الأفكار، فمفيش حاجة اتعرضت. جرّب تاني، أو اقرا اللي رد بيه في الرسالة فوق.', cc_model_unknown='الموديل'))
I18N['innovator']['ar'].update(dict(tk_no_model='الموديل مش مربوط بالنسخة دي، فمفيش حاجة اتكتبت.', tk_model_failed='نداء الموديل فشل، فمفيش حاجة اتكتبت.', tk_incomplete_detail='الإجابة رجعت ناقصة: {parts} أجزاء و{steps} خطوات تنفيذ، والمطلوب ٣ أجزاء و٦ خطوات على الأقل.', tk_unreadable='الموديل رد بشكل مش مقروء للصفحة دي.'))
I18N['innovator']['ar'].update(dict(cc_img_retry='ارسم الصورة دي', cc_img_queue='خدمة الصور المجانية بترسم صورة واحدة كل مرة، فالصورة دي بتفضل بالرسم التوضيحي. جرّب ترسمها لوحدها لما الخدمة تفضى.', cc_img_waiting='خدمة الصور المجانية مشغولة. هنسأل تاني بعد {s} ثانية.'))

MODULE_FOR = {'zh-hans': 'zh'}

I18N['innovator']['en'].update(dict(iv_window='{n} records were left out because their date is outside the dates you chose; {m} had no date and could not be placed.'))
I18N['innovator']['ar'].update(dict(iv_window='استبعدنا {n} سجل لأن تاريخهم برة التواريخ اللي اخترتها؛ و{m} مالهمش تاريخ ومش عارفين نحطهم فين.'))

# Patent availability states, in words: five different answers, five sentences.
I18N['innovator']['en'].update(dict(iv_patents_head='Patents', iv_state_linked='The register has this record; the link opens its own document. Its text was not read here.', iv_state_present='The register has this record and its text could be read.', iv_state_unreadable='The register has this record, but its claims or abstract could not be read.', iv_state_withdrawn='This publication was withdrawn, so it says nothing either way about prior art.', iv_state_number_unused='This number was never used, so there is no publication behind it.', iv_state_document_missing='The register has this record but not its document, so nothing could be read.', iv_state_snapshot_miss='This dated snapshot does not contain the record: a miss, not an absence.', iv_state_timeout='The register did not answer for this record, so nothing is known about it.'))
I18N['innovator']['ar'].update(dict(iv_patents_head='براءات', iv_state_linked='السجل فيه البراءة دي، واللينك بيفتح المستند من عنده. النص مش مقروء هنا.', iv_state_present='السجل موجود عند المكتب ونصّه اتقرأ.', iv_state_unreadable='السجل موجود، لكن المطالب أو الملخص مش مقروءين.', iv_state_withdrawn='المنشور ده اتسحب، فمش بيقول حاجة عن حالة الفن السابق.', iv_state_number_unused='الرقم ده ما استُخدمش، فمفيش منشور وراه.', iv_state_document_missing='المكتب عنده السجل بس مش عنده مستنده، فمفيش حاجة اتقرأت.', iv_state_snapshot_miss='اللقطة المؤرخة دي مش فيها السجل: غياب عن اللقطة مش غياب للسجل.', iv_state_timeout='المكتب مردّش على السجل ده، فمفيش حاجة معروفة عنه.'))

I18N['innovator']['en'].update(dict(cc_evidence_none='Tick a record to see the evidence Studio would use.'))
I18N['innovator']['ar'].update(dict(cc_evidence_none='أشّر على سجل عشان تشوف الدليل اللي الاستوديو هيستخدمه.'))

I18N['innovator']['en'].update(dict(iv_disclose_short='Nothing has been sent. Read what would leave this page above, then tick the box.'))
I18N['innovator']['ar'].update(dict(iv_disclose_short='مفيش حاجة اتبعتت. اقرأ اللي هيخرج من الصفحة فوق، وبعدين أشّر على الخانة.'))

I18N['innovator']['en'].update(dict(iv_sources_note='Before you search: your words, or a link you paste, go from this site to the registers it searches - Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar, Europe PMC, the European Patent Office\'s Linked Open Data, the Eurasian Patent Office, and the United States Patent and Trademark Office. A link is opened by this site\'s server rather than by your browser only when it belongs to one of those sources; a link from anywhere else is not opened at all, and the page asks you for its DOI or title instead. When a link is opened, the site it belongs to sees this site\'s server rather than your browser, and it receives the address as you pasted it, including anything after a question mark. What leaves this page is the search term, or the link.'))
I18N['innovator']['ar'].update(dict(iv_sources_note='قبل ما تبحث: كلماتك، أو لينك بتلزقه، بيخرجوا من الموقع ده للسجلات اللي بيدوّر فيها - Crossref وOpenAlex وarXiv وDataCite وSemantic Scholar وEurope PMC والبيانات المفتوحة للمكتب الأوروبي للبراءات والمكتب الأوراسي للبراءات، ومكتب الولايات المتحدة للبراءات والعلامات التجارية. اللينك بيتفتح من سيرفر الموقع، مش من المتصفح بتاعك، بس لو كان تابع لواحد من السجلات دي؛ أي لينك من مكان تاني مش بيتفتح خالص، والصفحة بتطلب منك الـ DOI أو العنوان بدله. ولما لينك يتفتح، الموقع اللي بيخصه بيشوف سيرفر الموقع ده مش المتصفح بتاعك، وبيوصله العنوان زي ما لزقته، بما في كده أي حاجة بعد علامة الاستفهام. اللي بيخرج من الصفحة دي هو كلمة البحث، أو اللينك.'))

I18N['innovator']['en'].update(dict(press_search='Press Search to run the search in the box.'))
I18N['innovator']['ar'].update(dict(press_search='اضغط ابحث لتشغيل البحث اللي في الخانة.'))
I18N['innovator']['en'].update(dict(link_unsupported='That link is not one of the sources this page searches, so it was not opened. Paste its DOI or its title and press Search, or open the link yourself in a new tab.'))
I18N['innovator']['ar'].update(dict(link_unsupported='اللينك ده مش واحد من السجلات اللي الصفحة دي بتدوّر فيها، فمفتحش. الزق الـ DOI بتاعه أو العنوان واضغط ابحث، أو افتح اللينك بنفسك في تاب جديد.'))


I18N['innovator']['en'].update(dict(cc_model_busy='The model is busy for a moment, so nothing was written. Your records are still ticked; run it again in a minute.', cc_model_busy_quota="The model was busy for the moment and today's free allowance is used up, so nothing was written. Run it again in a minute, or later today after midnight UTC.", cc_model_quota='The free model allowance for today is used up, so nothing was written. It comes back after midnight UTC.'))
I18N['innovator']['ar'].update(dict(cc_model_busy='الموديل مشغول لحظة، فمفيش حاجة اتكتبت. السجلات لسه متأشرة؛ جرّب تاني بعد دقيقة.', cc_model_busy_quota='الموديل كان مشغول لحظة والحد المجاني بتاع النهاردة خلص، فمفيش حاجة اتكتبت. جرّب تاني بعد دقيقة، أو بعد نص الليل UTC.', cc_model_quota='الحد المجاني بتاع النهاردة خلص، فمفيش حاجة اتكتبت. بيرجع بعد نص الليل UTC.'))
I18N['innovator']['en'].update(dict(cc_model_timeout='The model did not answer in time, so nothing was written. Your records are still ticked; run it again.', cc_model_failed='The model failed while writing, so nothing was written. Run it again.'))
I18N['innovator']['ar'].update(dict(cc_model_timeout='الموديل مردّش في الوقت، فمفيش حاجة اتكتبت. السجلات لسه متأشرة؛ جرّب تاني.', cc_model_failed='الموديل وقع وهو بيكتب، فمفيش حاجة اتكتبت. جرّب تاني.'))

for _code in LOCALE_MODULES:
    _m = importlib.import_module('atlas_' + MODULE_FOR.get(_code, _code))
    NAV[_code] = _m.NAV
    FOOTER[_code] = _m.FOOTER
    CTA[_code] = _m.CTA
    HOME[_code] = _m.HOME
    SOURCES[_code] = _m.SOURCES
    BRIEF[_code] = _m.BRIEF
    BRIEF['closing_' + _code] = _m.BRIEF_CLOSING
    for _p in PROJECTS:
        _p[_code] = _m.PROJECTS[_p['key']]
    for _k, _v in _m.I18N.items():
        I18N[_k][_code] = _v

# The licence lead exists in Arabic only, by design: it explains a citation that stays in English,
# and atlas-pages/customs.js prints it on the Arabic page alone (the branch is guarded on LANG).
# The other dictionaries carry the same sentence because that is exactly what L() already falls
# back to when a key is missing, so writing it down changes no behaviour; what it does is stop the
# default-exists-in-every-language check from reading a guarded string as a missing translation.
# It is written after the locale modules are merged, because merging replaces a dictionary whole.
for _code in ('en', 'es', 'de', 'fr', 'ru', 'hi', 'zh-hans'):
    I18N['customs'].setdefault(_code, {}).update(dict(licence_ar_lead='التعريفة هنا مستند رسمي منشور زي ما هو، مش نص من عندنا، والاقتباس اللي بعده سايب بالإنجليزي زي ما القانون صاغه.'))

for _code, _label in {
    'en': 'Download technical draft (JSON)', 'ar': 'نزّل المسودة الفنية (JSON)',
    'es': 'Descargar borrador técnico (JSON)', 'de': 'Technischen Entwurf herunterladen (JSON)',
    'fr': 'Télécharger le brouillon technique (JSON)', 'ru': 'Скачать технический черновик (JSON)',
    'hi': 'तकनीकी मसौदा डाउनलोड करें (JSON)', 'zh-hans': '下载技术草稿 (JSON)',
}.items():
    I18N['innovator'][_code]['tk_export'] = _label

for _code, (_conflict, _count) in {
 'en': ('Sources disagree on the date', 'Excluded because sources disagree on the date: {n}.'),
 'ar': ('المصادر مختلفة على تاريخ النشر', 'استُبعدت سجلات لاختلاف المصادر على تاريخ النشر: {n}.'),
 'es': ('Las fuentes no coinciden en la fecha', 'Registros excluidos por discrepancia de fecha: {n}.'),
 'de': ('Quellen nennen unterschiedliche Daten', 'Wegen widersprüchlicher Datumsangaben ausgeschlossen: {n}.'),
 'fr': ('Les sources divergent sur la date', 'Notices exclues pour divergence de date : {n}.'),
 'ru': ('Даты в источниках расходятся', 'Исключено из-за расхождения дат: {n}.'),
 'hi': ('स्रोत तारीख पर सहमत नहीं हैं', 'तारीख में अंतर के कारण हटाए गए रिकॉर्ड: {n}।'),
 'zh-hans': ('来源记录的日期不一致', '因来源日期不一致而排除的记录：{n}。')
}.items():
    I18N['innovator'][_code].update(iv_date_conflict=_conflict, iv_date_conflicts=_count)

_CONSENT_EARLIER = {
 'en': 'You ticked this box earlier in this session, so Send will send. The disclosure above is the one you saw then; tick again after a new session.',
 'ar': 'إنت أشّرت على الخانة دي قبل كده في الجلسة، فـ إرسال هيبعت. الإفصاح اللي فوق هو نفسه اللي شفته وقتها؛ أشّر تاني بعد جلسة جديدة.',
 'es': 'Marcaste esta casilla antes en esta sesión, así que Enviar enviará. El aviso de arriba es el que viste entonces; vuelve a marcarla en una sesión nueva.',
 'de': 'Sie haben dieses Kästchen früher in dieser Sitzung angekreuzt, deshalb wird Senden senden. Der Hinweis oben ist der, den Sie damals gesehen haben; in einer neuen Sitzung erneut ankreuzen.',
 'fr': 'Vous avez coché cette case plus tôt dans cette session, donc Envoyer enverra. L’avis ci-dessus est celui que vous avez vu alors ; à recocher dans une nouvelle session.',
 'ru': 'Вы отметили этот флажок раньше в этой сессии, поэтому «Отправить» отправит. Уведомление выше — то, которое вы тогда видели; в новой сессии отметьте снова.',
 'hi': 'आपने इस सत्र में पहले यह बॉक्स चुना था, इसलिए भेजें भेज देगा। ऊपर दी सूचना वही है जो तब दिखी थी; नए सत्र में फिर चुनें।',
 'zh-hans': '你在本次会话早些时候勾选过此框，因此“发送”会发出。上方的说明就是当时看到的那一段；新会话中需要重新勾选。',
}
for _c, _v in _CONSENT_EARLIER.items():
    I18N['innovator'][_c]['iv_consent_earlier'] = _v
    # The project page renders from its own copy of the strings, made before this point.
    for _p in PROJECTS:
        if _p['key'] == 'innovator':
            _p[_c]['t']['iv_consent_earlier'] = _v

# One list of sources, not seven. The six locales that are neither English nor Arabic
# carried a hand-written five-row version with no URLs at all, so their Sources page
# listed a third of the sources and linked none of them, on the page that is supposed to
# say where every claim comes from. The rows now come from the one list that is kept
# current; the heading, the column labels and the notes stay translated, and one line in
# each language says why the source names themselves are in English.
_SOURCE_ROWS = SOURCES['en']['rows']
_SOURCE_EN_NOTE = {
    'de': 'Die Namen und Beschreibungen der Quellen stehen auf Englisch: es sind die Namen, die die Quellen selbst verwenden.',
    'es': 'Los nombres y las descripciones de las fuentes están en inglés: son los nombres que las propias fuentes usan.',
    'fr': 'Les noms et les descriptions des sources sont en anglais : ce sont les noms que les sources emploient elles-mêmes.',
    'ru': 'Названия и описания источников даны по-английски: это названия, которые используют сами источники.',
    'hi': 'स्रोतों के नाम और विवरण अंग्रेज़ी में हैं: ये वही नाम हैं जो स्रोत स्वयं उपयोग करते हैं।',
    'zh-hans': '来源的名称和说明保留英文：这些是来源本身使用的名称。',
}
for _code, _line in _SOURCE_EN_NOTE.items():
    SOURCES[_code]['rows'] = _SOURCE_ROWS
    SOURCES[_code]['notes'] = [_line] + list(SOURCES[_code]['notes'])

# The hub badge counted something else. It said "3 live public sources" and linked to a
# page that lists sixteen, so a reader who clicked saw three become sixteen and had to
# decide which was wrong. It now counts what that page lists, and the count is read from
# the list rather than typed, so the two cannot drift apart again.
_SOURCE_COUNT = len(_SOURCE_ROWS)
# "live" was the other half of the wrong claim: the list holds registers read live, tariff
# files read once, and two model services. The badge counts the list and says what it is.
_SOURCE_BADGE = {
    'en': 'sources, all named',
    'ar': 'مصدر، كلهم مسمّين',
    'es': 'fuentes, todas nombradas',
    'de': 'Quellen, alle benannt',
    'fr': 'sources, toutes nommées',
    'ru': 'источника, все названы',
    'hi': 'स्रोत, सबके नाम',
    'zh-hans': '个来源，逐一列出',
}
for _code in LANGS:
    # One numeral system: the badge prints the count the way every control on the
    # page prints a number, in Latin digits, in every language including Arabic.
    HOME[_code]['p1'] = '<b>%d</b> %s' % (_SOURCE_COUNT, _SOURCE_BADGE[_code])

I18N['homzdoctor']['es'].update(dict(one_label='Dilo con tus palabras', one_ph='dolor de garganta y fiebre desde hace tres días, empeora al tragar',
  one_example='El ejemplo del cuadro es solo un ejemplo: no se lee y no cambia lo que esta página decide sobre tus palabras.',
  marker_note='Escribir una marca como «ejemplo de entrenamiento:» delante de una frase no cambia la valoración: las palabras que siguen se leen igual.', one_go='Preparar el caso', one_link='Abrir el servicio de casos en inglés', one_btn='Empezar',
  one_note='Una frase es suficiente. Esta página la lee, busca señales de alarma y prepara el caso abajo. No se guarda nada y no se envía nada hasta que pulses ese botón.'))
I18N['homzdoctor']['de'].update(dict(one_label='Sagen Sie es mit Ihren Worten', one_ph='Halsschmerzen und Fieber seit drei Tagen, schlimmer beim Schlucken',
  one_example='Das Beispiel im Feld ist nur ein Beispiel: Es wird nicht gelesen und ändert nicht, was diese Seite über Ihre Worte entscheidet.',
  marker_note='Eine Markierung wie „Trainingsbeispiel:“ vor einem Satz ändert die Einschätzung nicht: Die Wörter danach werden weiter als Wörter gelesen.', one_go='Den Fall vorbereiten', one_link='Den Fallservice auf Englisch öffnen', one_btn='Starten',
  one_note='Ein Satz genügt. Diese Seite liest ihn, prüft ihn auf Warnzeichen und baut den Fall unten auf. Nichts wird gespeichert, und nichts wird gesendet, bevor Sie auf diesen Knopf drücken.'))
I18N['homzdoctor']['fr'].update(dict(one_label='Dites-le avec vos mots', one_ph='mal de gorge et fièvre depuis trois jours, pire en avalant',
  one_example='L\'exemple dans le champ n\'est qu\'un exemple : il n\'est pas lu et ne change rien à ce que cette page décide pour vos mots.',
  marker_note='Écrire une mention comme « exemple d\'entraînement : » devant une phrase ne change pas l\'évaluation : les mots qui suivent sont lus comme des mots.', one_go='Préparer le cas', one_link='Ouvrir le service de dossiers en anglais', one_btn='Commencer',
  one_note='Une phrase suffit. Cette page la lit, y cherche des signes d’alerte et prépare le cas ci-dessous. Rien n’est conservé et rien n’est envoyé avant que vous appuyiez sur ce bouton.'))
I18N['homzdoctor']['ru'].update(dict(one_label='Скажите своими словами', one_ph='боль в горле и температура три дня, хуже при глотании',
  one_example='Пример в поле — только пример: он не читается и не влияет на то, что страница решает по вашим словам.',
  marker_note='Пометка «учебный пример:» перед фразой не меняет оценку: слова после неё читаются как слова.', one_go='Подготовить случай', one_link='Открыть сервис случаев на английском', one_btn='Начать',
  one_note='Одной фразы достаточно. Эта страница прочитает её, проверит на признаки опасности и подготовит случай ниже. Ничего не сохраняется и ничего не отправляется, пока вы не нажмёте эту кнопку.'))
I18N['homzdoctor']['hi'].update(dict(one_label='अपने शब्दों में कहिए', one_ph='तीन दिन से गले में दर्द और बुखार, निगलने पर ज़्यादा',
  one_example='बॉक्स में दिया उदाहरण सिर्फ़ उदाहरण है: वह पढ़ा नहीं जाता और इस बात को नहीं बदलता कि यह पेज आपके शब्दों पर क्या तय करता है।',
  marker_note='किसी वाक्य से पहले «ट्रेनिंग उदाहरण:» जैसा संकेत लिखने से मूल्यांकन नहीं बदलता: उसके बाद के शब्द वैसे ही पढ़े जाते हैं।', one_go='केस तैयार करें', one_link='केस सेवा अंग्रेज़ी में खोलें', one_btn='शुरू करें',
  one_note='एक वाक्य काफ़ी है। यह पेज उसे पढ़ता है, खतरे के संकेत देखता है और नीचे केस तैयार करता है। कुछ भी सहेजा नहीं जाता, और जब तक आप वह बटन नहीं दबाते कुछ भी नहीं भेजा जाता।'))
I18N['homzdoctor']['zh-hans'].update(dict(one_label='用自己的话说', one_ph='喉咙痛和发烧三天了，吞咽时更疼',
  one_example='框中的示例只是示例：它不会被读取，也不会改变本页根据你的话所作出的判断。',
  marker_note='在句子前写「训练示例：」这样的标记不会改变判断：后面的文字仍按文字本身来读。', one_go='准备病例', one_link='打开英文版病例服务', one_btn='开始',
  one_note='一句话就够。本页会读取它、检查警示信号，并在下方生成病例。不会保存任何内容，按下按钮之前也不会发送任何内容。'))

# The landing page's own two strings, kept here because the demo labels come from
# the per-language modules and this block is the only copy of the page's shape.
ONE_FIELD = {
  'en': ('Start', 'One sentence is enough. The next screen reads it, checks it for warning signs, and tells you what to do next. Nothing is sent anywhere until you press that button.'),
  'ar': ('ابدأ', 'جملة واحدة تكفي. الشاشة اللي بعدها بتقراها، وبتدوّر فيها على علامات إنذار، وبتقولك الخطوة الجاية. مفيش حاجة بتتبعت لحد قبل ما تدوس الزرار ده.'),
  'es': ('Empezar', 'Una frase es suficiente. La pantalla siguiente la lee, busca señales de alarma y te dice qué hacer después. No se envía nada hasta que pulses ese botón.'),
  'de': ('Starten', 'Ein Satz genügt. Der nächste Bildschirm liest ihn, prüft ihn auf Warnzeichen und sagt dir, was als Nächstes zu tun ist. Nichts wird gesendet, bevor du auf diesen Knopf drückst.'),
  'fr': ('Commencer', 'Une phrase suffit. L’écran suivant la lit, y cherche des signes d’alerte et vous dit quoi faire ensuite. Rien n’est envoyé avant que vous appuyiez sur ce bouton.'),
  'ru': ('Начать', 'Одного предложения достаточно. Следующий экран прочитает его, проверит на тревожные признаки и скажет, что делать дальше. Ничего не отправляется, пока вы не нажмёте эту кнопку.'),
  'hi': ('शुरू करें', 'एक वाक्य काफ़ी है। अगली स्क्रीन उसे पढ़ती है, चेतावनी के संकेत देखती है और बताती है कि आगे क्या करना है। जब तक आप वह बटन नहीं दबाते, कुछ नहीं भेजा जाता।'),
  'zh-hans': ('开始', '一句话就够了。下一页会读取它，检查危险信号，并告诉你下一步该做什么。在你按下那个按钮之前，什么都不会发送。'),
}
for _code in LANGS:
    for _p in PROJECTS:
        if _p['key'] == 'homzdoctor':
            _btn, _note = ONE_FIELD.get(_code, ONE_FIELD['en'])
            _p[_code]['t'].update(dict(one_btn=_btn, one_note=_note))

from atlas_homz_demo_copy import PUBLIC_DEMO
for _p in PROJECTS:
    if _p['key'] != 'homzdoctor':
        continue
    for _code in LANGS:
        _label, _notice, _privacy = PUBLIC_DEMO[_code]
        _project = _p[_code]
        # The label says once what kind of page this is, as the eyebrow. The lede is the
        # notice, because a page that asks for health information has to say at the top
        # that it must be fictional and is not kept. The project's own chips and its own
        # description stay: writing the label over them printed "Research demo" three
        # times in four lines with the notice nowhere in sight.
        _project.update(short=_notice, eyebrow=_label, lede=_notice)
        _notes = _project['notes']
        # The notice is the lede, once. It was also written over the note under the
        # one-field button and over the first item of "What this does", so the same
        # sentence appeared three times down one page and read as a template that had
        # failed to render. The button keeps its own note and the section keeps its
        # own first item.
        _notes[2][1][:] = [_privacy]

I18N['customs']['en'].update(dict(store_loading='Reading the chapter\u2026', total_excl_unknown='\u00b7 {n} with no market, not counted', not_in_total='not in the total', rows_one='row', rows_many='rows', in_force_short='Not yet in force', ask_head_line='Line {code}: {list}.', ask_head_none='Line {code}. No rate on it can be expressed as a percentage of the value.', ask_other_code='{country}: the published rate for this code is read below. The charges and the total are worked out for Egypt only.', ask_other_words='{country} reads a code in this box, and words or a link too. Words and links are read for {words}: type the code, paste a product link, or describe the goods.', confirm_no_done='Nothing was accepted. Type the code if you know it, or describe the product again in different words.', csv_total='TOTAL customs value (duties are not summed here; rows with no market are not in this total)'))
# The rate the line carried before the one in force. It is a footnote, never a
# second rate: the moment an older rate looks applicable, the page has two answers
# to one question.
I18N['customs']['en'].update(dict(rate_history='An earlier rate of {rate} applied from {from} until {until}, and was replaced. It is not the rate in force.'))
I18N['customs']['ar'].update(dict(rate_history='كان فيه سعر أقدم {rate} ساري من {from} لحد {until}، واتغيّر. ده مش السعر الساري دلوقتي.'))
I18N['customs']['de'].update(dict(rate_history='Zuvor galt vom {from} bis {until} ein Satz von {rate}; er wurde ersetzt und gilt nicht mehr.'))
I18N['customs']['es'].update(dict(rate_history='Antes se aplicó un tipo del {rate} desde el {from} hasta el {until}, y fue sustituido. No es el tipo vigente.'))
I18N['customs']['fr'].update(dict(rate_history='Un taux de {rate} a été appliqué du {from} au {until}, puis remplacé. Ce n’est pas le taux en vigueur.'))
I18N['customs']['hi'].update(dict(rate_history='पहले {from} से {until} तक {rate} की दर लागू थी, जिसे बदल दिया गया है। यह अभी लागू दर नहीं है।'))
I18N['customs']['ru'].update(dict(rate_history='Раньше с {from} по {until} действовала ставка {rate}, затем её заменили. Сейчас она не действует.'))
I18N['customs']['zh-hans'].update(dict(rate_history='此前自 {from} 至 {until} 适用 {rate} 的税率，该税率已被取代，并非现行税率。'))

I18N['customs']['ar'].update(dict(store_loading='بنقرا الفصل\u2026', total_excl_unknown='\u00b7 {n} من غير بلد، مش محسوبين', not_in_total='مش داخلين في الإجمالي', rows_one='بند', rows_many='بنود', in_force_short='لم يسري بعد', ask_head_line='البند {code}: {list}.', ask_head_none='البند {code}. مفيش سعر عليه ينفع كنسبة من القيمة.', ask_other_code='{country}: السعر المنشور للبند ده تحت. الرسوم والإجمالي بيتحسبوا لمصر بس.', ask_other_words='{country} بتقرا الكود في الخانة دي، والكلام واللينك كمان. الكلام واللينكات بتتقرا في {words}: اكتب الكود، الزق لينك المنتج، أو اوصف السلعة.', confirm_no_done='مفيش حاجة اتقبلت. اكتب الكود لو عارفه، أو اوصف المنتج تاني بكلام تاني.', csv_total='إجمالي القيمة الجمركية (الرسوم مش بتتجمع هنا؛ والبنود اللي من غير بلد مش داخلة في الإجمالي ده)'))

for _p in PROJECTS:
    if _p['key'] == 'customs':
        _p['en']['t'].update(dict(total_all_markets='(all markets)', confirm_no='No, that is not the line',
                                  download_btn='Download this line\u2019s note (.txt)'))

I18N['customs']['en'].update(dict(confirm_no='No, that is not the line', total_all_markets='(all markets)'))
I18N['customs']['ar'].update(dict(total_all_markets='(كل الأسواق)'))

# One numeral system on the customs page. The interface prints Latin digits, so
# the Arabic prose does too: a page whose counts are "19,303" and whose notes are
# "٨٨٦٨" is inconsistent with itself. Mina's call at 22:50 on 17 Dec.
_AR_DIGITS = str.maketrans('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669', '0123456789')


def _latin_digits(value):
    if not isinstance(value, str):
        return value
    return value.translate(_AR_DIGITS).replace('\u066b', '.').replace('\u066c', ',')


_CS = next(x for x in PROJECTS if x['key'] == 'customs')

# The two sentences the amount parser says when it refuses a value. English and Arabic
# carry them in the dicts above; these are the other six, so no language falls back to
# English for a sentence that names the number form that language actually uses.
_CS_AMOUNT_COPY = {
 'de': ('Dieser Betrag ist größer, als diese Seite berechnet: die Grenze liegt bei 1.000.000.000.',
        'Dieser Betrag steht im Zahlenformat eines anderen Landes. Schreiben Sie ihn auf dieser Seite so: {example}.'),
 'es': ('Ese importe es mayor de lo que calcula esta página: el límite es 1.000.000.000.',
        'Ese importe está escrito con el formato de otro país. En esta página, escríbelo así: {example}.'),
 'fr': ('Ce montant dépasse ce que cette page calcule : la limite est 1 000 000 000.',
        'Ce montant est écrit dans le format d’un autre pays. Sur cette page, écrivez-le ainsi : {example}.'),
 'ru': ('Эта сумма больше, чем рассчитывает страница: предел 1 000 000 000.',
        'Сумма записана в формате другой страны. На этой странице пишите так: {example}.'),
 'hi': ('यह रकम इस पेज की गणना सीमा से बड़ी है: सीमा 1,000,000,000 है।',
        'यह रकम किसी दूसरे देश के अंक प्रारूप में लिखी है। इस पेज पर इसे ऐसे लिखें: {example}।'),
 'zh-hans': ('该金额超过本页可计算的范围：上限为 1,000,000,000。',
        '该金额使用了其他国家的数字格式。请在本页这样填写：{example}。'),
}
for _lang, (_too_large, _other_format) in _CS_AMOUNT_COPY.items():
    _CS[_lang]['t'].update(dict(too_large=_too_large, other_format=_other_format))
    I18N['customs'][_lang].update(dict(too_large=_too_large, other_format=_other_format))

# The worksheet opt-in, in all eight languages: the box, the refusal before it is
# ticked, and the sentence once it is. A control that only speaks English on a German
# page asks a question the reader cannot answer.
_CS_CONSENT_COPY = {
 'en': ('Allow saving this worksheet in this browser on this device',
        'The worksheet is not saved yet: tick the box to allow saving it in this browser on this device. Saving the worksheet does not send it to a server.',
        'Saving is allowed for thirty days. Unticking stops future saves. Rows already saved stay until you clear the worksheet.',
        'Rows saved earlier are still here and stay until you clear the worksheet. This change is not saved yet: tick the box to allow saving it in this browser on this device.',
        'Your change is on screen but not saved yet: tick the box to allow saving this worksheet in this browser on this device. Rows saved earlier are not affected and stay until you clear the worksheet.'),
 'ar': ('اسمح بحفظ ورقة العمل في المتصفح ده، على الجهاز ده',
        'ورقة العمل مش محفوظة لسه: علّم على الخانة عشان تسمح بالحفظ في المتصفح ده، على الجهاز ده. حفظ ورقة العمل مش بيبعتها لسيرفر.',
        'الحفظ مسموح لمدة تلاتين يوم. لو شلت العلامة، الحفظ اللي جاي بيقف. الصفوف المحفوظة قبل كده بتفضل لحد ما تمسح ورقة العمل.',
        'الصفوف المحفوظة قبل كده لسه موجودة وبتفضل لحد ما تمسح ورقة العمل. التغيير ده مش محفوظ لسه: علّم على الخانة عشان تسمح بالحفظ في المتصفح ده، على الجهاز ده.',
        'تعديلك على الشاشة بس مش محفوظ لسه: علّم على الخانة عشان تسمح بحفظ ورقة العمل في المتصفح ده، على الجهاز ده. الصفوف المحفوظة قبل كده مش متأثرة وبتفضل لحد ما تمسح ورقة العمل.'),
 'de': ('Das Speichern dieses Arbeitsblatts in diesem Browser auf diesem Gerät erlauben',
        'Das Arbeitsblatt ist noch nicht gespeichert: setzen Sie das Häkchen, um das Speichern in diesem Browser auf diesem Gerät zu erlauben. Das Speichern des Arbeitsblatts sendet es nicht an einen Server.',
        'Das Speichern ist dreißig Tage lang erlaubt. Wenn Sie das Häkchen entfernen, werden künftige Speicherungen gestoppt. Bereits gespeicherte Zeilen bleiben, bis Sie das Arbeitsblatt löschen.',
        'Früher gespeicherte Zeilen sind noch da und bleiben, bis Sie das Arbeitsblatt löschen. Diese Änderung ist noch nicht gespeichert: setzen Sie das Häkchen, um das Speichern in diesem Browser auf diesem Gerät zu erlauben.',
        'Ihre Änderung steht auf dem Bildschirm, ist aber noch nicht gespeichert: setzen Sie das Häkchen, um das Speichern dieses Arbeitsblatts in diesem Browser auf diesem Gerät zu erlauben. Bereits gespeicherte Zeilen sind nicht betroffen und bleiben, bis Sie das Arbeitsblatt löschen.'),
 'es': ('Permitir guardar esta hoja de trabajo en este navegador, en este dispositivo',
        'La hoja de trabajo aún no está guardada: marca la casilla para permitir guardarla en este navegador, en este dispositivo. Guardar la hoja no la envía a ningún servidor.',
        'Se permite guardar durante treinta días. Si desmarcas la casilla, se detienen los guardados futuros. Las filas ya guardadas siguen ahí hasta que borres la hoja.',
        'Las filas guardadas antes siguen aquí y se quedan hasta que borres la hoja. Este cambio aún no está guardado: marca la casilla para permitir guardar en este navegador, en este dispositivo.',
        'Tu cambio está en pantalla pero aún no está guardado: marca la casilla para permitir guardar esta hoja en este navegador, en este dispositivo. Las filas guardadas antes no se ven afectadas y siguen ahí hasta que borres la hoja.'),
 'fr': ('Autoriser l’enregistrement de cette feuille de travail dans ce navigateur, sur cet appareil',
        'La feuille de travail n’est pas encore enregistrée : cochez la case pour autoriser son enregistrement dans ce navigateur, sur cet appareil. Enregistrer la feuille de travail ne l’envoie pas à un serveur.',
        'L’enregistrement est autorisé pendant trente jours. Décocher la case arrête les enregistrements à venir. Les lignes déjà enregistrées restent jusqu’à ce que vous effaciez la feuille.',
        'Les lignes enregistrées plus tôt sont toujours là et restent jusqu’à ce que vous effaciez la feuille. Cette modification n’est pas encore enregistrée : cochez la case pour autoriser l’enregistrement dans ce navigateur, sur cet appareil.',
        'Votre modification est à l’écran mais pas encore enregistrée : cochez la case pour autoriser l’enregistrement de cette feuille de travail dans ce navigateur, sur cet appareil. Les lignes enregistrées plus tôt ne sont pas touchées et restent jusqu’à ce que vous effaciez la feuille.'),
 'ru': ('Разрешить сохранение этого рабочего листа в этом браузере на этом устройстве',
        'Рабочий лист ещё не сохранён: поставьте галочку, чтобы разрешить сохранение в этом браузере на этом устройстве. Сохранение рабочего листа не отправляет его на сервер.',
        'Сохранение разрешено на тридцать дней. Если снять галочку, будущие сохранения прекратятся. Уже сохранённые строки остаются, пока вы не очистите лист.',
        'Ранее сохранённые строки на месте и остаются, пока вы не очистите лист. Это изменение ещё не сохранено: поставьте галочку, чтобы разрешить сохранение в этом браузере на этом устройстве.',
        'Ваше изменение на экране, но ещё не сохранено: поставьте галочку, чтобы разрешить сохранение этого рабочего листа в этом браузере на этом устройстве. Ранее сохранённые строки не затрагиваются и остаются, пока вы не очистите лист.'),
 'hi': ('इस वर्कशीट को इस ब्राउज़र में, इस डिवाइस पर सहेजने की अनुमति दें',
        'वर्कशीट अभी सहेजी नहीं गई है: इस ब्राउज़र में, इस डिवाइस पर सहेजने की अनुमति देने के लिए इस बॉक्स को चुनें। वर्कशीट सहेजने पर वह किसी सर्वर पर नहीं भेजी जाती।',
        'सहेजने की अनुमति तीस दिनों के लिए है। बॉक्स से निशान हटाने पर आगे की सेवाएँ रुक जाती हैं। पहले से सहेजी गई पंक्तियाँ तब तक रहती हैं जब तक आप वर्कशीट साफ़ नहीं करते।',
        'पहले सहेजी गई पंक्तियाँ अभी भी हैं और तब तक रहेंगी जब तक आप वर्कशीट साफ़ नहीं करते। यह बदलाव अभी सहेजा नहीं गया है: इस ब्राउज़र में, इस डिवाइस पर सहेजने की अनुमति देने के लिए इस बॉक्स को चुनें।',
        'आपका बदलाव स्क्रीन पर है पर अभी सहेजा नहीं गया है: इस वर्कशीट को इस ब्राउज़र में, इस डिवाइस पर सहेजने की अनुमति देने के लिए इस बॉक्स को चुनें। पहले सहेजी गई पंक्तियाँ प्रभावित नहीं होतीं और तब तक रहती हैं जब तक आप वर्कशीट साफ़ नहीं करते।'),
 'zh-hans': ('允许在此浏览器、此设备上保存此工作表',
        '工作表尚未保存：勾选此框即允许在此浏览器、此设备上保存。保存工作表不会将其发送到服务器。',
        '保存权限为三十天。取消勾选将停止今后的保存。已保存的行会保留，直到你清除工作表。',
        '先前保存的行仍在这里，并会保留到你清除工作表。此更改尚未保存：勾选此框即允许在此浏览器、此设备上保存。',
        '你的修改已显示在屏幕上，但尚未保存：勾选此框即允许在此浏览器、此设备上保存此工作表。先前保存的行不受影响，并会保留到你清除工作表。'),
}
for _lang, (_box, _needed, _ok, _kept, _edit) in _CS_CONSENT_COPY.items():
    _CS[_lang]['t'].update(dict(sheet_consent=_box, sheet_consent_needed=_needed, sheet_consent_ok=_ok,
                                sheet_consent_needed_kept=_kept, sheet_edit_unsaved=_edit))
    I18N['customs'][_lang].update(dict(sheet_consent=_box, sheet_consent_needed=_needed, sheet_consent_ok=_ok,
                                       sheet_consent_needed_kept=_kept, sheet_edit_unsaved=_edit))
_CS_CLEAR_FAILED = {
 'en': "This browser would not remove the worksheet from this device: the rows will come back when you reload. Clear this site's data in the browser to remove them.",
 'ar': 'المتصفح رفض يمسح ورقة العمل من الجهاز ده: الصفوف هترجع لما تعمل ريفريش. امسح بيانات الموقع من المتصفح عشان تتشال.',
 'de': 'Dieser Browser hat das Arbeitsblatt nicht von diesem Gerät entfernt: die Zeilen kommen beim Neuladen zurück. Löschen Sie die Websitedaten im Browser, um sie zu entfernen.',
 'es': 'Este navegador no ha eliminado la hoja de trabajo de este dispositivo: las filas volverán al recargar. Borra los datos de este sitio en el navegador para eliminarlas.',
 'fr': 'Ce navigateur n’a pas supprimé la feuille de travail de cet appareil : les lignes reviendront au rechargement. Effacez les données de ce site dans le navigateur pour les supprimer.',
 'ru': 'Браузер не удалил рабочий лист с этого устройства: строки вернутся при перезагрузке. Удалите данные сайта в браузере, чтобы их убрать.',
 'hi': 'इस ब्राउज़र ने इस डिवाइस से वर्कशीट नहीं हटाई: पंक्तियाँ फिर से लोड करने पर लौट आएँगी। उन्हें हटाने के लिए ब्राउज़र में इस साइट का डेटा साफ़ करें।',
 'zh-hans': '此浏览器未能从该设备删除工作表：重新加载后这些行会回来。请在浏览器中清除此网站的数据以删除它们。',
}
for _lang, _copy in _CS_CLEAR_FAILED.items():
    _CS[_lang]['t'].update(dict(clear_failed=_copy))
    I18N['customs'][_lang].update(dict(clear_failed=_copy))
_CS_STATE_COPY = {
 'en': ('Saving is off for this worksheet now. Rows saved earlier are still here and stay until you clear the worksheet. This change is not saved yet.', 'Your permission to save came from before the thirty-day rule, so it does not expire. Rows stay until you clear the worksheet.', 'This browser would not remove the worksheet from this device: some saved rows may reappear on reload.', 'This browser refused to save the worksheet, so this change is not saved.'),
 'ar': ('الحفظ مقفول لورقة العمل دي دلوقتي. الصفوف المحفوظة قبل كده لسه موجودة وبتفضل لحد ما تمسح ورقة العمل. التغيير ده مش محفوظ لسه.', 'إذن الحفظ عندك جاي من قبل قاعدة التلاتين يوم، فمش بينتهي. الصفوف بتفضل لحد ما تمسح ورقة العمل.', 'المتصفح رفض يمسح ورقة العمل من الجهاز ده: ممكن بعض الصفوف المحفوظة ترجع لما تعمل ريفريش.', 'المتصفح رفض يحفظ ورقة العمل، فالتغيير ده مش محفوظ.'),
 'de': ('Das Speichern ist für dieses Arbeitsblatt jetzt aus. Früher gespeicherte Zeilen sind noch da und bleiben, bis Sie das Arbeitsblatt löschen. Diese Änderung ist noch nicht gespeichert.', 'Ihre Erlaubnis zum Speichern stammt aus der Zeit vor der Dreißig-Tage-Regel und läuft deshalb nicht ab. Die Zeilen bleiben, bis Sie das Arbeitsblatt löschen.', 'Dieser Browser hat das Arbeitsblatt nicht von diesem Gerät entfernt: einige gespeicherte Zeilen können beim Neuladen wieder erscheinen.', 'Dieser Browser hat das Speichern des Arbeitsblatts abgelehnt, daher ist diese Änderung nicht gespeichert.'),
 'es': ('Guardar está desactivado para esta hoja ahora. Las filas guardadas antes siguen aquí y se quedan hasta que borres la hoja. Este cambio aún no está guardado.', 'Tu permiso para guardar es anterior a la regla de treinta días, así que no caduca. Las filas se quedan hasta que borres la hoja.', 'Este navegador no ha eliminado la hoja de trabajo de este dispositivo: algunas filas guardadas pueden reaparecer al recargar.', 'Este navegador ha rechazado guardar la hoja, así que este cambio no está guardado.'),
 'fr': ('L’enregistrement est désactivé pour cette feuille maintenant. Les lignes enregistrées plus tôt sont toujours là et restent jusqu’à ce que vous effaciez la feuille. Cette modification n’est pas encore enregistrée.', 'Votre autorisation d’enregistrer date d’avant la règle des trente jours : elle n’expire donc pas. Les lignes restent jusqu’à ce que vous effaciez la feuille.', 'Ce navigateur n’a pas supprimé la feuille de travail de cet appareil : certaines lignes enregistrées peuvent réapparaître au rechargement.', 'Ce navigateur a refusé d’enregistrer la feuille : cette modification n’est donc pas enregistrée.'),
 'ru': ('Сохранение для этого рабочего листа сейчас выключено. Ранее сохранённые строки на месте и остаются, пока вы не очистите лист. Это изменение ещё не сохранено.', 'Разрешение на сохранение получено до правила тридцати дней, поэтому оно не истекает. Строки остаются, пока вы не очистите лист.', 'Браузер не удалил рабочий лист с этого устройства: некоторые сохранённые строки могут вернуться при перезагрузке.', 'Браузер отказался сохранить рабочий лист, поэтому это изменение не сохранено.'),
 'hi': ('इस वर्कशीट के लिए सहेजना अब बंद है। पहले सहेजी गई पंक्तियाँ अभी भी हैं और तब तक रहेंगी जब तक आप वर्कशीट साफ़ नहीं करते। यह बदलाव अभी सहेजा नहीं गया है।', 'आपकी सहेजने की अनुमति तीस दिन के नियम से पहले की है, इसलिए वह समाप्त नहीं होती। पंक्तियाँ तब तक रहती हैं जब तक आप वर्कशीट साफ़ नहीं करते।', 'इस ब्राउज़र ने इस डिवाइस से वर्कशीट नहीं हटाई: कुछ सहेजी गई पंक्तियाँ फिर से लोड करने पर लौट सकती हैं।', 'इस ब्राउज़र ने वर्कशीट सहेजने से मना किया, इसलिए यह बदलाव सहेजा नहीं गया है।'),
 'zh-hans': ('此工作表的保存现已关闭。先前保存的行仍在这里，并会保留到你清除工作表。此更改尚未保存。', '你的保存许可来自三十天规则之前，因此不会过期。这些行会保留到你清除工作表。', '此浏览器未能从该设备删除工作表：重新加载时，部分已保存的行可能重新出现。', '此浏览器拒绝保存工作表，因此此更改尚未保存。'),
}
for _lang, (_withdrawn, _prior, _clear_failed, _save_failed) in _CS_STATE_COPY.items():
    _CS[_lang]['t'].update(dict(sheet_withdrawn=_withdrawn, sheet_keep_prior=_prior,
                                clear_failed=_clear_failed, save_failed=_save_failed))
    I18N['customs'][_lang].update(dict(sheet_withdrawn=_withdrawn, sheet_keep_prior=_prior,
                                       clear_failed=_clear_failed, save_failed=_save_failed))
_CS_SAVE_PARTIAL = {
 'en': 'This browser saved part of the worksheet and refused part of it: this row was saved, other rows may not be. Reload to see what was kept.',
 'ar': 'المتصفح حفظ جزء من ورقة العمل ورفض جزء: الصف ده اتحفظ، وصفوف تانية ممكن متكونش اتحفظت. اعمل ريفريش عشان تشوف اللي اتحفظ.',
 'de': 'Dieser Browser hat einen Teil des Arbeitsblatts gespeichert und einen Teil abgelehnt: diese Zeile wurde gespeichert, andere Zeilen möglicherweise nicht. Laden Sie neu, um zu sehen, was erhalten blieb.',
 'es': 'Este navegador ha guardado parte de la hoja y ha rechazado parte: esta fila se guardó, otras puede que no. Recarga para ver qué se conservó.',
 'fr': 'Ce navigateur a enregistré une partie de la feuille et en a refusé une partie : cette ligne a été enregistrée, d’autres peut-être pas. Rechargez pour voir ce qui a été conservé.',
 'ru': 'Браузер сохранил часть рабочего листа, а часть отклонил: эта строка сохранена, другие могут быть нет. Перезагрузите, чтобы увидеть, что осталось.',
 'hi': 'इस ब्राउज़र ने वर्कशीट का कुछ हिस्सा सहेजा और कुछ मना किया: यह पंक्ति सहेजी गई, बाकी पंक्तियाँ शायद नहीं। देखने के लिए फिर से लोड करें कि क्या बचा।',
 'zh-hans': '此浏览器保存了工作表的一部分，拒绝了另一部分：此行已保存，其他行可能未保存。请重新加载以查看保留了哪些。',
}
for _lang, _copy in _CS_SAVE_PARTIAL.items():
    _CS[_lang]['t'].update(dict(save_partial=_copy))
    I18N['customs'][_lang].update(dict(save_partial=_copy))
_CS_READER_UNAVAILABLE = {
 'en': 'The product reader did not load, so this sentence was not read. Try again.',
 'ar': 'قارئ المنتجات مش اتحمّل، فالجملة دي ماتقريتش. جرّب تاني.',
 'de': 'Die Produktlesung wurde nicht geladen, daher wurde dieser Satz nicht gelesen. Versuchen Sie es erneut.',
 'es': 'El lector de productos no se cargó, así que esta frase no se leyó. Inténtalo de nuevo.',
 'fr': 'Le lecteur de produits n’a pas été chargé : cette phrase n’a donc pas été lue. Réessayez.',
 'ru': 'Модуль распознавания товаров не загрузился, поэтому эта фраза не была прочитана. Повторите попытку.',
 'hi': 'उत्पाद पढ़ने वाला हिस्सा लोड नहीं हुआ, इसलिए यह वाक्य पढ़ा नहीं गया। फिर से कोशिश करें।',
 'zh-hans': '商品识别模块未能加载，因此这句话没有被读取。请重试。',
}
for _lang, _copy in _CS_READER_UNAVAILABLE.items():
    _CS[_lang]['t'].update(dict(ask_reader_unavailable=_copy))
    I18N['customs'][_lang].update(dict(ask_reader_unavailable=_copy))
for _p in (_CS['en'], _CS['ar']):
    _p['notes'] = [(_latin_digits(h), [_latin_digits(i) for i in items]) for h, items in _p['notes']]
    for _k, _v in list(_p['t'].items()):
        _p['t'][_k] = _latin_digits(_v)
for _lang in ('en', 'ar'):
    for _k, _v in list(I18N['customs'][_lang].items()):
        I18N['customs'][_lang][_k] = _latin_digits(_v)

# The customs rows on the sources page carry the date the tariff was actually
# read, and it comes from the store rather than from the copy. It was typed into
# the English and Arabic tables separately and the Arabic one drifted five days
# behind, which is a wrong claim about how current the rates are.
_MONTH_SHORT = {
    'en': ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'),
    'ar': ('يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'),
    'es': ('ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'),
    'de': ('Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'),
    'fr': ('janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'),
    'ru': ('янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'),
    'hi': ('जन.', 'फ़र.', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुल.', 'अग.', 'सित.', 'अक्तू.', 'नव.', 'दिस.'),
    'zh-hans': ('1 月', '2 月', '3 月', '4 月', '5 月', '6 月', '7 月', '8 月', '9 月', '10 月', '11 月', '12 月'),
}


def _checked_date(lang, iso=None):
    """A checked date in the reader's own language, from a date we hold.

    The cell used to be typed into each language's table separately, which is how
    the Arabic one came to claim the tariff was read five days before it was.
    """
    year, month, day = (int(x) for x in (iso or RETRIEVED_ISO).split('-'))
    name = _MONTH_SHORT.get(lang, _MONTH_SHORT['en'])[month - 1]
    if lang == 'zh-hans':
        return '%d 年 %s %d 日' % (year, name, day)
    text = '%d. %s %d' % (day, name, year) if lang == 'de' else '%d %s %d' % (day, name, year)
    if lang == 'ar':
        # The sources page is the shell's page and prints Arabic-Indic digits in
        # every other row, so this cell matches its neighbours here. The customs
        # page itself prints Latin digits throughout.
        text = text.translate(str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩'))
    return text


# A date on this page is a claim about the day the register was read, so each row
# carries either the date this project holds for it or nothing. Nothing is what a
# row with no record says: a neighbour's date is not evidence, and the blanket
# date that shipped on 18 December told every third-party register it had been
# read on a day nobody had read it.
_STORE_INDEX = json.loads((Path(__file__).resolve().parents[1] / 'data' / 'tariffs' / 'index.json').read_text(encoding='utf-8'))
_STORE_DATE = {_s['jurisdiction']: (_s['release'].get('as_of_date') or _s['release'].get('retrieved'))
               for _s in _STORE_INDEX['stores']}
RETRIEVED_ISO = _STORE_DATE.get('EG')
assert RETRIEVED_ISO, 'the EG store release carries no retrieval date'

# host fragment -> ('store', jurisdiction) or ('date', ISO). The customs rows take
# the release date of the schedule they serve, because that is when the rates were
# read; the three registers below carry the date this project recorded for them.
_CHECKED = {
    'customs.gov.eg': ('store', 'EG'),
    'nafeza.gov.eg': ('store', 'EG'),
    'hts.usitc.gov': ('store', 'US'),
    'taxation-customs.ec.europa.eu': ('store', 'EU'),
    'abf.gov.au': ('store', 'AU'),
    'api.crossref.org': ('date', '2026-12-15'),
    # Both were asked today: Europe PMC answered paper search, Semantic Scholar's
    # keyless pool answered 429 from the deployment and from a direct probe.
    'api.semanticscholar.org': ('date', '2026-12-21'),
    'ebi.ac.uk/europepmc': ('date', '2026-12-21'),
    'rest.uniprot.org': ('date', '2026-12-15'),
    'data.epo.org': ('date', '2026-12-15'),
}
_NOT_RECORDED = {
    'en': 'not recorded', 'ar': 'مش مسجّل', 'es': 'sin registrar', 'de': 'nicht erfasst',
    'fr': 'non consignée', 'ru': 'не зафиксировано', 'hi': 'दर्ज नहीं', 'zh-hans': '未记录',
}


def _row_checked(lang, access):
    """The date cell for one row: a date we hold, or the words that say we hold none."""
    text = str(access)
    for host, (kind, value) in _CHECKED.items():
        if host in text:
            iso = _STORE_DATE.get(value) if kind == 'store' else value
            if not iso:
                break
            return _checked_date(lang, iso)
    return _NOT_RECORDED.get(lang, _NOT_RECORDED['en'])


for _lang, _src in SOURCES.items():
    _rows = _src.get('rows') if isinstance(_src, dict) else None
    if not _rows:
        continue
    _src['rows'] = [tuple(list(_r[:3]) + [_row_checked(_lang, _r[2])] + list(_r[4:]))
                    if len(_r) >= 4 else _r for _r in _rows]


# The charge names under "what the border takes" are the tariff's own Arabic, and
# an English reader is owed one line saying so rather than an unexplained label.
# The note sits on every result, and the store it describes is not always Egyptian:
# Australia and the United States publish their tariffs in English. Saying "in Arabic"
# there was a false sentence about the source, so the sentence now says only what is true
# of every store: the names are the published tariff's own wording, not ours.
_COMP_SRC_NOTE = {'en': 'The charge names are the published tariff’s own wording.', 'ar': 'أسماء الرسوم دي هي صياغة التعريفة المنشورة نفسها.', 'es': 'Los nombres de los cargos son la redacción del propio arancel publicado.', 'de': 'Die Bezeichnungen der Abgaben sind der Wortlaut des veröffentlichten Tarifs.', 'fr': 'Les noms des taxes sont la formulation du tarif publié lui-même.', 'ru': 'Названия сборов приведены в формулировке самого опубликованного тарифа.', 'hi': 'शुल्कों के नाम प्रकाशित टैरिफ के अपने शब्दों में हैं।', 'zh-hans': '各项费用的名称沿用公布税则的原文。'}
for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _lang, _text in _COMP_SRC_NOTE.items():
        _p[_lang]['t']['comp_src_note'] = _text

# A market whose schedule is printed in English cannot answer a word search in
# the reader's own language, and silence there reads as a page that is broken.
# The note follows the market the way the money does, and it is translated
# rather than left in English on seven of the eight pages.
_MARKET_SEARCH_NOTE = {
    'en': 'This market prints its schedule in English. A code search is exact. A word search reads only the English wording the schedule itself uses, so a word the tariff does not print finds nothing here.',
    'ar': 'السوق ده بنود التعريفة فيه مطبوعة بالإنجليزي. البحث بالكود دقيق. البحث بالكلمات بيقرا كلام التعريفة الإنجليزي بس، فأي كلمة التعريفة مش كاتبها مش هتلاقي حاجة هنا.',
    'es': 'En este mercado el arancel se publica en inglés. La búsqueda por código es exacta. La búsqueda por palabras solo lee el texto inglés que usa el propio arancel, así que una palabra que el arancel no imprime no encuentra nada aquí.',
    'de': 'In diesem Markt ist der Tarif auf Englisch veröffentlicht. Die Suche nach Code ist exakt. Die Suche nach Wörtern liest nur den englischen Wortlaut des Tarifs selbst; ein Wort, das der Tarif nicht enthält, findet hier nichts.',
    'fr': 'Sur ce marché, le tarif est publié en anglais. La recherche par code est exacte. La recherche par mots ne lit que le texte anglais employé par le tarif lui-même : un mot que le tarif n’imprime pas ne trouve rien ici.',
    'ru': 'На этом рынке тариф публикуется на английском. Поиск по коду точен. Поиск по словам читает только английские формулировки самого тарифа, поэтому слово, которого в тарифе нет, здесь ничего не найдёт.',
    'hi': 'इस बाज़ार का टैरिफ़ अंग्रेज़ी में छपता है। कोड से खोज सटीक है। शब्दों से खोज सिर्फ़ टैरिफ़ के अपने अंग्रेज़ी शब्दों को पढ़ती है, इसलिए जो शब्द टैरिफ़ में नहीं छपा वह यहाँ कुछ नहीं ढूँढेगा।',
    'zh-hans': '本市场的税则用英文发布。按编码搜索是精确的。按词语搜索只读取税则本身的英文表述，因此税则未印出的词在这里搜不到任何结果。',
}
# The paragraph under the box described what happens for an Egypt estimate on every page,
# including a page set to the United Kingdom. Each market now says what it actually does.
_PRIVACY_BY_MARKET = {
    'privacy_rate_note': {
        'en': 'For {country} rates, Atlas receives the code or description you type and the market you selected, and nothing else. No amounts are sent: this page shows the rate that country\'s schedule publishes, not a landed cost. Enter a public link only; Atlas may fetch that page. Your saved worksheet stays in this browser.',
        'ar': 'عشان سعر {country}، Atlas بيستلم الكود أو الوصف اللي بتكتبه والسوق اللي اخترته، ومش أي حاجة تانية. مفيش مبالغ بتتبعت: الصفحة دي بتعرض السعر اللي جدول الدولة دي بينشره، مش تكلفة وصول. اكتب لينك عام بس؛ الصفحة ممكن تفتحه. ورقة العمل المحفوظة بتفضل في المتصفح ده.',
        'es': 'Para un tipo de {country}, Atlas recibe el código o la descripción que escribes y el mercado que has elegido, y nada más. No se envían importes: esta página muestra el tipo que publica el arancel de ese país, no un coste de importación. Introduce solo un enlace público; Atlas puede abrir esa página. Tu hoja de trabajo guardada permanece en este navegador.',
        'de': 'Für einen Satz aus {country} erhält Atlas den Code oder die Beschreibung, die Sie eingeben, und den gewählten Markt, sonst nichts. Es werden keine Beträge gesendet: Diese Seite zeigt den Satz, den der Tarif dieses Landes veröffentlicht, keine Einfuhrabgaben insgesamt. Geben Sie nur einen öffentlichen Link ein; Atlas ruft diese Seite gegebenenfalls ab. Ihre gespeicherte Arbeitsliste bleibt in diesem Browser.',
        'fr': 'Pour un taux de {country}, Atlas reçoit le code ou la description que vous saisissez et le marché choisi, rien de plus. Aucun montant n’est envoyé : cette page affiche le taux publié par le tarif de ce pays, pas un coût à l’importation. Ne saisissez qu’un lien public ; Atlas peut ouvrir cette page. Votre feuille de travail enregistrée reste dans ce navigateur.',
        'ru': 'Для ставки {country} Atlas получает код или описание, которые вы ввели, и выбранный рынок, и ничего больше. Суммы не отправляются: эта страница показывает ставку, опубликованную тарифом этой страны, а не полную стоимость ввоза. Вводите только публичную ссылку; Atlas может открыть эту страницу. Сохранённый рабочий лист остаётся в этом браузере.',
        'hi': '{country} की दर के लिए Atlas को आप जो कोड या विवरण लिखते हैं और आपका चुना बाज़ार मिलता है, इसके अलावा कुछ नहीं। कोई राशि नहीं भेजी जाती: यह पृष्ठ उस देश के टैरिफ़ में छपी दर दिखाता है, आयात की कुल लागत नहीं। केवल सार्वजनिक लिंक डालें; Atlas उस पृष्ठ को खोल सकता है। आपकी सहेजी गई वर्कशीट इसी ब्राउज़र में रहती है।',
        'zh-hans': '查询 {country} 的税率时，Atlas 只会收到你输入的编码或描述以及你选择的市场，别的不会。不发送任何金额：本页显示该国税则公布的税率，不是到岸成本。请只输入公开链接；Atlas 可能会打开该页面。已保存的工作表留在本浏览器中。'},
    'privacy_local_note': {
        'en': 'In {country}, the rate is read from the published schedule inside your browser, and nothing you type is sent anywhere. A public link you enter may be fetched. Your saved worksheet stays in this browser.',
        'ar': 'بالنسبة لـ{country}، السعر بيتقرا من الجدول المنشور جوه المتصفح، ومش أي حاجة بتكتبها بتتبعت. اللينك العام اللي تكتبه ممكن يتفتح. ورقة العمل المحفوظة بتفضل في المتصفح ده.',
        'es': 'Para {country}, el tipo se lee del arancel publicado dentro de tu navegador y nada de lo que escribes se envía. Un enlace público que introduzcas puede abrirse. Tu hoja de trabajo guardada permanece en este navegador.',
        'de': 'Für {country} wird der Satz aus dem veröffentlichten Tarif in Ihrem Browser gelesen, und nichts, was Sie eingeben, wird gesendet. Ein eingegebener öffentlicher Link kann abgerufen werden. Ihre gespeicherte Arbeitsliste bleibt in diesem Browser.',
        'fr': 'Pour {country}, le taux est lu dans le tarif publié à l’intérieur de votre navigateur et rien de ce que vous saisissez n’est envoyé. Un lien public saisi peut être ouvert. Votre feuille de travail enregistrée reste dans ce navigateur.',
        'ru': 'Для {country} ставка читается из опубликованного тарифа прямо в браузере, и ничего из введённого не отправляется. Введённая публичная ссылка может быть открыта. Сохранённый рабочий лист остаётся в этом браузере.',
        'hi': '{country} के लिए दर आपके ब्राउज़र में ही प्रकाशित टैरिफ़ से पढ़ी जाती है और आप जो लिखते हैं वह कहीं नहीं भेजा जाता। आपका डाला सार्वजनिक लिंक खोला जा सकता है। आपकी सहेजी गई वर्कशीट इसी ब्राउज़र में रहती है।',
        'zh-hans': '查询 {country} 时，税率在你的浏览器内从已公布的税则中读取，你输入的内容不会发送到任何地方。你输入的公开链接可能会被打开。已保存的工作表留在本浏览器中。'},
}
for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _key, _texts in _PRIVACY_BY_MARKET.items():
        for _lang, _text in _texts.items():
            _p[_lang]['t'][_key] = _text
            I18N['customs'].setdefault(_lang, {})[_key] = _text

# A charge banded by engine capacity has no field on this page, so the sentence has to
# say where the fact goes: into the one box, in words. "This line needs a fact" is a
# dead end when there is nothing to fill, which is what QA hit on a car line.
# The one line that leads to the value fields, in the reader's own language. It sits where
# the money would be, and it is a button: one tap opens the block and focuses the invoice.
_VALUE_PROMPT = {
    'value_prompt': {
        'en': 'Enter an invoice value to see the charges',
        'ar': 'اكتب قيمة الفاتورة عشان تشوف الرسوم',
        'es': 'Introduce el valor de la factura para ver los derechos',
        'de': 'Rechnungswert eingeben, um die Abgaben zu sehen',
        'fr': 'Saisissez la valeur de la facture pour voir les droits',
        'ru': 'Укажите стоимость по счёту, чтобы увидеть сборы',
        'hi': 'शुल्क देखने के लिए चालान मूल्य भरें',
        'zh-hans': '填写发票金额即可查看税费'},
}
for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _key, _texts in _VALUE_PROMPT.items():
        for _lang, _text in _texts.items():
            _p[_lang]['t'][_key] = _text
            I18N['customs'].setdefault(_lang, {})[_key] = _text

# The worksheet's own sentence has to match the state it is printed in. With a value
# entered and the charges not worked out, "the charges and the total are worked out for
# Egypt" promises money that is not on the screen, so that state says what is true.
_SHEET_NOTE_VALUE = {
    'sheet_note_value': {
        'en': 'The customs value is entered. The charges and the total need this line priced again: press Read it again.',
        'ar': 'القيمة الجمركية اتكتبت. الرسوم والإجمالي محتاجين البند ده يتسعّر تاني: اضغط «اقراها» تاني.',
        'es': 'El valor en aduana ya está introducido. Los derechos y el total necesitan que esta línea se calcule otra vez: pulse Leer de nuevo.',
        'de': 'Der Zollwert ist eingegeben. Abgaben und Summe brauchen eine neue Berechnung dieser Position: erneut auf Lesen drücken.',
        'fr': 'La valeur en douane est saisie. Les droits et le total demandent un nouveau calcul de cette ligne : appuyez de nouveau sur Lire.',
        'ru': 'Таможенная стоимость введена. Пошлины и итог требуют пересчёта этой позиции: нажмите «Прочитать» ещё раз.',
        'hi': 'सीमा शुल्क मूल्य भर दिया गया है। शुल्क और कुल के लिए इस पंक्ति की दोबारा गणना चाहिए: फिर से पढ़ें दबाएँ।',
        'zh-hans': '完税价格已填写。税费和总额需要重新计算该税目：请再次点击读取。'},
}
# The worksheet note itself was only ever written in English and Arabic, so the six
# other pages printed an empty line where it belongs. The patch that made the note
# state-dependent also made the checker look for it, which is how this surfaced.
_SHEET_NOTE = {
    'sheet_note': {
        'en': 'Customs value only. The charges and the total are worked out for Egypt; other countries show published rates and no money.',
        'ar': 'القيمة الجمركية بس. الرسوم والإجمالي بيتحسبوا لمصر؛ باقي البلاد بتعرض الأسعار المنشورة من غير فلوس.',
        'es': 'Solo el valor en aduana. Los derechos y el total se calculan solo para Egipto; otros países muestran tipos publicados y ningún importe.',
        'de': 'Nur Zollwert. Abgaben und Summe werden nur für Ägypten berechnet; andere Länder zeigen veröffentlichte Sätze und kein Geld.',
        'fr': 'Valeur en douane uniquement. Les droits et le total ne sont calculés que pour l\u2019Égypte ; les autres pays affichent des taux publiés et aucun montant.',
        'ru': 'Только таможенная стоимость. Пошлины и итог рассчитываются только для Египта; другие страны показывают опубликованные ставки без сумм.',
        'hi': 'केवल सीमा शुल्क मूल्य। शुल्क और कुल केवल मिस्र के लिए निकाले जाते हैं; अन्य देश प्रकाशित दरें दिखाते हैं, कोई राशि नहीं।',
        'zh-hans': '仅完税价格。税费和总额只对埃及计算；其他国家只显示已公布税率，不显示金额。'},
}
for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _key, _texts in _SHEET_NOTE.items():
        for _lang, _text in _texts.items():
            _p[_lang]['t'][_key] = _text
            I18N['customs'].setdefault(_lang, {})[_key] = _text

for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _key, _texts in _SHEET_NOTE_VALUE.items():
        for _lang, _text in _texts.items():
            _p[_lang]['t'][_key] = _text
            I18N['customs'].setdefault(_lang, {})[_key] = _text

_CC_HOW_COPY = {
    'comp_needs_cc_how': {
        'en': 'Add the engine size to the box, for example 1600cc, and this charge can be worked out.',
        'ar': 'اكتب سعة الموتور في الخانة، مثال 1600cc، والحسبة دي تتحسب.',
        'es': 'Añade la cilindrada en la casilla, por ejemplo 1600cc, y este cargo se puede calcular.',
        'de': 'Schreiben Sie den Hubraum in das Feld, zum Beispiel 1600cc; dann lässt sich diese Abgabe berechnen.',
        'fr': 'Indiquez la cylindrée dans le champ, par exemple 1600cc, et cette charge peut être calculée.',
        'ru': 'Укажите объём двигателя в поле, например 1600cc, и этот сбор можно рассчитать.',
        'hi': 'बॉक्स में इंजन का आकार लिखें, जैसे 1600cc, फिर यह शुल्क निकाला जा सकता है।',
        'zh-hans': '在框内填写发动机排量，例如 1600cc，这项费用即可算出。'},
}
for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _key, _texts in _CC_HOW_COPY.items():
        for _lang, _text in _texts.items():
            _p[_lang]['t'][_key] = _text
            I18N['customs'].setdefault(_lang, {})[_key] = _text

_CANDIDATE_COPY = {
    'ask_you_typed': {
        'en': 'You typed: {words}', 'ar': 'إنت كتبت: {words}',
        'es': 'Has escrito: {words}', 'de': 'Sie haben eingegeben: {words}',
        'fr': 'Vous avez saisi : {words}', 'ru': 'Вы ввели: {words}',
        'hi': 'आपने लिखा: {words}', 'zh-hans': '你输入的是：{words}'},
}
for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _key, _texts in _CANDIDATE_COPY.items():
        for _lang, _text in _texts.items():
            _p[_lang]['t'][_key] = _text
            I18N['customs'].setdefault(_lang, {})[_key] = _text

_NOT_FOUND_COPY = {
    'not_found_market': {
        'en': 'No exact tariff line matches {code} in the loaded records for {country}. No rate was substituted.',
        'ar': 'مفيش بند جمركي مطابق تمامًا للكود {code} في البيانات المحمّلة لـ{country}. لم يتم استبداله بأي معدل رسوم.',
        'es': 'Ninguna partida arancelaria coincide exactamente con {code} en los registros cargados de {country}. No se sustituyó ningún tipo arancelario.',
        'de': 'In den geladenen Datensätzen für {country} stimmt keine Zolltarifposition genau mit {code} überein. Es wurde kein Zollsatz ersatzweise eingesetzt.',
        'fr': 'Aucune ligne tarifaire ne correspond exactement à {code} dans les données chargées pour {country}. Aucun taux de substitution n’a été utilisé.',
        'ru': 'В загруженных данных для {country} нет тарифной позиции, точно соответствующей коду {code}. Другая ставка не подставлялась.',
        'hi': '{country} के लोड किए गए रिकॉर्ड में {code} से ठीक मेल खाने वाली कोई टैरिफ़ पंक्ति नहीं है। इसके बदले कोई दर नहीं लगाई गई।',
        'zh-hans': '在已加载的 {country} 记录中，没有与 {code} 完全匹配的税则条目。未使用其他税率替代。'},
    'not_found_stem': {
        'en': '{country} does not print the code {code}. Its schedule prints these under {stem}:',
        'ar': '{country} مش بتطبع الكود {code}. الجدول بتاعها بيطبع دول تحت {stem}:',
        'es': '{country} no publica el código {code}. Su arancel publica estos bajo {stem}:',
        'de': '{country} führt den Code {code} nicht. Ihr Tarif führt unter {stem}:',
        'fr': '{country} ne publie pas le code {code}. Son tarif publie ceci sous {stem} :',
        'ru': '{country} не публикует код {code}. В её тарифе под {stem} напечатано:',
        'hi': '{country} में कोड {code} नहीं छपा है। उसका टैरिफ़ {stem} के नीचे ये छापता है:',
        'zh-hans': '{country} 的税则未印出编码 {code}，其税则在 {stem} 下印出这些：'},
}
for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _key, _texts in _NOT_FOUND_COPY.items():
        for _lang, _text in _texts.items():
            _p[_lang]['t'][_key] = _text
            I18N['customs'].setdefault(_lang, {})[_key] = _text

_PREF_COPY = {
    'pref_show': {
        'en': 'Rates by origin', 'ar': 'الأسعار حسب المنشأ',
        'es': 'Tipos por origen', 'de': 'Sätze nach Ursprung',
        'fr': 'Taux par origine', 'ru': 'Ставки по происхождению',
        'hi': 'मूल के अनुसार दरें', 'zh-hans': '按原产地查看税率'},
    'pref_loading': {
        'en': 'Reading the rates by origin…', 'ar': 'بقرا الأسعار حسب المنشأ…',
        'es': 'Leyendo los tipos por origen…', 'de': 'Sätze nach Ursprung werden gelesen…',
        'fr': 'Lecture des taux par origine…', 'ru': 'Читаю ставки по происхождению…',
        'hi': 'मूल के अनुसार दरें पढ़ी जा रही हैं…', 'zh-hans': '正在读取按原产地的税率…'},
    'pref_count': {
        # {n} is counted() output ("1 published rate", "2 published rates"), so the
        # template must not carry its own noun or the sentence reads "1 published rate rates".
        'en': '{n} under an agreement for this line. A preferential rate applies only with evidence of origin; until then the ordinary rate is the one shown.',
        'ar': '{n} باتفاقية على البند ده. السعر التفضيلي ما ينفعش غير بإثبات المنشأ، وإلى أن يثبت السعر العادي هو المعمول به.',
        'es': '{n} bajo un acuerdo para esta línea. El tipo preferencial solo se aplica con prueba de origen; hasta entonces rige el tipo ordinario.',
        'de': '{n} unter einem Abkommen für diese Tariflinie. Ein Vorzugssatz gilt nur mit Ursprungsnachweis; bis dahin gilt der ordentliche Satz.',
        'fr': '{n} au titre d’un accord pour cette ligne. Le taux préférentiel ne s’applique qu’avec la preuve de l’origine ; jusque-là, c’est le taux ordinaire qui s’applique.',
        'ru': '{n} по соглашению для этой линии. Преференциальная ставка применяется только при подтверждении происхождения; до этого действует обычная ставка.',
        'hi': 'इस पंक्ति के लिए किसी समझौते के तहत {n}। तरजीही दर केवल मूल के प्रमाण के साथ लागू होती है; तब तक सामान्य दर ही मान्य है।',
        'zh-hans': '该税目在协定下有 {n}。优惠税率须有原产地证明才适用；在此之前以普通税率为准。'},
    'add_after_reprice': {
        'en': 'Pricing this line with the new amounts, then adding it to the worksheet.',
        'ar': 'بنسعّر البند بالقيم الجديدة، وبعدين نضيفه للورقة.',
        'es': 'Calculando esta línea con los nuevos importes y luego añadiéndola a la hoja.',
        'de': 'Diese Tariflinie wird mit den neuen Beträgen berechnet und dann dem Arbeitsblatt hinzugefügt.',
        'fr': 'Calcul de cette ligne avec les nouveaux montants, puis ajout à la feuille.',
        'ru': 'Строка пересчитывается с новыми суммами, затем добавляется в лист.',
        'hi': 'नई रकम के साथ इस पंक्ति की गणना कर के इसे वर्कशीट में जोड़ा जाएगा।',
        'zh-hans': '正在按新的金额计算该税目，随后加入工作表。'},
    'pref_ordinary': {
        'en': 'No agreement (ordinary rate)', 'ar': 'من غير اتفاقية (السعر العادي)',
        'es': 'Sin acuerdo (tipo ordinario)', 'de': 'Kein Abkommen (ordentlicher Satz)',
        'fr': 'Aucun accord (taux ordinaire)', 'ru': 'Без соглашения (обычная ставка)',
        'hi': 'कोई समझौता नहीं (सामान्य दर)', 'zh-hans': '无协定（普通税率）'},
    'pref_ordinary_kept': {
        'en': 'No agreement named: the ordinary rate is the one priced.',
        'ar': 'مفيش اتفاقية محددة: السعر العادي هو اللي متسعّر.',
        'es': 'No se indicó ningún acuerdo: se aplica el tipo ordinario.',
        'de': 'Kein Abkommen genannt: es gilt der ordentliche Satz.',
        'fr': 'Aucun accord indiqué : c’est le taux ordinaire qui s’applique.',
        'ru': 'Соглашение не указано: применяется обычная ставка.',
        'hi': 'कोई समझौता नहीं चुना गया: सामान्य दर ही लागू है।',
        'zh-hans': '未指定协定：采用普通税率。'},
    'pref_applied': {
        # {n} is counted() output ("1 published rate", "2 published rates"), so the
        # template must not carry its own noun. {name} is the agreement the reader named.
        'en': '{n} under an agreement for this line. The {name} rate is applied to the quote below; it still needs evidence of origin at the border.',
        'ar': '{n} باتفاقية على البند ده. سعر {name} هو اللي مطبَّق على التسعير اللي تحت، ولسه محتاج إثبات المنشأ عند الجمرك.',
        'es': '{n} bajo un acuerdo para esta línea. Se aplica el tipo {name} al cálculo de abajo; sigue exigiendo prueba de origen en la aduana.',
        'de': '{n} unter einem Abkommen für diese Tariflinie. Der Satz {name} wird auf die Berechnung unten angewendet; er verlangt weiterhin einen Ursprungsnachweis an der Grenze.',
        'fr': '{n} au titre d’un accord pour cette ligne. Le taux {name} est appliqué au calcul ci-dessous ; il exige toujours la preuve de l’origine à la frontière.',
        'ru': '{n} по соглашению для этой линии. Ставка {name} применена к расчёту ниже; для неё по-прежнему нужно подтверждение происхождения на границе.',
        'hi': 'इस पंक्ति के लिए किसी समझौते के तहत {n}। नीचे दिए हिसाब पर {name} दर लागू की गई है; सीमा पर मूल का प्रमाण अब भी चाहिए।',
        'zh-hans': '该税目在协定下有 {n}。下方估算已采用 {name} 税率；在边境仍需原产地证明。'},
    'pref_none': {
        'en': 'This line prints no rate under an agreement.', 'ar': 'البند ده ما عليهوش سعر باتفاقية.',
        'es': 'Esta línea no publica ningún tipo bajo acuerdo.', 'de': 'Diese Tariflinie nennt keinen Satz unter einem Abkommen.',
        'fr': 'Cette ligne ne prévoit aucun taux au titre d’un accord.', 'ru': 'Для этой линии ставок по соглашению не опубликовано.',
        'hi': 'इस पंक्ति पर किसी समझौते के तहत कोई दर नहीं छपी है।', 'zh-hans': '该税目未印出任何协定税率。'},
    'pref_failed': {
        'en': 'The rates by origin could not be read. The ordinary rate above stands.',
        'ar': 'الأسعار حسب المنشأ ما اتقرتش. السعر العادي اللي فوق هو المعمول به.',
        'es': 'No se pudieron leer los tipos por origen. Sigue vigente el tipo ordinario de arriba.',
        'de': 'Die Sätze nach Ursprung konnten nicht gelesen werden. Es gilt der ordentliche Satz oben.',
        'fr': 'Les taux par origine n’ont pas pu être lus. Le taux ordinaire ci-dessus reste applicable.',
        'ru': 'Не удалось прочитать ставки по происхождению. Выше действует обычная ставка.',
        'hi': 'मूल के अनुसार दरें नहीं पढ़ी जा सकीं। ऊपर दी सामान्य दर ही मान्य है।',
        'zh-hans': '无法读取按原产地的税率。以上普通税率仍然适用。'},
}
for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _key, _texts in _PREF_COPY.items():
        for _lang, _text in _texts.items():
            _p[_lang]['t'][_key] = _text
            I18N['customs'].setdefault(_lang, {})[_key] = _text

for _p in PROJECTS:
    if _p['key'] != 'customs':
        continue
    for _lang, _text in _MARKET_SEARCH_NOTE.items():
        _p[_lang]['t']['market_search_note'] = _text
        # The note is read at run time, so it also has to reach the page's own
        # string table; the template's copy only fills the HTML.
        I18N['customs'].setdefault(_lang, {})['market_search_note'] = _text


I18N['innovator']['en'].update(dict(
    iv_future_few='{n} records were left out because the registry gives them a publication date in the future.',
    iv_future_many='{n} records were left out because the registry gives them a publication date in the future.',
    iv_future_one='1 record was left out because the registry gives it a publication date in the future.',
    iv_future_other='{n} records were left out because the registry gives them a publication date in the future.',
    iv_future_two='{n} records were left out because the registry gives them a publication date in the future.',
    iv_future_zero='{n} records were left out because the registry gives them a publication date in the future.',
    iv_no_abstract='Without an abstract: {n} of {m} on this page.',
    iv_no_venue='Without a journal or venue: {n} of {m} on this page.',
    iv_nodate_few='{n} records had no date and could not be placed.',
    iv_nodate_many='{n} records had no date and could not be placed.',
    iv_nodate_one='1 record had no date and could not be placed.',
    iv_nodate_other='{n} records had no date and could not be placed.',
    iv_nodate_two='{n} records had no date and could not be placed.',
    iv_nodate_zero='{n} records had no date and could not be placed.',
    iv_relevance_few='{n} records were left out because they carried too few of your words, so what is shown answers the question you asked.',
    iv_relevance_many='{n} records were left out because they carried too few of your words, so what is shown answers the question you asked.',
    iv_relevance_one='1 record was left out because it carried too few of your words, so what is shown answers the question you asked.',
    iv_relevance_other='{n} records were left out because they carried too few of your words, so what is shown answers the question you asked.',
    iv_relevance_two='{n} records were left out because they carried too few of your words, so what is shown answers the question you asked.',
    iv_relevance_zero='{n} records were left out because they carried too few of your words, so what is shown answers the question you asked.',
    iv_window_few='{n} records were left out because their date is outside the dates you chose.',
    iv_window_many='{n} records were left out because their date is outside the dates you chose.',
    iv_window_one='1 record was left out because its date is outside the dates you chose.',
    iv_window_other='{n} records were left out because their date is outside the dates you chose.',
    iv_window_two='{n} records were left out because their date is outside the dates you chose.',
    iv_window_zero='{n} records were left out because their date is outside the dates you chose.',
    none_but_failed='No records came back, and these sources did not answer: {list}. This is not a statement that nothing exists.'))

I18N['innovator']['ar'].update(dict(
    iv_future_few='{n} سجلات اتشالوا لأن السجل بيديهم تاريخ نشر في المستقبل.',
    iv_future_many='{n} سجل اتشالوا لأن السجل بيديهم تاريخ نشر في المستقبل.',
    iv_future_one='سجل واحد اتشال لأن السجل بيديه تاريخ نشر في المستقبل.',
    iv_future_other='{n} سجل اتشالوا لأن السجل بيديهم تاريخ نشر في المستقبل.',
    iv_future_two='سجلين اتشالوا لأن السجل بيديهم تاريخ نشر في المستقبل.',
    iv_future_zero='{n} سجل اتشالوا لأن السجل بيديهم تاريخ نشر في المستقبل.',
    iv_no_abstract='من غير ملخص: {n} من {m} في الصفحة دي.',
    iv_no_venue='من غير دورية أو مكان نشر: {n} من {m} في الصفحة دي.',
    iv_nodate_few='{n} سجلات مالهمش تاريخ ومقدرناش نحطهم.',
    iv_nodate_many='{n} سجل مالهمش تاريخ ومقدرناش نحطهم.',
    iv_nodate_one='سجل واحد مالوش تاريخ ومقدرناش نحطه.',
    iv_nodate_other='{n} سجل مالهمش تاريخ ومقدرناش نحطهم.',
    iv_nodate_two='سجلين مالهمش تاريخ ومقدرناش نحطهم.',
    iv_nodate_zero='{n} سجل مالهمش تاريخ ومقدرناش نحطهم.',
    iv_relevance_few='{n} سجلات اتشالوا لأن كلماتهم من كلماتك كانت قليلة، فاللي معروض بيجاوب على السؤال اللي سألته.',
    iv_relevance_many='{n} سجل اتشالوا لأن كلماتهم من كلماتك كانت قليلة، فاللي معروض بيجاوب على السؤال اللي سألته.',
    iv_relevance_one='سجل واحد اتشال لأن كلماته من كلماتك كانت قليلة، فاللي معروض بيجاوب على السؤال اللي سألته.',
    iv_relevance_other='{n} سجل اتشالوا لأن كلماتهم من كلماتك كانت قليلة، فاللي معروض بيجاوب على السؤال اللي سألته.',
    iv_relevance_two='سجلين اتشالوا لأن كلماتهم من كلماتك كانت قليلة، فاللي معروض بيجاوب على السؤال اللي سألته.',
    iv_relevance_zero='{n} سجل اتشالوا لأن كلماتهم من كلماتك كانت قليلة، فاللي معروض بيجاوب على السؤال اللي سألته.',
    iv_window_few='{n} سجلات اتشالوا لأن تاريخهم برة التواريخ اللي اخترتها.',
    iv_window_many='{n} سجل اتشالوا لأن تاريخهم برة التواريخ اللي اخترتها.',
    iv_window_one='سجل واحد اتشال لأن تاريخه برة التواريخ اللي اخترتها.',
    iv_window_other='{n} سجل اتشالوا لأن تاريخهم برة التواريخ اللي اخترتها.',
    iv_window_two='سجلين اتشالوا لأن تاريخهم برة التواريخ اللي اخترتها.',
    iv_window_zero='{n} سجل اتشالوا لأن تاريخهم برة التواريخ اللي اخترتها.',
    none_but_failed='مفيش سجلات رجعت، والمصادر دي مجاوبتش: {list}. ده مش معناه إن مفيش حاجة موجودة.'))


I18N['innovator']['en'].update(dict(
    reason_rate_limited='rate-limited on the shared keyless pool; it returns when it can',
    iv_pool_note='{name} is rate-limited on the shared keyless pool, so its results are missing right now. What this page shows comes from the sources that answered, and {name} returns when it can.'))

I18N['innovator']['ar'].update(dict(
    reason_rate_limited='محدود بالحصة المشتركة من غير مفتاح؛ بيرجع لما يقدر',
    iv_pool_note='{name} محدود بالحصة المشتركة من غير مفتاح، فنتايجه ناقصة دلوقتي. اللي الصفحة دي بتعرضه جاي من المصادر اللي ردّت، و{name} بيرجع لما يقدر.'))


I18N['innovator']['en'].update(dict(
    only_readable='Only records Studio can use',
    iv_read_yes='text this page can read',
    iv_read_no='metadata only, no text to read'))

I18N['innovator']['ar'].update(dict(
    only_readable='بس السجلات اللي الاستوديو يقدر يستخدمها',
    iv_read_yes='نص الصفحة دي تقدر تقراه',
    iv_read_no='بيانات بس، مفيش نص يتقرا'))


I18N['innovator']['en'].update(dict(
    cc_no_text_named='None of the records you ticked has text this page can read, so no concept was written. These are metadata only: {list}. Use “{only}” to see the records that will work.',
    cc_filter_on='The list now shows only records this page can read. Tick three and run it again.'))

I18N['innovator']['ar'].update(dict(
    cc_no_text_named='مفيش ولا سجل من اللي علّمت عليهم عنده نص الصفحة دي تقدر تقراه، فمفيش فكرة اتكتبت. دول بيانات بس: {list}. استخدم «{only}» تشوف السجلات اللي هتشتغل.',
    cc_filter_on='القايمة دلوقتي بتعرض بس السجلات اللي الاستوديو يقدر يستخدمها. علّم على تلاتة وجرّب تاني.'))


_INN['en']['t']['only_readable']='Only records Studio can use'
_INN['ar']['t']['only_readable']='بس السجلات اللي الاستوديو يقدر يستخدمها'

I18N['innovator']['en'].update(dict(iv_read_nocite='text this page can read, no DOI to cite'))

I18N['innovator']['ar'].update(dict(iv_read_nocite='نص الصفحة دي تقدر تقراه، ومفيش DOI يتذكر'))


I18N['innovator']['en'].update(dict(iv_read_unknown='no text on this card; the open copy may have it, unknown until sent', cc_no_usable='Nothing was sent: none of the records you ticked can be used, and each one says why: {list}. Use “{only}” to see the records that can.'))

I18N['innovator']['ar'].update(dict(iv_read_unknown='مفيش نص على الكارت؛ ممكن النسخة المفتوحة فيها نص، مش معروف لحد ما تتبعت', cc_no_usable='مفيش حاجة اتبعتت: ولا سجل من اللي علّمت عليه ينفع، وكل واحد بيقول ليه: {list}. استخدم «{only}» تشوف السجلات اللي تنفع.'))

# The count of records that can actually be used, said once in the status line
# next to the total, and what it means said with it so it does not read as a
# quality score. A search where nothing can be used says so where the person is
# looking, not three ticks later at the combine.
I18N['innovator']['en'].update(dict(
    iv_usable='{n} can be used (text we can read)',
    iv_none_usable_one='The one record that came back cannot be used: it has no text this page can read. Try a broader topic.',
    iv_none_usable_other='{n} records came back and none of them can be used: none has text this page can read. Try a broader topic or a different set of sources.',
    iv_order_note='Records this page can read come first; the rest follow below in the same order.'))

I18N['innovator']['ar'].update(dict(
    iv_usable='{n} قابل للاستخدام (نص الصفحة دي تقدر تقراه)',
    iv_none_usable_one='السجل الوحيد اللي رجع مش قابل للاستخدام: مفيش نص الصفحة دي تقدر تقراه. جرّب موضوع أوسع.',
    iv_none_usable_other='من {n} سجل رجعوا، ولا واحد قابل للاستخدام: مفيش نص الصفحة دي تقدر تقراه. جرّب موضوع أوسع أو مصادر تانية.',
    iv_order_note='السجلات اللي الصفحة دي تقدر تقراه بتيجي الأول، والباقي بعدها بنفس الترتيب.'))


I18N['innovator']['en'].update(dict(cc_not_sent='{n} of the ticked records were not sent: {list}. Each one lacks a DOI or arXiv number, or the text this page can read.'))

I18N['innovator']['ar'].update(dict(cc_not_sent='{n} من السجلات اللي علّمت عليها ماتبعتتش: {list}. كل واحد فيهم ناقصه رقم DOI أو arXiv، أو النص اللي الصفحة دي تقدر تقراه.'))


I18N['innovator']['en'].update(dict(cc_not_sent_one='One of the ticked records was not sent: {list}. It lacks a DOI or arXiv number, or the text this page can read.', cc_not_sent_other='{n} of the ticked records were not sent: {list}. Each one lacks a DOI or arXiv number, or the text this page can read.'))

I18N['innovator']['ar'].update(dict(cc_not_sent_one='سجل واحد من اللي علّمت عليه ماتبعتش: {list}. ناقصه رقم DOI أو arXiv، أو النص اللي الصفحة دي تقدر تقراه.', cc_not_sent_other='{n} من السجلات اللي علّمت عليها ماتبعتتش: {list}. كل واحد فيهم ناقصه رقم DOI أو arXiv، أو النص اللي الصفحة دي تقدر تقراه.'))


I18N['innovator']['en'].update(dict(cc_ready_read='{n} concepts, built from the records that were read.'))

I18N['innovator']['ar'].update(dict(cc_ready_read='{n} أفكار، مبنية على السجلات اللي اتقرت فعلاً.'))
I18N['innovator']['en'].update(dict(cc_capacity_out='The compose step is out of free capacity. It is back after {at}. The records you ticked are still here.', cc_model_busy_quota_at='The model was busy for the moment and today\'s free allowance is used up, so nothing was written. Run it again in a minute, or after {at} (Cairo time).', cc_model_quota_at='The free model allowance for today is used up, so nothing was written. It is back at {at} (Cairo time).'))
I18N['innovator']['ar'].update(dict(cc_capacity_out='خطوة التجميع خلصت سعتها المجانية. بترجع بعد {at}. السجلات اللي أشرت عليها لسه موجودة.', cc_model_busy_quota_at='الموديل كان مشغول لحظة والحد المجاني بتاع النهاردة خلص، فمفيش حاجة اتكتبت. جرّب تاني بعد دقيقة، أو بعد {at} بتوقيت القاهرة.', cc_model_quota_at='الحد المجاني بتاع النهاردة خلص، فمفيش حاجة اتكتبت. بيرجع الساعة {at} بتوقيت القاهرة.'))
I18N['innovator']['en'].update(dict(cc_img_capacity_out='The free image allowance for today is used up. It is back at {at} (Cairo time). The labelled schematics are still on the page.'))
I18N['innovator']['ar'].update(dict(cc_img_capacity_out='الحد المجاني للصور النهاردة خلص. بيرجع الساعة {at} بتوقيت القاهرة. الرسومات المعلّمة لسه على الصفحة.'))

# A link in the search box is a page, not a query. These two lines are the only
# words the page needs for reading one: the identifier it finds is shown by the
# search line the page already has.
_LINK_COPY = {
    'en': ('Reading the link…', 'That link could not be read, so the words in it were searched instead.'),
    'ar': ('بنقرا اللينك…', 'اللينك ده ما اتقراش، فدوّرنا بالكلمات اللي فيه بدل كده.'),
    'de': ('Der Link wird gelesen…', 'Dieser Link konnte nicht gelesen werden, daher wurde mit den Wörtern darin gesucht.'),
    'es': ('Leyendo el enlace…', 'No se pudo leer ese enlace, así que se buscó con las palabras que contiene.'),
    'fr': ('Lecture du lien…', 'Ce lien n’a pas pu être lu ; la recherche a donc porté sur les mots qu’il contient.'),
    'ru': ('Читаем ссылку…', 'Ссылку не удалось прочитать, поэтому поиск шёл по словам из неё.'),
    'hi': ('लिंक पढ़ा जा रहा है…', 'वह लिंक नहीं पढ़ा जा सका, इसलिए उसमें मौजूद शब्दों से खोज की गई।'),
    'zh-hans': ('正在读取链接…', '无法读取该链接，因此改用其中的词进行搜索。'),
}
for _lang, (_reading, _unread) in _LINK_COPY.items():
    I18N['innovator'].setdefault(_lang, {}).update(dict(iv_link_reading=_reading, iv_link_unread=_unread))




# Every language must carry every key the English copy carries, or a page would
# ship with a blank label. This runs on every build, for every language.
# A paper someone already has, read from its own file. Seven short lines, because
# this is a second way in, not a second page: choose the file, read it, or hear
# exactly why it could not be read.
_FILE_COPY = {
    'en': ('Add a paper (PDF with selectable text)',
           'The PDF goes to Atlas for text extraction. If you select its record for generation, extracted text excerpts may go to the named model providers after consent. Use only material you have permission to share.',
           'Reading the paper…',
           'That file could not be read as a PDF with text in it.',
           'That PDF is a scan: its pages are pictures, so there is no text to read.',
           'That PDF is larger than 20 MB.',
           'Added {title} — {n} characters of text.'),
    'ar': ('ضيف ورقة (PDF فيه نص قابل للتحديد)',
           'ملف PDF بيتبعت لأطلس لاستخراج النص. لو اخترت السجل للتوليد، ممكن مقتطفات النص المستخرج تتبعت لمزودي النماذج المذكورين بعد موافقتك. استخدم بس مواد عندك إذن بمشاركتها.',
           'بنقرا الورقة…',
           'الملف ده ما اتقراش كـ PDF فيه نص.',
           'الـ PDF ده سكان: صفحاته صور، فمفيش نص يتقرا.',
           'الـ PDF ده أكبر من ٢٠ ميجا.',
           'اتضافت {title} — {n} حرف نص.'),
    'de': ('Paper hinzufügen (PDF mit auswählbarem Text)',
           'Das PDF wird zur Textextraktion an Atlas gesendet. Bei Auswahl des Datensatzes zur Generierung können Textauszüge nach Ihrer Zustimmung an die genannten Modellanbieter gehen. Nur Inhalte verwenden, die Sie teilen dürfen.',
           'Das Paper wird gelesen…',
           'Diese Datei konnte nicht als PDF mit Text gelesen werden.',
           'Dieses PDF ist ein Scan: die Seiten sind Bilder, es gibt keinen Text zu lesen.',
           'Dieses PDF ist größer als 20 MB.',
           'Hinzugefügt: {title} — {n} Zeichen Text.'),
    'es': ('Añadir un artículo (PDF con texto seleccionable)',
           'El PDF se envía a Atlas para extraer texto. Si seleccionas el registro para generar, los extractos pueden enviarse a los proveedores indicados tras tu consentimiento. Usa solo material que tengas permiso para compartir.',
           'Leyendo el artículo…',
           'Ese archivo no se pudo leer como un PDF con texto.',
           'Ese PDF es un escaneo: sus páginas son imágenes, así que no hay texto que leer.',
           'Ese PDF supera los 20 MB.',
           'Añadido: {title} — {n} caracteres de texto.'),
    'fr': ('Ajouter un article (PDF avec texte sélectionnable)',
           'Le PDF est envoyé à Atlas pour en extraire le texte. Si vous sélectionnez la notice pour la génération, des extraits peuvent être transmis aux fournisseurs indiqués après votre consentement. Utilisez uniquement des documents que vous pouvez partager.',
           'Lecture de l’article…',
           'Ce fichier n’a pas pu être lu comme un PDF contenant du texte.',
           'Ce PDF est un scan : ses pages sont des images, il n’y a donc pas de texte à lire.',
           'Ce PDF dépasse 20 Mo.',
           'Ajouté : {title} — {n} caractères de texte.'),
    'ru': ('Добавить статью (PDF с выделяемым текстом)',
           'PDF отправляется в Atlas для извлечения текста. Если вы выберете запись для генерации, после вашего согласия извлечённые отрывки могут быть переданы указанным поставщикам моделей. Используйте только материалы, которыми вправе делиться.',
           'Читаем статью…',
           'Этот файл не удалось прочитать как PDF с текстом.',
           'Этот PDF — скан: его страницы это изображения, читать нечего.',
           'Этот PDF больше 20 МБ.',
           'Добавлено: {title} — {n} символов текста.'),
    'hi': ('पेपर जोड़ें (चयन योग्य टेक्स्ट वाला PDF)',
           'टेक्स्ट निकालने के लिए PDF Atlas को भेजा जाता है। जनरेशन के लिए रिकॉर्ड चुनने पर आपकी सहमति के बाद निकाले गए अंश बताए गए मॉडल प्रदाताओं को भेजे जा सकते हैं। केवल वह सामग्री भेजें जिसे साझा करने की अनुमति हो।',
           'पेपर पढ़ा जा रहा है…',
           'वह फ़ाइल टेक्स्ट वाले PDF के रूप में नहीं पढ़ी जा सकी।',
           'यह PDF एक स्कैन है: इसके पन्ने तस्वीरें हैं, इसलिए पढ़ने के लिए टेक्स्ट नहीं है।',
           'यह PDF 20 MB से बड़ा है।',
           '{title} जोड़ा गया — {n} अक्षर टेक्स्ट।'),
    'zh-hans': ('添加论文（含可选择文本的 PDF）',
                'PDF 会发送给 Atlas 以提取文字。如果选择此记录进行生成，在您同意后，提取的文字摘录可能发送给上述模型提供方。请只使用您有权分享的资料。',
                '正在读取论文…',
                '该文件无法作为含文字的 PDF 读取。',
                '该 PDF 是扫描件：页面是图片，没有可读的文字。',
                '该 PDF 超过 20 MB。',
                '已添加 {title} — {n} 个字符的文字。'),
}
for _lang, _c in _FILE_COPY.items():
    I18N['innovator'].setdefault(_lang, {}).update(dict(
        file_label=_c[0], file_note=_c[1], iv_file_reading=_c[2], iv_file_bad=_c[3],
        iv_file_scan=_c[4], iv_file_large=_c[5], iv_file_ok=_c[6]))

# The export leaves as a file, so the sentences that used to sit inside it are
# rows in that file. Four short lines, in every language the page is served in.
_EXPORT_COPY = {
    'en': ('unit not stated: the file carries no units',
           'The measurements could not be written to a file in this browser.',
           'Units: millimetres assumed. An STL carries no units, so a mesh modelled in another unit gives wrong areas and volumes.',
           'Arithmetic benchmark: checked separately on a 20 mm cube and a 10 mm sphere, where the answer is exact. That checks the page, not this file.'),
    'ar': ('الوحدة مش مذكورة: الملف مش بيقول وحدات',
           'القياسات ما اتعرفتش تتكتب في ملف في المتصفح ده.',
           'الوحدات: مفترض مليمتر. ملف STL مش بيقول وحدات، فمجسم متعمل بوحدة تانية هيدّي مساحات وأحجام غلط.',
           'اختبار الحساب: اتأكدنا منه لوحده على مكعب ٢٠ مم وكرة نصف قطرها ١٠ مم، حيث الإجابة مضبوطة. ده بيختبر الصفحة، مش الملف ده.'),
    'de': ('Einheit nicht angegeben: die Datei enthält keine Einheiten',
           'Die Messwerte konnten in diesem Browser nicht in eine Datei geschrieben werden.',
           'Einheiten: Millimeter angenommen. Eine STL-Datei enthält keine Einheiten, ein in anderer Einheit modelliertes Mesh ergibt also falsche Flächen und Volumina.',
           'Rechenprobe: getrennt an einem Würfel mit 20 mm Kante und einer Kugel mit 10 mm Radius geprüft, wo das Ergebnis exakt ist. Das prüft die Seite, nicht diese Datei.'),
    'es': ('unidad no indicada: el archivo no trae unidades',
           'Las medidas no se pudieron escribir en un archivo en este navegador.',
           'Unidades: se supone milímetros. Un STL no trae unidades, así que una malla modelada en otra unidad da áreas y volúmenes incorrectos.',
           'Prueba aritmética: comprobada aparte con un cubo de 20 mm de lado y una esfera de 10 mm de radio, donde el resultado es exacto. Eso comprueba la página, no este archivo.'),
    'fr': ('unité non indiquée : le fichier ne porte pas d’unités',
           'Les mesures n’ont pas pu être écrites dans un fichier dans ce navigateur.',
           'Unités : millimètres supposés. Un STL ne porte pas d’unités, donc un maillage modélisé dans une autre unité donne des surfaces et des volumes faux.',
           'Contrôle arithmétique : vérifié séparément sur un cube de 20 mm de côté et une sphère de 10 mm de rayon, où le résultat est exact. Cela vérifie la page, pas ce fichier.'),
    'ru': ('единица не указана: в файле нет единиц',
           'Не удалось записать измерения в файл в этом браузере.',
           'Единицы: предполагаются миллиметры. В STL нет единиц, поэтому сетка, смоделированная в других единицах, даст неверные площади и объёмы.',
           'Арифметическая проверка: отдельно проверено на кубе с ребром 20 мм и сфере радиусом 10 мм, где ответ точный. Это проверяет страницу, а не этот файл.'),
    'hi': ('इकाई नहीं बताई गई: फ़ाइल में इकाइयाँ नहीं हैं',
           'इस ब्राउज़र में माप को फ़ाइल में नहीं लिखा जा सका।',
           'इकाइयाँ: मिलीमीटर मानी गई हैं। STL में इकाइयाँ नहीं होतीं, इसलिए किसी और इकाई में बना मेश ग़लत क्षेत्रफल और आयतन देगा।',
           'अंकगणितीय जाँच: 20 मिमी भुजा वाले घन और 10 मिमी त्रिज्या वाले गोले पर अलग से जाँचा गया, जहाँ उत्तर सटीक है। वह पेज की जाँच है, इस फ़ाइल की नहीं।'),
    'zh-hans': ('未标注单位：文件中没有单位',
           '在此浏览器中无法把测量写入文件。',
           '单位：假定为毫米。STL 不含单位，因此以其他单位建模的网格会给出错误的面积和体积。',
           '算术校验：另在边长 20 mm 的立方体和半径 10 mm 的球体上核对，那里的答案是精确的。那校验的是页面，不是这个文件。'),
}
for _lang, _c in _EXPORT_COPY.items():
    I18N['procad'].setdefault(_lang, {}).update(dict(
        export_unit_note=_c[0], export_failed=_c[1], export_units=_c[2], export_bench=_c[3]))

for _code in LANGS:
    if _code in ('en', 'ar'):
        continue
    _same_keys(_code + ' HOME', HOME['en'], HOME[_code])
    _same_keys(_code + ' NAV', NAV['en'], NAV[_code])
    for _p in PROJECTS:
        _same_keys(_code + ' ' + _p['key'], _p['en'], _p[_code])
        _same_keys(_code + ' ' + _p['key'] + ' demo labels', _p['en']['t'], _p[_code]['t'])
        assert len(_p['en']['notes']) == len(_p[_code]['notes']), 'atlas_%s: notes differ on %s' % (_code, _p['key'])
        for (_h_en, _i_en), (_h_x, _i_x) in zip(_p['en']['notes'], _p[_code]['notes']):
            assert len(_i_en) == len(_i_x), 'atlas_%s: note items differ on %s' % (_code, _p['key'])
        _same_keys(_code + ' ' + _p['key'] + ' demo strings', I18N[_p['key']]['en'], I18N[_p['key']][_code])
    _same_keys(_code + ' SOURCES', SOURCES['en'], SOURCES[_code])
    _same_keys(_code + ' BRIEF', BRIEF['en'], BRIEF[_code])
    _same_keys(_code + ' BRIEF closing', BRIEF['closing_en'], BRIEF['closing_' + _code])
    for _l in LANGS:
        assert _l in LANG_NAMES[_code], 'atlas_%s: LANG_NAMES misses %s' % (_code, _l)
assert set(LOCALE_MODULES) == set(LANGS) - {'en', 'ar'}, 'LOCALE_MODULES and LANGS disagree'


def page_path(lang, route):
    """Archive path for a route, in the tree of one language."""
    inner = (pref(lang) + route).strip('/')
    return inner + '/index.html' if inner else 'index.html'


# ---------------------------------------------------------------- the inspector's check
# The importer's page prices a shipment. This one takes a declaration that already exists - the
# line, the value and the duty that was charged - and asks whether the published schedule gives
# that number. It is the inspector's job, and it is a different page rather than a different
# sentence on the importer's, because what differs is the question and the output.
#
# Three things a verdict needs, and all three are on the page: the declaration in the reader's
# own language, the comparison the verdict rests on, and the date the rate was read. A customs
# verdict without the date of its rate is a number from nowhere.
CHECK_COPY = {
  'en': dict(
    eyebrow='Customs Compass',
    h1='Check a declaration',
    lede='Give the line, the value and the duty that was declared. This page reads the published rate for that line and says whether the duty matches it.',
    not_a='It is a check of the published rate against a declared amount. It is not an assessment, and it does not decide a declaration.',
    line='Declared line or the goods as declared',
    line_ph='8504.40.90, or the goods in words',
    market='Market',
    value='Declared customs value',
    invoice='Invoice', freight='Freight', insurance='Insurance', currency='Currency',
    duty='Duty that was declared',
    go='Check it',
    working='Reading the published line…',
    expected='The published rate gives',
    declared='The declared duty',
    difference='Difference',
    tolerance='Tolerance used',
    line_read='The published line this was checked against',
    read_on='Rate read on',
    parts='What the published duty is made of',
    customs_value='Customs value used',
    verdict_match='Matches the published rate',
    verdict_differs='Differs from the published rate',
    verdict_cannot='Could not be checked',
    err='The check could not be made. Nothing was compared.',
    say_match='The declared duty is within {tol} of what the published line gives.',
    say_over='The declared duty is {diff} above what the published line gives, which is outside {tol}.',
    say_under='The declared duty is {diff} below what the published line gives, which is outside {tol}.',
  ),
  'ar': dict(
    eyebrow='بوصلة الجمارك',
    h1='تحقق من إقرار',
    lede='أعطِ البند والقيمة والرسم الذي تم التصريح به. الصفحة تقرأ التعريفة المنشورة لهذا البند وتقول هل الرسم يطابقها.',
    not_a='هذا تحقق من التعريفة المنشورة مقابل مبلغ مصرّح به. ليس تقييمًا جمركيًا، ولا يقرر الإقرار.',
    line='البند المصرّح به أو البضاعة كما وردت في الإقرار',
    line_ph='8504.40.90، أو البضاعة بالكلمات',
    market='السوق',
    value='القيمة الجمركية المصرّح بها',
    invoice='الفاتورة', freight='الشحن', insurance='التأمين', currency='العملة',
    duty='الرسم الذي تم التصريح به',
    go='تحقق',
    working='تقرأ البند المنشور…',
    expected='التعريفة المنشورة تعطي',
    declared='الرسم المصرّح به',
    difference='الفرق',
    tolerance='السماحية المستخدمة',
    line_read='البند المنشور الذي تم التحقق مقابله',
    read_on='قُرئت التعريفة في',
    parts='مما يتكون الرسم المنشور',
    customs_value='القيمة الجمركية المستخدمة',
    verdict_match='يطابق التعريفة المنشورة',
    verdict_differs='يختلف عن التعريفة المنشورة',
    verdict_cannot='لم يمكن التحقق',
    err='لم يتم التحقق. لم تتم مقارنة أي شيء.',
    say_match='الرسم المصرّح به يقع داخل {tol} مما تعطيه التعريفة المنشورة.',
    say_over='الرسم المصرّح به أعلى من التعريفة المنشورة بمقدار {diff}، وهو خارج {tol}.',
    say_under='الرسم المصرّح به أقل من التعريفة المنشورة بمقدار {diff}، وهو خارج {tol}.',
  ),
  'fr': dict(
    eyebrow='Customs Compass',
    h1='Vérifier une déclaration',
    lede='Indiquez la position, la valeur et les droits déclarés. Cette page lit le taux publié pour cette position et dit si les droits correspondent.',
    not_a="C'est une comparaison entre le taux publié et un montant déclaré. Ce n'est pas une évaluation et la page ne tranche pas une déclaration.",
    line='Position déclarée ou marchandise telle que déclarée',
    line_ph='8504.40.90, ou la marchandise en mots',
    market='Marché',
    value='Valeur en douane déclarée',
    invoice='Facture',
    freight='Fret',
    insurance='Assurance',
    currency='Devise',
    duty='Droits déclarés',
    go='Vérifier',
    working='Lecture de la position publiée…',
    expected='Le taux publié donne',
    declared='Les droits déclarés',
    difference='Écart',
    tolerance='Tolérance appliquée',
    line_read='La position publiée servant de référence',
    read_on='Taux lu le',
    parts='Ce qui compose les droits publiés',
    customs_value='Valeur en douane utilisée',
    verdict_match='Correspond au taux publié',
    verdict_differs='Diffère du taux publié',
    verdict_cannot='Vérification impossible',
    err="La vérification n'a pas pu être faite. Rien n'a été comparé.",
    say_match='Les droits déclarés sont à {tol} près de ce que donne la position publiée.',
    say_over='Les droits déclarés dépassent de {diff} ce que donne la position publiée, au-delà de {tol}.',
    say_under='Les droits déclarés sont inférieurs de {diff} à ce que donne la position publiée, au-delà de {tol}.',
  ),
  'de': dict(
    eyebrow='Customs Compass',
    h1='Eine Zollanmeldung prüfen',
    lede='Geben Sie die Position, den Wert und den angemeldeten Zoll an. Diese Seite liest den veröffentlichten Satz für diese Position und sagt, ob der Zoll dazu passt.',
    not_a='Es ist ein Vergleich des veröffentlichten Satzes mit einem angemeldeten Betrag. Es ist keine Festsetzung, und die Seite entscheidet keine Anmeldung.',
    line='Angemeldete Position oder die Ware, wie angemeldet',
    line_ph='8504.40.90, oder die Ware in Worten',
    market='Markt',
    value='Angemeldeter Zollwert',
    invoice='Rechnung',
    freight='Fracht',
    insurance='Versicherung',
    currency='Währung',
    duty='Angemeldeter Zoll',
    go='Prüfen',
    working='Die veröffentlichte Position wird gelesen…',
    expected='Der veröffentlichte Satz ergibt',
    declared='Der angemeldete Zoll',
    difference='Unterschied',
    tolerance='Verwendete Toleranz',
    line_read='Die veröffentlichte Position, gegen die geprüft wurde',
    read_on='Satz gelesen am',
    parts='Woraus der veröffentlichte Zoll besteht',
    customs_value='Verwendeter Zollwert',
    verdict_match='Stimmt mit dem veröffentlichten Satz überein',
    verdict_differs='Weicht vom veröffentlichten Satz ab',
    verdict_cannot='Konnte nicht geprüft werden',
    err='Die Prüfung konnte nicht durchgeführt werden. Es wurde nichts verglichen.',
    say_match='Der angemeldete Zoll liegt innerhalb von {tol} dessen, was die veröffentlichte Position ergibt.',
    say_over='Der angemeldete Zoll liegt {diff} über dem, was die veröffentlichte Position ergibt, also außerhalb von {tol}.',
    say_under='Der angemeldete Zoll liegt {diff} unter dem, was die veröffentlichte Position ergibt, also außerhalb von {tol}.',
  ),
  'es': dict(
    eyebrow="Customs Compass",
    h1="Comprobar una declaración",
    lede="Indique la partida, el valor y el derecho declarado. Esta página consulta el tipo publicado para esa partida y compara el derecho declarado con el importe que resulta.",
    not_a="Es una comparación del tipo publicado con un importe declarado. No constituye una liquidación ni resuelve una declaración aduanera.",
    line="Partida declarada o descripción de la mercancía declarada",
    line_ph="8504.40.90, o descripción de la mercancía",
    market="Mercado",
    value="Valor en aduana declarado",
    invoice="Factura",
    freight="Flete",
    insurance="Seguro",
    currency="Moneda",
    duty="Derecho declarado",
    go="Comprobar",
    working="Consultando la partida publicada…",
    expected="Importe según el tipo publicado",
    declared="Derecho declarado",
    difference="Diferencia",
    tolerance="Tolerancia aplicada",
    line_read="Partida publicada utilizada en la comprobación",
    read_on="Tipo consultado el",
    parts="Componentes del derecho publicado",
    customs_value="Valor en aduana utilizado",
    verdict_match="Coincide con el tipo publicado",
    verdict_differs="Difiere del tipo publicado",
    verdict_cannot="No se pudo comprobar",
    err="No se pudo realizar la comprobación. No se comparó ningún importe.",
    say_match="El derecho declarado está dentro de {tol} del importe que resulta de la partida publicada.",
    say_over="El derecho declarado supera en {diff} el importe de la partida publicada, fuera de {tol}.",
    say_under="El derecho declarado es {diff} inferior al importe de la partida publicada, fuera de {tol}.",
  ),
  'ru': dict(
    eyebrow="Customs Compass",
    h1="Проверить таможенную декларацию",
    lede="Укажите товарную позицию, стоимость и заявленную пошлину. Страница читает опубликованную ставку для этой позиции и сравнивает рассчитанную сумму с заявленной.",
    not_a="Это сравнение опубликованной ставки с заявленной суммой. Оно не является официальным начислением и не определяет результат рассмотрения декларации.",
    line="Заявленная товарная позиция или описание товара",
    line_ph="8504.40.90 или описание товара",
    market="Рынок",
    value="Заявленная таможенная стоимость",
    invoice="Инвойс",
    freight="Фрахт",
    insurance="Страхование",
    currency="Валюта",
    duty="Заявленная пошлина",
    go="Проверить",
    working="Чтение опубликованной товарной позиции…",
    expected="Сумма по опубликованной ставке",
    declared="Заявленная пошлина",
    difference="Разница",
    tolerance="Применённый допуск",
    line_read="Опубликованная товарная позиция, использованная для сравнения",
    read_on="Дата чтения ставки",
    parts="Состав опубликованной пошлины",
    customs_value="Использованная таможенная стоимость",
    verdict_match="Соответствует опубликованной ставке",
    verdict_differs="Отличается от опубликованной ставки",
    verdict_cannot="Не удалось проверить",
    err="Проверку выполнить не удалось. Сравнение не проводилось.",
    say_match="Заявленная пошлина отличается от суммы по опубликованной позиции не более чем на {tol}.",
    say_over="Заявленная пошлина на {diff} выше суммы по опубликованной позиции, за пределами допуска {tol}.",
    say_under="Заявленная пошлина на {diff} ниже суммы по опубликованной позиции, за пределами допуска {tol}.",
  ),
  'hi': dict(
    eyebrow="Customs Compass",
    h1="सीमा शुल्क घोषणा की जाँच करें",
    lede="घोषित शुल्क-मद, मूल्य और शुल्क दर्ज करें। यह पृष्ठ उस मद की प्रकाशित दर पढ़ता है और उससे निकली राशि की घोषित शुल्क से तुलना करता है।",
    not_a="यह प्रकाशित दर से निकली राशि और घोषित राशि की तुलना है। यह आधिकारिक शुल्क निर्धारण नहीं है और घोषणा पर कोई निर्णय नहीं देता।",
    line="घोषित शुल्क-मद या घोषित माल का विवरण",
    line_ph="8504.40.90, या माल का विवरण",
    market="बाज़ार",
    value="घोषित सीमा शुल्क मूल्य",
    invoice="चालान",
    freight="माल ढुलाई",
    insurance="बीमा",
    currency="मुद्रा",
    duty="घोषित शुल्क",
    go="जाँच करें",
    working="प्रकाशित शुल्क-मद पढ़ी जा रही है…",
    expected="प्रकाशित दर से निकली राशि",
    declared="घोषित शुल्क",
    difference="अंतर",
    tolerance="लागू सहन-सीमा",
    line_read="तुलना के लिए प्रयुक्त प्रकाशित शुल्क-मद",
    read_on="दर पढ़ने की तारीख",
    parts="प्रकाशित शुल्क के घटक",
    customs_value="प्रयुक्त सीमा शुल्क मूल्य",
    verdict_match="प्रकाशित दर से मेल खाता है",
    verdict_differs="प्रकाशित दर से अलग है",
    verdict_cannot="जाँच नहीं हो सकी",
    err="जाँच नहीं हो सकी। कोई तुलना नहीं की गई।",
    say_match="घोषित शुल्क, प्रकाशित मद से निकली राशि के {tol} के भीतर है।",
    say_over="घोषित शुल्क, प्रकाशित मद से निकली राशि से {diff} अधिक है और {tol} की सीमा से बाहर है।",
    say_under="घोषित शुल्क, प्रकाशित मद से निकली राशि से {diff} कम है और {tol} की सीमा से बाहर है।",
  ),
  'zh-hans': dict(
    eyebrow="Customs Compass",
    h1="核对海关申报",
    lede="请输入申报的税目、价值和关税金额。本页读取该税目的公布税率，将计算所得金额与申报关税金额进行比较。",
    not_a="这是将公布税率所得金额与申报金额进行比较，并非官方核定，也不会对申报作出决定。",
    line="申报税目或申报货物描述",
    line_ph="8504.40.90，或货物描述",
    market="市场",
    value="申报完税价格",
    invoice="发票",
    freight="运费",
    insurance="保险费",
    currency="货币",
    duty="申报关税",
    go="核对",
    working="正在读取公布税目…",
    expected="公布税率所得金额",
    declared="申报关税",
    difference="差额",
    tolerance="采用的容差",
    line_read="本次核对所依据的公布税目",
    read_on="税率读取日期",
    parts="公布关税的组成部分",
    customs_value="采用的完税价格",
    verdict_match="与公布税率一致",
    verdict_differs="与公布税率不一致",
    verdict_cannot="无法核对",
    err="无法进行核对，未作任何比较。",
    say_match="申报关税与公布税目所得金额的差额在 {tol} 以内。",
    say_over="申报关税比公布税目所得金额高 {diff}，超出 {tol} 的容差。",
    say_under="申报关税比公布税目所得金额低 {diff}，超出 {tol} 的容差。",
  ),
}


def customs_check_page(lang):
    c = CHECK_COPY[lang]
    pre = pref(lang)
    script = f'<script src="/site/customs-check.js?v={asset_version(Path(__file__).resolve().parents[1])}" defer></script>'
    body = f'''<div class="wrap narrow">
<section class="page-head">
  <p class="eyebrow">{c['eyebrow']}</p>
  <h1>{c['h1']}</h1>
  <p class="lede">{c['lede']}</p>
  <p class="acc-fine">{c['not_a']}</p>
  <p class="acc-fine" id="ck-declaration-scope">{html.escape(CUSTOMS_DECLARATION_SCOPE[lang])}</p>
</section>
<section class="band" style="padding-top:6px">
  <form id="ck-form" class="ck-form" novalidate>
    <div class="field"><label for="ck-line">{c['line']}</label>
      <input id="ck-line" name="line" type="text" autocomplete="off" placeholder="{c['line_ph']}" required></div>
    <div class="field"><label for="ck-market">{c['market']}</label>
      <select id="ck-market" name="market">{country_options(('EG', 'AU', 'GB', 'CA'), lang)}</select></div>
    <fieldset class="ck-value"><legend>{c['value']}</legend>
      <div class="field"><label for="ck-inv">{c['invoice']}</label><input id="ck-inv" name="invoice" type="text" inputmode="decimal" autocomplete="off"></div>
      <div class="field"><label for="ck-frt">{c['freight']}</label><input id="ck-frt" name="freight" type="text" inputmode="decimal" autocomplete="off"></div>
      <div class="field"><label for="ck-ins">{c['insurance']}</label><input id="ck-ins" name="insurance" type="text" inputmode="decimal" autocomplete="off"></div>
      <div class="field"><label for="ck-cur">{c['currency']}</label>
        <select id="ck-cur" name="currency"><option value="EGP">EGP</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="AUD">AUD</option></select></div>
    </fieldset>
    <div class="field"><label for="ck-duty">{c['duty']}</label>
      <input id="ck-duty" name="duty" type="text" inputmode="decimal" autocomplete="off" required></div>
    <button class="btn" id="ck-go" type="submit">{c['go']}</button>
  </form>
  <p class="acc-fine" id="ck-status" role="status" hidden></p>
  <div id="ck-out" hidden>
    <h2 id="ck-verdict"></h2>
    <p id="ck-message"></p>
    <dl class="ck-compare">
      <dt>{c['expected']}</dt><dd id="ck-expected">–</dd>
      <dt>{c['declared']}</dt><dd id="ck-declared">–</dd>
      <dt>{c['difference']}</dt><dd id="ck-difference">–</dd>
      <dt>{c['tolerance']}</dt><dd id="ck-tolerance">–</dd>
    </dl>
    <h3>{c['line_read']}</h3>
    <p id="ck-line-read">–</p>
    <p class="acc-fine" id="ck-read-on"></p>
    <h3>{c['parts']}</h3>
    <ul id="ck-parts"></ul>
  </div>
</section>
</div>
<script type="application/json" id="ck-i18n">{json.dumps({k: c[k] for k in ('working', 'verdict_match', 'verdict_differs', 'verdict_cannot', 'err', 'read_on', 'customs_value', 'say_match', 'say_over', 'say_under')}, ensure_ascii=False)}</script>'''
    head = script + f'<link rel="stylesheet" href="/site/site.css?v={asset_version(Path(__file__).resolve().parents[1])}">'
    return chrome(lang, pre + '/customs/check/', body, (c['h1'] + ' · Atlas Workbench'), c['lede'],
                  '/customs/check/', extra_head=script, noindex=True, langs=LANGS)


# Country and market names, never a Latin string inside an Arabic page. A select the page
# builds is the page's own text, so it is written in the page's language like every other
# label on it. Add a language here and both customs forms pick it up.
COUNTRY_NAMES = {
  'EG': {"en":"Egypt","ar":"مصر","fr":"Égypte","de":"Ägypten","es":"Egipto","ru":"Египет","hi":"मिस्र","zh-hans":"埃及"},
  'AU': {"en":"Australia","ar":"أستراليا","fr":"Australie","de":"Australien","es":"Australia","ru":"Австралия","hi":"ऑस्ट्रेलिया","zh-hans":"澳大利亚"},
  'GB': {"en":"United Kingdom","ar":"المملكة المتحدة","fr":"Royaume-Uni","de":"Vereinigtes Königreich","es":"Reino Unido","ru":"Великобритания","hi":"यूनाइटेड किंगडम","zh-hans":"英国"},
  'CA': {"en":"Canada","ar":"كندا","fr":"Canada","de":"Kanada","es":"Canadá","ru":"Канада","hi":"कनाडा","zh-hans":"加拿大"},
}


def country_options(codes, lang):
    return ''.join(
        f'<option value="{code}">{COUNTRY_NAMES[code][lang]}</option>' for code in codes
    )


# ---------------------------------------------------------------- the exporter's origin answer
# The importer asks what a shipment costs, the inspector whether a declaration matches, and the
# exporter whether the destination's line gives his origin a better rate than the ordinary one.
# Three jobs, three pages: this one prices nothing, because an exporter is not the one paying.
ORIGIN_COPY = {
  'en': dict(
    eyebrow='Customs Compass',
    h1='Check an origin',
    lede='Give the goods, where they are going and where they are made. This page reads the destination\u2019s published line and says whether a preferential rate applies to that origin, and what the preference still needs.',
    not_a='It reads the published rate and the origin the line prints. It is not an origin ruling and it does not certify where the goods were made.',
    goods='The goods, as a code or in words',
    goods_ph='8504.40.90, or the goods in words',
    market='Destination',
    origin='Origin',
    origin_ph='EG, or Egypt',
    go='Check the origin',
    working='Reading the destination\u2019s published line\u2026',
    verdict_qualifies='A preferential rate applies to this origin',
    verdict_does_not='A preferential rate does not apply to this origin',
    verdict_none='This line prints no preferential rate',
    verdict_cannot='Could not be settled',
    rates='The duty rates this line prints',
    line_read='The published line',
    read_on='Rate read on',
    agreements='What the coverage file says',
    coverage_none='This line prints one rate and no agreement row, so there is no preference to show for any origin.',
    err='The origin could not be checked. Nothing was compared.',
  ),
  'ar': dict(
    eyebrow='بوصلة الجمارك',
    h1='تحقق من منشأ',
    lede='أعطِ البضاعة والوجهة وبلد المنشأ. الصفحة تقرأ البند المنشور في بلد الوصول وتقول هل ينطبق على هذا المنشأ رسم تفضيلي، وما الذي تحتاجه الأفضلية.',
    not_a='الصفحة تقرأ التعريفة المنشورة والمنشأ الذي يطبعه البند. ليست حكمًا في المنشأ ولا تشهد من أين صُنعت البضاعة.',
    goods='البضاعة، بكود أو بالكلمات',
    goods_ph='8504.40.90، أو البضاعة بالكلمات',
    market='الوجهة',
    origin='المنشأ',
    origin_ph='EG، أو مصر',
    go='تحقق من المنشأ',
    working='تقرأ البند المنشور في بلد الوصول\u2026',
    verdict_qualifies='ينطبق على هذا المنشأ رسم تفضيلي',
    verdict_does_not='لا ينطبق على هذا المنشأ رسم تفضيلي',
    verdict_none='هذا البند لا يطبع رسمًا تفضيليًا',
    verdict_cannot='لم يمكن الحسم',
    rates='رسوم البند كما هي مطبوعة',
    line_read='البند المنشور',
    read_on='قُرئت التعريفة في',
    agreements='ما يقوله ملف التغطية',
    coverage_none='هذا البند يطبع سعرًا واحدًا ولا يحمل سطر اتفاقية، فلا توجد أفضلية تُعرض لأي منشأ.',
    err='لم يمكن التحقق من المنشأ. لم تتم مقارنة أي شيء.',
  ),
  'fr': dict(
    eyebrow='Customs Compass',
    h1='Vérifier une origine',
    lede="Indiquez la marchandise, sa destination et son lieu de fabrication. Cette page lit la position publiée de la destination et indique si un taux préférentiel est répertorié pour cette origine et quelles conditions restent à remplir.",
    not_a="Elle lit le taux publié et l'origine imprimée sur la position. Ce n'est pas une décision d'origine et elle ne certifie pas le lieu de fabrication.",
    goods='La marchandise, en code ou en mots',
    goods_ph='8504.40.90, ou la marchandise en mots',
    market='Destination',
    origin='Origine',
    origin_ph='EG, ou Égypte',
    go="Vérifier l'origine",
    working='Lecture de la position publiée de la destination…',
    verdict_qualifies="Un taux préférentiel est répertorié pour cette origine",
    verdict_does_not="Aucun taux préférentiel applicable à cette origine n’est répertorié",
    verdict_none="Cette position n'imprime aucun taux préférentiel",
    verdict_cannot='Impossible de conclure',
    rates='Les taux de droits imprimés sur cette position',
    line_read='La position publiée',
    read_on='Taux lu le',
    agreements='Ce que dit le fichier de couverture',
    coverage_none="Cette position n'imprime qu'un seul taux et aucune ligne d'accord : il n'y a donc aucune préférence à montrer, quelle que soit l'origine.",
    err="L'origine n'a pas pu être vérifiée. Rien n'a été comparé.",
  ),
  'de': dict(
    eyebrow='Customs Compass',
    h1='Eine Ursprungsangabe prüfen',
    lede='Geben Sie die Ware, das Bestimmungsland und das Herstellungsland an. Diese Seite liest die veröffentlichte Position des Bestimmungslands und sagt, ob für diesen Ursprung ein Präferenzsatz ausgewiesen ist und welche Bedingungen noch zu erfüllen sind.',
    not_a='Sie liest den veröffentlichten Satz und den Ursprung, den die Position ausweist. Es ist keine Ursprungsentscheidung, und sie bescheinigt nicht, wo die Ware hergestellt wurde.',
    goods='Die Ware, als Code oder in Worten',
    goods_ph='8504.40.90, oder die Ware in Worten',
    market='Bestimmung',
    origin='Ursprung',
    origin_ph='EG, oder Ägypten',
    go='Ursprung prüfen',
    working='Die veröffentlichte Position des Bestimmungslands wird gelesen…',
    verdict_qualifies='Für diesen Ursprung ist ein Präferenzsatz ausgewiesen',
    verdict_does_not='Für diesen Ursprung ist kein anwendbarer Präferenzsatz ausgewiesen',
    verdict_none='Diese Position weist keinen Präferenzsatz aus',
    verdict_cannot='Konnte nicht geklärt werden',
    rates='Die Zollsätze, die diese Position ausweist',
    line_read='Die veröffentlichte Position',
    read_on='Satz gelesen am',
    agreements='Was die Abdeckungsdatei sagt',
    coverage_none='Diese Position weist nur einen Satz und keine Abkommenszeile aus, es gibt also für keinen Ursprung eine Präferenz zu zeigen.',
    err='Der Ursprung konnte nicht geprüft werden. Es wurde nichts verglichen.',
  ),
  'es': dict(
    eyebrow="Customs Compass",
    h1="Comprobar un origen",
    lede="Indique la mercancía, su destino y su lugar de fabricación. Esta página consulta la partida publicada del destino e indica si figura un tipo preferencial para el origen y qué condiciones siguen pendientes.",
    not_a="Consulta el tipo publicado y el origen indicado en la partida. No es una resolución de origen ni certifica dónde se fabricó la mercancía.",
    goods="Mercancía, por código o descripción",
    goods_ph="8504.40.90, o descripción de la mercancía",
    market="Destino",
    origin="Origen",
    origin_ph="EG, o Egipto",
    go="Comprobar el origen",
    working="Consultando la partida publicada del destino…",
    verdict_qualifies="Figura un tipo preferencial para este origen",
    verdict_does_not="No figura un tipo preferencial aplicable a este origen",
    verdict_none="Esta partida no muestra ningún tipo preferencial",
    verdict_cannot="No se pudo determinar",
    rates="Tipos arancelarios publicados en esta partida",
    line_read="Partida publicada",
    read_on="Tipo consultado el",
    agreements="Información del archivo de cobertura",
    coverage_none="Esta partida muestra un único tipo y ninguna línea de acuerdo, por lo que no hay preferencias que mostrar para ningún origen.",
    err="No se pudo comprobar el origen. No se comparó nada.",
  ),
  'ru': dict(
    eyebrow="Customs Compass",
    h1="Проверить происхождение товара",
    lede="Укажите товар, страну назначения и страну изготовления. Страница читает опубликованную товарную позицию страны назначения и показывает, указана ли преференциальная ставка для такого происхождения и какие условия ещё необходимо выполнить.",
    not_a="Страница читает опубликованную ставку и происхождение, указанное в позиции. Это не официальное решение о происхождении и не подтверждение страны изготовления.",
    goods="Товар, кодом или словами",
    goods_ph="8504.40.90 или описание товара",
    market="Назначение",
    origin="Происхождение",
    origin_ph="EG или Египет",
    go="Проверить происхождение",
    working="Чтение опубликованной позиции страны назначения…",
    verdict_qualifies="Для такого происхождения указана преференциальная ставка",
    verdict_does_not="Для такого происхождения применимая преференциальная ставка не указана",
    verdict_none="В позиции не указана преференциальная ставка",
    verdict_cannot="Не удалось определить",
    rates="Опубликованные ставки пошлин в этой позиции",
    line_read="Опубликованная товарная позиция",
    read_on="Дата чтения ставки",
    agreements="Сведения из файла покрытия",
    coverage_none="Позиция содержит одну ставку и не содержит строки соглашения, поэтому показать преференцию ни для одного происхождения невозможно.",
    err="Проверить происхождение не удалось. Сравнение не проводилось.",
  ),
  'hi': dict(
    eyebrow="Customs Compass",
    h1="माल के मूल की जाँच करें",
    lede="माल, उसका गंतव्य और निर्माण देश दर्ज करें। यह पृष्ठ गंतव्य की प्रकाशित शुल्क-मद पढ़कर बताता है कि उस मूल के लिए कोई अधिमान्य दर दर्ज है या नहीं तथा किन शर्तों को अभी पूरा करना है।",
    not_a="यह प्रकाशित दर और मद में बताए गए मूल को पढ़ता है। यह मूल पर आधिकारिक निर्णय नहीं है और निर्माण देश को प्रमाणित नहीं करता।",
    goods="माल, कोड या विवरण में",
    goods_ph="8504.40.90, या माल का विवरण",
    market="गंतव्य",
    origin="मूल",
    origin_ph="EG, या मिस्र",
    go="मूल की जाँच करें",
    working="गंतव्य की प्रकाशित शुल्क-मद पढ़ी जा रही है…",
    verdict_qualifies="इस मूल के लिए अधिमान्य दर दर्ज है",
    verdict_does_not="इस मूल के लिए लागू अधिमान्य दर दर्ज नहीं है",
    verdict_none="इस मद में कोई अधिमान्य दर दर्ज नहीं है",
    verdict_cannot="निर्धारित नहीं हो सका",
    rates="इस मद में प्रकाशित शुल्क दरें",
    line_read="प्रकाशित शुल्क-मद",
    read_on="दर पढ़ने की तारीख",
    agreements="कवरेज फ़ाइल में दर्ज जानकारी",
    coverage_none="इस मद में एक ही दर है और समझौते की कोई पंक्ति नहीं है, इसलिए किसी भी मूल के लिए अधिमान्य दर दिखाने को नहीं है।",
    err="मूल की जाँच नहीं हो सकी। कोई तुलना नहीं की गई।",
  ),
  'zh-hans': dict(
    eyebrow="Customs Compass",
    h1="核对货物原产地",
    lede="请输入货物、目的地和制造地。本页读取目的地公布的税目，显示该原产地是否列有优惠税率以及仍需满足的条件。",
    not_a="本页读取公布税率及税目列明的原产地。这不是原产地裁定，也不证明货物在哪里制造。",
    goods="货物代码或文字描述",
    goods_ph="8504.40.90，或货物描述",
    market="目的地",
    origin="原产地",
    origin_ph="EG，或埃及",
    go="核对原产地",
    working="正在读取目的地公布的税目…",
    verdict_qualifies="该原产地列有优惠税率",
    verdict_does_not="未列有适用于该原产地的优惠税率",
    verdict_none="此税目未列优惠税率",
    verdict_cannot="无法确定",
    rates="此税目公布的关税税率",
    line_read="公布税目",
    read_on="税率读取日期",
    agreements="数据覆盖文件中的信息",
    coverage_none="此税目仅列一个税率，未列协定条目，因此没有可显示的任何原产地优惠。",
    err="无法核对原产地，未作任何比较。",
  ),
}


def customs_origin_page(lang):
    c = ORIGIN_COPY[lang]
    pre = pref(lang)
    script = f'<script src="/site/customs-origin.js?v={asset_version(Path(__file__).resolve().parents[1])}" defer></script>'
    body = f'''<div class="wrap narrow">
<section class="page-head">
  <p class="eyebrow">{c['eyebrow']}</p>
  <h1>{c['h1']}</h1>
  <p class="lede">{c['lede']}</p>
  <p class="acc-fine">{c['not_a']}</p>
</section>
<section class="band" style="padding-top:6px">
  <form id="og-form" class="ck-form" novalidate>
    <div class="field"><label for="og-goods">{c['goods']}</label>
      <input id="og-goods" name="goods" type="text" autocomplete="off" placeholder="{c['goods_ph']}" required></div>
    <div class="field"><label for="og-market">{c['market']}</label>
      <select id="og-market" name="market">{country_options(('GB', 'EG', 'AU', 'CA'), lang)}</select></div>
    <div class="field"><label for="og-origin">{c['origin']}</label>
      <input id="og-origin" name="origin" type="text" autocomplete="off" placeholder="{c['origin_ph']}" required></div>
    <button class="btn" id="og-go" type="submit">{c['go']}</button>
  </form>
  <p class="acc-fine" id="og-status" role="status" hidden></p>
  <div id="og-out" hidden>
    <h2 id="og-verdict"></h2>
    <p id="og-message"></p>
    <h3>{c['line_read']}</h3>
    <p id="og-line">–</p>
    <p class="acc-fine" id="og-read-on"></p>
    <h3>{c['rates']}</h3>
    <ul id="og-rates"></ul>
    <h3>{c['agreements']}</h3>
    <ul id="og-agreements"></ul>
  </div>
</section>
</div>
<script type="application/json" id="og-i18n">{json.dumps({k: c[k] for k in ('working', 'verdict_qualifies', 'verdict_does_not', 'verdict_none', 'verdict_cannot', 'err', 'read_on', 'coverage_none')}, ensure_ascii=False)}</script>'''
    return chrome(lang, pre + '/customs/origin/', body, (c['h1'] + ' · Atlas Workbench'), c['lede'],
                  '/customs/origin/', extra_head=script, noindex=True, langs=LANGS)


def make_pages(root):
    """Return {archive path: text} for every page this site serves, plus its assets."""
    global V
    root = Path(root)
    account_style = f'<link rel="stylesheet" href="/site/account.css?v={asset_version(root)}">'
    pages_dir = root / 'atlas-pages'
    V = asset_version(root)
    pages = {}
    for lang in LANGS:
        pages[page_path(lang, '/')] = home_page(lang)
        for p in PROJECTS:
            pages[page_path(lang, '/' + p['key'] + '/')] = (
                project_page(lang, p) if serves(lang, '/' + p['key'] + '/')
                else notice_page(lang, p))
        pages[page_path(lang, '/sources/')] = sources_page(lang)
        # Public comparisons have all eight site languages; preserve their noindex status.
        pages[page_path(lang, '/customs/check/')] = customs_check_page(lang)
        pages[page_path(lang, '/customs/origin/')] = customs_origin_page(lang)
        # Credentials remain English/Arabic only, in the same separate account scopes.
        if lang in ACCOUNT_LANGS:
            for p in PROJECTS:
                ap = '/' + p['key'] + '/account/'
                pages[page_path(lang, ap)] = chrome(
                    lang, ap,
                    _account_body(lang, p['key'], p[lang]['name'], ap).replace('{{V}}', asset_version(root)),
                    title=f"{p[lang]['name']} · {ACCOUNT_TITLE[lang]}",
                    desc=ACCOUNT_DESC[lang], extra_head=account_style,
                    path=ap, noindex=True, langs=('en', 'ar'))
            ap = '/dentaloop/account/'
            pages[page_path(lang, ap)] = chrome(
                lang, ap,
                _account_body(lang, 'dentaloop', 'DentaLoop', ap).replace('{{V}}', asset_version(root)),
                title=f"DentaLoop · {ACCOUNT_TITLE[lang]}",
                desc=ACCOUNT_DESC[lang], extra_head=account_style,
                path=ap, noindex=True, langs=('en', 'ar'))
        # The investor brief is not part of the public build. It is investor material, and
        # robots.txt plus a noindex header were never access control: anyone with the URL
        # read it. It goes back on a public origin when it sits behind a session, and until
        # then it can be built locally as a file with ATLAS_BUILD_BRIEF=1.
        import os as _os
        if _os.environ.get('ATLAS_BUILD_BRIEF') == '1':
            pages[page_path(lang, '/brief/')] = brief_page(lang)
    # The beacon, applied once, keyed on the served path the visitor asks for.
    for _archive in list(pages):
        if not _archive.endswith('index.html'):
            continue
        _served = '/' + _archive[:-len('index.html')]
        if _served in BEACON_PATHS:
            assert pages[_archive].count('</head>') == 1, _archive
            pages[_archive] = pages[_archive].replace(
                '</head>', BEACON_SNIPPET + '\n</head>', 1)
    _served_here = {'/' + a[:-len('index.html')] for a in pages if a.endswith('index.html')}
    _missing = BEACON_PATHS - _served_here - BEACON_STATIC
    assert not _missing, 'BEACON_PATHS names pages nothing serves: %s' % sorted(_missing)
    assert not (BEACON_STATIC & _served_here), 'a BEACON_STATIC path is also generated here'
    pages['404.html'] = not_found()
    for name in ASSET_FILES:
        pages['site/' + name] = (pages_dir / name).read_text(encoding='utf-8')
    return pages


def make_sitemap(paths, available=None):
    """Every page that serves, once, with alternates that also serve.

    The list comes from the bundle rather than from the generated routes alone: the
    project sub-pages (/robotic/, /dentaloop/lab/, /homzdoctor/app/ and the rest) are
    committed pages, not generated ones, so a sitemap built from ROUTES left them out
    while listing the home and project pages. An alternate is emitted only when that
    locale's copy is in `available`, because /ar/innovator/verified-register/ does not
    exist and an hreflang pointing at a 404 is worse than no alternate at all.
    """
    have = set(available) if available is not None else None
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for u in paths:
        en = u
        for other in LANGS[1:]:
            if u == '/' + other + '/' or u.startswith('/' + other + '/'):
                en = u[len(other) + 1:]
                break
        alts = ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s%s"/>'
                       % (other, SITE, pref(other) + en)
                       for other in LANGS
                       if have is None or (pref(other) + en) in have)
        out.append('  <url><loc>%s%s</loc><lastmod>2026-12-16</lastmod>%s</url>'
                   % (SITE, u, alts))
    out.append('</urlset>')
    return '\n'.join(out) + '\n'



# --- customs stale-response guard and typed-line guard: the page copy the owner wrote ---
I18N['customs']['en'].update(dict(
    stale_card='This card was read for a different market or currency, so nothing is taken from it. Pick the line again.',
    csv_empty='There is nothing in the worksheet to export yet.',
    su_typed_body='This is the line for medical use. Its rate applies only to goods that are the medical article its description names, and a code typed here is not evidence of that, so nothing is applied and the line is not added. Take the line and your documents to a customs broker.',
    su_typed_answered='Your answer is kept as what you told us about the product, not as proof. The line is still not added.',
    su_broker_typed='Take the line and your documents to a customs broker, or read the ordinary line for the same goods instead.',
))
I18N['customs']['ar'].update(dict(
    stale_card='الكارت ده اتقرا لسوق أو عملة تانية، فمفيش حاجة بتتاخد منه. اختار البند تاني.',
    csv_empty='مفيش حاجة في ورقة العمل تتنزّل لسه.',
    su_typed_body='ده بند الاستخدام الطبي. سعره بيتطبق بس على الأصناف اللي هي نفس الصنف اللي وصفه بيقوله، وكود مكتوب هنا مش دليل على كده، فمفيش حاجة بتتطبق والبند مش بيتضاف. خد البند والمستندات لمخلص جمركي.',
    su_typed_answered='إجابتك محفوظة كلامك عن المنتج، مش دليل. البند لسه مش بيتضاف.',
    su_broker_typed='خد البند والمستندات لمخلص جمركي، أو اقرا البند العادي لنفس البضاعة بداله.',
))
I18N['customs']['es'].update(dict(
    stale_card='Esta ficha se leyó para otro mercado o moneda, así que no se toma nada de ella. Elige la línea otra vez.',
    csv_empty='Todavía no hay nada en la hoja para exportar.',
    su_typed_body='Esta es la línea de uso médico. Su tarifa solo se aplica a mercancías que son el artículo médico que describe su descripción, y un código escrito aquí no es prueba de ello, así que no se aplica nada y la línea no se añade. Lleva la línea y tus documentos a un agente de aduanas.',
    su_typed_answered='Tu respuesta se guarda como lo que nos dijiste del producto, no como prueba. La línea sigue sin añadirse.',
    su_broker_typed='Lleva la línea y tus documentos a un agente de aduanas, o lee la línea ordinaria para las mismas mercancías.',
))
I18N['customs']['de'].update(dict(
    stale_card='Diese Karte wurde für einen anderen Markt oder eine andere Währung gelesen, deshalb wird nichts daraus übernommen. Wählen Sie die Position erneut.',
    csv_empty='In der Liste steht noch nichts zum Exportieren.',
    su_typed_body='Das ist die Position für medizinische Zwecke. Ihr Satz gilt nur für Waren, die der medizinische Artikel sind, den ihre Beschreibung nennt, und ein hier eingetippter Code ist kein Nachweis dafür. Es wird also nichts angewandt und die Position nicht hinzugefügt. Bringen Sie die Position und Ihre Unterlagen zu einem Zollagenten.',
    su_typed_answered='Ihre Antwort steht hier als Ihre Aussage zum Produkt, nicht als Nachweis. Die Position wird weiterhin nicht hinzugefügt.',
    su_broker_typed='Bringen Sie die Position und Ihre Unterlagen zu einem Zollagenten, oder lesen Sie die gewöhnliche Position für dieselben Waren.',
))
I18N['customs']['fr'].update(dict(
    stale_card='Cette fiche a été lue pour un autre marché ou une autre devise ; rien n’en est repris. Choisissez la ligne à nouveau.',
    csv_empty='Il n’y a encore rien à exporter dans la feuille.',
    su_typed_body='C’est la ligne pour usage médical. Son taux ne s’applique qu’aux marchandises qui sont l’article médical que décrit son libellé, et un code saisi ici n’en est pas la preuve : rien n’est appliqué et la ligne n’est pas ajoutée. Portez la ligne et vos documents à un courtier en douane.',
    su_typed_answered='Votre réponse est gardée comme ce que vous nous avez dit du produit, pas comme une preuve. La ligne n’est toujours pas ajoutée.',
    su_broker_typed='Portez la ligne et vos documents à un courtier en douane, ou lisez la ligne ordinaire pour les mêmes marchandises.',
))
I18N['customs']['ru'].update(dict(
    stale_card='Эта карточка прочитана для другого рынка или валюты, поэтому из неё ничего не берётся. Выберите позицию снова.',
    csv_empty='В таблице пока нечего выгружать.',
    su_typed_body='Это позиция для медицинского применения. Её ставка применяется только к товарам, которые являются медицинским изделием, названным в описании, а введённый здесь код не является доказательством. Поэтому ничего не применяется и позиция не добавляется. Отнесите позицию и документы таможенному брокеру.',
    su_typed_answered='Ваш ответ сохранён как то, что вы сказали о товаре, а не как доказательство. Позиция по-прежнему не добавляется.',
    su_broker_typed='Отнесите позицию и документы таможенному брокеру или посмотрите обычную позицию для тех же товаров.',
))
I18N['customs']['hi'].update(dict(
    stale_card='यह कार्ड किसी दूसरे बाज़ार या मुद्रा के लिए पढ़ा गया था, इसलिए इससे कुछ नहीं लिया जाता। पंक्ति फिर से चुनें।',
    csv_empty='निर्यात करने के लिए वर्कशीट में अभी कुछ नहीं है।',
    su_typed_body='यह चिकित्सकीय उपयोग की पंक्ति है। इसकी दर केवल उन्हीं वस्तुओं पर लागू होती है जो इसके विवरण में बताया गया चिकित्सकीय सामान हैं, और यहाँ लिखा गया कोड उसका प्रमाण नहीं है, इसलिए कुछ लागू नहीं होता और पंक्ति नहीं जोड़ी जाती। पंक्ति और दस्तावेज़ सीमा शुल्क ब्रोकर के पास ले जाएँ।',
    su_typed_answered='आपका उत्तर उत्पाद के बारे में आपके कथन के रूप में रखा है, प्रमाण के रूप में नहीं। पंक्ति अब भी नहीं जोड़ी जाती।',
    su_broker_typed='पंक्ति और अपने दस्तावेज़ सीमा शुल्क ब्रोकर के पास ले जाएँ, या उन्हीं वस्तुओं के लिए सामान्य पंक्ति देखें।',
))
I18N['customs']['zh-hans'].update(dict(
    stale_card='此卡片是按另一市场或另一币种读取的，因此不会从中取用任何内容。请重新选择该行。',
    csv_empty='清单中还没有可导出的内容。',
    su_typed_body='这是医疗用途的那一行。其税率只适用于符合其描述所述医疗用品的货物，而在此输入的编码并不能证明这一点，因此不适用任何税率，也不会添加该行。请将该行和文件交给报关行。',
    su_typed_answered='您的回答仅记录为您对产品的说明，不是证明。该行仍不会被添加。',
    su_broker_typed='请将该行和您的文件交给报关行，或查看同一货物的普通行。',
))


ROUTES = tuple(pref(lang) + '/' for lang in LANGS) + tuple(
    pref(lang) + '/%s/' % key for lang in LANGS
    for key in ('innovator', 'genopedia', 'homzdoctor', 'procad', 'customs', 'dentaloop', 'sources')
    if serves(lang, '/' + key + '/'))

# --- customs special-use guard: page copy, ported from the owner build ---
I18N['customs']['en'].update(dict(
    ask_medical='Does the product say it is for medical use?',
    ask_medical_yes='Yes, it says medical use',
    ask_medical_no='No, it is ordinary use',
    broker_only='Add is unavailable for this one: the words fit more than one published line at different rates and we will not choose for you. Take the list to a customs broker.',
    sheet_mentioned='What you mentioned',
    hint_origin='{place} — mentioned as where it comes from. That is a hint, not a verified origin, and no agreement rate applies until the origin is evidenced.',
    hint_money='{amount} — mentioned in your words. That is not a customs value: the value comes from the invoice, freight and insurance you enter.',
    sheet_ambiguous='These words fit more than one published line at different rates. The closest is shown, and the others are listed. If you cannot tell which one is your item, take this list to a customs broker rather than choosing here.',
    pref_needs_proof='A preferential rate needs evidence of origin before it applies; until then the ordinary rate is the one shown.',
    coverage_title='What this page prices, and what it does not:',
    coverage_line='It prices the rates the line publishes and the customs value you enter. Not included: anti-dumping and countervailing duties, minimum fees, charges the line carries in its instruction codes but does not print, and clearance, storage and broker charges. These are unknown here, not zero.',
    sheet_notcovered='Not covered here',
    sheet_title='What this reading rests on',
    sheet_tariff='From the published tariff',
    sheet_assumed='What we assumed',
    sheet_missing='What is still missing',
    sheet_expert='Needs expert confirmation',
    sheet_alt='Other published lines that also fit',
    sheet_alt_note='A supplier\'s own wording rarely maps to one line. These also fit your description; if you cannot tell which is your goods, take the list to a customs broker.',
    cc_dis_title='This line says one thing in its words and another in its code',
    cc_dis_words='The words point at {heading}.',
    cc_dis_code='The code printed in it, {code}, names {heading}.',
    cc_dis_neither='Neither reading is being treated as correct: the supplier may be right about the code, or the title may be marketing. Check which one the goods actually are before using the line.',
    cc_dis_ambiguous='A number in this line could be a tariff code or part of the description, and it is not clear which. The answer below is read from the words as written.',
    assume_value='No invoice, freight or insurance was given, so no amount is worked out yet.',
    assume_words='The line was read from your words, not from a code you chose.',
    assume_origin='No origin was given, so the ordinary rate is shown; an agreement rate may be lower.',
    expert_opinion='This is a reading of your description, not a classification opinion. The declaration and the customs officer decide the duty.',
    ask_medical_unsure='I do not know',
    su_candidate_title='Conditional candidate, not applied',
    su_candidate_body='That line carries those rates only for goods that are the medical article its description names. Your answer is what you told us about the product, not evidence of it, so the rate is not applied and nothing from this line goes into the worksheet.',
    su_needs='What the line needs: documents that show the goods are the article the description names. This page does not check them, and the customs officer decides whether they are enough.',
    su_broker='Take the line and your documents to a customs broker, or import under the ordinary line above.',
    su_answered_yes='You said the product is for medical use. That is kept here as your description of the product, not as proof, so the rate shown above is still the ordinary one.',
    su_answered_no='You said it is ordinary use, so the medical line is set aside. Nothing above changed.',
    su_answered_unsure='No answer recorded. The medical line stays a candidate until someone can show the goods are the article it describes.',
    su_undo='Change this answer',
    su_applied_body='This reading points to {code} because your words said the goods are for medical use. That is your claim about the product, not evidence that it is the article the line describes, so the rate is not applied and nothing is added. Describe the product again without that claim, or take the line and your documents to a customs broker.',
    su_no_add='This line is a conditional candidate: its rate applies only to goods its description names, and this page has no evidence of that. It is not added to the worksheet. Take it to a customs broker.',
    su_published_prefix='Published on that line, not applied:',
    sheet_none='Nothing in this reading is still open.',
))
I18N['customs']['ar'].update(dict(
    ask_medical='المنتج مكتوب عليه إنه للاستخدام الطبي؟',
    ask_medical_yes='أيوه، مكتوب عليه استخدام طبي',
    ask_medical_no='لأ، استخدام عادي',
    broker_only='الإضافة مش متاحة للحالة دي: الكلام بيطابق أكتر من بند منشور بأسعار مختلفة، ومش هنختار بدالك. خد القايمة دي لمخلص جمركي.',
    sheet_mentioned='اللي انت ذكرته',
    hint_origin='{place} — مذكورة كمصدر الشحن. دي إشارة، مش منشأ متحقّق، ومفيش سعر اتفاقية بيتطبق قبل ما المنشأ يتحقق.',
    hint_money='{amount} — مذكورة في كلامك. دي مش قيمة جمركية: القيمة بتيجي من الفاتورة والشحن والتأمين اللي بتدخلهم.',
    sheet_ambiguous='الكلام ده بيطابق أكتر من بند منشور بأسعار مختلفة. الأقرب معروض، والباقي متسجل. لو مش متأكد أنهي بند هو صنفك، خد القايمة دي لمخلص جمركي بدل ما تختار هنا.',
    pref_needs_proof='السعر التفضيلي محتاج إثبات للمنشأ قبل ما يتطبق؛ لحد ساعتها السعر العادي هو المعروض.',
    coverage_title='الصفحة دي بتحسب إيه، ومش بتحسب إيه:',
    coverage_line='بتحسب الأسعار اللي البند بينشرها والقيمة الجمركية اللي بتدخلها. مش داخلة: رسوم مكافحة الإغراق والرسوم التعويضية، والحد الأدنى للرسوم، وأي رسم البند شايله في أكواد التعليمات ومش مطبوع، ورسوم التخليص والتخزين والسماسرة. دي غير معروفة هنا، مش صفر.',
    sheet_notcovered='مش مغطّى هنا',
    sheet_title='القراءة دي مبنية على إيه',
    sheet_tariff='مأكّد من التعريفة المنشورة',
    sheet_assumed='إحنا افترضنا إيه',
    sheet_missing='اللي لسه ناقص',
    sheet_expert='محتاج تأكيد من مختص',
    sheet_alt='بنود منشورة تانية بتطابق كمان',
    sheet_alt_note='صياغة المورد نادرًا ما تطابق بند واحد. البنود دي بتطابق وصفك كمان؛ ولو مش متأكد أنهي بند هو صنفك، خد القايمة دي لمخلص جمركي.',
    cc_dis_title='السطر ده بيقول حاجة في كلامه وحاجة تانية في الكود',
    cc_dis_words='الكلام بيشير للبند {heading}.',
    cc_dis_code='الكود المكتوب فيه، {code}، بيشير للبند {heading}.',
    cc_dis_neither='مش بنعتبر أي قراءة صح: ممكن المورد يكون صح في الكود، وممكن العنوان يكون كلام تسويق. اتأكد من البضاعة نفسها قبل ما تستخدم البند.',
    cc_dis_ambiguous='في رقم في السطر ده ممكن يكون كود تعريفة وممكن يكون جزء من الوصف، ومش واضح أنهي. الإجابة تحت متقراية من الكلام زي ما هو مكتوب.',
    assume_value='مفيش فاتورة ولا شحن ولا تأمين، فمفيش مبلغ محسوب لسه.',
    assume_words='البند اتقرا من كلامك، مش من كود انت اخترته.',
    assume_origin='مفيش منشأ متحدد، فالسعر العادي هو اللي معروض؛ سعر الاتفاقية ممكن يكون أقل.',
    expert_opinion='دي قراءة لوصفك، مش رأي في التصنيف. الإقرار وموظف الجمارك هما اللي بيحددوا الرسم.',
    ask_medical_unsure='مش متأكد',
    su_candidate_title='بند مشروط، مش متطبّق',
    su_candidate_body='البند ده بيشيل الأسعار دي للأصناف اللي هي نفس الصنف اللي وصفه بيقوله. إجابتك دي كلامك عن المنتج، مش دليل عليه، فالسعر مش متطبّق ومفيش حاجة من البند ده بتدخل ورقة العمل.',
    su_needs='البند ده محتاج مستندات تثبت إن البضاعة هي الصنف اللي الوصف بيقوله. الصفحة دي مش بتتحقق منها، وموظف الجمارك هو اللي بيحدد إذا كانت كفاية.',
    su_broker='خد البند والمستندات لمخلص جمركي، أو استورد على البند العادي اللي فوق.',
    su_answered_yes='انت قلت إن المنتج للاستخدام الطبي. ده محفوظ هنا كوصفك للمنتج، مش كدليل، فالسعر اللي فوق لسه هو العادي.',
    su_answered_no='انت قلت إنه استخدام عادي، فبند الاستخدام الطبي اتشال. مفيش حاجة فوق اتغيرت.',
    su_answered_unsure='مفيش إجابة مسجلة. بند الاستخدام الطبي بيفضل مرشّح لحد ما حد يثبت إن البضاعة هي الصنف اللي بيوصفه.',
    su_undo='غيّر الإجابة دي',
    su_applied_body='القراية دي بتشاور على {code} لأن كلامك قال إن البضاعة للاستخدام الطبي. ده كلامك عن المنتج، مش دليل إنها الصنف اللي البند بيوصفه، فالسعر مش متطبّق ومفيش حاجة بتتضاف. اوصف المنتج تاني من غير الكلام ده، أو خد البند والمستندات لمخلص جمركي.',
    su_no_add='البند ده مرشّح مشروط: سعره بيتطبق بس على الأصناف اللي وصفه بيقولها، والصفحة دي مش معاها دليل على كده. مش هيتضاف لورقة العمل. خده لمخلص جمركي.',
    su_published_prefix='المنشور على البند ده، ومش متطبّق:',
    sheet_none='مفيش حاجة في القراية دي لسه مفتوحة.',
))
I18N['customs']['de'].update(dict(
    sheet_title='Worauf diese Lesung beruht',
    sheet_tariff='Aus dem veröffentlichten Tarif bestätigt',
    sheet_assumed='Was wir angenommen haben',
    sheet_missing='Was noch fehlt',
    sheet_expert='Braucht Bestätigung durch eine Fachperson',
    sheet_alt='Andere veröffentlichte Positionen, die ebenfalls passen',
    sheet_alt_note='Die Formulierung eines Lieferanten passt selten auf genau eine Position. Diese passen ebenfalls zu Ihrer Beschreibung; wenn Sie nicht sagen können, welche Ihre Ware ist, nehmen Sie die Liste mit zu einem Zollagenten.',
    cc_dis_title='Diese Zeile sagt in ihren Worten eines und in ihrem Code ein anderes',
    cc_dis_words='Die Worte deuten auf {heading}.',
    cc_dis_code='Der darin gedruckte Code {code} nennt {heading}.',
    cc_dis_neither='Keine der beiden Lesarten wird als richtig behandelt: Der Lieferant kann mit dem Code recht haben, oder der Titel ist Werbung. Prüfen Sie, welche Ware es tatsächlich ist, bevor Sie die Position verwenden.',
    cc_dis_ambiguous='Eine Zahl in dieser Zeile kann ein Tarifcode sein oder Teil der Beschreibung, und es ist nicht klar, was zutrifft. Die Antwort unten ist aus den Worten gelesen, wie sie dastehen.',
    assume_value='Rechnung, Fracht und Versicherung fehlen, daher ist noch kein Betrag berechnet.',
    assume_words='Die Position wurde aus Ihren Worten gelesen, nicht aus einem von Ihnen gewählten Code.',
    assume_origin='Keine Herkunft angegeben, daher steht der ordentliche Satz; ein Abkommenssatz kann niedriger sein.',
    expert_opinion='Das ist eine Lesung Ihrer Beschreibung, keine Einreihungsauskunft. Anmeldung und Zoll entscheiden die Abgabe.',
    sheet_notcovered='Hier nicht abgedeckt',
    sheet_mentioned='Was Sie erwähnt haben',
    hint_origin='{place} — als Herkunftsort erwähnt. Das ist ein Hinweis, keine geprüfte Herkunft, und es gilt kein Abkommenssatz, bis die Herkunft belegt ist.',
    hint_money='{amount} — in Ihren Worten erwähnt. Das ist kein Zollwert: der Wert ergibt sich aus Rechnung, Fracht und Versicherung, die Sie eingeben.',
    sheet_ambiguous='Diese Worte passen auf mehr als eine veröffentlichte Position mit unterschiedlichen Sätzen. Die nächste wird gezeigt, die anderen sind aufgeführt. Wenn Sie nicht sagen können, welche Ihre Ware ist, geben Sie diese Liste einem Zollagenten statt hier zu wählen.',
    pref_needs_proof='Ein Vorzugssatz braucht einen Herkunftsnachweis, bevor er gilt; bis dahin wird der ordentliche Satz gezeigt.',
    coverage_title='Was diese Seite berechnet und was nicht:',
    coverage_line='Sie berechnet die veröffentlichten Sätze der Position und den von Ihnen eingegebenen Zollwert. Nicht enthalten: Antidumping- und Ausgleichszölle, Mindestgebühren, Gebühren aus den Anweisungscodes der Position, die nicht gedruckt sind, sowie Abfertigungs-, Lager- und Maklerkosten. Diese sind hier unbekannt, nicht null.',
    ask_medical='Steht auf dem Produkt, dass es für medizinische Zwecke ist?',
    ask_medical_yes='Ja, medizinischer Zweck',
    ask_medical_no='Nein, normaler Gebrauch',
    broker_only='Hinzufügen ist hier nicht möglich: die Worte passen auf mehrere veröffentlichte Positionen mit unterschiedlichen Sätzen und wir wählen nicht für Sie. Geben Sie die Liste einem Zollagenten.',
    ask_medical_unsure='Weiß ich nicht',
    su_candidate_title='Bedingte Kandidatin, nicht angewandt',
    su_candidate_body='Diese Position trägt diese Sätze nur für Waren, die der medizinische Artikel sind, den ihre Beschreibung nennt. Ihre Antwort ist das, was Sie uns zum Produkt gesagt haben, kein Nachweis dafür, deshalb wird der Satz nicht angewandt und nichts von dieser Position geht in die Liste.',
    su_needs='Was die Position braucht: Unterlagen, die zeigen, dass die Ware der Artikel ist, den die Beschreibung nennt. Diese Seite prüft sie nicht, und der Zollbeamte entscheidet, ob sie genügen.',
    su_broker='Bringen Sie die Position und Ihre Unterlagen zu einem Zollagenten, oder führen Sie über die gewöhnliche Position oben ein.',
    su_answered_yes='Sie haben gesagt, das Produkt ist für medizinische Zwecke. Das steht hier als Ihre Beschreibung des Produkts, nicht als Nachweis, deshalb bleibt der Satz oben der gewöhnliche.',
    su_answered_no='Sie haben gesagt, es ist normaler Gebrauch, deshalb bleibt die medizinische Position beiseite. Oben hat sich nichts geändert.',
    su_answered_unsure='Keine Antwort festgehalten. Die medizinische Position bleibt Kandidatin, bis jemand zeigen kann, dass die Ware der beschriebene Artikel ist.',
    su_undo='Diese Antwort ändern',
    su_applied_body='Diese Lesung zeigt auf {code}, weil Ihre Worte sagten, die Ware sei für medizinische Zwecke. Das ist Ihre Aussage über das Produkt, kein Nachweis, dass es der Artikel ist, den die Position beschreibt, deshalb wird der Satz nicht angewandt und nichts hinzugefügt. Beschreiben Sie das Produkt erneut ohne diese Aussage, oder bringen Sie die Position und Ihre Unterlagen zu einem Zollagenten.',
    su_no_add='Diese Position ist eine bedingte Kandidatin: ihr Satz gilt nur für Waren, die ihre Beschreibung nennt, und diese Seite hat dafür keinen Nachweis. Sie wird nicht in die Liste übernommen. Bringen Sie sie zu einem Zollagenten.',
    su_published_prefix='Auf dieser Position veröffentlicht, nicht angewandt:',
    sheet_none='In dieser Lesung ist nichts mehr offen.',
))
I18N['customs']['es'].update(dict(
    sheet_title='En qué se basa esta lectura',
    sheet_tariff='Confirmado en el arancel publicado',
    sheet_assumed='Lo que asumimos',
    sheet_missing='Lo que falta todavía',
    sheet_expert='Necesita confirmación de un experto',
    sheet_alt='Otras líneas publicadas que también encajan',
    sheet_alt_note='La redacción de un proveedor rara vez corresponde a una sola línea. Estas también encajan con su descripción; si no puede decir cuál es su mercancía, lleve la lista a un agente de aduanas.',
    cc_dis_title='Esta línea dice una cosa con sus palabras y otra con su código',
    cc_dis_words='Las palabras apuntan a {heading}.',
    cc_dis_code='El código impreso en ella, {code}, señala {heading}.',
    cc_dis_neither='No se trata ninguna de las dos lecturas como correcta: el proveedor puede tener razón con el código, o el título puede ser marketing. Compruebe cuál es realmente la mercancía antes de usar la línea.',
    cc_dis_ambiguous='Un número en esta línea puede ser un código arancelario o parte de la descripción, y no está claro cuál. La respuesta de abajo se lee de las palabras tal como están.',
    assume_value='No se dieron factura, flete ni seguro, así que aún no hay importe.',
    assume_words='La línea se leyó de sus palabras, no de un código que usted eligiera.',
    assume_origin='No se indicó origen, así que se muestra el tipo ordinario; un tipo de acuerdo puede ser menor.',
    expert_opinion='Esto es una lectura de su descripción, no un criterio de clasificación. La declaración y el funcionario deciden el derecho.',
    sheet_notcovered='No cubierto aquí',
    sheet_mentioned='Lo que mencionó',
    hint_origin='{place}: mencionado como lugar de procedencia. Es una pista, no un origen verificado, y no se aplica ningún tipo de acuerdo hasta que el origen se acredite.',
    hint_money='{amount}: mencionado en sus palabras. No es un valor en aduana: el valor sale de la factura, el flete y el seguro que introduzca.',
    sheet_ambiguous='Estas palabras encajan en más de una línea publicada con tipos distintos. Se muestra la más cercana y se listan las demás. Si no sabe cuál es su artículo, lleve esta lista a un agente de aduanas en vez de elegir aquí.',
    pref_needs_proof='Un tipo preferencial necesita prueba de origen antes de aplicarse; hasta entonces se muestra el tipo ordinario.',
    coverage_title='Lo que calcula esta página y lo que no:',
    coverage_line='Calcula los tipos que publica la línea y el valor en aduana que usted introduce. No incluye: derechos antidumping y compensatorios, tasas mínimas, cargos que la línea lleva en sus códigos de instrucción y no imprime, ni gastos de despacho, almacenaje y agente. Aquí son desconocidos, no cero.',
    ask_medical='¿El producto dice que es para uso médico?',
    ask_medical_yes='Sí, dice uso médico',
    ask_medical_no='No, es uso normal',
    broker_only='Aquí no se puede añadir: las palabras encajan en más de una línea publicada con tipos distintos y no elegimos por usted. Lleve la lista a un agente de aduanas.',
    ask_medical_unsure='No lo sé',
    su_candidate_title='Candidata condicional, no aplicada',
    su_candidate_body='Esa línea solo lleva esas tarifas para mercancías que son el artículo médico que describe su descripción. Tu respuesta es lo que nos dijiste del producto, no una prueba de ello, así que la tarifa no se aplica y nada de esta línea entra en la hoja de cálculo.',
    su_needs='Lo que necesita la línea: documentos que muestren que la mercancía es el artículo que nombra la descripción. Esta página no los comprueba, y el funcionario de aduanas decide si bastan.',
    su_broker='Lleva la línea y tus documentos a un agente de aduanas, o importa con la línea ordinaria de arriba.',
    su_answered_yes='Dijiste que el producto es para uso médico. Se guarda aquí como tu descripción del producto, no como prueba, así que la tarifa de arriba sigue siendo la ordinaria.',
    su_answered_no='Dijiste que es uso normal, así que la línea médica queda aparte. Nada de lo anterior cambió.',
    su_answered_unsure='Sin respuesta registrada. La línea médica sigue como candidata hasta que alguien pueda mostrar que la mercancía es el artículo que describe.',
    su_undo='Cambiar esta respuesta',
    su_applied_body='Esta lectura apunta a {code} porque tus palabras dijeron que la mercancía es para uso médico. Eso es tu afirmación sobre el producto, no una prueba de que sea el artículo que describe la línea, así que la tarifa no se aplica y no se añade nada. Describe el producto otra vez sin esa afirmación, o lleva la línea y tus documentos a un agente de aduanas.',
    su_no_add='Esta línea es una candidata condicional: su tarifa solo se aplica a mercancías que su descripción nombra, y esta página no tiene prueba de ello. No se añade a la hoja de cálculo. Llévala a un agente de aduanas.',
    su_published_prefix='Publicado en esa línea, no aplicado:',
    sheet_none='En esta lectura no queda nada abierto.',
))
I18N['customs']['fr'].update(dict(
    sheet_title='Sur quoi repose cette lecture',
    sheet_tariff='Confirmé dans le tarif publié',
    sheet_assumed='Ce que nous avons supposé',
    sheet_missing='Ce qui manque encore',
    sheet_expert='Nécessite la confirmation d’un expert',
    sheet_alt='D’autres lignes publiées qui correspondent aussi',
    sheet_alt_note='Les termes d’un fournisseur correspondent rarement à une seule ligne. Celles-ci correspondent aussi à votre description ; si vous ne pouvez pas dire laquelle est votre marchandise, montrez la liste à un commissionnaire en douane.',
    cc_dis_title='Cette ligne dit une chose dans ses mots et une autre dans son code',
    cc_dis_words='Les mots renvoient à {heading}.',
    cc_dis_code='Le code qui y est imprimé, {code}, désigne {heading}.',
    cc_dis_neither='Aucune des deux lectures n\'est tenue pour correcte : le fournisseur peut avoir raison sur le code, ou le titre peut être du marketing. Vérifiez ce que sont réellement les marchandises avant d\'utiliser la ligne.',
    cc_dis_ambiguous='Un nombre dans cette ligne peut être un code tarifaire ou faire partie de la description, et ce n\'est pas clair. La réponse ci-dessous est lue à partir des mots tels qu\'ils sont écrits.',
    assume_value='Aucune facture, aucun fret ni assurance : aucun montant n’est encore calculé.',
    assume_words='La ligne a été lue à partir de vos mots, pas d’un code que vous auriez choisi.',
    assume_origin='Aucune origine indiquée : le taux ordinaire est affiché ; un taux d’accord peut être plus bas.',
    expert_opinion='Ceci est une lecture de votre description, pas un avis de classement. La déclaration et le douanier décident du droit.',
    sheet_notcovered='Non couvert ici',
    sheet_mentioned='Ce que vous avez mentionné',
    hint_origin='{place} — mentionné comme lieu de provenance. C’est un indice, pas une origine vérifiée, et aucun taux d’accord ne s’applique avant preuve de l’origine.',
    hint_money='{amount} — mentionné dans vos mots. Ce n’est pas une valeur en douane : la valeur vient de la facture, du fret et de l’assurance que vous saisissez.',
    sheet_ambiguous='Ces mots correspondent à plusieurs lignes publiées à des taux différents. La plus proche est affichée, les autres sont listées. Si vous ne savez pas laquelle est votre article, portez cette liste à un commissionnaire en douane plutôt que de choisir ici.',
    pref_needs_proof='Un taux préférentiel exige une preuve d’origine avant de s’appliquer ; jusque-là, le taux ordinaire est celui affiché.',
    coverage_title='Ce que cette page calcule, et ce qu’elle ne calcule pas :',
    coverage_line='Elle calcule les taux publiés par la ligne et la valeur en douane que vous saisissez. Non comprises : droits antidumping et compensateurs, redevances minimales, frais portés par les codes d’instruction de la ligne et non imprimés, ni frais de dédouanement, de stockage et de courtage. Ils sont inconnus ici, pas nuls.',
    ask_medical='Le produit indique-t-il un usage médical ?',
    ask_medical_yes='Oui, usage médical',
    ask_medical_no='Non, usage ordinaire',
    broker_only='L’ajout est indisponible ici : les mots correspondent à plusieurs lignes publiées à des taux différents et nous ne choisissons pas pour vous. Portez la liste à un commissionnaire en douane.',
    ask_medical_unsure='Je ne sais pas',
    su_candidate_title='Candidate conditionnelle, non appliquée',
    su_candidate_body='Cette ligne ne porte ces taux que pour des marchandises qui sont l’article médical que décrit son libellé. Votre réponse est ce que vous nous avez dit du produit, pas une preuve, donc le taux n’est pas appliqué et rien de cette ligne n’entre dans la feuille.',
    su_needs='Ce que la ligne exige : des documents montrant que la marchandise est l’article que nomme le libellé. Cette page ne les vérifie pas, et l’agent des douanes décide s’ils suffisent.',
    su_broker='Portez la ligne et vos documents à un courtier en douane, ou importez sous la ligne ordinaire ci-dessus.',
    su_answered_yes='Vous avez dit que le produit est pour usage médical. C’est gardé ici comme votre description du produit, pas comme preuve, donc le taux ci-dessus reste l’ordinaire.',
    su_answered_no='Vous avez dit usage ordinaire, donc la ligne médicale est écartée. Rien ci-dessus n’a changé.',
    su_answered_unsure='Aucune réponse enregistrée. La ligne médicale reste candidate tant que personne ne peut montrer que la marchandise est l’article décrit.',
    su_undo='Changer cette réponse',
    su_applied_body='Cette lecture désigne {code} parce que vos mots disaient que la marchandise est pour usage médical. C’est votre affirmation sur le produit, pas la preuve qu’il est l’article que la ligne décrit, donc le taux n’est pas appliqué et rien n’est ajouté. Décrivez le produit à nouveau sans cette affirmation, ou portez la ligne et vos documents à un courtier en douane.',
    su_no_add='Cette ligne est une candidate conditionnelle : son taux ne s’applique qu’aux marchandises que son libellé nomme, et cette page n’en a pas la preuve. Elle n’est pas ajoutée à la feuille. Portez-la à un courtier en douane.',
    su_published_prefix='Publié sur cette ligne, non appliqué :',
    sheet_none='Rien ne reste ouvert dans cette lecture.',
))
I18N['customs']['hi'].update(dict(
    sheet_title='यह पढ़ाई किस पर आधारित है',
    sheet_tariff='प्रकाशित टैरिफ से पुष्ट',
    sheet_assumed='हमने क्या मान लिया',
    sheet_missing='अभी क्या बाकी है',
    sheet_expert='विशेषज्ञ की पुष्टि चाहिए',
    sheet_alt='अन्य प्रकाशित पंक्तियाँ जो भी मेल खाती हैं',
    sheet_alt_note='आपूर्तिकर्ता के शब्द शायद ही कभी एक ही पंक्ति से मेल खाते हैं। ये भी आपके विवरण से मेल खाती हैं; अगर आप नहीं बता सकते कि कौन-सी पंक्ति आपका माल है, तो यह सूची सीमा शुल्क ब्रोकर को दिखाएँ।',
    cc_dis_title='В этой строке слова говорят одно, а код — другое',
    cc_dis_words='Слова указывают на {heading}.',
    cc_dis_code='Напечатанный в ней код {code} указывает на {heading}.',
    cc_dis_neither='Ни одно из двух прочтений не считается верным: поставщик может быть прав насчёт кода, а название может быть рекламой. Проверьте, что это на самом деле за товар, прежде чем использовать строку.',
    cc_dis_ambiguous='Число в этой строке может быть тарифным кодом или частью описания, и непонятно, что именно. Ответ ниже прочитан по словам, как они написаны.',
    assume_value='इनवॉइस, भाड़ा या बीमा नहीं दिया गया, इसलिए अभी कोई राशि नहीं निकाली गई।',
    assume_words='पंक्ति आपके शब्दों से पढ़ी गई है, आपके चुने कोड से नहीं।',
    assume_origin='मूल देश नहीं दिया गया, इसलिए सामान्य दर दिखाई गई है; समझौता दर कम हो सकती है।',
    expert_opinion='यह आपके विवरण की पढ़ाई है, वर्गीकरण की राय नहीं। शुल्क घोषणा और सीमा शुल्क अधिकारी तय करते हैं।',
    sheet_notcovered='यहाँ शामिल नहीं',
    sheet_mentioned='आपने क्या बताया',
    hint_origin='{place} — मूल स्थान के रूप में बताया गया। यह एक संकेत है, सत्यापित मूल नहीं, और मूल प्रमाणित होने तक कोई समझौता दर लागू नहीं होती।',
    hint_money='{amount} — आपके शब्दों में बताया गया। यह सीमा शुल्क मूल्य नहीं है: मूल्य आपके दिए इनवॉइस, भाड़े और बीमा से आता है।',
    sheet_ambiguous='ये शब्द अलग-अलग दरों वाली एक से अधिक प्रकाशित पंक्तियों पर लागू होते हैं। निकटतम दिखाई गई है, बाकी सूचीबद्ध हैं। अगर आप तय नहीं कर सकते कि आपका सामान कौन-सी पंक्ति है, तो यह सूची कस्टम्स ब्रोकर को दें, यहाँ चुनें नहीं।',
    pref_needs_proof='तरजीही दर लागू होने से पहले मूल का प्रमाण चाहिए; तब तक सामान्य दर दिखाई जाती है।',
    coverage_title='यह पेज क्या निकालता है और क्या नहीं:',
    coverage_line='यह पंक्ति की प्रकाशित दरें और आपके द्वारा दिया गया सीमा शुल्क मूल्य निकालता है। शामिल नहीं: एंटी-डंपिंग और प्रतिसंतुलन शुल्क, न्यूनतम शुल्क, पंक्ति के निर्देश कोड में मौजूद वे शुल्क जो छपे नहीं हैं, और क्लीयरेंस, भंडारण व ब्रोकर शुल्क। ये यहाँ अज्ञात हैं, शून्य नहीं।',
    ask_medical='क्या उत्पाद पर चिकित्सकीय उपयोग लिखा है?',
    ask_medical_yes='हाँ, चिकित्सकीय उपयोग लिखा है',
    ask_medical_no='नहीं, सामान्य उपयोग',
    broker_only='यहाँ जोड़ना उपलब्ध नहीं: शब्द अलग-अलग दरों वाली कई प्रकाशित पंक्तियों पर लागू होते हैं और हम आपके लिए चुनाव नहीं करेंगे। सूची कस्टम्स ब्रोकर को दें।',
    ask_medical_unsure='मुझे नहीं पता',
    su_candidate_title='सशर्त उम्मीदवार, लागू नहीं',
    su_candidate_body='यह पंक्ति ये दरें केवल उन्हीं वस्तुओं पर ले जाती है जो उसके विवरण में बताया गया चिकित्सकीय सामान हैं। आपका उत्तर उत्पाद के बारे में आपका कथन है, उसका प्रमाण नहीं, इसलिए दर लागू नहीं होती और इस पंक्ति से कुछ भी वर्कशीट में नहीं जाता।',
    su_needs='इस पंक्ति को क्या चाहिए: ऐसे दस्तावेज़ जो दिखाएँ कि वस्तु वही सामान है जो विवरण में बताया गया है। यह पृष्ठ उन्हें जाँचता नहीं, और सीमा शुल्क अधिकारी तय करता है कि वे पर्याप्त हैं या नहीं।',
    su_broker='पंक्ति और अपने दस्तावेज़ किसी सीमा शुल्क ब्रोकर के पास ले जाएँ, या ऊपर दी गई सामान्य पंक्ति पर आयात करें।',
    su_answered_yes='आपने कहा कि उत्पाद चिकित्सकीय उपयोग के लिए है। यह यहाँ उत्पाद के बारे में आपके विवरण के रूप में रखा है, प्रमाण के रूप में नहीं, इसलिए ऊपर की दर अब भी सामान्य है।',
    su_answered_no='आपने कहा कि यह सामान्य उपयोग है, इसलिए चिकित्सकीय पंक्ति अलग रखी गई। ऊपर कुछ नहीं बदला।',
    su_answered_unsure='कोई उत्तर दर्ज नहीं। चिकित्सकीय पंक्ति तब तक उम्मीदवार रहती है जब तक कोई यह न दिखाए कि वस्तु वही बताया गया सामान है।',
    su_undo='यह उत्तर बदलें',
    su_applied_body='यह पठन {code} की ओर इशारा करता है क्योंकि आपके शब्दों में कहा गया कि वस्तु चिकित्सकीय उपयोग के लिए है। यह उत्पाद के बारे में आपका कथन है, यह प्रमाण नहीं कि वह पंक्ति में बताया गया सामान है, इसलिए दर लागू नहीं होती और कुछ नहीं जोड़ा जाता। उत्पाद को उस कथन के बिना फिर से बताएँ, या पंक्ति और दस्तावेज़ ब्रोकर के पास ले जाएँ।',
    su_no_add='यह पंक्ति एक सशर्त उम्मीदवार है: इसकी दर केवल उन वस्तुओं पर लागू होती है जो इसका विवरण बताता है, और इस पृष्ठ के पास उसका प्रमाण नहीं है। यह वर्कशीट में नहीं जोड़ी जाती। इसे सीमा शुल्क ब्रोकर के पास ले जाएँ।',
    su_published_prefix='उस पंक्ति पर प्रकाशित, लागू नहीं:',
    sheet_none='इस पठन में कुछ भी खुला नहीं बचा।',
))
I18N['customs']['ru'].update(dict(
    sheet_title='На чём основано это прочтение',
    sheet_tariff='Подтверждено по опубликованному тарифу',
    sheet_assumed='Что мы предположили',
    sheet_missing='Чего ещё не хватает',
    sheet_expert='Нужно подтверждение специалиста',
    sheet_alt='Другие опубликованные позиции, которые тоже подходят',
    sheet_alt_note='Формулировка поставщика редко соответствует одной позиции. Эти тоже подходят к вашему описанию; если вы не можете сказать, какая из них ваш товар, покажите список таможенному брокеру.',
    cc_dis_title='इस पंक्ति के शब्द कुछ और कहते हैं और इसका कोड कुछ और',
    cc_dis_words='शब्द {heading} की ओर इशारा करते हैं।',
    cc_dis_code='इसमें छपा कोड {code}, {heading} बताता है।',
    cc_dis_neither='दोनों में से किसी पढ़ने को सही नहीं माना जा रहा: कोड के बारे में आपूर्तिकर्ता सही हो सकता है, या शीर्षक विज्ञापन हो सकता है। पंक्ति इस्तेमाल करने से पहले जाँचें कि माल असल में क्या है।',
    cc_dis_ambiguous='इस पंक्ति में एक संख्या टैरिफ कोड हो सकती है या विवरण का हिस्सा, और यह स्पष्ट नहीं है। नीचे का उत्तर शब्दों से, जैसा लिखा है वैसा पढ़ा गया है।',
    assume_value='Счёт, фрахт и страхование не указаны, поэтому сумма пока не рассчитана.',
    assume_words='Позиция прочитана из ваших слов, а не из выбранного вами кода.',
    assume_origin='Происхождение не указано, поэтому показана обычная ставка; ставка по соглашению может быть ниже.',
    expert_opinion='Это прочтение вашего описания, а не решение о классификации. Пошлину определяют декларация и таможенный орган.',
    sheet_notcovered='Здесь не учтено',
    sheet_mentioned='Что вы упомянули',
    hint_origin='{place} — упомянуто как место отправки. Это подсказка, а не подтверждённое происхождение, и ставка по соглашению не применяется, пока происхождение не подтверждено.',
    hint_money='{amount} — упомянуто в ваших словах. Это не таможенная стоимость: стоимость берётся из счёта, фрахта и страхования, которые вы вводите.',
    sheet_ambiguous='Эти слова подходят к нескольким опубликованным позициям с разными ставками. Показана ближайшая, остальные перечислены. Если вы не можете определить свою позицию, отнесите этот список таможенному брокеру, а не выбирайте здесь.',
    pref_needs_proof='Преференциальная ставка применяется только после подтверждения происхождения; до этого показана обычная ставка.',
    coverage_title='Что эта страница считает, а что нет:',
    coverage_line='Она считает ставки, опубликованные по позиции, и таможенную стоимость, которую вы вводите. Не включены: антидемпинговые и компенсационные пошлины, минимальные сборы, сборы из инструкционных кодов позиции, которые не напечатаны, а также расходы на оформление, хранение и брокера. Здесь они неизвестны, а не равны нулю.',
    ask_medical='На товаре указано медицинское применение?',
    ask_medical_yes='Да, медицинское применение',
    ask_medical_no='Нет, обычное применение',
    broker_only='Добавление здесь недоступно: слова подходят к нескольким позициям с разными ставками, и мы не выбираем за вас. Отнесите список таможенному брокеру.',
    ask_medical_unsure='Не знаю',
    su_candidate_title='Условный вариант, не применён',
    su_candidate_body='Эта позиция несёт такие ставки только для товаров, которые являются медицинским изделием, названным в её описании. Ваш ответ — это то, что вы сказали о товаре, а не доказательство, поэтому ставка не применяется, и ничего из этой позиции не попадает в таблицу.',
    su_needs='Что нужно позиции: документы, показывающие, что товар — это изделие, названное в описании. Эта страница их не проверяет, и решает таможенный инспектор.',
    su_broker='Отнесите позицию и документы таможенному брокеру или ввозите по обычной позиции выше.',
    su_answered_yes='Вы сказали, что товар для медицинского применения. Это сохранено как ваше описание товара, а не как доказательство, поэтому ставка выше остаётся обычной.',
    su_answered_no='Вы сказали, что применение обычное, поэтому медицинская позиция отложена. Выше ничего не изменилось.',
    su_answered_unsure='Ответ не записан. Медицинская позиция остаётся вариантом, пока кто-то не покажет, что товар — это описанное изделие.',
    su_undo='Изменить этот ответ',
    su_applied_body='Это чтение указывает на {code}, потому что в ваших словах сказано, что товар для медицинского применения. Это ваше утверждение о товаре, а не доказательство, что он является изделием, описанным в позиции, поэтому ставка не применяется и ничего не добавляется. Опишите товар снова без этого утверждения или отнесите позицию и документы таможенному брокеру.',
    su_no_add='Эта позиция — условный вариант: её ставка применяется только к товарам, названным в её описании, а доказательства у этой страницы нет. Она не добавляется в таблицу. Отнесите её таможенному брокеру.',
    su_published_prefix='Опубликовано по этой позиции, не применено:',
    sheet_none='В этом чтении ничего не осталось открытым.',
))
I18N['customs']['zh-hans'].update(dict(
    sheet_title='这次判读依据什么',
    sheet_tariff='已从公布税则确认',
    sheet_assumed='我们假设了什么',
    sheet_missing='还缺什么',
    sheet_expert='需要专家确认',
    sheet_alt='其他同样吻合的公布税则行',
    sheet_alt_note='供应商的措辞很少只对应一个税则行。这些也符合您的描述；如果您无法判断哪一行是您的货物，请把这份清单交给报关行。',
    cc_dis_title='这一行的文字说一件事，它的编码说另一件事',
    cc_dis_words='文字指向 {heading}。',
    cc_dis_code='其中印的编码 {code} 指向 {heading}。',
    cc_dis_neither='两种读法都不被当作正确：供应商的编码可能是对的，标题也可能是营销说法。使用这一行之前，请先确认货物实际是什么。',
    cc_dis_ambiguous='这一行里的数字可能是税则编码，也可能是描述的一部分，无法确定是哪一种。下面的答案是按文字原样读出的。',
    assume_value='未提供发票、运费或保险，因此尚未计算金额。',
    assume_words='该税则行是从您的文字读取的，不是您选择的编码。',
    assume_origin='未提供原产地，因此显示普通税率；协定税率可能更低。',
    expert_opinion='这是对您描述的判读，不是归类意见。关税由申报和海关官员决定。',
    sheet_notcovered='此处未涵盖',
    sheet_mentioned='您提到的内容',
    hint_origin='{place} — 作为来源地提到。这是线索，不是已核实的原产地；在原产地得到证明之前，不适用任何协定税率。',
    hint_money='{amount} — 您在文字中提到。这不是完税价格：完税价格来自您输入的发票、运费和保险。',
    sheet_ambiguous='这些文字符合多个公布税则行，且税率不同。已显示最接近的一行，其余列在下面。若您无法确定哪一行是您的商品，请把这份清单交给报关行，而不要在这里选择。',
    pref_needs_proof='优惠税率在适用前需要原产地证明；在此之前显示的是普通税率。',
    coverage_title='本页计算什么，不计算什么：',
    coverage_line='它计算该行公布的税率和您输入的完税价格。不包含：反倾销与反补贴税、最低费用、该行指令代码中带有但未印出的费用，以及清关、仓储和报关代理费用。这些在此为未知，而非零。',
    ask_medical='产品上是否写明医疗用途？',
    ask_medical_yes='是，写明医疗用途',
    ask_medical_no='不，普通用途',
    broker_only='此处无法添加：这些文字符合多个公布税则行且税率不同，我们不会替您选择。请把清单交给报关行。',
    ask_medical_unsure='我不知道',
    su_candidate_title='有条件的候选行，未适用',
    su_candidate_body='该行只对符合其描述所述医疗用品的货物适用这些税率。您的回答是您对产品的说明，不是证明，因此税率不适用，该行的任何内容都不会进入清单。',
    su_needs='该行需要什么：能证明货物就是描述所指物品的文件。本页不核验这些文件，由海关官员决定是否足够。',
    su_broker='请将该行和您的文件交给报关行，或按上方的普通行申报进口。',
    su_answered_yes='您说该产品用于医疗。这里只把它记录为您对产品的说明，不是证明，所以上方显示的仍是普通税率。',
    su_answered_no='您说是普通用途，因此医疗行已被排除。上方内容没有变化。',
    su_answered_unsure='未记录回答。在有人能证明货物就是所描述的物品之前，医疗行一直是候选。',
    su_undo='更改此回答',
    su_applied_body='本次解读指向 {code}，因为您的话说该货物用于医疗。这是您对产品的说法，不是它属于该行所述物品的证明，因此税率不适用，也不会添加任何内容。请去掉这一说法重新描述产品，或将该行和文件交给报关行。',
    su_no_add='该行是有条件的候选：其税率只适用于其描述所指的货物，本页没有相关证明。它不会加入清单。请交给报关行。',
    su_published_prefix='该行公布的税率，未适用：',
    sheet_none='本次解读没有未完成的事项。',
))

# --- ProCAD page copy, the owner's corrected strings for all eight languages ---
# units_line and reset_btn are the page markup; reset is the announcement; the rest are read by procad.js.
I18N['procad']['en'].update(dict(
    units='the file’s own — an STL carries no unit, so these are model units, not millimetres, unless the file declares them',
    reset='Reset view and slice',
    reset_done='View and slice reset.',
    verify='Run the benchmark on known shapes',
    verify_title='Benchmark: shapes with an exact answer',
    verify_note="This tests the page's own arithmetic against two shapes whose answer is exact: a 20 mm cube and a 10 mm sphere. It says nothing about the accuracy of a file you open.",
    scale_small='This mesh measures {x} mm across, which usually means it is in metres rather than millimetres. The numbers here are in the units the file carries, not millimetres of a tooth.',
    scale_large='This mesh measures {x} mm across, which is larger than any dental part; check whether the file is in another unit.',
    export_units='Units: the file’s own. An STL carries no unit, so these numbers are model units, not millimetres, unless the file declares them; a mesh modelled in another unit gives wrong areas and volumes.',
    export_bench='Arithmetic benchmark: checked separately on a 20 mm cube and a 10 mm sphere, where the answer is exact. That checks the page, not this file.',
))
I18N['procad']['ar'].update(dict(
    units='وحدات الملف نفسه — ملف STL مفيهوش وحدة، فالأرقام دي وحدات النموذج مش ملليمترات، إلا لو الملف بيعلن وحدته',
    reset='أعد الضبط للعرض والقطع',
    reset_done='اترجع العرض والقطع.',
    verify='شغّل المقارنة على أشكال معروفة',
    verify_title='مقارنة: أشكال إجابتها مضبوطة',
    verify_note='ده بيختبر حساب الصفحة نفسها على شكلين إجابتهم مضبوطة: مكعب ٢٠ مم وكورة نصف قطرها ١٠ مم. مش بيقول حاجة عن دقة أي ملف تفتحه.',
    scale_small='المجسم ده أكبر عرض فيه {x} مم، وده غالبًا معناه إن الملف بالمتر مش بالمليمتر. الأرقام هنا بالوحدة اللي في الملف، مش بمليمترات سنة.',
    scale_large='المجسم ده أكبر عرض فيه {x} مم، وده أكبر من أي جزء من الأسنان؛ شوف إذا كان الملف بوحدة تانية.',
    export_units='الوحدات: وحدات الملف نفسه. ملف STL مفيهوش وحدة، فالأرقام دي وحدات النموذج مش ملليمترات، إلا لو الملف بيعلن وحدته؛ وأي مجسم معمول بوحدة تانية هيطلع مساحات وأحجام غلط.',
    export_bench='مقارنة الحساب: معمولة بشكل منفصل على مكعب ٢٠ مم وكورة نصف قطرها ١٠ مم، إجابتهم مضبوطة. ده بيختبر الصفحة، مش الملف ده.',
))
I18N['procad']['de'].update(dict(
    units='die der Datei — eine STL-Datei trägt keine Einheit, also sind das Modelleinheiten, keine Millimeter, sofern die Datei sie nicht angibt',
    reset='Ansicht und Schnitt zurücksetzen',
    reset_done='Ansicht und Schnitt zurückgesetzt.',
    verify='Den Benchmark an bekannten Formen laufen lassen',
    verify_title='Benchmark: Formen mit exaktem Ergebnis',
    verify_note='Das prüft die Rechnung der Seite selbst an zwei Formen mit exaktem Ergebnis: ein Würfel mit 20 mm Kantenlänge und eine Kugel mit 10 mm Radius. Über die Genauigkeit einer Datei, die du öffnest, sagt es nichts.',
    scale_small='Dieses Netz misst {x} mm in der größten Ausdehnung. Das heißt meist, es ist in Metern statt in Millimetern modelliert. Die Zahlen hier stehen in den Einheiten der Datei, nicht in Millimetern eines Zahns.',
    scale_large='Dieses Netz misst {x} mm in der größten Ausdehnung und ist damit größer als jedes Zahnteil; prüfe, ob die Datei in einer anderen Einheit vorliegt.',
    export_units='Einheiten: die der Datei. Eine STL-Datei trägt keine Einheit, also sind diese Zahlen Modelleinheiten, keine Millimeter, sofern die Datei sie nicht angibt; ein in einer anderen Einheit modelliertes Netz ergibt falsche Flächen und Volumen.',
    export_bench='Rechen-Benchmark: getrennt geprüft an einem 20-mm-Würfel und einer Kugel mit 10 mm Radius, wo das Ergebnis exakt ist. Das prüft die Seite, nicht diese Datei.',
))
I18N['procad']['es'].update(dict(
    units='las del propio archivo — un STL no trae unidad, así que son unidades del modelo, no milímetros, salvo que el archivo las declare',
    reset='Reiniciar la vista y el corte',
    reset_done='Vista y corte reiniciados.',
    verify='Ejecutar la prueba con formas conocidas',
    verify_title='Prueba: formas con respuesta exacta',
    verify_note='Esto prueba el cálculo de la propia página con dos formas cuya respuesta es exacta: un cubo de 20 mm de lado y una esfera de 10 mm de radio. No dice nada sobre la exactitud de un archivo que abras.',
    scale_small='Esta malla mide {x} mm en su mayor dimensión, lo que suele significar que está en metros y no en milímetros. Las cifras de aquí están en las unidades del archivo, no en milímetros de un diente.',
    scale_large='Esta malla mide {x} mm en su mayor dimensión, más que cualquier pieza dental; comprueba si el archivo está en otra unidad.',
    export_units='Unidades: las del propio archivo. Un STL no trae unidad, así que estas cifras son unidades del modelo, no milímetros, salvo que el archivo las declare; una malla modelada en otra unidad da áreas y volúmenes erróneos.',
    export_bench='Prueba aritmética: comprobada aparte con un cubo de 20 mm y una esfera de 10 mm de radio, donde la respuesta es exacta. Eso prueba la página, no este archivo.',
))
I18N['procad']['fr'].update(dict(
    units="celles du fichier — un STL ne porte pas d’unité, donc ce sont des unités du modèle, pas des millimètres, sauf si le fichier les déclare",
    reset='Réinitialiser la vue et la coupe',
    reset_done='Vue et coupe réinitialisées.',
    verify='Lancer le test sur des formes connues',
    verify_title='Test : formes à résultat exact',
    verify_note="Ceci teste le calcul de la page sur deux formes dont le résultat est exact : un cube de 20 mm de côté et une sphère de 10 mm de rayon. Cela ne dit rien de la précision d'un fichier que vous ouvrez.",
    scale_small="Ce maillage mesure {x} mm dans sa plus grande dimension, ce qui veut dire en général qu'il est en mètres et non en millimètres. Les chiffres ici sont dans l'unité du fichier, pas en millimètres d'une dent.",
    scale_large="Ce maillage mesure {x} mm dans sa plus grande dimension, plus grand que n'importe quelle pièce dentaire ; vérifiez si le fichier est dans une autre unité.",
    export_units="Unités : celles du fichier. Un STL ne porte pas d’unité, donc ces chiffres sont des unités du modèle, pas des millimètres, sauf si le fichier les déclare ; un maillage modélisé dans une autre unité donne des surfaces et des volumes faux.",
    export_bench='Test arithmétique : vérifié séparément sur un cube de 20 mm et une sphère de 10 mm de rayon, où le résultat est exact. Cela teste la page, pas ce fichier.',
))
I18N['procad']['ru'].update(dict(
    units='единицы самого файла — STL не несёт единицы, поэтому это единицы модели, а не миллиметры, если файл их не объявляет',
    reset='Сбросить вид и срез',
    reset_done='Вид и срез сброшены.',
    verify='Запустить проверку на известных формах',
    verify_title='Проверка: формы с точным ответом',
    verify_note='Это проверяет собственный расчёт страницы на двух формах с точным ответом: куб с ребром 20 мм и сфера радиусом 10 мм. О точности файла, который вы откроете, это не говорит ничего.',
    scale_small='Наибольший размер этой сетки — {x} мм, и это обычно значит, что она в метрах, а не в миллиметрах. Числа здесь в тех единицах, что в файле, а не в миллиметрах зуба.',
    scale_large='Наибольший размер этой сетки — {x} мм, это больше любой зубной детали; проверьте, не в другой ли единице файл.',
    export_units='Единицы: единицы самого файла. STL не несёт единицы, поэтому эти числа — единицы модели, а не миллиметры, если файл их не объявляет; сетка, построенная в другой единице, даст неверные площади и объёмы.',
    export_bench='Проверка арифметики: отдельно, на кубе с ребром 20 мм и сфере радиусом 10 мм, где ответ точный. Это проверяет страницу, а не этот файл.',
))
I18N['procad']['hi'].update(dict(
    units='फ़ाइल की अपनी इकाइयाँ — STL में कोई इकाई नहीं होती, इसलिए ये मॉडल इकाइयाँ हैं, मिलीमीटर नहीं, जब तक फ़ाइल इकाई न बताए',
    reset='दृश्य और कट रीसेट करें',
    reset_done='दृश्य और कट रीसेट हो गए।',
    verify='ज्ञात आकृतियों पर बेंचमार्क चलाएँ',
    verify_title='बेंचमार्क: जिन आकृतियों का उत्तर सटीक है',
    verify_note='यह पृष्ठ के अपने गणित को दो आकृतियों पर जाँचता है जिनका उत्तर सटीक है: 20 मिमी का घन और 10 मिमी त्रिज्या का गोला। आप जो फ़ाइल खोलते हैं उसकी सटीकता के बारे में यह कुछ नहीं कहता।',
    scale_small='इस मेश का सबसे बड़ा फैलाव {x} मिमी है, जिसका आम मतलब है कि यह मीटर में है, मिलीमीटर में नहीं। यहाँ के अंक फ़ाइल की इकाई में हैं, दाँत के मिलीमीटर में नहीं।',
    scale_large='इस मेश का सबसे बड़ा फैलाव {x} मिमी है, जो किसी भी दंत भाग से बड़ा है; देखें कि फ़ाइल किसी दूसरी इकाई में तो नहीं।',
    export_units='इकाइयाँ: फ़ाइल की अपनी। STL में कोई इकाई नहीं होती, इसलिए ये संख्याएँ मॉडल इकाइयाँ हैं, मिलीमीटर नहीं, जब तक फ़ाइल इकाई न बताए; किसी और इकाई में बना मेश ग़लत क्षेत्रफल और आयतन देगा।',
    export_bench='गणित का बेंचमार्क: 20 मिमी के घन और 10 मिमी त्रिज्या के गोले पर अलग से जाँचा गया, जहाँ उत्तर सटीक है। यह पृष्ठ को जाँचता है, इस फ़ाइल को नहीं।',
))
I18N['procad']['zh-hans'].update(dict(
    units='文件自带的单位 — STL 不带单位，所以这些是模型单位，不是毫米，除非文件自行声明',
    reset='重置视图和切片',
    reset_done='视图和切片已重置。',
    verify='在已知形状上运行基准检验',
    verify_title='基准：答案精确的形状',
    verify_note='这项检验用两个答案精确的形状来测试页面自身的计算：边长 20 毫米的立方体和半径 10 毫米的球。它并不说明你打开的文件有多准确。',
    scale_small='这个网格最大尺寸为 {x} 毫米，通常说明文件用的是米而不是毫米。这里的数字用的是文件自带的单位，不是牙齿的毫米。',
    scale_large='这个网格最大尺寸为 {x} 毫米，比任何牙科部件都大；请检查文件是否用了别的单位。',
    export_units='单位：文件自带的单位。STL 不带单位，所以这些数值是模型单位，不是毫米，除非文件自行声明；用其他单位建模的网格会得出错误的面积和体积。',
    export_bench='算术基准：另在边长 20 毫米的立方体和半径 10 毫米的球上检验，答案精确。这检验的是页面，不是这个文件。',
))


# --- ProCAD integrity gate copy, the owner's ten keys in all eight languages ---
I18N['procad']['en'].update(dict(
    vol_withheld='withheld',
    ang_label='Angulation',
    ang_reason='Angulation is not reported from this model: the mesh here is an example or comes from two radiographs, and neither carries a calibrated orientation, so an angulation figure would be invented. It is left out, not estimated.',
    export_slice_withheld='The section at the slice was withheld: the contour did not close, so its area and perimeter are not measurements of this mesh.',
    mesh_unchecked='too many facets to check · volume withheld',
    mesh_duplicate_one='repeated facet · volume withheld',
    mesh_duplicate='repeated facets · volume withheld',
    mesh_nonmanifold_one='edge shared by more than two facets · volume withheld',
    mesh_nonmanifold='edges shared by more than two facets · volume withheld',
    mesh_winding_one='edge wound the same way twice · volume withheld',
    mesh_winding='edges wound the same way twice · volume withheld',
    mesh_open_one='open edge · volume withheld',
    mesh_open='open edges · volume withheld',
))
I18N['procad']['ar'].update(dict(
    vol_withheld='محجوب',
    ang_label='زاوية الميل',
    ang_reason='زاوية الميل مش بتتحسب من النموذج ده: المجسم هنا إما مثال أو جاي من صورتين أشعة، ومفيش فيهم اتجاه معاير، فأي رقم لزاوية الميل يبقى مُختلَق. بنسيبها من غير رقم، مش بنقدّرها.',
    export_slice_withheld='المقطع عند الارتفاع ده محجوب: الكونتور مقفلش، فمساحته ومحيطه مش قياسات للمجسم ده.',
    mesh_unchecked='مثلثات أكتر من اللازم للفحص · الحجم والمساحة محجوبين',
    mesh_duplicate_one='وش مثلث مكرر · الحجم والمساحة محجوبين',
    mesh_duplicate='أوش مثلثات مكررة · الحجم والمساحة محجوبين',
    mesh_nonmanifold_one='ضلع مشترك في أكتر من وشّين · الحجم والمساحة محجوبين',
    mesh_nonmanifold='ضلوع مشتركة في أكتر من وشّين · الحجم والمساحة محجوبين',
    mesh_winding_one='ضلع متلف لفّة واحدة مرتين · الحجم والمساحة محجوبين',
    mesh_winding='ضلوع متلفة لفّة واحدة مرتين · الحجم والمساحة محجوبين',
    mesh_open_one='ضلع مفتوح · الحجم والمساحة محجوبين',
    mesh_open='ضلوع مفتوحة · الحجم والمساحة محجوبين',
))
I18N['procad']['de'].update(dict(
    vol_withheld='zurückgehalten',
    ang_label='Angulation',
    ang_withheld='zurückgehalten', ang_reason='Die Angulation wird aus diesem Modell nicht berichtet: Das Netz hier ist ein Beispiel oder stammt aus zwei Röntgenaufnahmen, und keines von beiden trägt eine kalibrierte Orientierung, eine Angulationszahl wäre erfunden. Sie wird weggelassen, nicht geschätzt.',
    export_slice_withheld='Der Schnitt auf dieser Höhe wurde zurückgehalten: Die Kontur hat sich nicht geschlossen, daher sind Fläche und Umfang keine Maße dieses Netzes.',
    mesh_unchecked='zu viele Facetten zum Prüfen · Volumen und Fläche zurückgehalten',
    mesh_duplicate_one='wiederholte Facette · Volumen und Fläche zurückgehalten',
    mesh_duplicate='wiederholte Facetten · Volumen und Fläche zurückgehalten',
    mesh_nonmanifold_one='Kante von mehr als zwei Facetten geteilt · Volumen und Fläche zurückgehalten',
    mesh_nonmanifold='Kanten von mehr als zwei Facetten geteilt · Volumen und Fläche zurückgehalten',
    mesh_winding_one='Kante zweimal gleich herum · Volumen und Fläche zurückgehalten',
    mesh_winding='Kanten zweimal gleich herum · Volumen und Fläche zurückgehalten',
    mesh_open_one='offene Kante · Volumen und Fläche zurückgehalten',
    mesh_open='offene Kanten · Volumen und Fläche zurückgehalten',
))
I18N['procad']['es'].update(dict(
    vol_withheld='no mostrado',
    ang_label='Angulación',
    ang_withheld='no mostrado', ang_reason='La angulación no se informa desde este modelo: la malla aquí es un ejemplo o viene de dos radiografías, y ninguna de las dos lleva una orientación calibrada, así que una cifra de angulación sería inventada. Se omite, no se estima.',
    export_slice_withheld='La sección en ese corte se ha omitido: el contorno no se cerró, así que su área y su perímetro no son medidas de esta malla.',
    mesh_unchecked='demasiadas facetas para comprobar · volumen y superficie no mostrados',
    mesh_duplicate_one='faceta repetida · volumen y superficie no mostrados',
    mesh_duplicate='facetas repetidas · volumen y superficie no mostrados',
    mesh_nonmanifold_one='arista compartida por más de dos facetas · volumen y superficie no mostrados',
    mesh_nonmanifold='aristas compartidas por más de dos facetas · volumen y superficie no mostrados',
    mesh_winding_one='arista recorrida dos veces en el mismo sentido · volumen y superficie no mostrados',
    mesh_winding='aristas recorridas dos veces en el mismo sentido · volumen y superficie no mostrados',
    mesh_open_one='arista abierta · volumen y superficie no mostrados',
    mesh_open='aristas abiertas · volumen y superficie no mostrados',
))
I18N['procad']['fr'].update(dict(
    vol_withheld='non affiché',
    ang_label='Angulation',
    ang_withheld='non affiché', ang_reason='L’angulation n’est pas rapportée depuis ce modèle : le maillage ici est un exemple ou vient de deux radiographies, et ni l’un ni l’autre ne porte une orientation calibrée, donc un chiffre d’angulation serait inventé. Il est omis, pas estimé.',
    export_slice_withheld='La section à cette hauteur n’est pas affichée : le contour ne s’est pas fermé, donc son aire et son périmètre ne sont pas des mesures de ce maillage.',
    mesh_unchecked='trop de facettes pour vérifier · volume et surface non affichés',
    mesh_duplicate_one='facette répétée · volume et surface non affichés',
    mesh_duplicate='facettes répétées · volume et surface non affichés',
    mesh_nonmanifold_one='arête partagée par plus de deux facettes · volume et surface non affichés',
    mesh_nonmanifold='arêtes partagées par plus de deux facettes · volume et surface non affichés',
    mesh_winding_one='arête parcourue deux fois dans le même sens · volume et surface non affichés',
    mesh_winding='arêtes parcourues deux fois dans le même sens · volume et surface non affichés',
    mesh_open_one='arête ouverte · volume et surface non affichés',
    mesh_open='arêtes ouvertes · volume et surface non affichés',
))
I18N['procad']['ru'].update(dict(
    vol_withheld='не показан',
    ang_label='Угол наклона',
    ang_withheld='не показан', ang_reason='Угол наклона по этой модели не сообщается: сетка здесь либо пример, либо получена из двух рентгеновских снимков, и ни то, ни другое не несёт калиброванной ориентации, поэтому цифра угла была бы выдумана. Он опущен, а не оценён.',
    export_slice_withheld='Сечение на этой высоте не показано: контур не замкнулся, поэтому его площадь и периметр не являются измерениями этой сетки.',
    mesh_unchecked='слишком много граней для проверки · объём и площадь не показаны',
    mesh_duplicate_one='повторяющаяся грань · объём и площадь не показаны',
    mesh_duplicate='повторяющиеся грани · объём и площадь не показаны',
    mesh_nonmanifold_one='ребро принадлежит более чем двум граням · объём и площадь не показаны',
    mesh_nonmanifold='рёбра принадлежат более чем двум граням · объём и площадь не показаны',
    mesh_winding_one='ребро дважды в одном направлении · объём и площадь не показаны',
    mesh_winding='рёбра дважды в одном направлении · объём и площадь не показаны',
    mesh_open_one='открытое ребро · объём и площадь не показаны',
    mesh_open='открытые рёбра · объём и площадь не показаны',
))
I18N['procad']['hi'].update(dict(
    vol_withheld='नहीं दिखाया गया',
    ang_label='कोण',
    ang_withheld='नहीं दिखाया गया', ang_reason='इस मॉडल से कोण नहीं बताया जाता: यहाँ का मेश या तो उदाहरण है या दो रेडियोग्राफ़ से बना है, और इनमें से किसी में भी कैलिब्रेटेड दिशा नहीं है, इसलिए कोण का कोई आंकड़ा गढ़ा हुआ होगा। इसे छोड़ा गया है, अनुमान नहीं लगाया गया।',
    export_slice_withheld='इस ऊँचाई पर काटा गया भाग नहीं दिखाया गया: कंटूर बंद नहीं हुआ, इसलिए उसका क्षेत्रफल और परिमाप इस मेश के माप नहीं हैं।',
    mesh_unchecked='जाँच के लिए बहुत अधिक फलक · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
    mesh_duplicate_one='दोहराया फलक · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
    mesh_duplicate='दोहराए फलक · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
    mesh_nonmanifold_one='दो से अधिक फलकों में साझा कोर · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
    mesh_nonmanifold='दो से अधिक फलकों में साझा कोरें · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
    mesh_winding_one='एक ही दिशा में दो बार कोर · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
    mesh_winding='एक ही दिशा में दो बार कोरें · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
    mesh_open_one='खुला कोर · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
    mesh_open='खुले कोर · आयतन और पृष्ठ क्षेत्रफल नहीं दिखाए गए',
))
I18N['procad']['zh-hans'].update(dict(
    vol_withheld='未显示',
    ang_label='角度',
    ang_withheld='未显示', ang_reason='本模型不报告角度：这里的网格是示例，或来自两张 X 光片，两者都没有经过校准的朝向，因此任何角度数值都是编造的。这里留空，不做估算。',
    export_slice_withheld='该高度处的截面未显示：轮廓没有闭合，因此它的面积和周长不是这个网格的测量值。',
    mesh_unchecked='三角面过多，未检查 · 体积和表面积未显示',
    mesh_duplicate_one='重复的三角面 · 体积和表面积未显示',
    mesh_duplicate='重复的三角面 · 体积和表面积未显示',
    mesh_nonmanifold_one='被两个以上三角面共用的边 · 体积和表面积未显示',
    mesh_nonmanifold='被两个以上三角面共用的边 · 体积和表面积未显示',
    mesh_winding_one='同向重复的边 · 体积和表面积未显示',
    mesh_winding='同向重复的边 · 体积和表面积未显示',
    mesh_open_one='开口边 · 体积和表面积未显示',
    mesh_open='开口边 · 体积和表面积未显示',
))

# What was read from a link, printed above everything that rests on it. The API
# returns the title, the brand, the price or its absence, the rung that read the
# page and the time; these are the sentences the page prints for them.
I18N['customs']['en'].update(dict(
    read_title='What was read from the page',
    read_brand='Brand on the page: {brand}',
    read_price='The page printed {price}, used as the invoice value.',
    read_price_other='The page printed {price}, which is not in EGP, so no customs value was taken from it.',
    read_price_none='The page printed no price, so no customs value was taken from it.',
    read_source_plain='Read from the page itself by this site, not from a search result.',
    read_source_reader='The page would not open directly, so it was read through a text reader.',
    read_source_browser='The page needed a browser to render, so it was read that way.',
    read_when='Read {when}.',
    read_check='This is what the line was worked out from. If the title is not your item, paste the title from the page and it will be read again.',
    read_url='The page itself',
))
I18N['customs']['ar'].update(dict(
    read_title='اللي اتقرا من الصفحة',
    read_brand='الماركة على الصفحة: {brand}',
    read_price='الصفحة كتبت {price}، واتاخد كقيمة الفاتورة.',
    read_price_other='الصفحة كتبت {price}، وهي مش بالجنيه المصري، فمفيش قيمة جمركية اتاخدت منها.',
    read_price_none='الصفحة مفيش فيها سعر، فمفيش قيمة جمركية اتاخدت منها.',
    read_source_plain='اتقرت من الصفحة نفسها عن طريق الموقع ده، مش من نتيجة بحث.',
    read_source_reader='الصفحة ما فتحتش مباشرة، فاتقرت عن طريق قارئ نصوص.',
    read_source_browser='الصفحة احتاجت متصفح عشان تتعرض، فاتقرت بالطريقة دي.',
    read_when='اتقرت {when}.',
    read_check='ده اللي البند اتحسب منه. لو العنوان مش منتجك، الزق عنوان الصفحة وهيتقرا تاني.',
    read_url='الصفحة نفسها',
))
I18N['customs']['es'].update(dict(
    read_title='Lo que se leyó de la página',
    read_brand='Marca en la página: {brand}',
    read_price='La página mostraba {price}; se usa como valor de factura.',
    read_price_other='La página mostraba {price}, que no está en EGP, así que no se tomó ningún valor en aduana.',
    read_price_none='La página no mostraba precio, así que no se tomó ningún valor en aduana.',
    read_source_plain='Leído de la página por este sitio, no de un resultado de búsqueda.',
    read_source_reader='La página no se abrió directamente, así que se leyó con un lector de texto.',
    read_source_browser='La página necesitó un navegador para mostrarse, y así se leyó.',
    read_when='Leído el {when}.',
    read_check='Esto es de lo que se calculó la línea. Si el título no es tu artículo, pega el título de la página y se leerá otra vez.',
    read_url='La página',
))
I18N['customs']['de'].update(dict(
    read_title='Was von der Seite gelesen wurde',
    read_brand='Marke auf der Seite: {brand}',
    read_price='Die Seite nannte {price}; das wird als Rechnungswert verwendet.',
    read_price_other='Die Seite nannte {price}, nicht in EGP, daher wurde kein Zollwert daraus übernommen.',
    read_price_none='Die Seite nannte keinen Preis, daher wurde kein Zollwert daraus übernommen.',
    read_source_plain='Von dieser Seite selbst gelesen, nicht aus einem Suchergebnis.',
    read_source_reader='Die Seite ließ sich nicht direkt öffnen und wurde über einen Textleser gelesen.',
    read_source_browser='Die Seite brauchte einen Browser zur Darstellung und wurde so gelesen.',
    read_when='Gelesen am {when}.',
    read_check='Daraus wurde die Position ermittelt. Wenn der Titel nicht Ihre Ware ist, fügen Sie den Titel der Seite ein; er wird erneut gelesen.',
    read_url='Die Seite selbst',
))
I18N['customs']['fr'].update(dict(
    read_title='Ce qui a été lu sur la page',
    read_brand='Marque sur la page : {brand}',
    read_price='La page affichait {price} ; c’est utilisé comme valeur de facture.',
    read_price_other='La page affichait {price}, qui n’est pas en EGP : aucune valeur en douane n’en a été tirée.',
    read_price_none='La page n’affichait pas de prix : aucune valeur en douane n’en a été tirée.',
    read_source_plain='Lu sur la page elle-même par ce site, pas depuis un résultat de recherche.',
    read_source_reader='La page ne s’ouvrait pas directement ; elle a été lue par un lecteur de texte.',
    read_source_browser='La page nécessitait un navigateur pour s’afficher ; elle a été lue ainsi.',
    read_when='Lu le {when}.',
    read_check='C’est à partir de cela que la ligne a été établie. Si le titre n’est pas votre article, collez le titre de la page et il sera relu.',
    read_url='La page elle-même',
))
I18N['customs']['ru'].update(dict(
    read_title='Что прочитано со страницы',
    read_brand='Бренд на странице: {brand}',
    read_price='На странице указано {price}; это взято как стоимость по счёту.',
    read_price_other='На странице указано {price}, но не в EGP, поэтому таможенная стоимость из неё не взята.',
    read_price_none='На странице нет цены, поэтому таможенная стоимость из неё не взята.',
    read_source_plain='Прочитано с самой страницы этим сайтом, а не из результатов поиска.',
    read_source_reader='Страница не открылась напрямую, поэтому прочитана через текстовый читатель.',
    read_source_browser='Странице нужен браузер для отображения, так она и прочитана.',
    read_when='Прочитано {when}.',
    read_check='Из этого определена позиция. Если заголовок не ваш товар, вставьте заголовок страницы, и он будет прочитан снова.',
    read_url='Сама страница',
))
I18N['customs']['hi'].update(dict(
    read_title='पेज से क्या पढ़ा गया',
    read_brand='पेज पर ब्रांड: {brand}',
    read_price='पेज पर {price} लिखा था; इसे चालान मूल्य माना गया है।',
    read_price_other='पेज पर {price} लिखा था, जो EGP में नहीं है, इसलिए इससे कोई सीमा शुल्क मूल्य नहीं लिया गया।',
    read_price_none='पेज पर कोई कीमत नहीं थी, इसलिए इससे कोई सीमा शुल्क मूल्य नहीं लिया गया।',
    read_source_plain='यह इस साइट द्वारा पेज से ही पढ़ा गया है, खोज परिणाम से नहीं।',
    read_source_reader='पेज सीधे नहीं खुला, इसलिए इसे टेक्स्ट रीडर से पढ़ा गया।',
    read_source_browser='पेज दिखाने के लिए ब्राउज़र चाहिए था, इसलिए उसी तरह पढ़ा गया।',
    read_when='{when} को पढ़ा गया।',
    read_check='इसी से यह पंक्ति निकाली गई है। अगर शीर्षक आपका सामान नहीं है, तो पेज का शीर्षक चिपकाएँ, वह फिर पढ़ा जाएगा।',
    read_url='पेज स्वयं',
))
I18N['customs']['zh-hans'].update(dict(
    read_title='从页面上读到的内容',
    read_brand='页面上的品牌：{brand}',
    read_price='页面上显示 {price}，已作为发票金额。',
    read_price_other='页面上显示 {price}，但不是 EGP，因此没有从中取用任何海关价值。',
    read_price_none='页面上没有价格，因此没有从中取用任何海关价值。',
    read_source_plain='由本站从页面本身读取，不是来自搜索结果。',
    read_source_reader='页面无法直接打开，因此通过文本读取器读取。',
    read_source_browser='页面需要浏览器渲染，因此按该方式读取。',
    read_when='读取于 {when}。',
    read_check='该行就是据此得出的。如果标题不是你要的商品，请粘贴页面上的标题，会重新读取。',
    read_url='页面本身',
))


# One numeral system, on every page, in every language that has its own digits.
# Mina's call on 17 December, made for the customs page: the interface prints
# Latin digits, so the Arabic prose does too, or a page argues with its own
# controls. The customs dictionaries were converted when he decided; this runs
# the same rule over every other Arabic dictionary at the end of the module,
# after all the per-language files have merged, so a string added tomorrow
# cannot drift back.
def _all_strings(value):
    """Every string in a structure of dicts, lists and tuples."""
    if isinstance(value, str):
        return _latin_digits(value)
    if isinstance(value, dict):
        return {k: _all_strings(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_all_strings(v) for v in value]
    if isinstance(value, tuple):
        return tuple(_all_strings(v) for v in value)
    return value


for _project in PROJECTS:
    _project['ar'] = _all_strings(_project['ar'])
HOME['ar'] = _all_strings(HOME['ar'])
SOURCES['ar'] = _all_strings(SOURCES['ar'])
for _key in list(I18N):
    if 'ar' in I18N[_key]:
        I18N[_key]['ar'] = _all_strings(I18N[_key]['ar'])
