# -*- coding: utf-8 -*-
"""German copy for the Atlas Workbench pages.

Same contract as atlas_es.py: the generator merges these dicts into the
structures it builds every language from, and the build fails if a key is
missing or left over. Terminology follows the German the retired customs demo
already shipped where it still describes today's product (Zollkompass,
Zollwert, Fracht, Versicherung, Zollanmeldung, Freigabe), and leaves out the
strings that described its simulated payment.
"""

NAV = dict(projects='Projekte', sources='Quellen', home='Startseite',
           theme='Design wechseln', skip='Zum Inhalt springen', back='Alle Projekte',
           about='Über dieses Werkzeug')

FOOTER = ('Funktionierende Werkzeuge von Mina Gayid. Mit keiner Behörde verbunden. '
          'Keine klinische Aussage, keine verbindliche Zollschätzung und keine Zahlung.')

CTA = {'homzdoctor': ('Fallservice öffnen', 'Anmeldung für Ärztinnen und Ärzte'),
       'procad': ('Zwei Röntgenbilder zu einer Form',)}

HOME = dict(title='Atlas Workbench · sechs Projekte auf einer Werkbank',
  desc='Sechs Projekte: fünf Werkzeuge, die ihre Arbeit auf der Seite selbst erledigen (Crossref-Suche, Protein-Einträge aus UniProt, strukturierte Fallaufnahme, 3D-Formbetrachter, Arbeitsblatt zum ägyptischen Zolltarif) und ein sechstes, DentaLoop, das sagt, dass es eine frühe Hülle ist.',
  h1='Sechs Projekte, alle früh, alle auf einer Werkbank.',
  lede='In einem Register suchen, einen Eintrag lesen, die Rechnung machen. Jedes Werkzeug arbeitet auf der Seite, mit Quelle und Grenzen auf dem Bildschirm.',
  p1='<b>3</b> Live-Quellen', p2='{NLANGS} Sprachen',
  list_h='Werkzeug wählen', open='Öffnen',
  more_h='Wie das gebaut ist', less_h='Was nicht gebaut ist',
  f1h='Quelle auf dem Bildschirm', f1p='Jede Zahl nennt das Register, aus dem sie kommt, mit dem Datum, an dem sie gelesen wurde.',
  f2h='Grenzen schriftlich', f2p='Jedes Werkzeug sagt, was es nicht tut. Die Zollseite nennt Ihnen keinen Zollbetrag.',
  f3h='Keine Sackgassen', f3p='Die Suche liefert Einträge, das Formular eine Zusammenfassung, der Betrachter Messwerte.',
  n1='<strong>Keine Zahlungen.</strong> Es gibt keine Kasse, kein Kartenformular und nirgends auf der Seite eine simulierte Freigabe.',
  n4='<strong>Keine Verbindung zum Staat.</strong> Atlas Workbench ist weder mit der ägyptischen Zollbehörde noch mit einer anderen öffentlichen Stelle verbunden.')

PROJECTS = {}

PROJECTS['innovator'] = dict(name='Innovator', cat='Recherche zum Stand der Technik',
  short='In sechs Publikationsindizes nach dem Stand der Technik suchen und das Wichtige in einer Akte sichern.',
  eyebrow='Stand der Technik', h1='Innovator',
  lede='Sechs Publikationsindizes durchsuchen, darunter das Register Crossref mit 189.934.018 Einträgen bei der Prüfung am 16. Dezember 2026, direkt von dieser Seite, die Liste nach Erscheinungsdatum eingrenzen und das Wichtige in einer Akte sichern, die Sie mitnehmen können.',
  tags=['Offene Quellen'],
  t=dict(demo_title='Recherche zum Stand der Technik', q_label='Thema oder Titel', q_ph='Gebäude mit passiver Kühlung',
     cut_label='Veröffentlicht bis', from_label='Veröffentlicht ab', optional='optional',
     examples='Beispielsuchen', ex1='Wasserstoffspeicher', ex2='Windturbinenblatt', ex3='Verschmutzung von Solarmodulen',
     search='Suchen', clear='Leeren', iv_field_note='Dieses Feld wird nicht an die Suchregister gesendet. Nach Ihrer Zustimmung und einem Generierungsauftrag leitet Atlas es als Teil der Modellanfrage weiter.', iv_disclose='Nach Ihrer Zustimmung und dem Absenden können Ihre Frage, der Gesprächsverlauf, der Erfindungsentwurf bei einer Überarbeitung, der Feldtext, ausgewählte Titel, DOI- oder arXiv-Kennungen, Kurzfassungen und lesbare Textauszüge einschließlich aus PDF extrahierter Texte über Atlas an Groq oder Cloudflare Workers AI gelangen. Für Illustrationen kann eine aus dem Konzept abgeleitete Texteingabe an Cloudflare Workers AI, Pollinations oder einen Hugging Face Space gesendet werden; Bilder können zwischengespeichert werden. Keine vertraulichen oder personenbezogenen Inhalte eingeben.', iv_consent='Ich verstehe, was gesendet wird',
     mode_label='Suchen in', mode_bib='Titel, Autor oder Zeitschrift', mode_title='Nur Titel',
     type_label='Eintragstyp', type_any='Alle Typen',
     type_journal='Zeitschriftenartikel', type_proc='Konferenzbeitrag', type_chapter='Buchkapitel', type_preprint='Preprint',
     sort_label='Sortieren nach', sort_new='Neueste zuerst', sort_old='Älteste zuerst', sort_rel='Relevanz', sort_cited='Meistzitiert',
     rows_label='Treffer pro Suche', rows_20='20', rows_50='50', rows_100='100', tabs_label='Bereiche von Innovator', tab_sources='Quellen', tab_chat='Gespräch', tab_studio='Studio', tk_clear='Löschen', retry='Erneut versuchen',
     log_title='Suchprotokoll', log_hint='Jede Suche wird hier festgehalten, damit die Akte zeigt, wie jeder Eintrag gefunden wurde.',
     log_copy='Protokoll kopieren', log_clear='Protokoll leeren', download_btn='.txt herunterladen', csv='CSV herunterladen', ris='.ris herunterladen',
     idle='Thema eingeben oder ein Beispiel wählen.', dossier='Akte', copy_btn='Akte kopieren', empty='Akte leeren',
     opts='Optionen', opts_note='Daten, Typ, Sortierung',
     pd_title='Patententwurf', pd_note='Beschreiben Sie die Erfindung in ein bis zwei Sätzen. Das Modell schreibt einen ersten Anspruchssatz, auf Englisch, den Sie prüfen.',
     pd_cut='Das Modell endet an seiner Token-Grenze, deshalb bleibt der letzte Satz unvollständig.',
     pd_rule='Das Modell liest nur Englisch. Schreiben Sie die Beschreibung auf Englisch; der Entwurf kommt auf Englisch zurück.',
     pd_label='Was macht sie? (auf Englisch schreiben)', pd_ph='A solar dryer with a passive air channel and a chimney that sets the flow',
     pd_run='Entwurf schreiben', pd_clear='Leeren',
     pd_legal='Ein Entwurf zur Prüfung durch einen Menschen. Keine Anmeldung, keine Neuheitsrecherche und keine Rechtsberatung. Das Modell wurde nur mit englischen Patenten trainiert, deshalb sind Beschreibung und Entwurf auf Englisch.'),
  notes=[('Was diese Seite tut', ['Durchsucht die öffentliche Crossref-Schnittstelle direkt aus Ihrem Browser und liefert bis zu 20 Einträge pro Suche.',
     'Filtert nach Erscheinungsdatum und Eintragstyp und sortiert nach neuesten, ältesten oder relevantesten Einträgen.',
     'Hält die gewählten Einträge in einer Akte in diesem Browser fest und protokolliert jede Suche, damit die Akte zeigt, wie jeder Eintrag gefunden wurde. Die Akte lässt sich als reiner Text kopieren und herunterladen, mit dem Protokoll am Ende.']),
    ('Was sie nicht tut', ['Sie ist kein Gutachten zur Neuheit oder Patentierbarkeit. Eine Suche ohne Treffer beweist nichts.',
     'Diese Seite durchsucht keine Patente. Das Nummernfeld in diesem Panel schlägt eine Nummer nach, die Sie schon haben.',
     'Die Akte liegt nur in diesem Browser. Wer die Seitendaten löscht, löscht sie mit.']),
    ('Woher die Daten kommen', ['Crossref REST-API, <a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>, ohne Schlüssel.',
     'Jeder Treffer verlinkt auf seinen DOI-Eintrag bei doi.org, also auf den Eintrag des Verlags selbst.'])])

I18N = {}

I18N['innovator'] = dict(searching='Crossref wird durchsucht…', results='{n} Einträge', none='Kein Eintrag passt. Versuchen Sie ein weiteres Thema oder einen größeren Datumsbereich.',
   failed='Crossref hat nicht geantwortet. Prüfen Sie die Verbindung und versuchen Sie es erneut.', offline='Keine Verbindung. Crossref braucht das Netz.',
   dateorder='Das Startdatum liegt nach dem Enddatum.', attach='Zur Akte', added='In der Akte', remove='Entfernen',
   copy='Akte kopiert.', copyfail='Kopieren fehlgeschlagen. Markieren Sie den Text und kopieren Sie ihn von Hand.', dossier_empty='Die Akte ist noch leer.',
   took='{n} ms', download='Akte heruntergeladen.', downloadname='atlas-innovator-akte.txt',
   count='{n} in der Akte', need='Geben Sie zuerst ein Thema ein.', records='Einträge', absShow='Zusammenfassung', absHide='Weniger',
   log_title='Suchprotokoll', from_label='ab', cut_label='bis', mode_title='nur Titel', cited='{n} Mal zitiert',
   logcopy='Protokoll kopiert.', logclear='Protokoll geleert.', removed='Aus der Akte entfernt.', log_run='Erneut suchen',
   csvdone='Akte als CSV heruntergeladen.', csvname='atlas-innovator-akte.csv',
   risdone='Akte als RIS heruntergeladen.', risname='atlas-innovator-akte.ris',
   doi_found='Dieser DOI ist ein einzelner Eintrag und steht unten.',
   pd_need='Beschreiben Sie zuerst die Erfindung.', pd_writing='Entwurf wird geschrieben… {n} s', pd_waking='Das Modell wacht auf. Neuer Versuch in {n} s…',
   pd_ready='Entwurf fertig in {n} s.', pd_serving='Bereitgestellt von {s}.', pd_done='Prüfen Sie jeden Satz, bevor Sie ihn verwenden.',
   pd_english='Das Modell liest nur Englisch. Schreiben Sie die Beschreibung auf Englisch.', pd_long='Halten Sie die Beschreibung unter 4000 Zeichen.',
   pd_failed='Der Entwurf kam nicht zurück. Versuchen Sie es erneut.', pd_slow='Das Modell hat zu lange gebraucht. Versuchen Sie es erneut.',
   pd_offline='Keine Verbindung. Der Entwurf braucht das Netz.')

PROJECTS['genopedia'] = dict(name='GenoPedia', cat='Protein-Einträge',
  short='Durchsuchen Sie menschliche Proteine in UniProt und lesen Sie jeden Eintrag mit seiner experimentellen Struktur und seiner AlphaFold-Vorhersage nebeneinander.',
  eyebrow='Protein-Referenzen', h1='GenoPedia',
  lede='Durchsuchen Sie die geprüften Einträge menschlicher Proteine in UniProt von dieser Seite aus und lesen Sie jeden Eintrag mit seiner kanonischen Sequenz, seiner Transkriptkarte und, wo dieses Protein sie hat, der experimentellen Struktur aus der PDB und der AlphaFold-Vorhersage, nebeneinander gezeichnet und nie überlagert.',
  tags=['Live-Daten'],
  t=dict(demo_title='Protein-Suche', q_label='Protein, Gen oder Stichwort', q_ph='p53, Hämoglobin, Insulin',
     examples='Beispiele', search='Suchen', reviewed_only='Nur geprüft',
     idle='Suchen Sie nach Proteinname, Gen-Symbol oder Stichwort, oder fügen Sie einen Identifier wie P04637 ein.', rows_label='Treffer pro Suche',
     opts='Optionen', opts_note='nur geprüft'),
  notes=[('Was diese Seite tut', ['Fragt UniProt über eine kleine Funktion dieser Seite ab; Ihr Browser spricht nie direkt mit UniProt. Nur humane Einträge (Organismus 9606), standardmäßig geprüfte.',
     'Liest den Eintrag hier: Name, Gene, Organismus, Länge und Masse, die kanonische Sequenz, den experimentellen Eintrag aus der PDB mit Methode und Auflösung, die AlphaFold-Vorhersage mit ihrem mittleren pLDDT und die RefSeq-Transkriptkarte.',
     'Jeder Bereich verlinkt seinen eigenen Quelleneintrag. Die beiden Strukturbereiche sind in unabhängigen Maßstäben gezeichnet und nicht ausgerichtet, und die Seite sagt das darunter.']),
    ('Was sie nicht tut', ['Sie ist kein klinisches oder diagnostisches Werkzeug und sagt nichts über die Gesundheit einer Person aus.',
     'Sie sagt keine Struktur selbst voraus: die gezeigte Vorhersage stammt aus AlphaFold DB, veröffentlicht von EMBL-EBI und Google DeepMind. Sie interpretiert keine Varianten und ersetzt keinen genetischen Befund.',
     'UniProt aktualisiert seine Einträge laufend; das Datum der Abfrage steht auf dem Bildschirm.',
     'Die Zahlen auf dem Bildschirm zählen geprüfte menschliche Einträge, nicht alle Proteine in UniProt; ohne den Filter für geprüfte Einträge ändern sich die Zahlen.']),
    ('Woher die Daten kommen', ['UniProt REST-API, <a class="textlink" href="https://rest.uniprot.org/uniprotkb/P04637" rel="noopener">rest.uniprot.org</a>, ohne Schlüssel.',
     'Die Eintragsseiten auf uniprot.org führen die Kuratierungsgeschichte und die Zitate.',
        'Die experimentellen Koordinaten kommen aus der RCSB PDB, ein verlinkter Eintrag je Datensatz, das erste Modell der hinterlegten Ketten. Das AlphaFold-Modell wird aus dem RCSB-Spiegel von AlphaFold DB gelesen, CC BY 4.0.'])])

I18N['genopedia'] = dict(searching='UniProt wird durchsucht…', results='{n} humane Einträge',
   none='Kein humaner Eintrag passt. Versuchen Sie ein Gen-Symbol wie TP53.',
   none_ar='UniProt-Einträge sind auf Englisch verfasst. Versuchen Sie den englischen Proteinnamen, das Gen-Symbol oder einen Identifier wie P04637.',
   failed='UniProt hat nicht geantwortet. Prüfen Sie die Verbindung und versuchen Sie es erneut.', need='Geben Sie zuerst ein Protein oder ein Gen ein.',
   reviewed='Geprüft', unreviewed='Ungeprüft', length='{n} aa', open='Eintrag öffnen', genes='Gen', organism='Organismus',
   detail='Eintrag wird geladen…', detailfail='Der vollständige Eintrag wurde nicht geladen. Öffnen Sie den Eintrag auf uniprot.org.',
   function='Funktion', disease='Beteiligt an', location='Wo es vorkommt', sequence='Sequenz', refs='Wichtigste Literatur',
   nofield='Im Eintrag nicht angegeben', close='Schließen', detailShow='Eintrag lesen', subunit='Wirkt mit',
   tissue='Wo es exprimiert wird', ptm='Modifiziert durch', keywords='Stichwörter', cofactor='Braucht zum Arbeiten',
   induction='Wird angeschaltet durch', similarity='Familie', caution='Hinweis von UniProt', structures='Strukturen', more='+{n} weitere',
   copyseq='Sequenz kopieren', copied='Sequenz kopiert.', copyfail='Kopieren fehlgeschlagen.',
   fasta='FASTA herunterladen', fastadone='FASTA heruntergeladen.', retry='Erneut versuchen',
   offline='Keine Verbindung. UniProt braucht das Netz.', note_english='Der Eintragstext ist UniProts eigener englischer Text.',
   copyrec='Eintrag kopieren', rec_copied='Eintrag kopiert.', read_on='gelesen',
   reviewed_only='Nur geprüft', all_records='Auch ungeprüft', recent='Zuletzt',
   cmp_title='Mit einem anderen Eintrag vergleichen', cmp_label='Identifier', cmp_go='Vergleichen',
   cmp_need='Geben Sie einen Identifier zum Vergleichen ein.', cmp_fail='Dieser Eintrag wurde nicht geladen.',
   cmp_note='Das vergleicht die beiden Einträge. Es richtet ihre Sequenzen nicht aneinander aus.',
   cmp_gene='Gen', cmp_length='Länge', cmp_mass='Molekülmasse', cmp_da='{n} Da', cmp_status='Eintrag',
   cmp_function='Funktion', cmp_location='Wo es vorkommt', cmp_disease='Verknüpfte Krankheiten',
   cmp_struct='Bekannte Strukturen', cmp_pdb='{n} PDB')

PROJECTS['homzdoctor'] = dict(name='HomzDoctor', cat='Fallaufnahme',
  short='Ein Satz wird ein Fall: auf Warnzeichen geprüft, gelesen und einer Ärztin vorgelegt.',
  eyebrow='Ein Feld', h1='HomzDoctor',
  lede='Schreib in einem Satz, was los ist, in deinen eigenen Worten. Die Seite liest ihn, prüft ihn gegen eine feste Liste von Warnzeichen und baut den Fall, den eine Ärztin prüft. Bei einem Warnzeichen steht es oben, mit dem Weg zur nächsten Notaufnahme.',
  tags=['Ein Feld', 'Liest den Satz'],
  t=dict(app_note='Das Fallformular und die Seite für Behandelnde gibt es nur auf Englisch und Arabisch. Der Rest dieser Seite ist in deiner Sprache.', demo_title='Fallaufnahme', offline='offline · Muster',
     age_label='Altersgruppe', age1='0-1', age2='2-11', age3='12-17', age4='18-64', age5='65+',
     sex_label='Geschlecht', sex_f='Weiblich', sex_m='Männlich', sex_n='Keine Angabe',
     main_label='Hauptbeschwerde', main_ph='Knieschmerzen beim Treppensteigen', dur_label='Seit wann',
     choose='Bitte wählen', d1='Weniger als 24 Stunden', d2='1 bis 7 Tage', d3='1 bis 4 Wochen', d4='Länger als einen Monat',
     onset_label='Wie es begann', onset_sudden='Plötzlich', onset_gradual='Allmählich', sev_label='Wie stark',
     worse_label='Schlimmer bei', better_label='Besser bei', symptoms_label='Noch etwas dabei',
     sym1='Fieber', sym2='Husten', sym3='Schwellung', sym4='Hautausschlag', sym5='Schwindel', sym6='Erbrechen', sym7='Ungewöhnliche Müdigkeit',
     meds_label='Aktuelle Medikamente', meds_ph='Name, Dosis und wie oft, eines pro Zeile',
     allergy_label='Allergien', history_label='Dauerkrankungen',
     have_label='Was Sie schon haben', h1='Fotos', h2='Labor- oder Testergebnisse', h3='Eine Medikamentenliste', h4='Vorgeschichte',
     build='Zusammenfassung erstellen', reset='Zurücksetzen', out_title='Zusammenfassung zum Mitnehmen', copy='Zusammenfassung kopieren', print='Drucken',
     more='Mehr Angaben', more_note='Geschlecht, Symptome',
     save_case='Diesen Fall speichern', cases_title='Gespeicherte Fälle', cases_note='Nur in diesem Browser gespeichert, bis zu zehn Fälle. Beim Öffnen füllt sich das Formular erneut.', cases_download='Alle Fälle herunterladen'),
  notes=[('Was diese Seite tut', ['Macht aus den Antworten eine geordnete Zusammenfassung, die eine Praxis in wenigen Sekunden liest.',
     'Diese öffentliche Demo sendet den fiktiven Satz zur vorübergehenden Prüfung an den Server der Website. Sie speichert keinen Fall. Keine echten Patientendaten eingeben.',
     'Benennt, was noch fehlt, und endet mit den Fragen, die in die Sprechstunde gehören.',
     'Die öffentliche Demo speichert nach dem Schließen der Seite weder Entwürfe noch einen Fallverlauf.',
     'Druckt auf eine Seite für die Übergabe auf Papier.']),
    ('Was sie nicht tut', ['Sie diagnostiziert nicht, stuft die Schwere nicht ein und empfiehlt keine Behandlung. Auf dieser Seite steht keine klinische Aussage.',
     'Sie ist kein Medizinprodukt und kein Ersatz für den Arztbesuch.',
     'Der Beispielfall ist ein Muster; das Produkt ist das Formular.']),
    ('Woher die Daten kommen', ['Aus den Antworten, die Sie eingeben. Sonst nichts. Hinter dieser Seite steht kein externer Dienst.'])])

I18N['homzdoctor'] = dict(need='Wählen Sie zuerst eine Altersgruppe und eine Hauptbeschwerde.',
   built='Zusammenfassung erstellt. Nichts hat diese Seite verlassen.',
   copy='Zusammenfassung kopiert.', copyfail='Kopieren fehlgeschlagen. Markieren Sie den Text und kopieren Sie ihn von Hand.', reset='Geleert.',
   h_age='Altersgruppe', h_concern='Hauptbeschwerde', h_dur='Dauer', h_notes='Notizen',
   h_have='BEIGELEGT', h_missing='FEHLT NOCH', none='keine Angabe',
   sample='Zusammenfassung eines Musterfalls. Keine Diagnose und kein medizinischer Rat.',
   saved='Entwurf in diesem Gerät gespeichert.', restored='Entwurf aus diesem Gerät wiederhergestellt.',
   download='Zusammenfassung heruntergeladen.', downloadname='atlas-fall-zusammenfassung.txt',
   questions='Fragen für die Sprechstunde', sev_none='keine Angabe',
   h_reason='ANLASS DES BESUCHS', h_history='VORGESCHICHTE', h_onset='Beginn', h_sev='Stärke',
   h_worse='Schlimmer bei', h_better='Besser bei', h_symptoms='Weitere Symptome',
   h_meds='MEDIKAMENTE', h_allergy='ALLERGIEN', h_past='VORERKRANKUNGEN',
   q1='Was ist am wahrscheinlichsten los?', q2='Brauche ich eine Untersuchung, und welche?',
   q3='Was soll ich tun, wenn es vor dem nächsten Termin schlimmer wird?',
   open_case='Öffnen', remove='Entfernen', opened='Fall in diesem Gerät geöffnet.', case_removed='Fall entfernt.',
   need_build='Erstellen Sie zuerst die Zusammenfassung.', case_saved='Fall in diesem Gerät gespeichert.',
   case_saved_full='Fall gespeichert. Der älteste der zehn wurde entfernt, damit es zehn bleiben.',
   cases_empty='Noch keine gespeicherten Fälle.', cases_done='Fälle heruntergeladen.',
   cases_filename='atlas-homzdoctor-faelle.txt',
   cases_footer='Nur in einem Browser gespeichert. Keine Diagnose und kein medizinischer Rat.',
   hint_missing='Für die Zusammenfassung fehlt noch: {v}', hint_ready='Alles, was eine Zusammenfassung braucht, ist ausgefüllt.')

PROJECTS['procad'] = dict(name='ProCAD', cat='Messung aus zwei Röntgenbildern',
  short='Ein Dentalscan öffnen, oder das Beispiel nehmen, und hier vermessen.',
  eyebrow='Vermessung dentaler Netze', h1='ProCAD',
  lede='Eine Beispiel-Zahnkrone, die Sie mit dem Finger drehen können, mit Maßen direkt aus dem Netz. Das Netz wird im Browser erzeugt und ist als Beispiel gekennzeichnet.',
  tags=['3D im Browser'],
  t=dict(demo_title='Beispielnetz einer Krone', src='canvas 2D', badge='Beispielnetz',
     alt='Eine sich drehende dreidimensionale Beispiel-Zahnkrone',
     zoom='Zoom', m1='Kronenbreite', m2='Kronenhöhe', m3='Tiefe', m4='Dreiecke', m5='Netzvolumen', m6='Oberfläche', ang_label='Angulation', ang_withheld='zurückgehalten', ang_reason='Die Angulation wird aus diesem Modell nicht berichtet: Das Netz hier ist ein Beispiel oder stammt aus zwei Röntgenaufnahmen, und keines von beiden trägt eine kalibrierte Orientierung, eine Angulationszahl wäre erfunden. Sie wird weggelassen, nicht geschätzt.', unit_model='Modelleinheiten', unit_note='Modelleinheiten, keine Millimeter; dieses Netz hat keine absolute Größe.',
     reset='Ansicht und Schnitt zurücksetzen', spin='Automatisch drehen', hint='Ziehen zum Drehen, mit zwei Fingern oder dem Regler zoomen.',
     slice_label='Schnitthöhe', slice_exact='Oder eine Höhe in mm eingeben',
     slice_area='Fläche am Schnitt', slice_perim='Umfang am Schnitt', slice_wd='Breite × Tiefe am Schnitt',
     closed_label='Netz', units_label='Einheiten', units='die der Datei — eine STL-Datei trägt keine Einheit, also sind das Modelleinheiten, keine Millimeter, sofern die Datei sie nicht angibt', export='Maße herunterladen', export_why='Das Beispiel ist ein durchgerechnetes Beispiel, keine Messung Ihrer Datei. Öffnen Sie Ihr eigenes Mesh, dann erscheint der Download.',
     section_label='der Schnitt, von oben', section_alt='Der Querschnitt des Netzes auf der gewählten Höhe, von oben gesehen',
     svg='Schnitt als SVG herunterladen',
     file_label='Eigenes Netz öffnen', file_hint='Eine .stl- oder .obj-Datei wird in diesem Browser gelesen und nie hochgeladen. Seitenaufrufe werden anonym und ohne Cookies gezählt.',
     example='Beispiel verwenden', more='Schnitt und alle Maße', more_note='Schnitt, Volumen, Export',
     verify='Den Benchmark an bekannten Formen laufen lassen', verify_title='Benchmark: Formen mit exaktem Ergebnis',
     verify_note='Beide Formen bestehen aus derselben Art Dreiecke, mit denen die Seite eine Datei vermisst. Eine Kugel aus flachen Dreiecken fällt immer etwas zu klein aus, und dieser Abstand zeigt, wie nah das Netz der Kurve folgt.'),
  notes=[('Was diese Seite tut', ['Zeichnet ein parametrisches Kronennetz und vermisst es: Hüllbox, Oberfläche, eingeschlossenes Volumen und Zahl der Dreiecke.',
     'Öffnet eine eigene .stl- oder .obj-Datei und vermisst diese, schneidet sie auf jeder Höhe und nennt Fläche und Umfang des Schnitts.',
     'Sagt, ob das Netz geschlossen ist, denn ein offenes Netz hat nur ein ungefähres Volumen, und die Zahlen lassen sich als Textdatei herunterladen.',
     'Dreht und zoomt per Finger, Zeiger oder Tastatur und läuft in den Bildraten eines Telefons, ohne eine Bibliothek nachzuladen.',
     'Jede Zahl auf der Seite wird aus dem gezeigten Netz berechnet, keine ist eingetippt.']),
    ('Was sie nicht tut', ['Sie ist kein Scanner und liest keine Zähne eines Patienten. Das Beispielnetz ist erzeugt, und eine geöffnete Datei wird so vermessen, wie sie ist.',
     'Die Maße sind Millimeter im Modellraum. Sie sind keine klinische Messung, und über die Passung entscheidet die Software der Zahnarztpraxis.',
     'Es wird nichts hochgeladen, kein Scan verlässt das Gerät.']),
    ('Woher die Daten kommen', ['Im Browser erzeugt von einer kleinen parametrischen Flächenfunktion. Die Zahlen zu Dreiecken, Fläche und Volumen werden aus den Eckpunkten berechnet.'])])

I18N['procad'] = dict(
   # Three sentences the page asks for and no table carried. English stands in until the
   # translation lands: PROCAD_TRANSLATION_PENDING in tests/atlas-copy-catalogue.test.mjs names
   # them, and the row carries them as outstanding.
   badfile='That file could not be read.', example='Example mesh restored.', loaded='{name}: {n} triangles',reset='Ansicht zurückgesetzt.', spin_on='Dreht.', spin_off='Angehalten.',
   closed_yes='geschlossenes Netz', closed_no='offene Kanten · Volumen ungefähr', yes='ja', no='nein', open_edges='offene Kanten',
   slice_label='Schnitthöhe', slice_area='Fläche am Schnitt', slice_perim='Umfang am Schnitt', slice_wd='Breite × Tiefe am Schnitt',
   m1='Kronenbreite', m2='Kronenhöhe', m3='Tiefe', m4='Dreiecke', m5='Netzvolumen', m6='Oberfläche', ang_label='Angulation', ang_withheld='zurückgehalten', ang_reason='Die Angulation wird aus diesem Modell nicht berichtet: Das Netz hier ist ein Beispiel oder stammt aus zwei Röntgenaufnahmen, und keines von beiden trägt eine kalibrierte Orientierung, eine Angulationszahl wäre erfunden. Sie wird weggelassen, nicht geschätzt.', unit_model='Modelleinheiten', unit_note='Modelleinheiten, keine Millimeter; dieses Netz hat keine absolute Größe.',
   example_name='Beispielnetz einer Krone', exported='Maße heruntergeladen.', section_at='Schnitt bei',
   svgdone='Schnitt als SVG heruntergeladen.', svgnone='Wählen Sie zuerst eine Höhe innerhalb des Netzes.', svgname='atlas-schnitt.svg',
   export_note='Aus den Dreiecken dieser Datei in diesem Browser gemessen. Keine klinische Messung: über die Passung entscheiden die Software und das Urteil der Zahnarztpraxis.',
   verify='Den Benchmark an bekannten Formen laufen lassen', verify_title='Benchmark: Formen mit exaktem Ergebnis',
   verify_cube='Würfel, 20 mm Kantenlänge', verify_sphere='Kugel, 10 mm Radius',
   verify_vol='Volumen {vol} gemessen, {exact} exakt, {pct} Abweichung',
   verify_area='Oberfläche {area} gemessen, {areaexact} exakt',
   verify_note='Beide Formen bestehen aus derselben Art Dreiecke, mit denen die Seite eine Datei vermisst. Eine Kugel aus flachen Dreiecken fällt immer etwas zu klein aus, und dieser Abstand zeigt, wie nah das Netz der Kurve folgt.')

PROJECTS['customs'] = dict(name='Zollkompass', cat='Ägyptischer Zolltarif',
  short='Code eingeben, Produktlink einfügen oder die Ware beschreiben und den veröffentlichten Einfuhrzollsatz lesen.',
  eyebrow='Handel und Zoll', h1='Zollkompass',
  lede='Geben Sie eine Warennummer ein, fügen Sie einen Produktlink ein oder beschreiben Sie die Ware in Ihren eigenen Worten: Die Seite liest, was Sie ihr geben, zeigt den veröffentlichten Satz mit Herausgeber und Lesedatum und berechnet den Zollwert aus Rechnung, Fracht und Versicherung. Fassen Sie die Positionen einer Sendung in einem Arbeitsblatt zusammen und nehmen Sie es als CSV mit. Abgaben und Summe werden nur für Ägypten berechnet; keine Kasse.',
  tags=['Amtliche Daten', 'Keine Schätzung'],
  t=dict(comp_title='Was die Grenze erhebt', demo_title='Zolltarif-Arbeitsblatt', src='customs.gov.eg',
     code_label='Warennummer', code_ph='Geprüfte Nummer wählen', code_hint='Nur Positionen aus dem veröffentlichten Tarif.',
        ask_label='Was importieren Sie?',
        ask_ph='Ein Code, ein Link oder das Produkt in Ihren Worten',
        ask_go='Lesen',
        ask_photo='Foto hochladen',
        ask_photo_hint='Ein Foto kann nicht zeigen, woraus die Waren bestehen.',
        ask_photo_confirm='Wenn das die Ware ist, bestätige, dann wird der Betrag für diese Position berechnet.',
        ask_photo_line='Auf einem Foto erkannt: {code} — {desc}.',
        ask_photo_yes='Das ist die Ware',
        ask_photo_no='Nicht diese',
        ask_photo_pick='Wähle die Position, die zur Ware passt, oder tippe ein, woraus sie besteht.',
        ask_photo_fail='Diese Datei konnte nicht gelesen werden. Versuche ein anderes Foto.',
        ask_hint='Ein Feld — ein Code, ein Produktlink oder eine Beschreibung — und „Lesen“ zeigt den veröffentlichten Satz dieser Position und für Ägypten den Zollwert aus Ihren Angaben; die Abgaben ergeben sich aus der Anmeldung und der Bewertung, nicht aus dieser Seite.',
        ask_line='Tarifposition',
        ask_desc='Veröffentlichte Beschreibung',
        ask_estimate='Was der Zoll nimmt',
        ask_reading='Wird gelesen…',
        ask_nolink='Der Link konnte nicht gelesen werden: Der Shop antwortet keiner Anfrage von einem Server. Fügen Sie den Produkttitel oder die Beschreibung ein.',
        ask_noanswer='Das ließ sich nicht als Produkt lesen. Beschreiben Sie es mit Worten.',
        ask_choice='Mehrere veröffentlichte Positionen passen. Wählen Sie eine:',
        ask_offline='Der Lesedienst hat nicht geantwortet. Die Codesuche funktioniert weiter.',
     inv='Rechnungswert', frt='Fracht', ins='Versicherung',
     fx_label='Währung',
     fx_reading='Wechselkurs wird gelesen…',
     fx_read='gelesen {time}',
     fx_cif='Zollwert = {v} EGP, umgerechnet zu 1 {base} = {rate} EGP.',
     fx_caveat='Ein Referenzkurs. Eine Zollanmeldung nutzt den Kurs, den die Behörde am Tag der Anmeldung festsetzt; der angemeldete Wert kann deshalb abweichen.',
     fx_fail='Der aktuelle Kurs konnte nicht gelesen werden, deshalb wurde der Betrag nicht umgerechnet. Versuchen Sie es erneut oder tragen Sie den Betrag in EGP ein.',
     ask_country_ready='Für dieses Land ist noch kein Betrag berechnet. Die veröffentlichten Sätze stehen unten; der Betrag gilt vorerst nur für Ägypten, weil nur Ägypten alle Bestandteile einer Summe hat.',
     rate_title='Veröffentlichter Satz für diese Nummer', r_code='Nummer', r_desc='Beschreibung', r_rate='Ordentlicher Einfuhrzollsatz',
     r_eff='Amtsblatt gültig ab', r_seen='Satz gelesen am',
     value_title='Zollwert (CIF)', value_note='Rechnung, Fracht',
     v_inv='Rechnung', v_frt='Fracht', v_ins='Versicherung', v_cif='Zollwert',
     no_duty='Nur Ägypten. Abgaben und Summe werden aus den veröffentlichten Bestandteilen der Position berechnet. Australien, die Europäische Union und die Vereinigten Staaten zeigen veröffentlichte Sätze und kein Geld.',
     missing_title='Was eine Anmeldung noch braucht',
     m1='Handelsrechnung mit den Angaben des Exporteurs', m2='Seefrachtbrief oder Luftfrachtbrief', m3='Packliste mit Mengen und Gewichten',
     m4='Ursprungsnachweis für jeden Vorzugssatz', m5='Eine Einreihung, die Sie vertreten können, nicht nur eine Position',
     download='Arbeitsblatt herunterladen', add_line='Diese Position hinzufügen', sheet_title='Arbeitsblatt',
     s_total='Zollwert insgesamt', s_count='Positionen',
     sheet_note='Nur der Zollwert. Abgaben und Summe werden für Ägypten berechnet; andere Länder zeigen veröffentlichte Sätze und kein Geld.',
     s_csv='CSV herunterladen', s_clear='Arbeitsblatt leeren'),
  notes=[
    ('Was diese Seite tut', [
        'Liest den veröffentlichten Einfuhrsatz einer Warennummer aus den vier hier geladenen Verzeichnissen: Ägypten, 8.868 Nummern mit 19.303 veröffentlichten Sätzen in 97 Kapiteln; die Vereinigten Staaten, 14.415 Nummern mit 37.295 veröffentlichten Sätzen in 98 Kapiteln; Australien, 7.654 Nummern mit 9.992 veröffentlichten Sätzen in 96 Kapiteln; und die Europäische Union, 9.439 Zollsätze in 97 Kapiteln. Jeder Satz trägt seinen Ursprungsbereich, Status und Gültigkeitsdatum, mit Herausgeber und Lizenz. Druckt ein Verzeichnis mehrere Spalten für eine Nummer, steht jede unter ihrem eigenen Namen: in einer US-Position ist der ordentliche Satz der Allgemeine Satz (MFN), der Abkommenssatz ist Special, und Spalte 2 gilt für nicht normale Handelsbeziehungen.',
        'Addiert Rechnung, Fracht und Versicherung zum Zollwert und zeigt die Rechnung, die sie verwendet hat.',
        'Hält die Liste dessen, was eine echte Anmeldung noch braucht, beim Ausfüllen auf dem Bildschirm.',
        'Fasst mehrere Positionen in einem Arbeitsblatt mit dem gesamten Zollwert zusammen und lädt es als CSV herunter, das jede Tabellenkalkulation öffnet.'
    ]),
    ('Was sie nicht tut', [
        'Geld wird nur für Ägypten berechnet: Einfuhrzoll, Mehrwertsteuer, Tabellensteuer, feste Gebühren und die Abgabe zur Entwicklung der staatlichen Ressourcen, jede auf der Grundlage, die die Position nennt, und die Seite sagt, was die Summe nicht abdeckt. Australien, die Europäische Union und die Vereinigten Staaten zeigen veröffentlichte Sätze und kein Geld.',
        'Kein Zahlungsschritt und keine simulierte Kasse.',
        'Sie ist weder mit der ägyptischen Zollbehörde noch mit der U.S. International Trade Commission noch mit einer anderen öffentlichen Stelle verbunden und ist kein Einreihungsgutachten.'
    ]),
    ('Woher die Daten kommen', [
        'Ägypten: Zolltarif der ägyptischen Zollbehörde, <a class="textlink" href="https://customs.gov.eg/Services/Tarif?type=1" rel="noopener">customs.gov.eg</a>, abgerufen am 17. Dezember 2026, 8.868 Positionen in 97 Kapiteln mit 19.303 veröffentlichten Sätzen. Ein amtliches Dokument nach dem ägyptischen Gesetz über geistiges Eigentum Nr. 82 von 2002, Artikel 141, vollständig wieder veröffentlicht, in der Reihenfolge der Behörde selbst, ohne Auswahl von uns und ohne Anspruch auf Rechte daran. 28 Positionen drucken nur Mehrwertsteuer und 8 drucken weder Zoll noch Mehrwertsteuer, und für diese wird kein Satz behauptet. Abkommenssätze, Tabellensteuer und die neben einer Position gedruckten Gebührenzeilen sind nicht geladen. Amtliche Auskunft auf Arabisch und Englisch: <a class="textlink" href="https://www.nafeza.gov.eg/ar/tariff" rel="noopener">nafeza.gov.eg/ar/tariff</a>.',
        'Vereinigte Staaten: Harmonized Tariff Schedule of the United States, Revision 24 von 2026, in Kraft seit 1. Januar 2026, 14.415 Positionen in 98 Kapiteln mit 37.295 veröffentlichten Sätzen (Spalte 2, MFN und präferenziell getrennt), von der U.S. International Trade Commission. Eine Veröffentlichung der Bundesregierung, in den Vereinigten Staaten nach 17 U.S.C. 105 kein Urheberrecht beansprucht. Positionen des Kapitels 99 ohne eigenen Satz werden gezählt und nicht veröffentlicht, und statistische Suffixe erben den Satz ihrer Mutterzeile.',
        'Australien: Australian Border Force Working Tariff, Schedule 3, abgerufen am 17. Dezember 2026, 7.654 Nummern mit 9.992 veröffentlichten Sätzen in 96 Kapiteln (Kapitel 77 ist reserviert). Veröffentlicht vom Department of Home Affairs und wiederverwendet unter CC BY 3.0 AU mit Nennung der Australian Government Department of Home Affairs.',
        'Europäische Union: Kombinierte Nomenklatur 2026, Durchführungsverordnung (EU) 2025/1926 (ABl. L 2025/1926, 31. Oktober 2025), in Kraft seit 1. Januar 2026, 9.439 veröffentlichte Sätze in 97 Kapiteln, von der Europäischen Kommission (GD Steuern und Zollunion). Wiederverwendet nach Beschluss 2011/833/EU, CC BY 4.0, mit Quellenangabe. Nationale Mehrwertsteuer und Verbrauchsteuern sind nicht Teil des Verzeichnisses.'
    ])])

I18N['customs'] = dict(r_desc_store='Beschreibung (wie von der ägyptischen Zollbehörde veröffentlicht, auf Arabisch)', pick='Wählen Sie eine Nummer, um ihren veröffentlichten Satz zu lesen.',
   cif='Zollwert = Rechnung + Fracht + Versicherung = {v} EGP.',
   partial='Füllen Sie Rechnung, Fracht und Versicherung aus, um den Zollwert zu sehen.',
   missing='{n} Punkte noch offen', allset='Alle Punkte der Liste sind abgehakt.',
   egp='{v} EGP', nomatch='Keine Position im festgehaltenen Satz passt.', count='{n} Positionen festgehalten',
   picked='{code} ausgewählt.', show_all='Alle {n} Positionen zeigen', matches='{n} passende Positionen',
   download='Positionsnotiz heruntergeladen.', downloadname='atlas-tarifposition.txt',
   added='Position zum Arbeitsblatt hinzugefügt.', added_after_reprice='Hinzugefügt mit {v} EGP, dem zuletzt eingegebenen Betrag.', removed='Position entfernt.',
   csvdone='Arbeitsblatt als CSV heruntergeladen.', csvname='atlas-zollarbeitsblatt.csv', remove='Entfernen')

SOURCES = dict(h1='Woher die Daten kommen',
  lede='Jede Live-Zahl auf dieser Seite stammt aus einem dieser Register. Die Lesedaten sind die Daten, an denen die Seiten geprüft wurden, nicht das Datum der letzten Änderung im Register.',
  th=['Quelle', 'Wofür', 'Zugang', 'Geprüft'],
  rows=[
   ('Crossref REST-API', 'Artikelsuche in Innovator', 'api.crossref.org/works, ohne Schlüssel', '15. Dez. 2026'),
   ('UniProt REST-API', 'Humane Protein-Einträge in GenoPedia', 'rest.uniprot.org/uniprotkb, ohne Schlüssel', '15. Dez. 2026'),
   ('Zolltarif Ägyptens', 'Veröffentlichte Einfuhrzollsätze im Zollkompass', 'customs.gov.eg/Services/Tarif, keine API', '12. Dez. 2026'),
   ('Tarifauskunft bei Nafeza', 'Amtlicher Verweis, arabisch und englisch', 'nafeza.gov.eg/ar/tariff, keine API', '12. Dez. 2026'),
   ('EPO-Veröffentlichungsserver', 'Patentrecherche nach Veröffentlichungsnummer', 'Öffentlich, ohne Schlüssel; für eine manuelle Suche verlinkt, nicht abgefragt', '15. Dez. 2026'),
  ],
  note_h='Was bewusst fehlt',
  notes=['Es gibt zwei kleine Serverfunktionen: den Fallservice für die klinische Prüfung und einen Vermittler für die Tarifabfrage, den die Seite mit der Zollreferenz nutzt. Die Zollsuche nutzt keine von beiden: Ihr Browser liest die veröffentlichten Tarifdateien unter /data/tariffs/ direkt, kein Vermittler sieht also den gesuchten Code.',
    'Patentregister verlangen einen registrierten Schlüssel, und die kostenlosen wehren automatisierte Abfragen ab. Statt eine Suche vorzutäuschen, verlinkt die Innovator-Seite das öffentliche Register.'],
  back='Alle Projekte')

BRIEF = dict(title='Atlas Workbench · Investorenbrief',
  desc='Was die sechs Projekte heute tun, die am 15. und 16. Dezember 2026 gemessenen Zahlen und was fehlt.',
  eyebrow='Investorenbrief',
  h1='Was die sechs Projekte heute tun, gemessen',
  lede='Fünf Demos, die im Browser laufen, und ein sechstes Projekt, das mit öffentlichem Operationsvideo trainiert: die Zahl, die jedes am 15. und 16. Dezember 2026 erzeugt hat, und was ehrlicherweise fehlt.',
  how='Wie man das liest',
  how_items=[
   'Jede Zahl unten wurde gemessen, nicht geschätzt. Die fünf Demos wurden auf der Live-Seite atlasworkbench.pages.dev am 15. und 16. Dezember 2026 bei einer Telefonbreite von 390 Pixeln gemessen; die Zahlen zur Roboterchirurgie stammen aus den Trainingsläufen, die am 16. Dezember 2026 im Repository jenes Projekts festgehalten wurden. Wo etwas nicht geprüft wurde, sagt die Seite, welcher Teil.',
   'Die Problembeschreibungen sind aus der Sicht der Nutzenden geschrieben. Es sind keine Interviewtranskripte: Nutzerinterviews hat es noch keine gegeben, und diese Seite tut nicht so, als gäbe es welche.',
   'Hier stehen keine Marktgröße, kein Umsatzmodell, keine Preise und keine Produktplanung, weil es davon noch nichts gibt.',
   'Die fünf Browser-Werkzeuge arbeiten auf der Seite, auf {LANGS}, ohne Anmeldung. Die Seite für die klinische Prüfung ist die Ausnahme: sie führt ein Konto für Ärztinnen und Ärzte und die dorthin gesendeten Fälle auf dem Server der Seite, und Fälle verfallen nach 120 Tagen. Das sechste, die Roboterchirurgie, ist keine Seite und keine Demo: seine Ergebnisse stammen aus Trainingsläufen in einem eigenen Repository, in jenem Abschnitt gibt es nichts anzuklicken, und nichts darin steuert Hardware.',
   'Die Dateien einer Projektseite, das HTML mit CSS und Skript, ergeben zusammen 14 bis 18 KB komprimiert (gemessen am gebauten Paket am 15. Dezember 2026), und keine davon lädt ein Framework oder eine Webschrift.',
   'Die 20 Seiten in Englisch und Arabisch wurden am 16. Dezember 2026 bei einer Telefonbreite von 390 Pixeln ohne einen einzigen Konsolenfehler und ohne seitliches Scrollen geöffnet; die langsamste war in 0,7 Sekunden geladen. Die Seiten in allen weiteren Sprachen wurden am selben Tag bei 390 und 1280 Pixeln geöffnet, ebenfalls ohne Konsolenfehler und ohne seitliches Scrollen.',
   'Der Text der 20 Seiten in Englisch und Arabisch erreicht mindestens 4,8 zu 1 gegen seinen Hintergrund im hellen Design und 5,9 zu 1 im dunklen, Element für Element am 16. Dezember 2026 geprüft; die AA-Schwelle für Fließtext liegt bei 4,5 zu 1.',
   'Die 228 Schaltflächen, Links und Felder auf den sieben Hauptseiten tragen alle einen Namen, den ein Screenreader lesen kann (geprüft am 16. Dezember 2026).'],
  labels=dict(problem='Das Problem, aus der Sicht der Nutzenden',
    does='Was es heute tut',
    measured='Was am 15. und 16. Dezember 2026 gemessen wurde',
    missing='Was fehlt'),
  items=[
   dict(name='Innovator', kind='Recherche zum Stand der Technik über das Register Crossref',
    problem='Bevor ich Monate in eine Idee stecke, muss ich wissen, was es schon gibt. Das Register ist frei, aber sperrig, und was ich behalte, ist ein Ordner voller PDFs, in dem ich nicht wieder suchen kann. Ich brauche eine Suche, die ich nach Datum und Typ eingrenzen kann, und eine Liste der Arbeiten, die ich ausgewählt habe, mit einer Notiz, wie ich sie gefunden habe.',
    does=['Durchsucht das gesamte Register Crossref von der Seite aus, 189.934.018 Einträge bei der Prüfung am 16. Dezember 2026, mit einem Erscheinungszeitraum, einem Eintragstyp, einer Sortierung (neueste, älteste, relevanteste, meistzitierte) und 20, 50 oder 100 Treffern pro Suche.',
     'Zeigt, wie oft jeder Eintrag zitiert wurde, und öffnet einen einzelnen Eintrag aus einem eingefügten DOI.',
     'Hält über Besuche hinweg eine Akte, mit Löschen Zeile für Zeile, und protokolliert jede Suche, die mit der Akte in den .txt-Download wandert; jede Zeile im Protokoll läuft mit einem Tippen erneut.',
     'Lädt die Akte als reinen Text, als CSV oder als .ris-Datei herunter, die ein Literaturverwaltungsprogramm öffnet.',
     'Wiederholt eine Suche über ihren Link und liest sie erneut, wenn der Link geöffnet wird.'],
    measured=['20 Einträge in 448 ms auf Englisch und 235 ms auf Arabisch; 50 Einträge in 698 ms.',
     'Bei einer nach Zitaten sortierten Suche trugen 20 von 20 Treffern eine Zitationszahl, und die ersten drei hatten 5.994, 4.474 und 3.693 Zitate.',
     'Ein eingefügter DOI wurde zu seinem einen Eintrag aufgelöst; ein DOI, den es nicht gibt, lieferte eine Fehlermeldung und ließ die Suche benutzbar.',
     'Ein Suchlink wiederholte dieselbe Abfrage, nachdem die Seite von einer anderen Seite aus geöffnet wurde.',
     'In einer Stichprobe von 50 Einträgen, neueste zuerst, trug jeder einen DOI, 2 trugen eine Zusammenfassung aus Crossref und 1 hatte eine Zitationszahl: Zusammenfassungen und Zitate erscheinen dort, wo das Register sie hat, nicht überall.'],
    missing=['Keine Patentregister. Sie verlangen einen registrierten Schlüssel, und die kostenlosen wehren automatisierte Abfragen ab; deshalb verlinkt die Seite verlinkt das öffentliche Register, statt eine Suche vorzutäuschen.',
     'Kein Volltext und kein Anspruchsvergleich, deshalb kein Neuheitsgutachten. Sie liest nur Crossref-Metadaten.',
     'Bis 100 Treffer pro Suche und keine Blätterfunktion darüber hinaus; keine gespeicherten Listen und keine Synchronisierung zwischen Geräten.']),
   dict(name='GenoPedia', kind='Humane Protein-Einträge aus UniProt',
    problem='Ich muss wissen, was ein Protein tut, wo es sitzt und wie seine Sequenz aussieht, und ich brauche das an einer Stelle statt in sechs Tabs. Das Register ist maßgeblich; das Lesen ist der langsame Teil.',
    does=['Durchsucht geprüfte humane Protein-Einträge in UniProt, mit einem Schalter für ungeprüfte Einträge und 10, 25 oder 50 Treffern pro Suche.',
     'Liest einen Eintrag auf der Seite: Funktion, Untereinheit, Lokalisation, Krankheitsbezug, Gewebe, Cofaktor, Induktion, Modifikationen, Familie, UniProts eigenen Hinweis, Stichwörter, die nummerierte Sequenz, PDB-Strukturen, AlphaFold und die wichtigsten Literaturstellen.',
     'Kopiert die Sequenz und lädt sie als FASTA herunter, kopiert den ganzen Eintrag als reinen Text, öffnet einen Eintrag direkt aus einem Identifier und hält die zuletzt sechs geöffneten Einträge als Chips bereit.',
     'Vergleicht den geöffneten Eintrag mit einem zweiten Identifier, Feld für Feld: Gen, Länge, Molekülmasse, Prüfstatus, Funktion, Vorkommen, verknüpfte Krankheiten und bekannte Strukturen.'],
    measured=['Der p53-Eintrag zeigte 13 Abschnitte, 6 Literaturstellen mit Titel, 161 PubMed-Verweise, 8 PDB-Strukturen und 1 AlphaFold-Eintrag, für eine Sequenz aus 393 Aminosäuren.',
     'Der Eintrag zu Hämoglobin beta zeigte auf der arabischen Seite 11 beschriftete Abschnitte.',
     'Eine Suche nach „hemoglobin" lieferte 10 humane Einträge; ein in das Feld getippter Identifier öffnete seinen Eintrag in etwa drei Sekunden.',
     'Der Vergleich von Hämoglobin alpha (P69905) mit beta (P68871) füllte in einem Schritt acht Zeilen: HBA1, HBA2 gegen HBB; 142 gegen 147 Aminosäuren; 15.258 gegen 15.998 Da; 356 PDB-Strukturen gegen 350, mit je einem AlphaFold-Modell; und die verknüpften Krankheiten für beide.'],
    missing=['Keine Varianteninterpretation, kein Strukturviewer, keine Querverweise auf Signalwege und keinerlei klinische Aussage.',
     'Der Eintragstext bleibt Englisch, weil UniProt ihn so veröffentlicht; die Beschriftungen sind übersetzt.',
     'Bis 50 Treffer pro Suche und keine Blätterfunktion darüber hinaus; keine gespeicherten Listen.']),
   dict(name='HomzDoctor', kind='Eine strukturierte Aufnahme, die auf einer Seite für die Praxis endet',
    problem='Ich kenne meine Geschichte, aber ich kann sie nicht in der Reihenfolge erzählen, die die Praxis braucht, deshalb gehen die ersten Minuten des Termins für Fragen drauf, die ich vorher hätte beantworten können.',
    does=['Fragt die Felder ab, die eine Praxis abfragt: Altersgruppe, Geschlecht, Hauptbeschwerde, Dauer, Beginn, Stärke, was es schlimmer oder besser macht, weitere Symptome, Medikamente, Allergien, Dauerkrankungen und was die Person schon hat.',
     'Baut eine geordnete Zusammenfassung und druckt sie auf eine Seite; der Entwurf kommt nach dem Schließen der Seite zurück, und bis zu zehn Fälle bleiben im Browser gespeichert und lassen sich als eine Textdatei herunterladen.'],
    measured=['Eine ausgefüllte Aufnahme ergab eine Zusammenfassung mit 27 Zeilen auf Englisch und 27 Zeilen auf Arabisch.',
     'Der Entwurf kam nach einem Neuladen der Seite zurück, mit Altersgruppe und Beschwerde unverändert.',
     'Die Zusammenfassung hat acht Teile und endet mit drei Fragen für den Termin.'],
    missing=['Keine Diagnose, keine Ersteinschätzung und keine Schweregradskala; die Seite sagt das auf jedem Bildschirm.',
     'Kein Verzeichnis von Praxen im Formular; höchstens zehn Fälle, und sie bleiben in diesem Browser, bis Sie die Datei selbst herunterladen. Einen Fall an die Prüfseite zu senden ist der eine Schritt, der ihn auf dem Server speichert, und Fälle verfallen nach 120 Tagen.',
     'Die Drucktaste ist verdrahtet, und jeder Selektor im Druck-Stylesheet trifft die Zusammenfassung, wenn sie gebaut wird (geprüft auf der Live-Seite am 15. Dezember 2026); das Papierlayout selbst wurde in keiner Druckvorschau gesehen.']),
   dict(name='ProCAD', kind='Vermessung und Schnitt eines dentalen Netzes im Browser',
    problem='Wenn mir jemand eine Kronendatei schickt, brauche ich ihre Maße, ihr Volumen und einen Querschnitt auf einer Höhe, die ich wähle. Ein Viewer zeigt mir die Form und hört dort auf.',
    does=['Öffnet eine eigene .stl (binär oder ASCII) oder .obj und misst Ausdehnung, Volumen, Oberfläche und Zahl der Dreiecke aus der Datei.',
     'Sagt, ob das Netz geschlossen ist, denn ein offenes Netz hat nur ein ungefähres Volumen.',
     'Schneidet auf jeder Höhe, nennt Fläche, Umfang, Breite und Tiefe des Schnitts, zeichnet den Schnitt auf das Netz und noch einmal von oben im Maßstab, lädt die Zahlen als Textdatei und den Umriss als 1:1-SVG in Millimetern herunter.',
     'Prüft die eigene Rechnung an einem Würfel und einer Kugel, deren Ergebnisse exakt bekannt sind, und zeigt, wie weit sie daneben liegt.'],
    measured=['Die Beispielkrone maß 9,3 × 8,6 × 9,3 mm, 2.944 Dreiecke, 425 mm³ und 288 mm², bei einem geschlossenen Netz ohne offene Kanten.',
     'Ein Schnitt bei 2,1 mm ergab 56,5 mm² Fläche und 26,7 mm Umfang; bei 30 Prozent der Höhe 59,5 mm² und 27,4 mm.',
     'Eine hochgeladene binäre STL-Datei wurde mit 4 Dreiecken und 167 mm³ gemessen; eine Datei, die kein Netz ist, wurde mit einer Meldung abgelehnt, und das vorige Netz blieb auf dem Bildschirm.',
     'Eine STL-Datei einer Kugel von 10 mm mit 51.200 Dreiecken (2,5 MB) öffnete sich und wurde in 393 ms gemessen: Volumen 4.187 mm³ gegen 4.189 der exakten Kugel, Oberfläche 1.256 mm² gegen 1.257, Mittelschnitt 314,1 mm² gegen 314,2. Die Prüfung auf ein geschlossenes Netz markierte die vier offenen Kanten, die die erzeugte Kugel hat, und die Seite nannte das Volumen ungefähr.',
     'Die Prüfung in der Seite maß einen Würfel von 20 mm mit exakt 8.000 mm³ und 2.400 mm² und eine Kugel aus 3.968 Dreiecken mit 10 mm Radius mit 4.132 mm³ gegen 4.189 der exakten Kugel (1,4 Prozent zu niedrig), 1.254 mm² gegen 1.257.',
     'Der breiteste Schnitt wurde als 1:1-SVG exportiert: 11,3 mm im Quadrat mit 1 mm Rand (der Schnitt von 9,3 mm plus 2), 129 Punkte, und eine Umrissfläche, die bis auf 0,01 Prozent mit den 62,8 mm² übereinstimmte, die die Seite für denselben Schnitt nannte.'],
    missing=['Keine Bearbeitung, keine booleschen Operationen, kein STL-Export und keine Zahnbibliothek. Das SVG trägt den Umriss eines Schnitts, nicht den Körper.',
     'Keine Passungsprüfung und keine klinische Beurteilung: die Maße sind Millimeter im Modell, und die Seite sagt, dass sie keine klinische Messung sind.',
     'Kein Scanner und keine Patientendaten.']),
   dict(name='Zollkompass', kind='Veröffentlichte ägyptische Zollsätze, mit einem Arbeitsblatt',
    problem='Bevor ich eine Sendung anbiete, brauche ich den veröffentlichten Satz für die richtige Nummer, mit der Amtsblattseite, aus der er stammt, und ich muss die Positionen einer Sendung beisammenhalten. Ich brauche keine weitere Zahl, die ich nicht vertreten kann.',
    does=['Durchsucht einen festgehaltenen Satz von Tarifpositionen nach Nummer, auf Arabisch und Englisch, und zeigt den Satz mit Amtsblattseite, Gültigkeitsdatum und dem Datum, an dem der Satz gelesen wurde.',
     'Berechnet den Zollwert aus Rechnung, Fracht und Versicherung und zeigt die Rechnung.',
     'Fasst Positionen in einem Arbeitsblatt mit dem gesamten Zollwert zusammen und lädt es als CSV herunter.'],
    measured=['21 festgehaltene Tarifpositionen, jede mit Amtsblattseite und Gültigkeitsdatum; die Sätze wurden am 12. Dezember 2026 aus dem Tarif gelesen.',
     'Auf der arabischen Seite lieferte „قهوة" die sechs Kaffeepositionen, „٠٩٠١" die Position 09.01 und „شاشة" das Notebook und die beiden Positionen für Anzeigemodule.',
     'Ein Arbeitsblatt mit zwei Positionen ergab 37.000,00 EGP Zollwert und wurde als CSV heruntergeladen.'],
    missing=['Kein Zollbetrag, keine Mehrwertsteuer und keine Gesamtkosten, aus Prinzip: der geschuldete Betrag kommt aus der Anmeldung und der Bewertung.',
     '21 festgehaltene Positionen, nicht der ganze Tarif, und keine Live-Abfrage bei Nafeza, weil es keine öffentliche API gibt.',
     'Keine Einreihungsberatung und keine Verbindung zur ägyptischen Zollbehörde oder einer anderen öffentlichen Stelle.']),
   dict(name='Roboterchirurgie', kind='Segmentierung von Gewebe und Instrumenten, trainiert mit öffentlichem Operationsvideo und gemessen',
    problem='Ich habe eine Codebasis für Sicherheit und Simulation ohne die lernende Hälfte: die Adapter lasen keine Dateien, der Vor-Trainer berechnete eine Kennzahl und optimierte nie, und die Pipeline erreichte 0,0 gegen ihr eigenes Tor von 0,60. Ich kann nicht sagen, ob davon etwas etwas wert ist, bis ein Modell mit echtem Operationsvideo trainiert ist und eine Zahl daran hängt, und ein Abstand.',
    does=['Trainiert ein kleines Segmentierungsnetz, ein U-Net mit 535.997 Parametern, in dem jede Schicht eine Faltung, ein Pooling oder ein Nearest-Neighbour-Upsampling ist, auf drei öffentlichen Datensätzen unter ihren festgehaltenen Lizenzen: 8.080 laparoskopische Bilder aus 17 Cholezystektomie-Videos mit Masken über 13 Klassen (CholecSeg8k, CC BY-NC-SA 4.0), 590 Bilder aus der GI-Endoskopie mit Instrumentenmasken (Kvasir-Instrument) und 598 panoramische Zahnröntgenbilder mit Polygonen je Zahn (CC0).',
     'Teilt beim laparoskopischen Satz nach Video, sodass die beiden Testvideos nie im Training waren, und bei den beiden Sätzen aus einer Quelle nach Bild.',
     'Exportiert das trainierte Modell als int8-Gewichte und führt es erneut in NumPy ohne Framework aus, und prüft dann, dass beide Wege dieselbe Antwort geben.',
     'Trainiert eine Greifpolitik mit bestärkendem Lernen auf einem flachen Arm mit zwei Gliedern in der Simulation, weil der einzige öffentliche Satz mit echter Roboterkinematik eine unterschriebene Erklärung zur akademischen Nutzung verlangt.'],
    measured=['Alles festgehalten im Repository des Projekts am 16. Dezember 2026, von einer einzelnen Tesla T4: der maßgebliche Lauf brauchte 1 Stunde 35 Minuten für 4.240 Trainingsbilder bei 320 mal 320 über 60 Epochen.',
     'Laparoskopische Segmentierung über 13 Klassen auf den beiden zurückgehaltenen Videos: mittleres IoU 0,2209, Pixelgenauigkeit 0,6215. Überall Hintergrund zu etikettieren ergäbe 0,8524 Pixelgenauigkeit, in dieser Kennzahl ist das Modell also schlechter als nichts zu tun; sein mittleres IoU liegt über dem des trivialen Vorhersagers (etwa 0,07), und das ist die Zahl, die sagt, dass es etwas gelernt hat. Gut ist keine der beiden.',
     'Drei Läufe auf derselben Teilung: 1.430 Bilder bei 160 Pixeln ergaben 0,1608, 3.250 Bilder bei 160 ergaben 0,1979, 4.240 Bilder bei 320 mit klassenbalancierter Stichprobe ergaben 0,2209. Auflösung und Stichprobe bewegten es; die Länge des Trainings nicht. Die Streuung zwischen Läufen liegt bei etwa plus minus 0,01.',
     'Instrument in der GI-Endoskopie: IoU 0,473 und Dice 0,642. Zähne: IoU 0,507 und Dice 0,673.',
     'Torch gegen den int8-Weg in NumPy auf vier zurückgehaltenen Bildern: 95,0 Prozent, 95,2 Prozent, 95,9 Prozent und 95,1 Prozent der Pixel bekommen die identische Klasse, im Mittel 95,32 Prozent. Die Gewichte belegen 720.215 Bytes in 36 Tensoren, und die Hash-Prüfung lief in einem sauberen Container mit allen Sockets abgeschaltet.',
     'Bestärkendes Lernen über 200 Auswertungsepisoden: die gelernte Politik erreicht das Ziel in 3,5 Prozent der Episoden gegen 2,0 Prozent bei zufälligen Aktionen, erzielt eine mittlere Rendite von -79,1 gegen -123,7 und verringert den letzten Abstand zum Ziel um 35 Prozent. Bei 200 Episoden ist der Unterschied in der Erfolgsquote statistisch nicht aussagekräftig.'],
    missing=['Der Abstand zu einem Operationssaal, in einem Satz: ein Segmentierungsmodell, das eine Chirurgin informieren soll, muss in den hohen Neunzigern richtig liegen und nicht bei einem Fünftel des Weges, und nichts hier wurde je gegen einen klinischen Endpunkt bewertet, nur gegen Pixelüberlappung auf zurückgehaltenen Videos.',
     'Zwei erklärte Lücken statt gefüllter Zeilen: einen etikettierten öffentlichen veterinärchirurgischen Korpus in brauchbarer Größe gibt es nicht, und JIGSAWS, der einzige öffentliche Satz mit echter da-Vinci-Kinematik, verlangt eine vom Forschenden unterschriebene Erklärung zur akademischen Nutzung, weshalb die Hälfte, die das Bewegen lernt, auf einem Spielzeugarm ohne Gewebe, ohne Kraft und ohne Kontaktmodell trainiert.',
     'Nichts hier steuert Hardware, und das gelernte Modell steht mit Absicht außerhalb jeder Regelschleife: ein Roboter bräuchte eine deterministische Bewegungsschicht mit harten Grenzen und eine unabhängige Sicherheitssteuerung, die den Arm anhalten kann, ohne das Modell zu fragen.',
     'Keine Daten aus mehreren Zentren, keine Einwilligung und keine Ethikfreigabe, keine Übereinstimmung zwischen Annotierenden und keine regulatorische Akte. Die chirurgischen Datensätze sind nicht kommerziell oder liegen bei ihren Autoren, und die Gewichte liegen in einem privaten Repository, weil über eine Veröffentlichung nichts entschieden ist.'])])

BRIEF_CLOSING = dict(title='Was diese Seite nicht zeigt',
  items=['Keine Nutzerinterviews. Die Problembeschreibungen sind unsere Lesart der Nutzerseite, und die Seite sagt das, statt sie als Forschung auszugeben.',
   'Keine Marktgröße, keine Preise, kein Umsatzmodell und keine Produktplanung.',
   'Keine Kundendatenbank und kein Nutzungs-Tracking. Ein kleiner Speicher hält das Konto für Ärztinnen und Ärzte und die zur Prüfung gesendeten Fälle, und Fälle verfallen nach 120 Tagen.',
   'Keine klinische Aussage an keiner Stelle. Die Zahlen zur Roboterchirurgie sind Pixelüberlappung auf zurückgehaltenem öffentlichem Video und eine simulierte Greifaufgabe, und die Seite sagt, wie weit das von einem Operationssaal entfernt ist, statt es als nah darzustellen.'])


# Labels added after this module was written (the customs rewrite and the
# medicine list). Each key goes where the English copy keeps it, label or demo
# string, sorted so every module appends in the same order.
PROJECTS['customs']['t'].update(dict(
    chapter_not_covered="Kapitel {chapter} liegt nicht in diesem Bestand, der {n} Positionen aus den Kapiteln {chapters} enthält. Das ist unsere Abdeckung, keine Aussage über den Tarif: ein Code außerhalb ist hier nicht abgedeckt, und es wird kein Satz ersetzt.",
    cite_label="Fundstelle",
    comp_duty="Einfuhrzoll",
    comp_vat="MwSt.",
    dest_label="Einfuhrland",
    drug_list_label="Vorschläge für Arzneimittelnamen",
    drug_none="Kein Name im Wörterbuch beginnt so. Schreiben Sie ihn als Freitext; ein Produkt, das im Wörterbuch fehlt, ist kein Beweis, dass es nicht existiert.",
    drug_note="Nur Namen. Ein Produktwörterbuch aus dem Arzneimittelverzeichnis <bdi dir=\"ltr\">openFDA</bdi> der U.S. FDA, Stand <bdi dir=\"ltr\">{coverage}</bdi>. Das ist keine klinische Orientierung: keine Dosierung, keine Indikationen, keine Wechselwirkungen, keine Beratung, und nichts davon wird gegen diesen Fall geprüft. Markennamen sind US-amerikanisch; ägyptische Handelsnamen weichen ab, lesen Sie die Packung. <bdi dir=\"ltr\">openFDA</bdi> erklärt, dass seine Daten nicht für klinische Entscheidungen validiert sind. Die Daten von <bdi dir=\"ltr\">openFDA</bdi> sind gemeinfrei unter <bdi dir=\"ltr\">CC0 1.0</bdi>, was ihre Veröffentlichung erlaubt. <bdi dir=\"ltr\">RxCUI</bdi>-Codes mit freundlicher Genehmigung der U.S. National Library of Medicine; <bdi dir=\"ltr\">NLM</bdi> ist für dieses Produkt nicht verantwortlich und befürwortet es nicht.",
    eg_note='Ägypten: der vollständige veröffentlichte Tarif, 8.868 Positionen in 97 Kapiteln mit 17.700 veröffentlichten Sätzen, von der ägyptischen Zollbehörde, abgerufen am 17. Dezember 2026. Eine Abfrage öffnet die Seite der Behörde selbst.',
    extract_chapters="Abgedeckte Kapitel: {list}",
    extract_dated="Auszug aus dem veröffentlichten Tarif, abgerufen am {date} um {time}",
    extract_headings="Abgedeckte Positionen: {list}",
    extract_named="Veröffentlichter Auszug: {tag}",
    in_force="In Kraft",
    loaded_note="Geladen: {n} in {chapters}. Fassung in Kraft seit {eff}. {extract}. Jeder Satz unten trägt seinen eigenen Ursprung, sein Wirksamkeitsdatum und seinen Status, mit Herausgeber und Lizenz.",
    loaded_partial_note="Bisher geladen: {n} in {chapters}, der Rest des Tarifs ist noch nicht gelesen. Fassung in Kraft seit {eff}. {extract}. Jeder Satz unten trägt seinen eigenen Ursprung, sein Wirksamkeitsdatum und seinen Status, mit Herausgeber und Lizenz.",
    no_desc="Keine Beschreibung für diese Zeile in diesem Auszug; der Code ist die Kennung des Herausgebers.",
    not_found="Dieser Code liegt nicht im geladenen Kapitel. Es wird kein Satz ersetzt.",
    not_in_force="Noch nicht in Kraft, ab {date}",
    not_loaded_body="Für {country} haben wir noch keinen amtlichen Tarif geladen, und wir zeigen keinen HS6-Satz, den wir vielleicht nicht veröffentlichen dürfen.",
    not_loaded_title="Für dieses Land ist kein Tarif geladen",
    origin_all="Alle Ursprünge",
    origin_only="Nur {scope}",
    prefix_note="Der Zoll wird auf der achtstelligen Zeile {code} festgesetzt; das ist der gezeigte Satz.",
    r_eff_store="Wirksam ab",
    r_origin="Ursprungsbereich",
    r_rate_pref="Präferenzsatz",
    total_all_markets="(alle Märkte)",
    confirm_q="Sie haben Wörter eingegeben, deshalb wurde diese Position zugeordnet: {code} — {desc}. Ist das Ihre Ware?",
    confirm_yes="Ja, das ist die Position",
    confirm_no='Nein, das ist nicht die Position',
    download_btn='Notiz zu dieser Position herunterladen (.txt)',
    excl_title="Was diese Schätzung nicht abdeckt",
    estimate_kind="Eine Schätzung aus der veröffentlichten Position. Keine Anmeldung und keine Einreihung.",
    sheet_local="Nur in diesem Browser auf diesem Gerät gespeichert. Löschen Sie es mit der Schaltfläche unten.",
    sheet_unknown="Markt unbekannt (gespeichert, bevor das Blatt Märkte erfasste)",
    save_failed="Dieser Browser hat das Arbeitsblatt nicht gespeichert; die Position steht nur auf diesem Bildschirm. Laden Sie die CSV herunter.",
    cleared_all="Arbeitsblatt auf diesem Gerät gelöscht.",
    bad_number="Das ist keine Zahl, die ich verwenden kann: Betrag in Ziffern, höchstens zwei Nachkommastellen, nicht negativ.",
    r_rate_col2="Spalte-2-Satz (keine normalen Handelsbeziehungen)",
    regime_mfn="Allgemein (MFN)",
    regime_col2="Spalte 2 (keine normalen Handelsbeziehungen)",
    regime_pref="Präferenziell",
    regime_add="Zusatzzoll",
    rates_one="veröffentlichter Satz",
    rates_many="veröffentlichte Sätze",
    r_status="Status",
    scope_as_published="wie veröffentlicht",
    scope_most_favoured_nation="Meistbegünstigung",
    source_tag="Quellkennzeichen <bdi dir=\"ltr\">{tag}</bdi>.",
    store_hint="Geben Sie einen Code ein oder beschreiben Sie die Ware und drücken Sie „Lesen“.",
))
I18N['customs'].update(dict(
    chapter_not_covered="Kapitel {chapter} liegt nicht in diesem Bestand, der {n} Positionen aus den Kapiteln {chapters} enthält. Das ist unsere Abdeckung, keine Aussage über den Tarif: ein Code außerhalb ist hier nicht abgedeckt, und es wird kein Satz ersetzt.",
    comp_duty="Einfuhrzoll",
    comp_vat="MwSt.",
    dest_label="Einfuhrland",
    drug_list_label="Vorschläge für Arzneimittelnamen",
    drug_none="Kein Name im Wörterbuch beginnt so. Schreiben Sie ihn als Freitext; ein Produkt, das im Wörterbuch fehlt, ist kein Beweis, dass es nicht existiert.",
    drug_note="Nur Namen. Ein Produktwörterbuch aus dem Arzneimittelverzeichnis <bdi dir=\"ltr\">openFDA</bdi> der U.S. FDA, Stand <bdi dir=\"ltr\">{coverage}</bdi>. Das ist keine klinische Orientierung: keine Dosierung, keine Indikationen, keine Wechselwirkungen, keine Beratung, und nichts davon wird gegen diesen Fall geprüft. Markennamen sind US-amerikanisch; ägyptische Handelsnamen weichen ab, lesen Sie die Packung. <bdi dir=\"ltr\">openFDA</bdi> erklärt, dass seine Daten nicht für klinische Entscheidungen validiert sind. Die Daten von <bdi dir=\"ltr\">openFDA</bdi> sind gemeinfrei unter <bdi dir=\"ltr\">CC0 1.0</bdi>, was ihre Veröffentlichung erlaubt. <bdi dir=\"ltr\">RxCUI</bdi>-Codes mit freundlicher Genehmigung der U.S. National Library of Medicine; <bdi dir=\"ltr\">NLM</bdi> ist für dieses Produkt nicht verantwortlich und befürwortet es nicht.",
    eg_note='Ägypten: der vollständige veröffentlichte Tarif, 8.868 Positionen in 97 Kapiteln mit 17.700 veröffentlichten Sätzen, von der ägyptischen Zollbehörde, abgerufen am 17. Dezember 2026. Eine Abfrage öffnet die Seite der Behörde selbst.',
    extract_chapters="Abgedeckte Kapitel: {list}",
    extract_dated="Auszug aus dem veröffentlichten Tarif, abgerufen am {date} um {time}",
    extract_headings="Abgedeckte Positionen: {list}",
    extract_named="Veröffentlichter Auszug: {tag}",
    in_force="In Kraft",
    loaded_note="Geladen: {n} in {chapters}. Fassung in Kraft seit {eff}. {extract}. Jeder Satz unten trägt seinen eigenen Ursprung, sein Wirksamkeitsdatum und seinen Status, mit Herausgeber und Lizenz.",
    loaded_partial_note="Bisher geladen: {n} in {chapters}, der Rest des Tarifs ist noch nicht gelesen. Fassung in Kraft seit {eff}. {extract}. Jeder Satz unten trägt seinen eigenen Ursprung, sein Wirksamkeitsdatum und seinen Status, mit Herausgeber und Lizenz.",
    no_desc="Keine Beschreibung für diese Zeile in diesem Auszug; der Code ist die Kennung des Herausgebers.",
    not_found="Dieser Code liegt nicht im geladenen Kapitel. Es wird kein Satz ersetzt.",
    not_in_force="Noch nicht in Kraft, ab {date}",
    not_loaded_body="Für {country} haben wir noch keinen amtlichen Tarif geladen, und wir zeigen keinen HS6-Satz, den wir vielleicht nicht veröffentlichen dürfen.",
    not_loaded_title="Für dieses Land ist kein Tarif geladen",
    origin_all="Alle Ursprünge",
    origin_only="Nur {scope}",
    prefix_note="Der Zoll wird auf der achtstelligen Zeile {code} festgesetzt; das ist der gezeigte Satz.",
    r_eff_store="Wirksam ab",
    r_origin="Ursprungsbereich",
    r_rate_pref="Präferenzsatz",
    total_all_markets="(alle Märkte)",
    confirm_q="Sie haben Wörter eingegeben, deshalb wurde diese Position zugeordnet: {code} — {desc}. Ist das Ihre Ware?",
    confirm_yes="Ja, das ist die Position",
    confirm_no='Nein, das ist nicht die Position',
    excl_title="Was diese Schätzung nicht abdeckt",
    estimate_kind="Eine Schätzung aus der veröffentlichten Position. Keine Anmeldung und keine Einreihung.",
    sheet_local="Nur in diesem Browser auf diesem Gerät gespeichert. Löschen Sie es mit der Schaltfläche unten.",
    sheet_unknown="Markt unbekannt (gespeichert, bevor das Blatt Märkte erfasste)",
    save_failed="Dieser Browser hat das Arbeitsblatt nicht gespeichert; die Position steht nur auf diesem Bildschirm. Laden Sie die CSV herunter.",
    cleared_all="Arbeitsblatt auf diesem Gerät gelöscht.",
    bad_number="Das ist keine Zahl, die ich verwenden kann: Betrag in Ziffern, höchstens zwei Nachkommastellen, nicht negativ.",
    r_rate_col2="Spalte-2-Satz (keine normalen Handelsbeziehungen)",
    regime_mfn="Allgemein (MFN)",
    regime_col2="Spalte 2 (keine normalen Handelsbeziehungen)",
    regime_pref="Präferenziell",
    regime_add="Zusatzzoll",
    rates_one="veröffentlichter Satz",
    rates_many="veröffentlichte Sätze",
    r_status="Status",
    scope_as_published="wie veröffentlicht",
    source_tag="Quellkennzeichen <bdi dir=\"ltr\">{tag}</bdi>.",
    store_hint="Geben Sie einen Code ein oder beschreiben Sie die Ware und drücken Sie „Lesen“.",
))
PROJECTS['homzdoctor']['t'].update(dict(
    drug_list_label="Vorschläge für Arzneimittelnamen",
    drug_note="Nur Namen. Ein Produktwörterbuch aus dem Arzneimittelverzeichnis <bdi dir=\"ltr\">openFDA</bdi> der U.S. FDA, Stand <bdi dir=\"ltr\">{coverage}</bdi>. Das ist keine klinische Orientierung: keine Dosierung, keine Indikationen, keine Wechselwirkungen, keine Beratung, und nichts davon wird gegen diesen Fall geprüft. Markennamen sind US-amerikanisch; ägyptische Handelsnamen weichen ab, lesen Sie die Packung. <bdi dir=\"ltr\">openFDA</bdi> erklärt, dass seine Daten nicht für klinische Entscheidungen validiert sind. Die Daten von <bdi dir=\"ltr\">openFDA</bdi> sind gemeinfrei unter <bdi dir=\"ltr\">CC0 1.0</bdi>, was ihre Veröffentlichung erlaubt. <bdi dir=\"ltr\">RxCUI</bdi>-Codes mit freundlicher Genehmigung der U.S. National Library of Medicine; <bdi dir=\"ltr\">NLM</bdi> ist für dieses Produkt nicht verantwortlich und befürwortet es nicht.",
))
I18N['homzdoctor'].update(dict(
    drug_list_label="Vorschläge für Arzneimittelnamen",
    drug_none="Kein Name im Wörterbuch beginnt so. Schreiben Sie ihn als Freitext; ein Produkt, das im Wörterbuch fehlt, ist kein Beweis, dass es nicht existiert.",
    drug_note="Nur Namen. Ein Produktwörterbuch aus dem Arzneimittelverzeichnis <bdi dir=\"ltr\">openFDA</bdi> der U.S. FDA, Stand <bdi dir=\"ltr\">{coverage}</bdi>. Das ist keine klinische Orientierung: keine Dosierung, keine Indikationen, keine Wechselwirkungen, keine Beratung, und nichts davon wird gegen diesen Fall geprüft. Markennamen sind US-amerikanisch; ägyptische Handelsnamen weichen ab, lesen Sie die Packung. <bdi dir=\"ltr\">openFDA</bdi> erklärt, dass seine Daten nicht für klinische Entscheidungen validiert sind. Die Daten von <bdi dir=\"ltr\">openFDA</bdi> sind gemeinfrei unter <bdi dir=\"ltr\">CC0 1.0</bdi>, was ihre Veröffentlichung erlaubt. <bdi dir=\"ltr\">RxCUI</bdi>-Codes mit freundlicher Genehmigung der U.S. National Library of Medicine; <bdi dir=\"ltr\">NLM</bdi> ist für dieses Produkt nicht verantwortlich und befürwortet es nicht.",
))

# The hub names the sixth project and says what it is: an early shell.
HOME.update(dict(sixth="Ein sechstes Projekt, DentaLoop, ist eine frühe Hülle und sagt das auch: das Rendering ist echt, die Verarbeitungskette ist noch nicht gebaut. <a href=\"/de/dentaloop/\">DentaLoop öffnen</a>."))

# The Innovator claims panel is built on feat/innovator-groq. Its strings sit in
# the same dict as the rest of the page, so the panel is translated the day it lands.
I18N['innovator'].update(dict(
    cl_title='Ansprüche aus einer Kurzbeschreibung',
    cl_note='Schreiben Sie die Kurzbeschreibung, lesen Sie die genannten Teile, prüfen und ändern Sie diese Liste, und schreiben Sie dann die Ansprüche daraus. Nichts wird aus einem Teil beansprucht, das nicht auf der Liste steht.',
    cl_rule='Nur Englisch: Das Modell liest Englisch, und die Ansprüche kommen auf Englisch zurück, damit ein Mensch sie prüft.',
    cl_limit='Kostenloser Tarif: etwa 50 Läufe pro Tag, danach pausiert es bis 00:00 UTC.',
    cl_label='Die Kurzbeschreibung (auf Englisch schreiben)',
    cl_ph='Ein Solartrockner mit passivem Luftkanal und einem Kamin, der den Durchfluss bestimmt',
    cl_read='Teile lesen',
    cl_clear='Leeren',
    cl_features='Teile, die die Kurzbeschreibung nennt',
    cl_features_hint='Jeder Teil trägt die Wörter, aus denen er stammt. Korrigieren Sie einen Namen, entfernen Sie einen Teil, den die Kurzbeschreibung nicht nennt, ergänzen Sie einen fehlenden, und schreiben Sie dann die Ansprüche.',
    cl_write='Ansprüche aus dieser Liste schreiben',
    cl_claims='Ansprüche',
    cl_checks='Prüfungen',
    cl_legal='Ein Entwurf zum Prüfen durch einen Menschen. Keine Anmeldung, keine Neuheitssuche und keine Rechtsberatung.',
    cl_need='Schreiben Sie zuerst die Kurzbeschreibung.',
    cl_short='Das ist zu kurz, um Teile daraus zu lesen. Beschreiben Sie die Vorrichtung in ein paar Sätzen.',
    cl_reading='Teile werden gelesen...',
    cl_refused='Es wurden keine Ansprüche geschrieben. {r}',
    cl_noparts='Aus dieser Kurzbeschreibung wurden keine Teile gelesen, also wurden keine Ansprüche geschrieben.',
    cl_failed='Das Modell hat nicht geantwortet, es wurde nichts geschrieben. Versuchen Sie es erneut.',
    cl_writing='Ansprüche werden aus Ihrer Liste geschrieben...',
    cl_ready='Ansprüche in {n} s geschrieben.',
    cl_unchecked='Einige Prüfungen sind nicht bestanden, das Gescheiterte ist unten markiert.',
    cl_unsourced='in den Ansprüchen genannt, aber nicht in der Kurzbeschreibung: {l}',
    cl_truncated='endet vor dem Schluss',
    cl_covers='in Anspruch {l} wiedergegeben',
    cl_recites='gibt wieder: {l}',
    cl_nocover='in keinem Anspruch wiedergegeben',
    cl_allgood='Jeder Teil der Liste ist wiedergegeben, und nichts in den Ansprüchen steht außerhalb der Kurzbeschreibung.',
    cl_src_title='Verwandte Forschung',
    cl_src_note='Durchsuchen Sie öffentliche Datenbanken mit wenigen öffentlichen Suchwörtern. Fügen Sie die Kurzbeschreibung nicht ein: eine nicht angemeldete Erfindung ist nicht öffentlich, und ein Suchfeld ist eine Offenbarung.',
    cl_src_label='Suchwörter (öffentlich)',
    cl_src_ph='Photovoltaikmodul Staubreinigung rotierende Bürste',
    cl_src_run='Quellen durchsuchen',
    cl_src_busy='Wird gesucht...',
    cl_src_patents='Erteilte Patente',
    cl_src_papers='Aufsätze',
    cl_src_sources='Quellen',
    cl_src_nopatents='Keine Treffer im lokalen Piloten. Er enthält {n} Patente zur Reinigung von Photovoltaikmodulen, {a} bis {b}, und es ist keine Suche über alle Patente.',
    cl_src_nopapers='Keine Aufsätze passten zu diesen Wörtern.',
    cl_src_papersfail='Die Aufsatzquellen haben nicht geantwortet, das ist also kein Nullergebnis.',
    cl_src_ok='hat geantwortet',
    cl_src_failed='hat nicht geantwortet: {r}',
    cl_src_notconf='noch nicht eingerichtet',
    cl_src_coverage='{n} Einträge, {a} bis {b}',
    cl_src_needed='Geben Sie zuerst ein paar öffentliche Suchwörter ein.',
    cl_src_short='Verwenden Sie zwei bis acht kurze Wörter, keine Beschreibung der Erfindung.',
    cl_src_fail='Die Quellenabfrage hat nicht geantwortet, es wurde nichts hinzugefügt.',
))

# The defaults these pages fall back to when a dictionary is short. They are the
# same words the page already shows, so the fallback can never disagree with it.
I18N['customs'].update(dict(r_desc='Beschreibung', r_eff='Amtsblatt gültig ab', r_rate='Ordentlicher Einfuhrzollsatz', s_cif='Zollwert'))
I18N['homzdoctor'].update(dict(cases_title='Gespeicherte Fälle'))
I18N['procad'].update(dict(svg_title='ProCAD-Schnitt', svg_desc='Umriss des Schnitts, 1 mm = 1 Einheit, von oben gesehen.'))

# The customs store prints five components; these name them for the reader.
I18N['customs'].update(dict(
    comp_title='Was die Grenze erhebt',
    comp_pref='Präferenzzoll',
    comp_table='Tabellensteuer',
    comp_fixed='Festgebühr',
    comp_safeguard='Schutzmaßnahmenzoll',
    comp_excluded='Der Satz dieser Position steht nicht im vorliegenden Tarif, daher gibt es keine Summe. Ausgenommen: ',
    comp_needs='Diese Position braucht {v}, bevor eine Zahl möglich ist.',
))
I18N['customs'].update(dict(comp_outside='außerhalb der Abgabe- und Mehrwertsteuerbasis', comp_why='Warum diese Zahl'))
I18N['customs'].update(dict(comp_needs_cc='abhängig vom Hubraum (cc)'))
I18N['customs'].update(dict(
    ask_label='Was importieren Sie?',
    ask_ph='Ein Code, ein Link oder das Produkt in Ihren Worten — zum Beispiel: kabellose Ohrhörer, 40 Dollar, aus China',
    ask_go='Lesen',
    ask_photo='Foto hochladen',
    ask_photo_hint='Ein Foto kann nicht zeigen, woraus die Waren bestehen.',
    ask_photo_confirm='Wenn das die Ware ist, bestätige, dann wird der Betrag für diese Position berechnet.',
    ask_photo_line='Auf einem Foto erkannt: {code} — {desc}.',
    ask_photo_yes='Das ist die Ware',
    ask_photo_no='Nicht diese',
    ask_photo_pick='Wähle die Position, die zur Ware passt, oder tippe ein, woraus sie besteht.',
    ask_photo_fail='Diese Datei konnte nicht gelesen werden. Versuche ein anderes Foto.',
    ask_hint='Ein Feld — ein Code, ein Produktlink oder eine Beschreibung — und „Lesen“ zeigt den veröffentlichten Satz dieser Position und für Ägypten den Zollwert aus Ihren Angaben; die Abgaben ergeben sich aus der Anmeldung und der Bewertung, nicht aus dieser Seite. Es liest, was Sie geschrieben haben, und zeigt den veröffentlichten Satz dieser Position und für Ägypten den Zollwert aus Ihren Angaben. Die Abgaben ergeben sich aus der Anmeldung und der Bewertung, nicht aus dieser Seite.',
    ask_line='Tarifposition',
    ask_desc='Veröffentlichte Beschreibung',
    ask_estimate='Was der Zoll nimmt',
    ask_reading='Wird gelesen…',
    ask_nolink='Der Link konnte nicht gelesen werden: Der Shop antwortet keiner Anfrage von einem Server, das gilt für AliExpress und Temu. Fügen Sie den Produkttitel oder die Beschreibung ein, die Sie auf der Seite sehen.',
    ask_noanswer='Das ließ sich nicht als Produkt lesen. Beschreiben Sie es mit Worten, mit Material oder Verwendung.',
    ask_choice='Mehrere veröffentlichte Positionen passen. Wählen Sie eine:',
    ask_offline='Der Lesedienst hat nicht geantwortet. Die Codesuche unten funktioniert weiter.',
))

I18N['customs'].update(dict(comp_input_cc='den Hubraum (cc)', comp_brackets='Staffel nach Hubraum: {v}'))
I18N['customs'].update(dict(ask_total='{total} auf einen Zollwert von {value} ({pct}%)'))
I18N['customs'].update(dict(ask_partial='Einige Abgaben dieser Position ließen sich nicht berechnen; das ist der bisher errechnete Betrag.'))
I18N['customs'].update(dict(ask_charges_total='Abgaben insgesamt'))
I18N['customs'].update(dict(ask_not_priced='in dieser Antwort nicht berechnet'))
I18N['customs'].update(dict(ask_landed_total='Zollwert zuzuglich Abgaben'))
I18N['customs'].update(dict(origin_under='Satz nach'))

I18N['customs'].update(dict(
    fx_reading='Wechselkurs wird gelesen…', fx_read='gelesen {time}',
    fx_cif='Zollwert = {v} EGP, umgerechnet zu 1 {base} = {rate} EGP.',
    fx_caveat='Ein Referenzkurs. Eine Zollanmeldung nutzt den Kurs, den die Behörde am Tag der Anmeldung festsetzt; der angemeldete Wert kann deshalb abweichen.',
    fx_fail='Der aktuelle Kurs konnte nicht gelesen werden, deshalb wurde der Betrag nicht umgerechnet. Versuchen Sie es erneut oder tragen Sie den Betrag in EGP ein.'))

I18N['customs'].update(dict(ask_country_ready='Für dieses Land ist noch kein Betrag berechnet. Die veröffentlichten Sätze stehen unten; der Betrag gilt vorerst nur für Ägypten, weil nur Ägypten alle Bestandteile einer Summe hat.'))


# A reading that fails says so in this language, from the code the engine sends.
I18N['customs'].update(dict(
    ask_photo_bad='Diese Datei ist kein Bild, das diese Seite lesen kann. Verwenden Sie ein Foto als JPEG, PNG oder WebP mit höchstens 2 MiB, oder beschreiben Sie das Produkt mit Worten.',
    ask_photo_none='Auf dem Foto war kein Produkt zu erkennen, deshalb wurde keine Position gesucht. Beschreiben Sie es mit Worten.',
    ask_invalid_code="Dieser Zolltarifcode ist ungültig. Prüfen Sie die Ziffern und versuchen Sie es erneut.",
    ask_chapter_unavailable="Das Kapitel für diesen Code konnte nicht geladen werden. Es wurde kein Ersatzsatz verwendet.",
    ask_read_failed="Diese Anfrage konnte nicht gelesen werden. Prüfen Sie die Eingabe oder suchen Sie unten nach dem Code.",
    ask_photo_off="Das Lesen von Fotos ist derzeit nicht verfügbar. Versuchen Sie, das Produkt mit Worten zu beschreiben."))

# Innovator: the concept panel, its labels, and the retired patent-draft keys.

PROJECTS['innovator']['t'].update(dict(
    cc_abs='nur Zusammenfassung',
    cc_based='Aus dem oben genannten Stand der Technik gebaut',
    cc_chars='{n} Zeichen',
    cc_clear='Auswahl löschen',
    cc_dropped='{n} Konzepte wurden verworfen, weil sie keinen der markierten Einträge nannten oder unvollständig waren.',
    cc_failed='Die Konzepte sind nicht zurückgekommen. Versuchen Sie es erneut.',
    cc_field_label='Was bauen Sie, und wofür',
    cc_field_ph='Eine Reinigungsbürste für Module, die eine Werkstatt bauen kann',
    cc_fig_open='Abbildung öffnen',
    cc_figs='Abbildungen im Originalartikel',
    cc_full='Volltext',
    cc_no_model='Das Modell ist an diese Bereitstellung nicht gebunden, deshalb wurde kein Konzept geschrieben.',
    cc_no_text='Keiner der markierten Einträge hat einen frei lesbaren Volltext oder eine Zusammenfassung, deshalb wurde kein Konzept geschrieben.',
    cc_none='kein Text',
    cc_note='Markieren Sie oben bis zu acht Einträge und kombinieren Sie sie. Jedes Konzept entsteht aus diesen Einträgen, nennt sie und sagt, wo es eingesetzt würde. Das ist keine Neuheitsrecherche und keine Patentanmeldung. Die Konzepte kommen auf Englisch zurück.',
    cc_novelty='Neuheit nicht bewertet. Freiheit der Nutzung nicht bewertet.',
    cc_parts='Teile',
    cc_ready='{n} Konzepte, aus dem markierten Stand der Technik gebaut.',
    cc_run='Markierte Einträge zu Konzepten kombinieren',
    cc_running='{n} Einträge werden gelesen, dann die Konzepte geschrieben…',
    cc_cost='Ein Klick sendet {n} Einträge und {chars} Zeichen an ein Modell, das in einem einzigen Aufruf drei bis fünf Konzepte schreibt. Dieser Aufruf kommt aus dem kostenlosen Modellkontingent dieser Seite, das geteilt ist und sich einmal täglich um 02:00 Kairoer Zeit erneuert. Diese Seite kann nicht lesen, wie viel davon übrig ist. Ist es verbraucht, sagt die Antwort das, und es wird nichts geschrieben.',
    cc_send_preview='{n} Einträge und {chars} Zeichen Text werden gesendet; {k} davon sind länger, als ein Eintrag senden darf, deshalb fehlt ihr Ende.',
    iv_doi_outside='Dieser Eintrag ist von {d} und liegt außerhalb des gewählten Zeitraums. Er erscheint, weil Sie ihn über seine Nummer aufgerufen haben.',
    cc_sch_alt='Skizze der in diesem Konzept genannten Teile',
    cc_schematic='Erläuternde Skizze. Nicht maßstabsgerecht. Keine Fertigungszeichnung.',
    cc_sources='Was das Modell gelesen hat',
    cc_steps='Bauschritte',
    cc_title='Konzepte aus den markierten Einträgen',
    cc_use='Wo es eingesetzt wird',
    cc_warn='Dieses Konzept verwendet Neuheits-Sprache. Es ist keine Neuheitsfeststellung.',
    more='Mehr anzeigen',
    oa='Open-Access-Kopie',
    pick='Auswählen',
    date_conflict_line='die Register widersprechen sich bei diesem Datum, daher wird keines als gesichert gedruckt', prec_day='Tag', prec_month='Monat', prec_year='Jahr', prec_label='Genauigkeit', date_conflict='die Register widersprechen sich bei diesem Datum', date_unknown='kein Publikationsdatum im Eintrag', state_retracted='zurückgezogen: das Register meldet, dass dieser Befund zurückgezogen wurde', state_corrected='korrigiert: das Register meldet eine Korrektur zu diesem Eintrag', ris_note='In der RIS-Datei bleibt M3 (Dokumentart) leer, wenn das Register keine Art sendet; die Art ist meist der letzte Teil der Publikationsnummer, etwa B1 in EP0328049B1.', src_answered='hat geantwortet', src_no_answer='hat nicht geantwortet', src_line='Register bei dieser Suche', pick_meta='Nur Metadaten: kein lesbarer Text, daher nicht auswählbar', pick_retracted='Zurückgezogen, daher nicht auswählbar', pick_one='{s} auswählen',
    results_source_one='1 Quelle hat geantwortet',
    results_sources='{n} Quellen haben geantwortet',
    sel_count='{n} ausgewählt',
    sel_max='Acht Einträge auf einmal. Entmarkieren Sie zuerst einen.',
    sel_none='Markieren Sie Ergebnisse, um sie zu kombinieren.',
    src_failed='hat nicht geantwortet ({s})',
    src_matches='{n} Treffer',
    src_returned='{n} auf dieser Seite',
))
I18N['innovator'].update(dict(
    cc_abs='nur Zusammenfassung',
    cc_based='Aus dem oben genannten Stand der Technik gebaut',
    cc_chars='{n} Zeichen',
    cc_dropped='{n} Konzepte wurden verworfen, weil sie keinen der markierten Einträge nannten oder unvollständig waren.',
    cc_failed='Die Konzepte sind nicht zurückgekommen. Versuchen Sie es erneut.',
    cc_fig_open='Abbildung öffnen',
    cc_figs='Abbildungen im Originalartikel',
    cc_full='Volltext',
    cc_img_allowance='Das kostenlose Bildkontingent für heute ist aufgebraucht. Die beschriftete Skizze wird gezeigt.',
    cc_img_alt='Abbildung von {s}',
    cc_img_loading='Eine Abbildung dieses Konzepts wird gezeichnet…',
    cc_img_note='Eine Abbildung des Konzepts, keine technische Zeichnung und nicht maßstabsgerecht.',
    cc_img_unavailable='Der Bilderdienst ist heute nicht verfügbar. Die beschriftete Skizze wird gezeigt.',
    cc_no_model='Das Modell ist an diese Bereitstellung nicht gebunden, deshalb wurde kein Konzept geschrieben.',
    cc_no_text='Keiner der markierten Einträge hat einen frei lesbaren Volltext oder eine Zusammenfassung, deshalb wurde kein Konzept geschrieben.',
    cc_none='kein Text',
    cc_novelty='Neuheit nicht bewertet. Freiheit der Nutzung nicht bewertet.',
    cc_parts='Teile',
    cc_ready='{n} Konzepte, aus dem markierten Stand der Technik gebaut.',
    cc_running='{n} Einträge werden gelesen, dann die Konzepte geschrieben…',
    cc_cost='Ein Klick sendet {n} Einträge und {chars} Zeichen an ein Modell, das in einem einzigen Aufruf drei bis fünf Konzepte schreibt. Dieser Aufruf kommt aus dem kostenlosen Modellkontingent dieser Seite, das geteilt ist und sich einmal täglich um 02:00 Kairoer Zeit erneuert. Diese Seite kann nicht lesen, wie viel davon übrig ist. Ist es verbraucht, sagt die Antwort das, und es wird nichts geschrieben.',
    cc_send_preview='{n} Einträge und {chars} Zeichen Text werden gesendet; {k} davon sind länger, als ein Eintrag senden darf, deshalb fehlt ihr Ende.',
    iv_doi_outside='Dieser Eintrag ist von {d} und liegt außerhalb des gewählten Zeitraums. Er erscheint, weil Sie ihn über seine Nummer aufgerufen haben.',
    cc_sch_alt='Skizze der in diesem Konzept genannten Teile',
    cc_schematic='Erläuternde Skizze. Nicht maßstabsgerecht. Keine Fertigungszeichnung.',
    cc_sources='Was das Modell gelesen hat',
    cc_steps='Bauschritte',
    cc_use='Wo es eingesetzt wird',
    cc_warn='Dieses Konzept verwendet Neuheits-Sprache. Es ist keine Neuheitsfeststellung.',
    more='Mehr anzeigen',
    oa='Open-Access-Kopie',
    pick='Auswählen',
    date_conflict_line='die Register widersprechen sich bei diesem Datum, daher wird keines als gesichert gedruckt', prec_day='Tag', prec_month='Monat', prec_year='Jahr', prec_label='Genauigkeit', date_conflict='die Register widersprechen sich bei diesem Datum', date_unknown='kein Publikationsdatum im Eintrag', state_retracted='zurückgezogen: das Register meldet, dass dieser Befund zurückgezogen wurde', state_corrected='korrigiert: das Register meldet eine Korrektur zu diesem Eintrag', ris_note='In der RIS-Datei bleibt M3 (Dokumentart) leer, wenn das Register keine Art sendet; die Art ist meist der letzte Teil der Publikationsnummer, etwa B1 in EP0328049B1.', src_answered='hat geantwortet', src_no_answer='hat nicht geantwortet', src_line='Register bei dieser Suche', pick_meta='Nur Metadaten: kein lesbarer Text, daher nicht auswählbar', pick_retracted='Zurückgezogen, daher nicht auswählbar', pick_one='{s} auswählen',
    results_source_one='1 Quelle hat geantwortet',
    results_sources='{n} Quellen haben geantwortet',
    sel_count='{n} ausgewählt',
    sel_max='Acht Einträge auf einmal. Entmarkieren Sie zuerst einen.',
    sel_none='Markieren Sie Ergebnisse, um sie zu kombinieren.',
    src_failed='hat nicht geantwortet ({s})',
    src_matches='{n} Treffer',
    src_returned='{n} auf dieser Seite',
))
for _d in (PROJECTS['innovator']['t'], I18N['innovator']):
    for _k in [k for k in list(_d) if k.startswith(('pd_', 'cl_'))]:
        del _d[_k]
PROJECTS['innovator']['notes'][1][1].append('Die Konzepte kommen nur auf Englisch zurück, auch auf der deutschen Seite: das Modell liest und schreibt Englisch, deshalb stehen Zusammenfassungen, Bauschritte und Verwendungssätze auf Englisch, während die Seite drumherum in Ihrer Sprache bleibt.')

# Innovator notes: the bullets the English list gained, and the two that still
# described the old Crossref-only page.
_inn_notes = PROJECTS['innovator']['notes']
_inn_notes[0][1][0] = 'Durchsucht Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar und Europe PMC aus einem Feld und zeigt die Trefferzahl jeder Quelle neben den angezeigten Ergebnissen.'
_inn_sentence = 'Das Markieren von Einträgen kombiniert sie zu drei bis fünf Konzepten, jedes mit einer Zusammenfassung, einer geordneten Bausequenz und einem Verwendungssatz. Jedes Konzept nennt die Einträge, aus denen es stammt.'
if len(_inn_notes[0][1]) == 4:
    _inn_notes[0][1][3] = _inn_sentence
elif _inn_sentence not in _inn_notes[0][1]:
    _inn_notes[0][1].append(_inn_sentence)
_inn_notes[1][1].extend(['Die Skizze eines Konzepts ist erläuternd: nicht maßstabsgerecht und keine Fertigungszeichnung. Maße und Toleranzen lassen sich aus dem Text des Standes der Technik nicht gewinnen.', 'Abbildungen erscheinen als genaue Verweise auf den Originalartikel, mit ihrer Bildunterschrift, nicht als Kopien.'])
_inn_notes[2][1][0] = 'Crossref-REST-API, <a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>, und OpenAlex, <a class="textlink" href="https://api.openalex.org/works" rel="noopener">api.openalex.org</a>. Keine der beiden verlangt einen Schlüssel oder eine Karte.'
_inn_notes[2][1].append('Der Volltext kommt aus der Volltext-API von Europe PMC, wenn eine Open-Access-Kopie existiert; sonst wird nur die Zusammenfassung gelesen, und die Seite sagt, was gelesen wurde.')
I18N['innovator'].update(dict(
    iv_interp='Suche nach: {s}', iv_interp_done='Gesucht nach: {s}',
    iv_from_sentence='die bedeutungstragenden Wörter aus Ihrem Text',
    iv_doi='Das ist ein DOI. Sein Eintrag wird geöffnet: {s}',
    iv_link_unread_short='der Link war nicht lesbar, deshalb wurden seine Wörter gesucht',
    iv_index_checked='Geprüft um {t}; unter dieser Formulierung führt das EPO-Register nichts.', iv_index_pending='Das Register braucht für diese Formulierung etwa eine Minute, weil es sie noch nicht gelesen hat; aus diesem Besuch wurde nichts gespeichert. Weniger Wörter versuchen oder später wiederkommen.',
    doi_missing='Kein Register führt den DOI {s}. Prüfen Sie die Nummer oder fügen Sie stattdessen den Link zum Artikel ein.',
    reason_not_found='kein Eintrag für diesen DOI',
    iv_patent='Das sieht nach einer Patentnummer aus. Patente werden hier nicht durchsucht; öffnen Sie sie im Register.',
    iv_patent_short='Keine Suche ausgeführt: Patente werden hier nicht durchsucht.',
))
I18N['innovator'].update(dict(
    cc_img_note='Eine erzeugte Illustration. Nicht maßstabsgetreu. Keine Zeichnung des tatsächlichen Geräts.',
    cc_img_alt='Erzeugte Illustration von {s}',
    cc_no_text='Diese Einträge haben keinen offenen Volltext und keine Zusammenfassung, die diese Seite lesen kann; es wurde kein Konzept geschrieben. Wählen Sie Einträge mit Volltext oder suchen Sie erneut.',
))
I18N['innovator'].update(dict(iv_future='{n} Einträge wurden ausgelassen, weil das Register ihnen ein Veröffentlichungsdatum in der Zukunft gibt.'))
I18N['innovator'].update(dict(
     tk_h='Durchsprechen',
     tk_lede='Sagen Sie die Idee in eigenen Worten, tippend oder sprechend. Es fragt nach, was fehlt, Sie antworten, und wenn die Idee steht, schreibt es die ganze Erfindung mit Bild.',
     tk_ph='Idee beschreiben oder die Frage beantworten',
     tk_send='Senden',
     tk_mic='Sprechen',
     tk_compose='Die ganze Erfindung schreiben',
     tk_thinking='Denkt nach...',
))
PROJECTS['innovator']['t'].update(dict(
    tk_h='Durchsprechen',
    tk_lede='Sagen Sie die Idee in eigenen Worten, tippend oder sprechend. Es fragt nach, was fehlt, Sie antworten, und wenn die Idee steht, schreibt es die ganze Erfindung mit Bild.',
    tk_ph='Idee beschreiben oder die Frage beantworten',
    tk_send='Senden',
    tk_mic='Sprechen',
    tk_compose='Die ganze Erfindung schreiben',
    tk_thinking='Denkt nach...',
))
I18N['innovator'].update(dict(
    tk_you='Sie',
    tk_it='Es',
    tk_ready='Die Idee hat, was sie braucht. Schreiben Sie sie auf, wenn Sie so weit sind.',
    tk_still='Noch offen: ',
    tk_err='Es hat nicht geantwortet. Versuchen Sie es erneut.',
    tk_measure='Vor dem Bau messen oder wählen',
    tk_limits='Was hier nicht geklärt ist',
    tk_label='Aus Ihrer Beschreibung geschrieben. Keine Neuheitssuche.',
    tk_incomplete='Es konnte die ganze Erfindung noch nicht schreiben. Beantworten Sie noch eine Frage.',
    tk_listening='Hört zu...',
    tk_mic_err='Das Mikrofon hat nicht geantwortet. Tippen Sie stattdessen.',
))
PROJECTS['innovator']['t'].update(dict(
    tk_you='Sie',
    tk_it='Es',
    tk_ready='Die Idee hat, was sie braucht. Schreiben Sie sie auf, wenn Sie so weit sind.',
    tk_still='Noch offen: ',
    tk_err='Es hat nicht geantwortet. Versuchen Sie es erneut.',
    tk_measure='Vor dem Bau messen oder wählen',
    tk_limits='Was hier nicht geklärt ist',
    tk_label='Aus Ihrer Beschreibung geschrieben. Keine Neuheitssuche.',
    tk_incomplete='Es konnte die ganze Erfindung noch nicht schreiben. Beantworten Sie noch eine Frage.',
    tk_listening='Hört zu...',
    tk_mic_err='Das Mikrofon hat nicht geantwortet. Tippen Sie stattdessen.',
))
I18N['innovator'].update(dict(
    tk_changed='Geändert: ',
    tk_revised='Überarbeitet.',
    tk_written='Geschrieben. Sagen Sie, was sich ändern soll, und es ändert sich.',
))
PROJECTS['innovator']['t'].update(dict(
    tk_changed='Geändert: ',
    tk_revised='Überarbeitet.',
    tk_written='Geschrieben. Sagen Sie, was sich ändern soll, und es ändert sich.',
))
I18N['innovator'].update(dict(cc_secs='{n} s'))
I18N['innovator'].update(dict(ai_fail='Das Modell hat nicht geantwortet. Es wurde nichts geschrieben.'))
I18N['innovator'].update(dict(cc_too_few='Nur {n} Konzepte haben die markierten Einträge zitiert, drei sind nötig. Wählen Sie Einträge mit Volltext und versuchen Sie es erneut.'))
I18N['innovator'].update(dict(cc_model_failed='Der Modellaufruf ist fehlgeschlagen, es wurde kein Konzept geschrieben. Versuchen Sie es gleich noch einmal.'))


I18N['customs'].update(dict(
    store_loading='Kapitel wird gelesen…',
    total_excl_unknown='· {n} ohne Markt, nicht gezählt',
    not_in_total='nicht in der Summe',
    rows_one='Zeile',
    rows_many='Zeilen',
    in_force_short='Noch nicht in Kraft',
    ask_head_line='Position {code}: {list}.',
    ask_head_none='Position {code}. Kein Satz darauf lässt sich als Prozentsatz des Werts ausdrücken.',
    ask_other_code='{country}: der veröffentlichte Satz für diesen Code steht unten. Abgaben und Summe werden nur für Ägypten berechnet.',
    ask_other_words='{country} liest in diesem Feld einen Code, und auch Wörter oder einen Link. Wörter und Links werden für {words} gelesen: Geben Sie den Code ein, fügen Sie einen Produktlink ein oder beschreiben Sie die Ware.',
    confirm_no_done='Nichts wurde übernommen. Geben Sie den Code ein, wenn Sie ihn kennen, oder beschreiben Sie das Produkt mit anderen Worten.',
    csv_total='SUMME Zollwert (Abgaben werden hier nicht summiert; Zeilen ohne Markt sind nicht in dieser Summe)',
))
I18N['innovator'].update(dict(cc_too_few='Nur {n} Konzepte haben die markierten Einträge zitiert, drei sind nötig. Wählen Sie Einträge mit Volltext und versuchen Sie es erneut.'))
I18N['innovator'].update(dict(cc_model_failed='Der Modellaufruf ist fehlgeschlagen, es wurde kein Konzept geschrieben. Versuchen Sie es gleich noch einmal.'))

I18N['innovator'].update(dict(
    retry='Erneut versuchen',
    searching='Suche in Publikationsquellen…',
    search_slow='Keine Antwort in {n} Sekunden. Die Publikationsquellen haben nicht rechtzeitig geantwortet, deshalb wird nichts angezeigt.',
    search_failed='Die Publikationsquellen haben nicht geantwortet. Erneut versuchen.',
))

I18N['innovator'].update(dict(
    cc_img_retry='Dieses Bild zeichnen',
    cc_img_queue='Der kostenlose Bilddienst zeichnet immer nur ein Bild, deshalb bleibt hier die beschriftete Skizze. Fordern Sie es einzeln an, wenn der Dienst frei ist.',
    cc_img_waiting='Der kostenlose Bilddienst ist beschäftigt. Wir fragen in {s} Sekunden noch einmal.',
    iv_searched_on='Das Register wurde nach {w} durchsucht.',
    iv_index_fetched='Diese Zeilen wurden am {d} aus dem Register gelesen; sie bleiben gespeichert, damit die nächste Suche zu diesem Thema sofort antwortet.',
    iv_also_published='Auch veröffentlicht als',
    iv_families='Familien sind zusammengefasst: eine Zeile pro Erfindung, die weiteren Veröffentlichungsnummern stehen in der Zeile.',
    iv_src_all='Alle',
    iv_src_epo='EPO Linked Open Data',
    iv_src_uspto='USPTO Open Data Portal',
    iv_src_needs_key='Dieses Register wartet auf einen kostenlosen USPTO-Schlüssel: Der Seiteninhaber muss ihn mit einem Identitätsnachweis einrichten. Bis dahin liefert es hier nichts.',
    iv_src_waiting='wartet auf einen kostenlosen Schlüssel, den der Seiteninhaber mit einem Identitätsnachweis einrichtet',
    iv_src_none='keine Antwort',
    iv_src_timeout='Dieses Register hat nicht rechtzeitig geantwortet.',
    iv_src_failed='Dieses Register hat nicht geantwortet.',
))

I18N['customs'].update(dict(
    csv_subtotal='Zwischensumme',
    csv_market_note='nur {market}',
    csv_span_note='umfasst {list}',
    csv_nomarket='Zeilen ohne Markt, in keiner Summe',
    csv_total='SUMME Zollwert (Abgaben werden hier nicht summiert)',
))

I18N['customs'].update(dict(dup_line='Diese Position steht mit demselben Wert schon in der Tabelle und wurde nicht doppelt hinzugefügt. Ändern Sie den Wert oder löschen Sie die alte Zeile.'))

I18N['customs'].update(dict(dup_line='Diese Position steht mit {v} EGP schon in der Tabelle und wurde nicht erneut hinzugefügt. Ändern Sie den Wert dieser Zeile oder löschen Sie sie.'))

I18N['innovator'].update(dict(cc_unused='{n} der {total} markierten Einträge hatten keinen lesbaren Text und wurden nicht verwendet: {list}. Die Konzepte unten beruhen nur auf den Einträgen, die gelesen wurden.'))
I18N['innovator'].update(dict(tk_no_model='Das Modell ist an diese Bereitstellung nicht gebunden, deshalb wurde nichts geschrieben.', tk_model_failed='Der Modellaufruf ist fehlgeschlagen, deshalb wurde nichts geschrieben.', tk_incomplete_detail='Die Antwort kam zu kurz: {parts} Teile und {steps} Montageschritte, nötig sind mindestens 3 Teile und 6 Schritte.', tk_unreadable='Das Modell hat in einer Form geantwortet, die diese Seite nicht lesen kann.'))
I18N['innovator'].update(dict(cc_img_placeholder='Der kostenlose Bilddienst hat einen Limit-Hinweis statt eines Bildes geliefert, deshalb bleibt hier die beschriftete Skizze. Versuchen Sie es in einer Minute erneut.'))
I18N['customs'].update(dict(
    total_not_added='nicht addiert: {list} sind in verschiedenen Währungen bepreist. Die Zwischensumme jedes Markts steht über seinen Zeilen.',
    total_stale='nicht aktualisiert: ein Wert oben ist keine Zahl',
    csv_not_added='Keine Gesamtsumme: {list} sind in verschiedenen Währungen bepreist. Die Zwischensummen oben gelten je Markt.',
))

I18N['customs'].update(dict(confirm_gate='Nichts wird der Tabelle hinzugefügt, bis Sie antworten.'))

I18N['innovator'].update(dict(iv_window='{n} Einträge wurden ausgelassen, weil ihr Datum außerhalb der gewählten Daten liegt; {m} hatten kein Datum und konnten nicht eingeordnet werden.'))
I18N['innovator'].update(dict(cc_unused='{n} der {total} markierten Einträge hatten keinen lesbaren Text und wurden nicht verwendet: {list}. Die Konzepte unten beruhen nur auf den Einträgen, die gelesen wurden.'))

I18N['innovator'].update(dict(tk_no_model='Das Modell ist an diese Bereitstellung nicht gebunden, deshalb wurde nichts geschrieben.', tk_model_failed='Der Modellaufruf ist fehlgeschlagen, deshalb wurde nichts geschrieben.', tk_incomplete_detail='Die Antwort kam zu kurz: {parts} Teile und {steps} Montageschritte, nötig sind mindestens 3 Teile und 6 Schritte.', tk_unreadable='Das Modell hat in einer Form geantwortet, die diese Seite nicht lesen kann.'))

I18N['innovator'].update(dict(cc_img_placeholder='Der kostenlose Bilddienst hat einen Limit-Hinweis statt eines Bildes geliefert, deshalb bleibt hier die beschriftete Skizze. Versuchen Sie es in einer Minute erneut.'))

I18N['innovator'].update(dict(none_but_failed='Es kamen keine Einträge zurück, und {n} der Quellen haben nicht geantwortet: {list}. Das heißt nicht, dass es nichts gibt.', reason_rate_limited='kostenloses Tageskontingent aufgebraucht', reason_shared_pool='sein gemeinsamer kostenloser Pool ist erschöpft; er sagt nicht, wann er sich füllt', reason_timeout='zu langsam für eine Antwort', reason_upstream='mit einem Fehler geantwortet', reason_request='nicht erreichbar', iv_relevance='{n} Einträge wurden weggelassen, weil sie zu wenige Ihrer Wörter enthielten; was steht, beantwortet Ihre Frage.', reason_unknown='keine Antwort', cc_model_failed_named='{p} hat die Konzepte nicht geschrieben, es wurde nichts gezeigt. Erneut versuchen oder die Antwort im Hinweis oben lesen.', cc_model_unknown='das Modell'))

I18N['innovator'].update(dict(tk_clear='Löschen', tk_cleared='Gelöscht. Beginnen Sie neu mit Ihren eigenen Worten.'))

I18N['innovator'].update(dict(tk_cited='Aus den von Ihnen markierten Einträgen: '))

I18N['innovator'].update(dict(tk_grounded='Gestützt auf die {n} markierten Einträge ({s}).', tk_general='Allgemeines Gespräch: keine Einträge markiert, deshalb stützt sich hier nichts auf eine Quelle. Markieren Sie Einträge unter Quellen.', tk_no_register='Quelle nicht angegeben', type_journal='Zeitschriftenartikel', type_proc='Konferenzbeitrag', type_chapter='Buchkapitel', type_preprint='Preprint'))

I18N['innovator'].update(dict(tk_grounded_one='Gestützt auf den einen markierten Eintrag ({s}).', tk_render_failed='Die Antwort kam an, konnte aber nicht angezeigt werden. Versuchen Sie es erneut.'))

I18N['innovator'].update(dict(iv_window='{n} Einträge wurden ausgelassen, weil ihr Datum außerhalb der gewählten Daten liegt; {m} hatten kein Datum und konnten nicht eingeordnet werden.'))


I18N['innovator'].update(dict(iv_patents_head='Patente', iv_state_linked='Das Register führt diesen Eintrag; der Link öffnet sein Dokument. Sein Text wurde hier nicht gelesen.', iv_state_present='Das Register führt diesen Eintrag und sein Text war lesbar.', iv_state_unreadable='Das Register führt diesen Eintrag, aber Ansprüche oder Zusammenfassung waren nicht lesbar.', iv_state_withdrawn='Diese Veröffentlichung wurde zurückgezogen und sagt daher nichts über den Stand der Technik.', iv_state_number_unused='Diese Nummer wurde nie verwendet, es gibt also keine Veröffentlichung dahinter.', iv_state_document_missing='Das Register führt den Eintrag, aber nicht sein Dokument; es war nichts lesbar.', iv_state_snapshot_miss='Dieser datierte Schnappschuss enthält den Eintrag nicht: ein Fehlen im Schnappschuss, kein Fehlen des Eintrags.', iv_state_timeout='Das Register hat zu diesem Eintrag nicht geantwortet, es ist nichts darüber bekannt.'))

I18N['innovator'].update(dict(cc_evidence_none='Wähle einen Eintrag, um die Belege zu sehen, die das Studio nutzen würde.'))

I18N['innovator'].update(dict(iv_disclose_short='Es wurde nichts gesendet. Lies oben, was diese Seite verlassen würde, und setze dann das Häkchen.'))

I18N['innovator'].update(dict(cc_model_busy='Das Modell ist gerade besetzt, es wurde nichts geschrieben. Die Eintraege sind weiterhin gewaehlt; starten Sie es in einer Minute erneut.', cc_model_busy_quota='Das Modell war gerade besetzt und das kostenlose Tageskontingent ist aufgebraucht, es wurde nichts geschrieben. Starten Sie es in einer Minute erneut oder spaeter heute nach Mitternacht UTC.', cc_model_quota='Das kostenlose Kontingent fuer heute ist aufgebraucht, es wurde nichts geschrieben. Es kommt nach Mitternacht UTC zurueck.'))
I18N['innovator'].update(dict(cc_model_timeout='Das Modell hat nicht rechtzeitig geantwortet, es wurde nichts geschrieben. Die Eintraege sind weiterhin gewaehlt; starten Sie erneut.', cc_model_failed='Das Modell ist beim Schreiben gescheitert, es wurde nichts geschrieben. Starten Sie erneut.'))
I18N['innovator'].update(dict(tk_need_text='Schreiben Sie zuerst eine Frage und senden Sie sie dann.'))

# Fewer than three concepts is shown, not refused, so the page says how many came back.
I18N['innovator'].update(dict(cc_partial='{n} von {need} Konzepten sind zurückgekommen und stehen unten. Starte es erneut für mehr.'))

I18N['innovator'].update(dict(iv_no_abstract='{n} der {m} Einträge auf dieser Seite kamen ohne Zusammenfassung zurück; die Quellen, die eine führen, hatten für diese keine.', iv_no_venue='{n} der {m} Einträge auf dieser Seite kamen ohne Zeitschrift oder Ort zurück.'))

I18N['innovator'].update(dict(cc_patents_head='Patente im Dossier', cc_patents_not_sent='Patente sind mit Nummer und Registerstatus aufgeführt. Sie gehen nicht an das Modell: Konzepte entstehen aus den Publikationen, die Sie markieren.'))

I18N['innovator'].update(dict(
    iv_future_few='{n} Einträge wurden ausgelassen, weil das Register ihnen ein Veröffentlichungsdatum in der Zukunft gibt.',
    iv_future_many='{n} Einträge wurden ausgelassen, weil das Register ihnen ein Veröffentlichungsdatum in der Zukunft gibt.',
    iv_future_one='1 Eintrag wurde ausgelassen, weil das Register ihm ein Veröffentlichungsdatum in der Zukunft gibt.',
    iv_future_other='{n} Einträge wurden ausgelassen, weil das Register ihnen ein Veröffentlichungsdatum in der Zukunft gibt.',
    iv_future_two='{n} Einträge wurden ausgelassen, weil das Register ihnen ein Veröffentlichungsdatum in der Zukunft gibt.',
    iv_future_zero='{n} Einträge wurden ausgelassen, weil das Register ihnen ein Veröffentlichungsdatum in der Zukunft gibt.',
    iv_no_abstract='Ohne Zusammenfassung: {n} von {m} auf dieser Seite.',
    iv_no_venue='Ohne Zeitschrift oder Ort: {n} von {m} auf dieser Seite.',
    iv_nodate_few='{n} Einträge hatten kein Datum und konnten nicht eingeordnet werden.',
    iv_nodate_many='{n} Einträge hatten kein Datum und konnten nicht eingeordnet werden.',
    iv_nodate_one='1 Eintrag hatte kein Datum und konnte nicht eingeordnet werden.',
    iv_nodate_other='{n} Einträge hatten kein Datum und konnten nicht eingeordnet werden.',
    iv_nodate_two='{n} Einträge hatten kein Datum und konnten nicht eingeordnet werden.',
    iv_nodate_zero='{n} Einträge hatten kein Datum und konnten nicht eingeordnet werden.',
    iv_relevance_few='{n} Einträge wurden ausgelassen, weil sie zu wenige Ihrer Wörter enthielten, sodass die Anzeige die gestellte Frage beantwortet.',
    iv_relevance_many='{n} Einträge wurden ausgelassen, weil sie zu wenige Ihrer Wörter enthielten, sodass die Anzeige die gestellte Frage beantwortet.',
    iv_relevance_one='1 Eintrag wurde ausgelassen, weil er zu wenige Ihrer Wörter enthielt, sodass die Anzeige die gestellte Frage beantwortet.',
    iv_relevance_other='{n} Einträge wurden ausgelassen, weil sie zu wenige Ihrer Wörter enthielten, sodass die Anzeige die gestellte Frage beantwortet.',
    iv_relevance_two='{n} Einträge wurden ausgelassen, weil sie zu wenige Ihrer Wörter enthielten, sodass die Anzeige die gestellte Frage beantwortet.',
    iv_relevance_zero='{n} Einträge wurden ausgelassen, weil sie zu wenige Ihrer Wörter enthielten, sodass die Anzeige die gestellte Frage beantwortet.',
    iv_window_few='{n} Einträge wurden ausgelassen, weil ihr Datum außerhalb der gewählten Daten liegt.',
    iv_window_many='{n} Einträge wurden ausgelassen, weil ihr Datum außerhalb der gewählten Daten liegt.',
    iv_window_one='1 Eintrag wurde ausgelassen, weil sein Datum außerhalb der gewählten Daten liegt.',
    iv_window_other='{n} Einträge wurden ausgelassen, weil ihr Datum außerhalb der gewählten Daten liegt.',
    iv_window_two='{n} Einträge wurden ausgelassen, weil ihr Datum außerhalb der gewählten Daten liegt.',
    iv_window_zero='{n} Einträge wurden ausgelassen, weil ihr Datum außerhalb der gewählten Daten liegt.',
    none_but_failed='Es kamen keine Einträge zurück, und diese Quellen haben nicht geantwortet: {list}. Das heißt nicht, dass es nichts gibt.'))

I18N['innovator'].update(dict(
    reason_rate_limited='am gemeinsamen schlüssellosen Kontingent gedrosselt; es antwortet wieder, wenn es kann',
    iv_pool_note='{name} ist am gemeinsamen schlüssellosen Kontingent gedrosselt, deshalb fehlen die Ergebnisse gerade. Was diese Seite zeigt, kommt von den Quellen, die geantwortet haben, und {name} antwortet wieder, sobald es kann.'))

I18N['innovator'].update(dict(
    only_readable='Nur Einträge, die das Studio verwenden kann',
    iv_read_yes='Text, den diese Seite lesen kann',
    iv_read_no='nur Metadaten, kein Text zum Lesen'))

I18N['innovator'].update(dict(
    cc_no_text_named='Keiner der markierten Einträge hat Text, den diese Seite lesen kann, deshalb wurde kein Konzept geschrieben. Diese hier sind nur Metadaten: {list}. Mit „{only}“ sehen Sie die Einträge, die funktionieren.',
    cc_filter_on='Die Liste zeigt jetzt nur Einträge, die diese Seite lesen kann. Markieren Sie drei und starten Sie erneut.'))
PROJECTS['innovator']['t']['only_readable']='Nur Einträge, die das Studio verwenden kann'

I18N['innovator'].update(dict(iv_read_nocite='Text, den diese Seite lesen kann, aber kein DOI zum Zitieren'))

I18N['innovator'].update(dict(iv_read_unknown='kein Text auf dieser Karte; die offene Kopie hat ihn vielleicht, unbekannt bis zum Senden', cc_no_usable='Es wurde nichts gesendet: Keiner der markierten Einträge ist nutzbar, und jeder nennt den Grund: {list}. Mit „{only}“ sehen Sie die nutzbaren Einträge.'))

I18N['innovator'].update(dict(cc_not_sent='{n} der markierten Einträge wurden nicht gesendet: {list}. Jedem fehlt ein DOI oder eine arXiv-Nummer oder der Text, den diese Seite lesen kann.'))

I18N['innovator'].update(dict(cc_not_sent_one='Einer der markierten Einträge wurde nicht gesendet: {list}. Ihm fehlt ein DOI oder eine arXiv-Nummer oder der Text, den diese Seite lesen kann.', cc_not_sent_other='{n} der markierten Einträge wurden nicht gesendet: {list}. Jedem fehlt ein DOI oder eine arXiv-Nummer oder der Text, den diese Seite lesen kann.'))

I18N['innovator'].update(dict(cc_ready_read='{n} Konzepte, aus den tatsächlich gelesenen Einträgen.'))


# Claim pass, 23 Dec: the sentences that make each page's own numbers usable.
PROJECTS['homzdoctor']['notes'][1][1][0] = 'Sie diagnostiziert nicht, stuft die Schwere nicht ein und empfiehlt keine Behandlung. Sie markiert Warnzeichen aus einer festen Liste und bereitet den Fall für eine Praxis vor: Entscheidungshilfe, keine Diagnose und keine Triagestelle.'
PROJECTS['genopedia']['notes'][1][1].insert(0, 'pLDDT ist die eigene Zuversicht des Modells für jede Aminosäure, kein gemessener Fehler: ein hoher Wert heißt, dass AlphaFold zuversichtlich ist, nicht dass die Struktur richtig ist.')

PROJECTS['innovator']['notes'][1][1].insert(0, 'Die Konzepte schreibt ein Sprachmodell aus den von Ihnen markierten Datensätzen. Es kann Dinge behaupten, die diese Datensätze nicht stützen; jede Aussage sollte am zitierten Datensatz geprüft werden, bevor Sie sich darauf verlassen.')

I18N['innovator'].update(dict(
    iv_usable='{n} davon nutzbar (Text, den diese Seite lesen kann)',
    iv_none_usable_one='Der eine gefundene Eintrag ist nicht nutzbar: kein Text, den diese Seite lesen kann. Suchen Sie breiter.',
    iv_none_usable_other='{n} Einträge gefunden, und keiner davon ist nutzbar: keiner hat Text, den diese Seite lesen kann. Suchen Sie breiter oder in anderen Quellen.',
    iv_order_note='Einträge mit lesbarem Text stehen zuerst; die übrigen folgen darunter in derselben Reihenfolge.'))
I18N['innovator'].update(dict(cc_capacity_out='Der Zusammenstellen-Schritt hat kein kostenloses Kontingent mehr. Es kommt nach {at} zurueck. Ihre markierten Eintraege sind noch da.', cc_model_busy_quota_at='Das Modell war gerade besetzt und das kostenlose Tageskontingent ist aufgebraucht, es wurde nichts geschrieben. Starten Sie es in einer Minute erneut oder nach {at} (Kairoer Zeit).', cc_model_quota_at='Das kostenlose Kontingent fuer heute ist aufgebraucht, es wurde nichts geschrieben. Es kommt um {at} (Kairoer Zeit) zurueck.'))
I18N['innovator'].update(dict(cc_img_capacity_out='Das kostenlose Bildkontingent fuer heute ist aufgebraucht. Es kommt um {at} (Kairoer Zeit) zurueck. Die beschrifteten Skizzen bleiben auf der Seite.'))
I18N['customs'].update(dict(desc_lang_en='die veröffentlichte Beschreibung ist auf Englisch', desc_missing='für diese Zeile ist keine Beschreibung veröffentlicht'))
I18N['customs'].update(dict(desc_lang_ar='auf Arabisch veröffentlicht'))

I18N['innovator'].update(dict(iv_sources_note='Bevor Sie suchen: Ihre Wörter oder ein eingefügter Link verlassen diese Seite und gehen an die Register, die sie durchsucht - Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar, Europe PMC, die Linked Open Data des Europäischen Patentamts, das Eurasische Patentamt und das Patent- und Markenamt der Vereinigten Staaten. Ein Link wird nur dann vom Server dieser Seite statt von Ihrem Browser geöffnet, wenn er zu einer dieser Quellen gehört; ein Link von woanders wird gar nicht geöffnet, und die Seite fragt Sie stattdessen nach seiner DOI oder seinem Titel. Wird ein Link geöffnet, sieht die zugehörige Website den Server dieser Seite statt Ihres Browsers, und sie erhält die Adresse so, wie Sie sie eingefügt haben, einschließlich alles nach einem Fragezeichen. Was diese Seite verlässt, ist der Suchbegriff oder der Link; keine Suche wird hier gespeichert.'))

I18N['innovator'].update(dict(press_search='Drücken Sie Suchen, um die Suche im Feld auszuführen.'))

I18N['innovator'].update(dict(link_unsupported='Dieser Link gehört nicht zu den Quellen, die diese Seite durchsucht, deshalb wurde er nicht geöffnet. Fügen Sie seine DOI oder seinen Titel ein und drücken Sie Suchen, oder öffnen Sie den Link selbst in einem neuen Tab.'))
