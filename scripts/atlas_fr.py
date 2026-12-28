# -*- coding: utf-8 -*-
"""French copy for the Atlas Workbench pages.

Same contract as atlas_es.py and atlas_de.py. Terminology follows the French
the retired customs demo already shipped where it still describes today’s
product (Boussole douanière, valeur en douane, droits de douane, fret,
assurance, déclaration, mainlevée), and leaves out its simulated payment.
"""

NAV = dict(projects='Projets', sources='Sources', home='Accueil',
           theme='Changer de thème', skip='Aller au contenu', back='Tous les projets',
           about='À propos de cet outil')

FOOTER = ('Des outils qui fonctionnent, par Mina Gayid. Sans lien avec aucune administration. '
          'Aucune affirmation clinique, aucune estimation douanière opposable et aucun paiement.')

CTA = {'homzdoctor': ('Ouvrir le service de dossiers', 'Connexion soignant'),
       'procad': ('Deux radiographies vers une forme',)}

HOME = dict(title='Atlas Workbench · six projets sur un même établi',
  desc='Six projets : cinq outils qui font leur travail dans la page (recherche Crossref, fiches de protéines UniProt, recueil de cas structuré, visionneuse de formes 3D, feuille de travail sur le tarif douanier égyptien) et un sixième, DentaLoop, qui dit être une coquille précoce.',
  h1='Six projets, tous à leurs débuts, sur un même établi.',
  lede='Chercher dans un registre, lire une fiche, faire le calcul. Chacun travaille dans la page, avec sa source et ses limites à l’écran.',
  p1='<b>3</b> sources publiques en direct', p2='{NLANGS} langues',
  list_h='Choisir un outil', open='Ouvrir',
  more_h='Comment c’est construit', less_h='Ce qui n’est pas construit',
  f1h='La source à l’écran', f1p='Chaque chiffre nomme le registre d’où il vient, avec la date à laquelle il a été lu.',
  f2h='Les limites par écrit', f2p='Chaque outil dit ce qu’il ne fait pas. La page douanière ne vous donnera pas de droits à payer.',
  f3h='Pas d’impasse', f3p='La recherche renvoie des fiches, le formulaire un résumé, la visionneuse des mesures.',
  n1='<strong>Aucun paiement.</strong> Il n’y a ni caisse, ni formulaire de carte, ni mainlevée simulée nulle part sur le site.',
  n4='<strong>Aucun lien avec l’État.</strong> Atlas Workbench n’est affilié ni à l’Autorité douanière égyptienne ni à aucun autre organisme public.')

PROJECTS = {}

PROJECTS['innovator'] = dict(name='Innovator', cat='Recherche d’antériorité',
  short='Chercher l’antériorité dans six index de publications et garder l’essentiel dans un dossier.',
  eyebrow='État de la technique', h1='Innovator',
  lede='Chercher dans six index de publications — dont le registre Crossref, 189 934 018 notices lors de la vérification du 16 décembre 2026 — depuis cette page, resserrer la liste par date de publication et garder l’essentiel dans un dossier que vous pouvez emporter.',
  tags=['Sources ouvertes'],
  t=dict(demo_title='Recherche d’antériorité', q_label='Sujet ou titre', q_ph='bâtiments à refroidissement passif',
     cut_label='Publié jusqu’au', from_label='Publié depuis', optional='facultatif',
     examples='Recherches d’exemple', ex1='Stockage d’hydrogène', ex2='Pale d’éolienne', ex3='Salissure des panneaux solaires',
     search='Chercher', clear='Effacer', iv_field_note='Ce champ ne part pas vers les registres de recherche. Après votre consentement et une demande de génération, Atlas le transmet dans la requête au modèle.', iv_disclose='Après votre consentement et l’envoi de la demande, Atlas peut transmettre votre question, l’historique des échanges, le projet d’invention en cours de révision, le texte du champ, les titres choisis, les identifiants DOI ou arXiv, les résumés et des extraits de texte lisible, y compris le texte extrait des PDF, à Groq ou Cloudflare Workers AI. Pour les illustrations, un texte dérivé du concept peut être transmis à Cloudflare Workers AI, Pollinations ou un Hugging Face Space ; les images peuvent être mises en cache. N’envoyez aucun contenu personnel ou confidentiel.', iv_consent='Je comprends ce qui est envoye',
     mode_label='Chercher dans', mode_bib='Titre, auteur ou revue', mode_title='Titre seulement',
     type_label='Type de notice', type_any='Tous les types',
     type_journal='Article de revue', type_proc='Communication en congrès', type_chapter='Chapitre d’ouvrage', type_preprint='Prépublication',
     sort_label='Trier par', sort_new='Les plus récentes', sort_old='Les plus anciennes', sort_rel='Pertinence', sort_cited='Les plus citées',
     rows_label='Résultats par recherche', rows_20='20', rows_50='50', rows_100='100', tabs_label='Sections d’Innovator', tab_sources='Sources', tab_chat='Conversation', tab_studio='Studio', tk_clear='Effacer', retry='Réessayer',
     log_title='Journal des recherches', log_hint='Chaque recherche est notée ici, pour que le dossier montre comment chaque notice a été trouvée.',
     log_copy='Copier le journal', log_clear='Vider le journal', download_btn='Télécharger le .txt', csv='Télécharger le CSV', ris='Télécharger le .ris',
     idle='Saisissez un sujet ou prenez un exemple.', dossier='Dossier', copy_btn='Copier le dossier', empty='Vider le dossier',
     opts='Options', opts_note='dates, type, tri',
     pd_title='Projet de brevet', pd_note='Décrivez l’invention en une ou deux phrases. Le modèle écrit un premier jeu de revendications, en anglais, que vous relirez.',
     pd_cut='Le modèle s’arrête à sa limite de jetons, la dernière phrase reste inachevée.',
     pd_rule='Le modèle ne lit que l’anglais. Rédigez la description en anglais ; le projet revient en anglais.',
     pd_label='Que fait-elle ? (à rédiger en anglais)', pd_ph='A solar dryer with a passive air channel and a chimney that sets the flow',
     pd_run='Rédiger un projet', pd_clear='Vider',
     pd_legal='Un projet à relire par un humain. Ni dépôt, ni recherche de nouveauté, ni conseil juridique. Le modèle n’a été entraîné que sur des brevets anglais, la description et le projet sont donc en anglais.'),
  notes=[('Ce que fait cette page', ['Interroge l’interface publique de Crossref directement depuis votre navigateur et renvoie jusqu’à 20 notices par recherche.',
     'Filtre par date de publication et par type de notice, et trie par plus récentes, plus anciennes ou pertinence.',
     'Garde les notices retenues dans un dossier conservé dans ce navigateur et note chaque recherche dans un journal, pour que le dossier montre comment chaque notice a été trouvée. Le dossier se copie et se télécharge en texte brut, journal compris à la fin.']),
    ('Ce qu’elle ne fait pas', ['Ce n’est pas un avis de nouveauté ni de brevetabilité. Une recherche sans résultat ne prouve rien.',
     'Cette page ne recherche pas de brevets. Le champ numéro de ce panneau consulte un numéro que vous avez déjà.',
     'Le dossier ne vit que dans ce navigateur. Effacer les données du site l’efface.']),
    ('D’où viennent les données', ['API REST de Crossref, <a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>, sans clé.',
     'Chaque résultat renvoie à sa notice DOI sur doi.org, c’est-à-dire à la notice de l’éditeur lui-même.'])])

I18N = {}

I18N['innovator'] = dict(searching='Recherche dans Crossref…', results='{n} notices', none='Aucune notice ne correspond. Essayez un sujet plus large ou une plage de dates plus ouverte.',
   failed='Crossref n’a pas répondu. Vérifiez la connexion et réessayez.', offline='Pas de connexion. Crossref a besoin du réseau.',
   dateorder='La date de début est postérieure à la date de fin.', attach='Ajouter au dossier', added='Dans le dossier', remove='Retirer',
   copy='Dossier copié.', copyfail='Copie impossible. Sélectionnez le texte et copiez-le à la main.', dossier_empty='Le dossier est encore vide.',
   took='{n} ms', download='Dossier téléchargé.', downloadname='atlas-innovator-dossier.txt',
   count='{n} dans le dossier', need='Saisissez d’abord un sujet.', records='notices', absShow='Résumé', absHide='Moins',
   log_title='Journal des recherches', from_label='du', cut_label='au', mode_title='titre seulement', cited='cité {n} fois',
   logcopy='Journal copié.', logclear='Journal vidé.', removed='Retiré du dossier.', log_run='Relancer',
   csvdone='Dossier téléchargé en CSV.', csvname='atlas-innovator-dossier.csv',
   risdone='Dossier téléchargé en RIS.', risname='atlas-innovator-dossier.ris',
   doi_found='Ce DOI est une seule notice, affichée plus bas.',
   pd_need='Décrivez d’abord l’invention.', pd_writing='Rédaction du projet… {n} s', pd_waking='Le modèle se réveille. Nouvel essai dans {n} s…',
   pd_ready='Projet prêt en {n} s.', pd_serving='Servi par {s}.', pd_done='Relisez chaque phrase avant de l’utiliser.',
   pd_english='Le modèle ne lit que l’anglais. Rédigez la description en anglais.', pd_long='Gardez la description sous 4000 caractères.',
   pd_failed='Le projet n’est pas revenu. Réessayez.', pd_slow='Le modèle a mis trop de temps. Réessayez.',
   pd_offline='Pas de connexion. Le projet a besoin du réseau.')

PROJECTS['genopedia'] = dict(name='GenoPedia', cat='Fiches de protéines',
  short='Cherchez des protéines humaines dans UniProt et lisez chaque fiche avec sa structure expérimentale et sa prédiction AlphaFold côte à côte.',
  eyebrow='Références de protéines', h1='GenoPedia',
  lede='Cherchez les fiches relues de protéines humaines dans UniProt depuis cette page et lisez chaque fiche avec sa séquence canonique, sa carte de transcrit et, quand cette protéine en a, la structure expérimentale issue de la PDB et la prédiction AlphaFold, dessinées côte à côte et jamais superposées.',
  tags=['Données en direct'],
  t=dict(demo_title='Recherche de protéines', q_label='Protéine, gène ou mot-clé', q_ph='p53, hémoglobine, insuline',
     examples='Exemples', search='Chercher', reviewed_only='Relues seulement',
     idle='Cherchez par nom de protéine, symbole de gène ou mot-clé, ou collez un identifiant comme P04637.', rows_label='Résultats par recherche',
     opts='Options', opts_note='relues seulement'),
  notes=[('Ce que fait cette page', ['Interroge UniProt par une petite fonction de ce site ; votre navigateur ne parle jamais directement à UniProt. Fiches humaines seulement (organisme 9606), entrées relues par défaut.',
     'Lit la fiche ici : nom, gènes, organisme, longueur et masse, la séquence canonique, l’entrée expérimentale de la PDB avec sa méthode et sa résolution, la prédiction AlphaFold avec son pLDDT moyen et la carte du transcrit RefSeq.',
     'Chaque panneau renvoie à sa propre fiche source. Les deux panneaux de structure sont dessinés à des échelles indépendantes et ne sont pas alignés, et la page le dit sous eux.']),
    ('Ce qu’elle ne fait pas', ['Ce n’est pas un outil clinique ni diagnostique, et elle n’affirme rien sur la santé d’une personne.',
     'Elle ne prédit pas les structures elle-même : la prédiction affichée est celle d’AlphaFold DB, publiée par EMBL-EBI et Google DeepMind. Elle n’interprète pas les variants et ne remplace pas un compte rendu génétique.',
     'UniProt met ses fiches à jour en continu ; la date de la requête s’affiche à l’écran.',
     'Les nombres à l’écran comptent les fiches humaines relues, pas toutes les protéines d’UniProt ; si vous retirez le filtre des fiches relues, les nombres changent.']),
    ('D’où viennent les données', ['API REST d’UniProt, <a class="textlink" href="https://rest.uniprot.org/uniprotkb/P04637" rel="noopener">rest.uniprot.org</a>, sans clé.',
     'Les pages de fiches sur uniprot.org portent l’historique de curation et les citations.',
        'Les coordonnées expérimentales viennent de la RCSB PDB, une entrée liée par fiche, le premier modèle des chaînes déposées. Le modèle AlphaFold est lu depuis le miroir RCSB d’AlphaFold DB, CC BY 4.0.'])])

I18N['genopedia'] = dict(searching='Recherche dans UniProt…', results='{n} fiches humaines',
   none='Aucune fiche humaine ne correspond. Essayez un symbole de gène comme TP53.',
   none_ar='Les fiches UniProt sont rédigées en anglais. Essayez le nom anglais de la protéine, le symbole du gène ou un identifiant comme P04637.',
   failed='UniProt n’a pas répondu. Vérifiez la connexion et réessayez.', need='Saisissez d’abord une protéine ou un gène.',
   reviewed='Relue', unreviewed='Non relue', length='{n} aa', open='Ouvrir la fiche', genes='Gène', organism='Organisme',
   detail='Chargement de la fiche…', detailfail='La fiche complète n’a pas chargé. Ouvrez l’entrée sur uniprot.org.',
   function='Fonction', disease='Impliquée dans', location='Où on la trouve', sequence='Séquence', refs='Références principales',
   nofield='Non indiqué dans la fiche', close='Fermer', detailShow='Lire la fiche', subunit='Fonctionne avec',
   tissue='Où elle s’exprime', ptm='Modifiée par', keywords='Mots-clés', cofactor='Nécessaire pour agir',
   induction='Activée par', similarity='Famille', caution='Remarque d’UniProt', structures='Structures', more='+{n} de plus',
   copyseq='Copier la séquence', copied='Séquence copiée.', copyfail='Copie impossible.',
   fasta='Télécharger le FASTA', fastadone='FASTA téléchargé.', retry='Réessayer',
   offline='Pas de connexion. UniProt a besoin du réseau.', note_english='Le texte de la fiche est celui d’UniProt, en anglais.',
   copyrec='Copier la fiche', rec_copied='Fiche copiée.', read_on='lue',
   reviewed_only='Relues seulement', all_records='Y compris non relues', recent='Récentes',
   cmp_title='Comparer avec une autre fiche', cmp_label='Identifiant', cmp_go='Comparer',
   cmp_need='Saisissez un identifiant à comparer.', cmp_fail='Cette fiche n’a pas chargé.',
   cmp_note='Ceci compare les deux fiches. Cela n’aligne pas leurs séquences.',
   cmp_gene='Gène', cmp_length='Longueur', cmp_mass='Masse moléculaire', cmp_da='{n} Da', cmp_status='Fiche',
   cmp_function='Fonction', cmp_location='Où on la trouve', cmp_disease='Maladies liées',
   cmp_struct='Structures connues', cmp_pdb='{n} PDB')

PROJECTS['homzdoctor'] = dict(name='HomzDoctor', cat='Recueil de cas',
  short='Une phrase devient un dossier : vérifié pour les signes d’alerte, lu, puis présenté à un soignant.',
  eyebrow='Un seul champ', h1='HomzDoctor',
  lede='Écrivez ce qui se passe en une phrase, avec vos mots. La page la lit, la compare à une liste fixe de signes d’alerte et prépare le dossier qu’un soignant examinera. Si un signe d’alerte correspond, elle le dit en haut et indique les urgences les plus proches.',
  tags=['Un seul champ', 'Lit la phrase'],
  t=dict(app_note='Le formulaire de cas et la page clinicien ne sont qu’en anglais et en arabe. Le reste de cette page est dans votre langue.', demo_title='Recueil du cas', offline='hors connexion · exemple',
     age_label='Tranche d’âge', age1='0-1', age2='2-11', age3='12-17', age4='18-64', age5='65+',
     sex_label='Sexe', sex_f='Femme', sex_m='Homme', sex_n='Je préfère ne pas répondre',
     main_label='Motif principal', main_ph='douleur au genou en montant les escaliers', dur_label='Depuis quand',
     choose='Choisir', d1='Moins de 24 heures', d2='1 à 7 jours', d3='1 à 4 semaines', d4='Plus d’un mois',
     onset_label='Comment cela a commencé', onset_sudden='D’un coup', onset_gradual='Progressivement', sev_label='Quelle intensité',
     worse_label='Aggravé par', better_label='Soulagé par', symptoms_label='Autre chose en cours',
     sym1='Fièvre', sym2='Toux', sym3='Gonflement', sym4='Éruption', sym5='Vertiges', sym6='Vomissements', sym7='Fatigue inhabituelle',
     meds_label='Médicaments actuels', meds_ph='Nom, dose et fréquence, un par ligne',
     allergy_label='Allergies', history_label='Maladies chroniques',
     have_label='Ce que vous avez déjà', h1='Photos', h2='Analyses ou résultats d’examens', h3='Une liste de médicaments', h4='Antécédents',
     build='Créer le résumé', reset='Réinitialiser', out_title='Résumé à remettre', copy='Copier le résumé', print='Imprimer',
     more='Plus de détails', more_note='sexe, début, symptômes',
     save_case='Enregistrer ce cas', cases_title='Cas enregistrés', cases_note='Enregistrés seulement dans ce navigateur, dix cas au plus. Ouvrir un cas remplit à nouveau le formulaire.', cases_download='Télécharger tous les cas'),
  notes=[('Ce que fait cette page', ['Transforme les réponses en un résumé ordonné qu’un soignant lit en quelques secondes.',
     'Cette démonstration publique transmet la phrase fictive au serveur du site pour une vérification temporaire. Elle ne conserve aucun dossier. Ne saisissez pas de données réelles de patients.',
     'Nomme ce qui manque encore et se termine par les questions à poser en consultation.',
     'La démonstration publique ne conserve ni brouillon ni historique de dossiers après fermeture de cette page.',
     'S’imprime sur une page pour une remise papier.']),
    ('Ce qu’elle ne fait pas', ['Elle ne diagnostique pas, ne classe pas la gravité et ne recommande aucun traitement. Aucune affirmation clinique n’apparaît sur cette page.',
     'Ce n’est pas un dispositif médical et cela ne remplace pas une consultation.',
     'Le cas d’exemple est un exemple ; le produit, c’est le formulaire.']),
    ('D’où viennent les données', ['Des réponses que vous saisissez. Rien d’autre. Aucun service externe ne se cache derrière cette page.'])])

I18N['homzdoctor'] = dict(need='Choisissez d’abord une tranche d’âge et un motif principal.',
   built='Résumé créé. Rien n’a quitté cette page.',
   copy='Résumé copié.', copyfail='Copie impossible. Sélectionnez le texte et copiez-le à la main.', reset='Effacé.',
   h_age='Tranche d’âge', h_concern='Motif principal', h_dur='Durée', h_notes='Notes',
   h_have='JOINT', h_missing='MANQUE ENCORE', none='non renseigné',
   sample='Résumé d’un cas d’exemple. Ce n’est pas un diagnostic ni un avis médical.',
   saved='Brouillon enregistré sur cet appareil.', restored='Brouillon restauré depuis cet appareil.',
   download='Résumé téléchargé.', downloadname='atlas-resume-cas.txt',
   questions='Questions à poser', sev_none='non renseigné',
   h_reason='MOTIF DE LA CONSULTATION', h_history='HISTORIQUE', h_onset='Début', h_sev='Intensité',
   h_worse='Aggravé par', h_better='Soulagé par', h_symptoms='Autres symptômes',
   h_meds='MÉDICAMENTS', h_allergy='ALLERGIES', h_past='ANTÉCÉDENTS',
   q1='Que se passe-t-il le plus probablement ?', q2='Ai-je besoin d’un examen, et lequel ?',
   q3='Que faire si cela s’aggrave avant le prochain rendez-vous ?',
   open_case='Ouvrir', remove='Retirer', opened='Cas ouvert sur cet appareil.', case_removed='Cas retiré.',
   need_build='Créez d’abord le résumé.', case_saved='Cas enregistré sur cet appareil.',
   case_saved_full='Cas enregistré. Le plus ancien des dix a été retiré pour en garder dix.',
   cases_empty='Aucun cas enregistré pour l’instant.', cases_done='Cas téléchargés.',
   cases_filename='atlas-homzdoctor-cas.txt',
   cases_footer='Enregistrés dans un seul navigateur. Ce n’est pas un diagnostic ni un avis médical.',
   hint_missing='Il manque encore pour le résumé : {v}', hint_ready='Tout ce qu’un résumé demande est rempli.')

PROJECTS['procad'] = dict(name='ProCAD', cat='Visionneuse de formes 3D',
  short='Ouvrir un maillage dentaire, ou prendre l’exemple, et le mesurer ici.',
  eyebrow='Mesure de maillages dentaires', h1='ProCAD',
  lede='Une couronne dentaire d’exemple que vous faites tourner au doigt, avec des dimensions mesurées sur le maillage lui-même. Le maillage est généré dans le navigateur et signalé comme exemple.',
  tags=['3D dans le navigateur'],
  t=dict(demo_title='Maillage de couronne d’exemple', src='canvas 2D', badge='maillage d’exemple',
     alt='Une couronne dentaire tridimensionnelle d’exemple en rotation',
     zoom='Zoom', m1='Largeur de la couronne', m2='Hauteur de la couronne', m3='Profondeur', m4='Triangles', m5='Volume du maillage', m6='Surface', ang_label='Angulation', ang_withheld='non affiché', ang_reason='L’angulation n’est pas rapportée depuis ce modèle : le maillage ici est un exemple ou vient de deux radiographies, et ni l’un ni l’autre ne porte une orientation calibrée, donc un chiffre d’angulation serait inventé. Il est omis, pas estimé.', unit_model='unités du modèle', unit_note='Unités du modèle, pas des millimètres ; ce maillage n’a pas de taille absolue.',
     reset='Réinitialiser la vue et la coupe', spin='Rotation automatique', hint='Faites glisser pour tourner, pincez ou utilisez le curseur pour zoomer.',
     slice_label='Hauteur de coupe', slice_exact='Ou saisir une hauteur en mm',
     slice_area='Aire de la coupe', slice_perim='Périmètre de la coupe', slice_wd='Largeur × profondeur à la coupe',
     closed_label='Maillage', units_label='Unités', units='celles du fichier — un STL ne porte pas d’unité, donc ce sont des unités du modèle, pas des millimètres, sauf si le fichier les déclare', export='Télécharger les mesures', export_why='L’exemple est un exemple calculé, pas une mesure de votre fichier. Ouvrez votre propre maillage et le téléchargement apparaît.',
     section_label='la coupe, vue de dessus', section_alt='La section du maillage à la hauteur choisie, vue de dessus',
     svg='Télécharger la section en SVG',
     file_label='Ouvrir votre propre maillage', file_hint='Un fichier .stl ou .obj est lu dans ce navigateur et jamais téléversé. Les pages vues sont comptées de façon anonyme, sans cookies.',
     example='Utiliser l’exemple', more='Coupe et mesures complètes', more_note='coupe, volume, export',
     verify='Lancer le test sur des formes connues', verify_title='Test : formes à résultat exact',
     verify_note='Les deux formes sont faites du même type de triangles que ceux avec lesquels la page mesure un fichier. Une sphère faite de triangles plats sort toujours un peu petite, et cet écart mesure à quel point le maillage suit la courbe.'),
  notes=[('Ce que fait cette page', ['Dessine un maillage paramétrique de couronne et le mesure : boîte englobante, surface, volume enfermé et nombre de triangles.',
     'Ouvre votre propre .stl ou .obj et mesure ce fichier, le coupe à toute hauteur et donne l’aire et le périmètre de la coupe.',
     'Dit si le maillage est fermé, car un maillage ouvert n’a qu’un volume approché, et les chiffres se téléchargent en fichier texte.',
     'Tourne et zoome au doigt, au pointeur ou au clavier, et tient la cadence d’un téléphone sans télécharger de bibliothèque.',
     'Chaque chiffre de la page est calculé à partir du maillage affiché, aucun n’est saisi.']),
    ('Ce qu’elle ne fait pas', ['Ce n’est pas un scanner et elle ne lit pas les dents d’un patient. Le maillage d’exemple est généré, et un fichier ouvert est mesuré tel quel.',
     'Les mesures sont en millimètres de l’espace du modèle. Ce ne sont pas des mesures cliniques, et l’adaptation est décidée par le logiciel du dentiste.',
     'Rien n’est téléversé, aucun scan ne quitte l’appareil.']),
    ('D’où viennent les données', ['Générées dans cette page par une petite fonction de surface paramétrique. Les chiffres de triangles, d’aire et de volume sont calculés à partir des sommets.'])])

I18N['procad'] = dict(
   # Three sentences the page asks for and no table carried. English stands in until the
   # translation lands: PROCAD_TRANSLATION_PENDING in tests/atlas-copy-catalogue.test.mjs names
   # them, and the row carries them as outstanding.
   badfile='That file could not be read.', example='Example mesh restored.', loaded='{name}: {n} triangles',reset='Vue réinitialisée.', spin_on='En rotation.', spin_off='Arrêtée.',
   closed_yes='maillage fermé', closed_no='bords ouverts · volume approché', yes='oui', no='non', open_edges='bords ouverts',
   slice_label='Hauteur de coupe', slice_area='Aire de la coupe', slice_perim='Périmètre de la coupe', slice_wd='Largeur × profondeur à la coupe',
   m1='Largeur de la couronne', m2='Hauteur de la couronne', m3='Profondeur', m4='Triangles', m5='Volume du maillage', m6='Surface', ang_label='Angulation', ang_withheld='non affiché', ang_reason='L’angulation n’est pas rapportée depuis ce modèle : le maillage ici est un exemple ou vient de deux radiographies, et ni l’un ni l’autre ne porte une orientation calibrée, donc un chiffre d’angulation serait inventé. Il est omis, pas estimé.', unit_model='unités du modèle', unit_note='Unités du modèle, pas des millimètres ; ce maillage n’a pas de taille absolue.',
   example_name='maillage de couronne d’exemple', exported='Mesures téléchargées.', section_at='coupe à',
   svgdone='Section téléchargée en SVG.', svgnone='Choisissez d’abord une hauteur à l’intérieur du maillage.', svgname='atlas-section.svg',
   export_note='Mesuré à partir des triangles de ce fichier, dans ce navigateur. Ce n’est pas une mesure clinique : l’adaptation est décidée par le logiciel et le jugement du dentiste.',
   verify='Lancer le test sur des formes connues', verify_title='Test : formes à résultat exact',
   verify_cube='Cube de 20 mm de côté', verify_sphere='Sphère de 10 mm de rayon',
   verify_vol='Volume {vol} mesuré, {exact} exact, écart {pct}',
   verify_area='Surface {area} mesurée, {areaexact} exacte',
   verify_note='Les deux formes sont faites du même type de triangles que ceux avec lesquels la page mesure un fichier. Une sphère faite de triangles plats sort toujours un peu petite, et cet écart mesure à quel point le maillage suit la courbe.')

PROJECTS['customs'] = dict(name='Boussole douanière', cat='Tarif douanier égyptien',
  short='Saisir un code, coller un lien de produit ou décrire la marchandise, et lire le taux d’importation publié.',
  eyebrow='Commerce et douane', h1='Boussole douanière',
  lede='Saisissez un code de marchandise, collez un lien de produit ou décrivez la marchandise dans vos propres mots : la page lit ce que vous lui donnez, affiche le taux publié avec son éditeur et la date de lecture, et calcule la valeur en douane à partir de la facture, du fret et de l’assurance. Réunissez les lignes d’un envoi dans une feuille de travail et emportez-la en CSV. Les droits et le total ne sont calculés que pour l’Égypte ; pas de caisse.',
  tags=['Données officielles', 'Aucune estimation'],
  t=dict(comp_title='Ce que prélève la frontière', demo_title='Feuille de travail tarifaire', src='customs.gov.eg',
     code_label='Code de marchandise', code_ph='Choisir un code vérifié', code_hint='Uniquement les lignes lues dans le tarif publié.',
        ask_label='Qu’importez-vous ?',
        ask_ph='Un code, un lien ou le produit avec vos mots',
        ask_go='Lire',
        ask_photo='Envoyer une photo',
        ask_photo_hint='Une photo ne peut pas montrer de quoi les marchandises sont faites.',
        ask_photo_confirm='Si ce sont les marchandises, confirmez et le montant est calculé pour cette ligne.',
        ask_photo_line='Reconnu sur une photo : {code} — {desc}.',
        ask_photo_yes='Ce sont les marchandises',
        ask_photo_no='Pas celle-ci',
        ask_photo_pick='Choisissez la ligne qui correspond aux marchandises, ou indiquez de quoi elles sont faites.',
        ask_photo_fail='Impossible de lire ce fichier. Essayez une autre photo.',
        ask_hint='Un seul champ — un code, un lien de produit ou une description — et « Lire » affiche le taux publié de cette ligne et, pour l’Égypte, la valeur en douane d’après vos montants ; les droits viennent de la déclaration et de l’évaluation, pas de cette page.',
        ask_line='Ligne tarifaire',
        ask_desc='Description publiée',
        ask_estimate='Ce que prend la douane',
        ask_reading='Lecture…',
        ask_nolink='Ce lien n’a pas pu être lu : la boutique ne répond pas à une requête depuis un serveur. Collez le titre ou la description du produit.',
        ask_noanswer='Cela n’a pas pu être lu comme un produit. Décrivez-le avec des mots.',
        ask_choice='Plusieurs lignes publiées correspondent. Choisissez-en une :',
        ask_offline='Le service de lecture n’a pas répondu. La recherche par code fonctionne toujours.',
     inv='Valeur de la facture', frt='Fret', ins='Assurance',
     fx_label='Devise',
     fx_reading='Lecture du taux…',
     fx_read='lu {time}',
     fx_cif='Valeur en douane = {v} EGP, convertie à 1 {base} = {rate} EGP.',
     fx_caveat='Un taux de référence. Une déclaration utilise le taux fixé par l’administration le jour de la déclaration ; la valeur déclarée peut donc différer.',
     fx_fail='Le taux en direct n’a pas pu être lu, la valeur n’a donc pas été convertie. Réessayez, ou saisissez la valeur en EGP.',
     ask_country_ready="Ce pays n'est pas encore chiffré. Ses taux publiés sont ci-dessous ; le montant ne concerne que l'Égypte pour l'instant, parce que seule l'Égypte a toutes les composantes d'un total.",
     rate_title='Taux publié pour ce code', r_code='Code', r_desc='Description', r_rate='Taux d’importation ordinaire',
     r_eff='Journal officiel en vigueur depuis', r_seen='Taux lu le',
     value_title='Valeur en douane (CIF)', value_note='facture, fret',
     v_inv='Facture', v_frt='Fret', v_ins='Assurance', v_cif='Valeur en douane',
     no_duty='Égypte seulement. Les droits et le total sont calculés à partir des composantes publiées de la ligne. L’Australie, l’Union européenne et les États-Unis affichent leurs taux publiés et aucun montant.',
     missing_title='Ce qu’une déclaration demande encore',
     m1='Facture commerciale avec les coordonnées de l’exportateur', m2='Connaissement ou lettre de transport aérien', m3='Liste de colisage avec quantités et poids',
     m4='Certificat d’origine pour tout taux préférentiel', m5='Un classement que vous pouvez défendre, pas seulement une position',
     download='Télécharger la feuille de travail', add_line='Ajouter cette ligne', sheet_title='Feuille de travail',
     s_total='Valeur en douane totale', s_count='Lignes',
     sheet_note='Valeur en douane seulement. Les droits et le total sont calculés pour l’Égypte ; les autres pays affichent leurs taux publiés et aucun montant.',
     s_csv='Télécharger le CSV', s_clear='Vider la feuille'),
  notes=[
    ('Ce que fait cette page', [
        'Lit le taux d’importation publié d’un code de marchandise dans les quatre tarifs chargés ici : Égypte, 8 868 codes portant 19 303 taux publiés dans 97 chapitres ; États-Unis, 14 415 codes portant 37 295 taux publiés dans 98 chapitres ; Australie, 7 654 codes portant 9 992 taux publiés dans 96 chapitres ; et Union européenne, 9 439 taux de droit conventionnel dans 97 chapitres. Chaque taux porte son champ d’origine, son statut et sa date d’effet, avec l’éditeur et la licence. Quand un tarif imprime plusieurs colonnes pour un code, chacune figure sous son propre nom : sur une ligne américaine, le taux ordinaire est la colonne General (NPF), le taux d’accord est Special, et la colonne 2 vaut pour des relations commerciales non normales.',
        'Additionne facture, fret et assurance pour donner la valeur en douane, et montre le calcul utilisé.',
        'Garde à l’écran la liste de ce qu’une vraie déclaration demande encore pendant que vous saisissez les chiffres.',
        'Réunit plusieurs lignes dans une feuille de travail avec la valeur en douane totale et la télécharge en CSV qu’un tableur ouvre.'
    ]),
    ('Ce qu’elle ne fait pas', [
        'L’argent n’est calculé que pour l’Égypte : droit d’importation, TVA, taxe de tableau, redevances fixes et la contribution au développement des ressources de l’État, chacun sur la base que la ligne indique, et la page dit ce que le total ne couvre pas. L’Australie, l’Union européenne et les États-Unis affichent leurs taux publiés et aucun montant.',
        'Aucune étape de paiement et aucune caisse simulée.',
        'Elle n’est affiliée ni à l’Autorité douanière égyptienne, ni à la U.S. International Trade Commission, ni à aucun organisme public, et ce n’est pas un avis de classement.'
    ]),
    ('D’où viennent les données', [
        'Égypte : tarif de l’Autorité douanière égyptienne, <a class="textlink" href="https://customs.gov.eg/Services/Tarif?type=1" rel="noopener">customs.gov.eg</a>, récupéré le 17 décembre 2026, 8 868 lignes réparties en 97 chapitres, portant 19 303 taux publiés. Un document officiel au sens de la loi égyptienne n° 82 de 2002 sur la propriété intellectuelle, article 141, republié en entier, dans l’ordre de l’autorité elle-même, sans sélection de notre part et sans revendication de droits dessus. 28 lignes n’impriment que la TVA et 8 n’impriment ni droit ni TVA, et aucun taux n’est affirmé pour celles-là. Les taux d’accord, la taxe de tableau et les lignes de redevances imprimées à côté d’une ligne ne sont pas chargés. Consultation officielle en arabe et en anglais : <a class="textlink" href="https://www.nafeza.gov.eg/ar/tariff" rel="noopener">nafeza.gov.eg/ar/tariff</a>.',
        'États-Unis : Harmonized Tariff Schedule of the United States, révision 24 de 2026, en vigueur depuis le 1er janvier 2026, 14 415 lignes réparties en 98 chapitres, portant 37 295 taux publiés (colonne 2, MFN et préférentiels séparément), de la U.S. International Trade Commission. Une publication du gouvernement fédéral, sans droit d’auteur revendiqué aux États-Unis au titre du 17 U.S.C. 105. Les lignes du chapitre 99 sans taux propre sont comptées et non publiées, et les suffixes statistiques héritent du taux de leur ligne parente.',
        'Australie : Australian Border Force Working Tariff, Schedule 3, consulté le 17 décembre 2026, 7 654 codes portant 9 992 taux publiés dans 96 chapitres (le chapitre 77 est réservé). Publié par le Department of Home Affairs et réutilisé sous CC BY 3.0 AU, avec mention de l’Australian Government Department of Home Affairs.',
        'Union européenne : nomenclature combinée 2026, droit conventionnel, règlement d’exécution (UE) 2025/1926 (JO L 2025/1926 du 31 octobre 2025), en vigueur le 1er janvier 2026, 9 439 taux publiés dans 97 chapitres, de la Commission européenne (DG Fiscalité et union douanière). Réutilisé selon la décision 2011/833/UE, CC BY 4.0, avec mention de la source. La TVA et les accises nationales ne font pas partie du tarif.'
    ])])

I18N['customs'] = dict(r_desc_store='Description (telle que publiée par l’Autorité douanière égyptienne, en arabe)', pick='Choisissez un code pour lire son taux publié.',
   cif='Valeur en douane = facture + fret + assurance = {v} EGP.',
   partial='Renseignez facture, fret et assurance pour voir la valeur en douane.',
   missing='{n} points encore ouverts', allset='Tous les points de la liste sont cochés.',
   egp='{v} EGP', nomatch='Aucune ligne de l’ensemble consigné ne correspond.', count='{n} lignes consignées',
   picked='{code} sélectionné.', show_all='Voir les {n} lignes', matches='{n} lignes correspondantes',
   download='Note de ligne téléchargée.', downloadname='atlas-ligne-tarifaire.txt',
   added='Ligne ajoutée à la feuille de travail.', added_after_reprice='Ajouté à {v} EGP, le montant que vous avez saisi en dernier.', removed='Ligne retirée.',
   csvdone='Feuille de travail téléchargée en CSV.', csvname='atlas-feuille-tarifaire.csv', remove='Retirer')

SOURCES = dict(h1='D’où viennent les données',
  lede='Chaque chiffre en direct de ce site vient de l’un de ces registres. Les dates de lecture sont celles auxquelles les pages ont été vérifiées, pas la date du dernier changement dans le registre.',
  th=['Source', 'Sert à', 'Accès', 'Vérifiée'],
  rows=[
   ('API REST de Crossref', 'Recherche d’articles dans Innovator', 'api.crossref.org/works, sans clé', '15 déc. 2026'),
   ('API REST d’UniProt', 'Fiches de protéines humaines dans GenoPedia', 'rest.uniprot.org/uniprotkb, sans clé', '15 déc. 2026'),
   ('Tarif douanier égyptien', 'Taux d’importation publiés dans la Boussole douanière', 'customs.gov.eg/Services/Tarif, sans API', '12 déc. 2026'),
   ('Consultation du tarif à Nafeza', 'Lien officiel de consultation, arabe et anglais', 'nafeza.gov.eg/ar/tariff, sans API', '12 déc. 2026'),
   ('Serveur de publications de l’OEB', 'Recherche de brevets par numéro de publication', 'Public, sans clé ; lié pour une consultation manuelle, non interrogé', '15 déc. 2026'),
  ],
  note_h='Ce qui manque volontairement',
  notes=['Deux fonctions serveur existent : le service de dossiers cliniques et un relais de consultation du tarif utilisé par la page de référence des droits. La recherche douanière n’utilise ni l’un ni l’autre : votre navigateur lit directement les fichiers tarifaires publiés sous /data/tariffs/, aucun relais ne voit donc le code consulté.',
    'Les registres de brevets exigent une clé enregistrée, et les gratuits refusent les requêtes automatisées. Plutôt que de simuler une recherche, la page Innovator renvoie au registre public.'],
  back='Tous les projets')

BRIEF = dict(title='Atlas Workbench · note aux investisseurs',
  desc='Ce que font aujourd’hui les six projets, les chiffres mesurés les 15 et 16 décembre 2026, et ce qui manque.',
  eyebrow='Note aux investisseurs',
  h1='Ce que font aujourd’hui les six projets, mesuré',
  lede='Cinq outils qui tournent dans un navigateur, et un sixième projet entraîné sur des vidéos chirurgicales publiques : le chiffre que chacun a produit les 15 et 16 décembre 2026, et ce qui manque, dit sans détour.',
  how='Comment lire cette page',
  how_items=[
   'Chaque chiffre ci-dessous a été mesuré, pas estimé. Les cinq outils ont été mesurés sur le site en ligne atlasworkbench.pages.dev les 15 et 16 décembre 2026, à une largeur de téléphone de 390 pixels ; les chiffres de chirurgie robotique viennent des entraînements consignés dans le dépôt de ce projet le 16 décembre 2026. Là où quelque chose n’a pas été vérifié, la page dit quelle partie.',
   'Les énoncés du problème sont écrits du point de vue de l’utilisateur. Ce ne sont pas des retranscriptions d’entretiens : aucun entretien utilisateur n’a encore été mené, et cette page ne prétend pas le contraire.',
   'Il n’y a ici ni taille de marché, ni modèle de revenus, ni prix, ni feuille de route, parce qu’aucun d’eux n’existe encore.',
   'Les cinq outils de navigateur travaillent dans la page, en {LANGS}, sans connexion. La page de relecture clinique fait exception : elle tient un compte soignant et les cas qui lui sont envoyés sur le serveur du site, et les cas expirent au bout de 120 jours. Le sixième, la chirurgie robotique, n’est pas une page : ses résultats viennent d’entraînements consignés dans un dépôt séparé, il n’y a rien à cliquer dans cette section, et rien n’y pilote de matériel.',
   'Les fichiers d’une page projet, le HTML avec son CSS et son script, totalisent 14 à 18 Ko compressés (mesuré sur le paquet construit le 15 décembre 2026), et aucun ne charge un framework ni une police web.',
   'Les 20 pages en anglais et en arabe ont été ouvertes à une largeur de téléphone de 390 pixels le 16 décembre 2026 sans une seule erreur de console et sans défilement latéral ; la plus lente s’est chargée en 0,7 seconde. Les pages dans toutes les autres langues ont été ouvertes à 390 et à 1280 pixels le même jour, également sans erreur de console et sans défilement latéral.',
   'Le texte des 20 pages en anglais et en arabe atteint au moins 4,8 pour 1 contre son fond en thème clair et 5,9 pour 1 en thème sombre, vérifié élément par élément le 16 décembre 2026 ; le seuil AA pour le texte courant est de 4,5 pour 1.',
   'Les 228 boutons, liens et champs des sept pages principales portent tous un nom qu’un lecteur d’écran peut lire (vérifié le 16 décembre 2026).'],
  labels=dict(problem='Le problème, du point de vue de l’utilisateur',
    does='Ce qu’il fait aujourd’hui',
    measured='Ce qui a été mesuré les 15 et 16 décembre 2026',
    missing='Ce qui manque'),
  items=[
   dict(name='Innovator', kind='Recherche d’antériorité sur le registre Crossref',
    problem='Avant de consacrer des mois à une idée, je dois savoir ce qui existe déjà. Le registre est gratuit mais malcommode, et ce que je garde est un dossier de PDF où je ne peux plus chercher. Il me faut une recherche que je peux resserrer par date et par type, et une liste des articles retenus avec une note sur la façon dont je les ai trouvés.',
    does=['Cherche dans tout le registre Crossref depuis la page, 189 934 018 notices lors de la vérification du 16 décembre 2026, avec une plage de dates de publication, un type de notice, un tri (plus récentes, plus anciennes, pertinence, plus citées) et 20, 50 ou 100 résultats par recherche.',
     'Affiche le nombre de citations de chaque notice et ouvre une notice unique à partir d’un DOI collé.',
     'Garde un dossier d’une visite à l’autre, avec suppression ligne par ligne, et note chaque recherche dans un journal qui part dans le téléchargement .txt avec le dossier ; chaque ligne du journal se relance d’un geste.',
     'Télécharge le dossier en texte brut, en CSV, ou en fichier .ris qu’un logiciel bibliographique ouvre.',
     'Relance une recherche depuis son lien et la relit quand le lien est ouvert.'],
    measured=['20 notices renvoyées en 448 ms en anglais et 235 ms en arabe ; 50 notices en 698 ms.',
     'Sur une recherche triée par citations, 20 résultats sur 20 portaient un nombre de citations, et les trois premiers en comptaient 5 994, 4 474 et 3 693.',
     'Un DOI collé s’est résolu en sa seule notice ; un DOI inexistant a renvoyé un message d’erreur et laissé la recherche utilisable.',
     'Un lien de recherche a relancé la même requête après ouverture de la page depuis une autre page.',
     'Sur un échantillon de 50 notices, des plus récentes aux plus anciennes, toutes portaient un DOI, 2 portaient un résumé de Crossref et 1 avait un nombre de citations : les résumés et les citations apparaissent là où le registre les a, pas partout.'],
    missing=['Aucun registre de brevets. Ils exigent une clé enregistrée et les gratuits refusent les requêtes automatisées, alors la page renvoie au registre public plutôt que de simuler une recherche.',
     'Pas de texte intégral ni de comparaison de revendications, donc pas d’avis de nouveauté. Elle ne lit que les métadonnées Crossref.',
     'Jusqu’à 100 résultats par recherche et pas de pagination au-delà ; pas de listes enregistrées et pas de synchronisation entre appareils.']),
   dict(name='GenoPedia', kind='Fiches de protéines humaines issues d’UniProt',
    problem='Je dois savoir ce que fait une protéine, où elle se trouve et à quoi ressemble sa séquence, et je le veux au même endroit plutôt que dans six onglets. Le registre fait référence ; le lire est la partie lente.',
    does=['Cherche dans les fiches relues de protéines humaines d’UniProt, avec un interrupteur pour inclure les entrées non relues et 10, 25 ou 50 résultats par recherche.',
     'Lit une fiche dans la page : fonction, sous-unité, localisation, implication dans des maladies, tissu, cofacteur, induction, modifications, famille, la remarque d’UniProt, les mots-clés, la séquence numérotée, les structures PDB, AlphaFold et les références principales.',
     'Copie la séquence et la télécharge en FASTA, copie la fiche entière en texte brut, ouvre une fiche directement depuis un identifiant et garde les six dernières fiches ouvertes sous forme de jetons.',
     'Compare la fiche ouverte à un second identifiant, champ par champ : gène, longueur, masse moléculaire, statut de relecture, fonction, localisation, maladies liées et structures connues.'],
    measured=['La fiche p53 a affiché 13 sections, 6 références avec titre, 161 liens PubMed, 8 structures PDB et 1 entrée AlphaFold, pour une séquence de 393 acides aminés.',
     'La fiche de l’hémoglobine bêta a affiché 11 sections étiquetées sur la page arabe.',
     'Une recherche « hemoglobin » a renvoyé 10 fiches humaines ; un identifiant saisi dans le champ a ouvert sa fiche en trois secondes environ.',
     'Comparer l’hémoglobine alpha (P69905) et bêta (P68871) a rempli huit lignes d’un coup : HBA1, HBA2 contre HBB ; 142 contre 147 acides aminés ; 15 258 contre 15 998 Da ; 356 structures PDB contre 350, avec un modèle AlphaFold pour chacune ; et les maladies liées pour les deux.'],
    missing=['Pas d’interprétation de variants, pas de visionneuse de structure, pas de renvois vers les voies métaboliques et aucune affirmation clinique.',
     'Le texte des fiches reste en anglais parce qu’UniProt le publie ainsi ; les étiquettes sont traduites.',
     'Jusqu’à 50 résultats par recherche et pas de pagination au-delà ; pas de listes enregistrées.']),
   dict(name='HomzDoctor', kind='Un recueil structuré qui finit sur une page pour le soignant',
    problem='Je connais mon histoire, mais je ne sais pas la raconter dans l’ordre dont le médecin a besoin, alors les premières minutes de la consultation passent sur des questions auxquelles j’aurais pu répondre avant d’arriver.',
    does=['Demande les champs que demande un soignant : tranche d’âge, sexe, motif principal, durée, début, intensité, ce qui aggrave ou soulage, autres symptômes, médicaments, allergies, maladies chroniques et ce que la personne a déjà.',
     'Construit un résumé ordonné et l’imprime sur une seule page ; le brouillon revient après fermeture de la page, et jusqu’à dix cas restent enregistrés dans le navigateur et se téléchargent en un seul fichier texte.'],
    measured=['Un recueil rempli a produit un résumé de 27 lignes en anglais et de 27 lignes en arabe.',
     'Le brouillon est revenu après un rechargement de la page, avec la tranche d’âge et le motif intacts.',
     'Le résumé comporte huit parties et se termine par trois questions à poser en consultation.'],
    missing=['Pas de diagnostic, pas de triage et pas de score de gravité ; la page le dit à chaque écran.',
     'Pas d’annuaire de soignants dans le formulaire ; dix cas au plus, et ils restent dans ce navigateur jusqu’à ce que vous téléchargiez le fichier vous-même. Envoyer un cas à la page de relecture est la seule étape qui l’enregistre sur le serveur, et les cas expirent au bout de 120 jours.',
     'Le bouton d’impression est câblé et chaque sélecteur de la feuille de style d’impression correspond au résumé quand il est construit (vérifié sur la page en ligne le 15 décembre 2026) ; la mise en page papier elle-même n’a pas été vue dans un aperçu avant impression.']),
   dict(name='ProCAD', kind='Mesure et section d’un maillage dentaire dans le navigateur',
    problem='Quand quelqu’un m’envoie un fichier de couronne, il me faut ses dimensions, son volume et une coupe à une hauteur que je choisis. Une visionneuse me montre la forme et s’arrête là.',
    does=['Ouvre votre propre .stl (binaire ou ASCII) ou .obj et mesure étendue, volume, surface et nombre de triangles à partir du fichier.',
     'Dit si le maillage est fermé, car un maillage ouvert n’a qu’un volume approché.',
     'Coupe à toute hauteur, donne l’aire, le périmètre, la largeur et la profondeur de la coupe, dessine la coupe sur le maillage puis vue de dessus à l’échelle, télécharge les chiffres en fichier texte et le contour en SVG 1:1 en millimètres.',
     'Vérifie son propre calcul sur un cube et une sphère, dont les réponses sont connues exactement, et montre de combien il s’en écarte.'],
    measured=['La couronne d’exemple mesurait 9,3 × 8,6 × 9,3 mm, 2 944 triangles, 425 mm³ et 288 mm², sur un maillage fermé sans bords ouverts.',
     'Une coupe à 2,1 mm a donné 56,5 mm² d’aire et 26,7 mm de périmètre ; à 30 pour cent de la hauteur, 59,5 mm² et 27,4 mm.',
     'Un STL binaire téléversé a été mesuré à 4 triangles et 167 mm³ ; un fichier qui n’est pas un maillage a été refusé avec un message et le maillage précédent est resté à l’écran.',
     'Un STL de 51 200 triangles d’une sphère de 10 mm (2,5 Mo) s’est ouvert et a été mesuré en 393 ms : volume 4 187 mm³ contre 4 189 pour la sphère exacte, surface 1 256 mm² contre 1 257, coupe médiane 314,1 mm² contre 314,2. Le contrôle de maillage fermé a signalé les quatre bords ouverts que porte la sphère générée, et la page a qualifié le volume d’approché.',
     'Le contrôle interne de la page a mesuré un cube de 20 mm à exactement 8 000 mm³ et 2 400 mm², et une sphère de 3 968 triangles et 10 mm de rayon à 4 132 mm³ contre 4 189 pour la sphère exacte (1,4 pour cent trop bas), 1 254 mm² contre 1 257.',
     'La coupe la plus large a été exportée en SVG 1:1 : 11,3 mm de côté avec 1 mm de marge (la coupe de 9,3 mm plus 2), 129 points, et une aire de contour qui correspondait aux 62,8 mm² annoncés par la page pour la même coupe à 0,01 pour cent près.'],
    missing=['Pas d’édition, pas d’opérations booléennes, pas d’export STL et pas de bibliothèque de dents. Le SVG porte le contour d’une coupe, pas le solide.',
     'Pas d’essayage ni d’évaluation clinique : les mesures sont en millimètres du modèle, et la page dit qu’elles ne sont pas cliniques.',
     'Pas de scanner et pas de données de patients.']),
   dict(name='Boussole douanière', kind='Taux du tarif douanier égyptien publiés, avec une feuille de travail',
    problem='Avant de chiffrer un envoi, il me faut le taux publié du bon code, avec la page du journal officiel d’où il vient, et je dois garder ensemble les lignes d’un envoi. Je n’ai pas besoin d’un chiffre de plus que je ne peux pas défendre.',
    does=['Cherche dans un ensemble consigné de lignes tarifaires par code, en arabe et en anglais, et affiche le taux avec sa page du journal officiel, sa date d’effet et la date à laquelle le taux a été lu.',
     'Calcule la valeur en douane à partir de la facture, du fret et de l’assurance, et montre le calcul.',
     'Réunit des lignes dans une feuille de travail avec la valeur en douane totale et la télécharge en CSV.'],
    measured=['21 lignes tarifaires consignées, chacune avec sa page du journal officiel et sa date d’effet ; les taux ont été lus dans le tarif le 12 décembre 2026.',
     'Sur la page arabe, « قهوة » a renvoyé les six lignes de café, « ٠٩٠١ » la position 09.01 et « شاشة » l’ordinateur portable et les deux lignes de modules d’affichage.',
     'Une feuille de deux lignes totalisait 37 000,00 EGP de valeur en douane et s’est téléchargée en CSV.'],
    missing=['Aucun droit, aucune TVA, aucun coût final, par choix : le montant dû vient de la déclaration et de l’évaluation.',
     '21 lignes consignées, pas le tarif complet, et pas d’interrogation en direct de Nafeza faute d’API publique.',
     'Aucun conseil de classement, et aucun lien avec l’Autorité douanière égyptienne ni avec aucun organisme public.']),
   dict(name='Chirurgie robotique', kind='Segmentation de tissus et d’instruments, entraînée sur des vidéos chirurgicales publiques et mesurée',
    problem='J’ai une base de code de sûreté et de simulation sans la moitié qui apprend : les adaptateurs ne lisaient aucun fichier, le pré-entraîneur calculait une statistique sans jamais optimiser, et la chaîne obtenait 0,0 contre son propre seuil de 0,60. Je ne peux pas dire si tout cela vaut quelque chose avant qu’un modèle soit entraîné sur de vraies vidéos chirurgicales et qu’un chiffre y soit attaché, et une distance.',
    does=['Entraîne un petit réseau de segmentation, un U-Net de 535 997 paramètres dont chaque couche est une convolution, un pooling ou un suréchantillonnage au plus proche voisin, sur trois jeux publics sous leurs licences consignées : 8 080 images laparoscopiques issues de 17 vidéos de cholécystectomie avec des masques à 13 classes (CholecSeg8k, CC BY-NC-SA 4.0), 590 images d’endoscopie digestive avec masques d’instruments (Kvasir-Instrument) et 598 radiographies dentaires panoramiques avec des polygones par dent (CC0).',
     'Sépare par vidéo sur le jeu laparoscopique, pour que les deux vidéos de test n’aient jamais été vues à l’entraînement, et par image sur les deux jeux à source unique.',
     'Exporte le modèle entraîné en poids int8 et le réexécute en NumPy sans framework, puis vérifie que les deux chemins donnent la même réponse.',
     'Entraîne une politique d’atteinte par apprentissage par renforcement sur un bras plan à deux segments en simulation, parce que le seul jeu public à cinématique robotique réelle exige une déclaration d’usage académique signée.'],
    measured=['Le tout consigné dans le dépôt du projet le 16 décembre 2026, depuis une seule Tesla T4 : l’exécution de référence a duré 1 heure 35 minutes pour 4 240 images d’entraînement en 320 par 320 sur 60 époques.',
     'Segmentation laparoscopique à 13 classes sur les deux vidéos mises de côté : IoU moyen 0,2209, exactitude par pixel 0,6215. Étiqueter le fond partout donnerait 0,8524 d’exactitude par pixel : sur cette mesure, le modèle fait donc moins bien que rien ; son IoU moyen dépasse celui du prédicteur trivial (environ 0,07), et c’est le chiffre qui dit qu’il a appris quelque chose. Aucun des deux n’est bon.',
     'Trois exécutions sur la même séparation : 1 430 images en 160 pixels ont donné 0,1608, 3 250 images en 160 ont donné 0,1979, 4 240 images en 320 avec échantillonnage équilibré par classe ont donné 0,2209. La résolution et l’échantillonnage l’ont fait bouger ; la durée de l’entraînement non. La dispersion d’une exécution à l’autre est d’environ plus ou moins 0,01.',
     'Instrument en endoscopie digestive : IoU 0,473 et Dice 0,642. Dents : IoU 0,507 et Dice 0,673.',
     'Torch contre le chemin int8 en NumPy sur quatre images mises de côté : 95,0 pour cent, 95,2 pour cent, 95,9 pour cent et 95,1 pour cent des pixels obtiennent la classe identique, moyenne 95,32 pour cent. Les poids pèsent 720 215 octets en 36 tenseurs, et le contrôle d’empreinte a tourné dans un conteneur propre, tous les sockets désactivés.',
     'Apprentissage par renforcement sur 200 épisodes d’évaluation : la politique apprise atteint la cible dans 3,5 pour cent des épisodes contre 2,0 pour cent pour des actions aléatoires, obtient un retour moyen de -79,1 contre -123,7 et réduit la distance finale à la cible de 35 pour cent. Sur 200 épisodes, l’écart de taux de réussite n’est pas statistiquement significatif.'],
    missing=['La distance à une salle d’opération, en une phrase : un modèle de segmentation destiné à informer un chirurgien doit tomber juste dans les quatre-vingt-dix hauts et non au cinquième du chemin, et rien ici n’a jamais été évalué contre un critère clinique, seulement contre un recouvrement de pixels sur des vidéos mises de côté.',
     'Deux lacunes déclarées plutôt que des lignes remplies : il n’existe pas de corpus chirurgical vétérinaire public et étiqueté de taille utilisable, et JIGSAWS, le seul jeu public à cinématique réelle de da Vinci, exige une déclaration d’usage académique signée par le chercheur, ce qui explique que la moitié qui apprend à bouger s’entraîne sur un bras jouet, sans tissu, sans force et sans modèle de contact.',
     'Rien ici ne pilote de matériel, et le modèle appris reste hors de toute boucle de commande par choix : un robot demanderait une couche de mouvement déterministe avec des limites dures et un contrôleur de sûreté indépendant capable d’arrêter le bras sans interroger le modèle.',
     'Pas de données multi-sites, pas de consentement ni d’avis éthique, pas d’accord entre annotateurs et pas de dossier réglementaire. Les jeux chirurgicaux sont non commerciaux ou détenus par leurs auteurs, et les poids restent dans un dépôt privé parce que rien n’a été décidé sur leur publication.'])])

BRIEF_CLOSING = dict(title='Ce que cette page ne montre pas',
  items=['Aucun entretien utilisateur. Les énoncés du problème sont notre lecture du point de vue de l’utilisateur, et la page le dit plutôt que de les présenter comme une recherche.',
   'Aucune taille de marché, aucun prix, aucun modèle de revenus et aucune feuille de route.',
   'Aucune base de clients et aucun suivi d’usage. Un petit stockage tient le compte soignant et les cas envoyés pour relecture, et les cas expirent au bout de 120 jours.',
   'Aucune affirmation clinique nulle part. Les chiffres de chirurgie robotique sont un recouvrement de pixels sur des vidéos publiques mises de côté et une tâche d’atteinte simulée, et la page dit à quelle distance cela se trouve d’une salle d’opération au lieu de laisser croire que c’est proche.'])


# Labels added after this module was written (the customs rewrite and the
# medicine list). Each key goes where the English copy keeps it, label or demo
# string, sorted so every module appends in the same order.
PROJECTS['customs']['t'].update(dict(
    chapter_not_covered="Le chapitre {chapter} n’est pas dans ce fonds, qui contient {n} lignes des chapitres {chapters}. C’est notre couverture, pas une affirmation sur le tarif : un code hors de cette couverture n’est pas couvert ici, et aucun taux n’est substitué.",
    cite_label="Référence",
    comp_duty="Droit d’importation",
    comp_vat="TVA",
    dest_label="Pays importateur",
    drug_list_label="Suggestions de nom de médicament",
    drug_none="Aucun nom du dictionnaire ne commence ainsi. Écrivez-le en texte libre ; un produit absent du dictionnaire ne prouve pas qu’il n’existe pas.",
    drug_note="Des noms seulement. Un dictionnaire de produits tiré du répertoire du médicament <bdi dir=\"ltr\">openFDA</bdi> de la FDA américaine, instantané <bdi dir=\"ltr\">{coverage}</bdi>. Ce n’est pas une orientation clinique : pas de posologie, pas d’indications, pas d’interactions, pas de conseil, et rien ici n’est vérifié contre ce cas. Les noms commerciaux sont américains ; les noms égyptiens diffèrent, lisez la boîte. <bdi dir=\"ltr\">openFDA</bdi> indique que ses données ne sont pas validées pour les décisions cliniques. Les données d’<bdi dir=\"ltr\">openFDA</bdi> sont du domaine public sous <bdi dir=\"ltr\">CC0 1.0</bdi>, ce qui nous permet de les publier. Codes <bdi dir=\"ltr\">RxCUI</bdi> avec l’aimable autorisation de la U.S. National Library of Medicine ; <bdi dir=\"ltr\">NLM</bdi> n’est pas responsable de ce produit et ne le cautionne pas.",
    eg_note='Égypte : le tarif publié complet, 8 868 lignes réparties en 97 chapitres, portant 19 303 taux publiés, de l’Autorité douanière égyptienne, récupéré le 17 décembre 2026. Une consultation ouvre la page de l’autorité elle-même.',
    extract_chapters="Chapitres couverts : {list}",
    extract_dated="Extrait du tarif publié relevé le {date} à {time}",
    extract_headings="Positions couvertes : {list}",
    extract_named="Extrait publié : {tag}",
    in_force="En vigueur",
    loaded_note="Chargé : {n} dans {chapters}. Version en vigueur depuis {eff}. {extract}. Chaque taux ci-dessous porte son propre origine, sa date d’effet et son statut, avec l’éditeur et la licence.",
    loaded_partial_note="Chargé jusqu’ici : {n} dans {chapters}, et le reste du tarif n’est pas encore lu. Version en vigueur depuis {eff}. {extract}. Chaque taux ci-dessous porte son propre origine, sa date d’effet et son statut, avec l’éditeur et la licence.",
    no_desc="Pas de description pour cette ligne dans cet extrait ; le code est l’identifiant de l’éditeur.",
    not_found="Ce code n’est pas dans le chapitre chargé. Aucun taux n’est substitué.",
    not_in_force="Pas encore en vigueur, à partir du {date}",
    not_loaded_body="Nous n’avons pas encore chargé de tarif officiel pour {country}, et nous n’affichons pas un taux SH6 que nous ne pourrions peut-être pas publier.",
    not_loaded_title="Aucun tarif chargé pour ce pays",
    origin_all="Toutes origines",
    origin_only="{scope} seulement",
    prefix_note="Le droit est fixé à la ligne à huit chiffres {code} ; c’est le taux affiché.",
    r_eff_store="En vigueur depuis",
    r_origin="Portée d’origine",
    r_rate_pref="Taux préférentiel",
    total_all_markets="(tous les marchés)",
    confirm_q="Vous avez écrit des mots, donc cette ligne a été rapprochée pour vous : {code} — {desc}. Est-ce bien ce que vous importez ?",
    confirm_yes="Oui, c’est cette ligne",
    confirm_no="Non, ce n'est pas la ligne",
    download_btn='Télécharger la note de cette ligne (.txt)',
    excl_title="Ce que cette estimation ne couvre pas",
    estimate_kind="Une estimation à partir de la ligne publiée. Ce n’est ni une déclaration ni une décision.",
    sheet_local="Enregistré dans ce navigateur seulement, sur cet appareil. Effacez-le avec le bouton ci-dessous.",
    sheet_unknown="Marché inconnu (enregistré avant que la feuille ne note les marchés)",
    save_failed="Ce navigateur a refusé d’enregistrer la feuille : la ligne n’est que sur cet écran. Téléchargez le CSV.",
    cleared_all="Feuille effacée sur cet appareil.",
    bad_number="Ce n’est pas un nombre utilisable : saisissez un montant en chiffres, deux décimales au plus, non négatif.",
    r_rate_col2="Taux de la colonne 2 (relations commerciales non normales)",
    regime_mfn="Général (NPF)",
    regime_col2="Colonne 2 (relations commerciales non normales)",
    regime_pref="Préférentiel",
    regime_add="Droit additionnel",
    rates_one="taux publié",
    rates_many="taux publiés",
    r_status="Statut",
    scope_as_published="tel que publié",
    scope_most_favoured_nation="nation la plus favorisée",
    source_tag="Marque de source <bdi dir=\"ltr\">{tag}</bdi>.",
    store_hint="Saisissez un code, ou décrivez la marchandise puis appuyez sur « Lire ».",
))
I18N['customs'].update(dict(
    chapter_not_covered="Le chapitre {chapter} n’est pas dans ce fonds, qui contient {n} lignes des chapitres {chapters}. C’est notre couverture, pas une affirmation sur le tarif : un code hors de cette couverture n’est pas couvert ici, et aucun taux n’est substitué.",
    comp_duty="Droit d’importation",
    comp_vat="TVA",
    dest_label="Pays importateur",
    drug_list_label="Suggestions de nom de médicament",
    drug_none="Aucun nom du dictionnaire ne commence ainsi. Écrivez-le en texte libre ; un produit absent du dictionnaire ne prouve pas qu’il n’existe pas.",
    drug_note="Des noms seulement. Un dictionnaire de produits tiré du répertoire du médicament <bdi dir=\"ltr\">openFDA</bdi> de la FDA américaine, instantané <bdi dir=\"ltr\">{coverage}</bdi>. Ce n’est pas une orientation clinique : pas de posologie, pas d’indications, pas d’interactions, pas de conseil, et rien ici n’est vérifié contre ce cas. Les noms commerciaux sont américains ; les noms égyptiens diffèrent, lisez la boîte. <bdi dir=\"ltr\">openFDA</bdi> indique que ses données ne sont pas validées pour les décisions cliniques. Les données d’<bdi dir=\"ltr\">openFDA</bdi> sont du domaine public sous <bdi dir=\"ltr\">CC0 1.0</bdi>, ce qui nous permet de les publier. Codes <bdi dir=\"ltr\">RxCUI</bdi> avec l’aimable autorisation de la U.S. National Library of Medicine ; <bdi dir=\"ltr\">NLM</bdi> n’est pas responsable de ce produit et ne le cautionne pas.",
    eg_note='Égypte : le tarif publié complet, 8 868 lignes réparties en 97 chapitres, portant 19 303 taux publiés, de l’Autorité douanière égyptienne, récupéré le 17 décembre 2026. Une consultation ouvre la page de l’autorité elle-même.',
    extract_chapters="Chapitres couverts : {list}",
    extract_dated="Extrait du tarif publié relevé le {date} à {time}",
    extract_headings="Positions couvertes : {list}",
    extract_named="Extrait publié : {tag}",
    in_force="En vigueur",
    loaded_note="Chargé : {n} dans {chapters}. Version en vigueur depuis {eff}. {extract}. Chaque taux ci-dessous porte son propre origine, sa date d’effet et son statut, avec l’éditeur et la licence.",
    loaded_partial_note="Chargé jusqu’ici : {n} dans {chapters}, et le reste du tarif n’est pas encore lu. Version en vigueur depuis {eff}. {extract}. Chaque taux ci-dessous porte son propre origine, sa date d’effet et son statut, avec l’éditeur et la licence.",
    no_desc="Pas de description pour cette ligne dans cet extrait ; le code est l’identifiant de l’éditeur.",
    not_found="Ce code n’est pas dans le chapitre chargé. Aucun taux n’est substitué.",
    not_in_force="Pas encore en vigueur, à partir du {date}",
    not_loaded_body="Nous n’avons pas encore chargé de tarif officiel pour {country}, et nous n’affichons pas un taux SH6 que nous ne pourrions peut-être pas publier.",
    not_loaded_title="Aucun tarif chargé pour ce pays",
    origin_all="Toutes origines",
    origin_only="{scope} seulement",
    prefix_note="Le droit est fixé à la ligne à huit chiffres {code} ; c’est le taux affiché.",
    r_eff_store="En vigueur depuis",
    r_origin="Portée d’origine",
    r_rate_pref="Taux préférentiel",
    total_all_markets="(tous les marchés)",
    confirm_q="Vous avez écrit des mots, donc cette ligne a été rapprochée pour vous : {code} — {desc}. Est-ce bien ce que vous importez ?",
    confirm_yes="Oui, c’est cette ligne",
    confirm_no="Non, ce n'est pas la ligne",
    excl_title="Ce que cette estimation ne couvre pas",
    estimate_kind="Une estimation à partir de la ligne publiée. Ce n’est ni une déclaration ni une décision.",
    sheet_local="Enregistré dans ce navigateur seulement, sur cet appareil. Effacez-le avec le bouton ci-dessous.",
    sheet_unknown="Marché inconnu (enregistré avant que la feuille ne note les marchés)",
    save_failed="Ce navigateur a refusé d’enregistrer la feuille : la ligne n’est que sur cet écran. Téléchargez le CSV.",
    cleared_all="Feuille effacée sur cet appareil.",
    bad_number="Ce n’est pas un nombre utilisable : saisissez un montant en chiffres, deux décimales au plus, non négatif.",
    r_rate_col2="Taux de la colonne 2 (relations commerciales non normales)",
    regime_mfn="Général (NPF)",
    regime_col2="Colonne 2 (relations commerciales non normales)",
    regime_pref="Préférentiel",
    regime_add="Droit additionnel",
    rates_one="taux publié",
    rates_many="taux publiés",
    r_status="Statut",
    scope_as_published="tel que publié",
    source_tag="Marque de source <bdi dir=\"ltr\">{tag}</bdi>.",
    store_hint="Saisissez un code, ou décrivez la marchandise puis appuyez sur « Lire ».",
))
PROJECTS['homzdoctor']['t'].update(dict(
    drug_list_label="Suggestions de nom de médicament",
    drug_note="Des noms seulement. Un dictionnaire de produits tiré du répertoire du médicament <bdi dir=\"ltr\">openFDA</bdi> de la FDA américaine, instantané <bdi dir=\"ltr\">{coverage}</bdi>. Ce n’est pas une orientation clinique : pas de posologie, pas d’indications, pas d’interactions, pas de conseil, et rien ici n’est vérifié contre ce cas. Les noms commerciaux sont américains ; les noms égyptiens diffèrent, lisez la boîte. <bdi dir=\"ltr\">openFDA</bdi> indique que ses données ne sont pas validées pour les décisions cliniques. Les données d’<bdi dir=\"ltr\">openFDA</bdi> sont du domaine public sous <bdi dir=\"ltr\">CC0 1.0</bdi>, ce qui nous permet de les publier. Codes <bdi dir=\"ltr\">RxCUI</bdi> avec l’aimable autorisation de la U.S. National Library of Medicine ; <bdi dir=\"ltr\">NLM</bdi> n’est pas responsable de ce produit et ne le cautionne pas.",
))
I18N['homzdoctor'].update(dict(
    drug_list_label="Suggestions de nom de médicament",
    drug_none="Aucun nom du dictionnaire ne commence ainsi. Écrivez-le en texte libre ; un produit absent du dictionnaire ne prouve pas qu’il n’existe pas.",
    drug_note="Des noms seulement. Un dictionnaire de produits tiré du répertoire du médicament <bdi dir=\"ltr\">openFDA</bdi> de la FDA américaine, instantané <bdi dir=\"ltr\">{coverage}</bdi>. Ce n’est pas une orientation clinique : pas de posologie, pas d’indications, pas d’interactions, pas de conseil, et rien ici n’est vérifié contre ce cas. Les noms commerciaux sont américains ; les noms égyptiens diffèrent, lisez la boîte. <bdi dir=\"ltr\">openFDA</bdi> indique que ses données ne sont pas validées pour les décisions cliniques. Les données d’<bdi dir=\"ltr\">openFDA</bdi> sont du domaine public sous <bdi dir=\"ltr\">CC0 1.0</bdi>, ce qui nous permet de les publier. Codes <bdi dir=\"ltr\">RxCUI</bdi> avec l’aimable autorisation de la U.S. National Library of Medicine ; <bdi dir=\"ltr\">NLM</bdi> n’est pas responsable de ce produit et ne le cautionne pas.",
))

# The hub names the sixth project and says what it is: an early shell.
HOME.update(dict(sixth="Un sixième projet, DentaLoop, est une coquille précoce et le dit : le rendu est réel, la chaîne de traitement n’est pas encore construite. <a href=\"/fr/dentaloop/\">Ouvrir DentaLoop</a>."))

# The Innovator claims panel is built on feat/innovator-groq. Its strings sit in
# the same dict as the rest of the page, so the panel is translated the day it lands.
I18N['innovator'].update(dict(
    cl_title='Revendications à partir d’un exposé',
    cl_note='Écrivez l’exposé, lisez les éléments qu’il nomme, vérifiez et corrigez cette liste, puis écrivez les revendications à partir d’elle. Rien n’est revendiqué pour un élément absent de la liste.',
    cl_rule='Anglais uniquement : le modèle lit l’anglais, et les revendications reviennent en anglais pour qu’une personne les vérifie.',
    cl_limit='Offre gratuite : environ 50 exécutions par jour, puis elle s’arrête jusqu’à 00:00 UTC.',
    cl_label='L’exposé (à écrire en anglais)',
    cl_ph='Un séchoir solaire avec un canal d’air passif et une cheminée qui règle le débit',
    cl_read='Lire les éléments',
    cl_clear='Effacer',
    cl_features='Éléments nommés dans l’exposé',
    cl_features_hint='Chaque élément porte les mots dont il vient. Corrigez un nom, retirez un élément que l’exposé ne nomme pas, ajoutez-en un qu’il a manqué, puis écrivez les revendications.',
    cl_write='Écrire les revendications depuis cette liste',
    cl_claims='Revendications',
    cl_checks='Vérifications',
    cl_legal='Un brouillon à vérifier par une personne. Pas un dépôt, pas une recherche d’antériorité, pas un conseil juridique.',
    cl_need='Écrivez d’abord l’exposé.',
    cl_short='C’est trop court pour en lire des éléments. Décrivez le dispositif en quelques phrases.',
    cl_reading='Lecture des éléments...',
    cl_refused='Aucune revendication n’a été écrite. {r}',
    cl_noparts='Aucun élément n’a été lu dans cet exposé, donc aucune revendication n’a été écrite.',
    cl_failed='Le modèle n’a pas répondu, rien n’a été écrit. Réessayez.',
    cl_writing='Écriture des revendications depuis votre liste...',
    cl_ready='Revendications écrites en {n} s.',
    cl_unchecked='Certaines vérifications n’ont pas passé, et ce qui a échoué est marqué plus bas.',
    cl_unsourced='nommé dans les revendications mais absent de l’exposé : {l}',
    cl_truncated='s’arrête avant la fin',
    cl_covers='repris dans la revendication {l}',
    cl_recites='reprend : {l}',
    cl_nocover='repris dans aucune revendication',
    cl_allgood='Chaque élément de la liste est repris, et rien dans les revendications ne sort de l’exposé.',
    cl_src_title='Recherche associée',
    cl_src_note='Interrogez des bases publiques avec quelques mots de recherche publics. Ne collez pas l’exposé : une invention non déposée n’est pas publique, et un champ de recherche est une divulgation.',
    cl_src_label='Mots de recherche (publics)',
    cl_src_ph='nettoyage poussière panneau photovoltaïque brosse rotative',
    cl_src_run='Chercher dans les sources',
    cl_src_busy='Recherche...',
    cl_src_patents='Brevets délivrés',
    cl_src_papers='Articles',
    cl_src_sources='Sources',
    cl_src_nopatents='Aucune correspondance dans le pilote local. Il contient {n} brevets de nettoyage de panneaux photovoltaïques, de {a} à {b}, et ce n’est pas une recherche sur tous les brevets.',
    cl_src_nopapers='Aucun article ne correspond à ces mots.',
    cl_src_papersfail='Les sources d’articles n’ont pas répondu, ce n’est donc pas un résultat nul.',
    cl_src_ok='a répondu',
    cl_src_failed='n’a pas répondu : {r}',
    cl_src_notconf='pas encore configuré',
    cl_src_coverage='{n} notices, de {a} à {b}',
    cl_src_needed='Saisissez d’abord quelques mots de recherche publics.',
    cl_src_short='Utilisez deux à huit mots courts, pas une description de l’invention.',
    cl_src_fail='L’interrogation des sources n’a pas répondu, rien n’a été ajouté.',
))

# The defaults these pages fall back to when a dictionary is short. They are the
# same words the page already shows, so the fallback can never disagree with it.
I18N['customs'].update(dict(r_desc='Description', r_eff='Journal officiel en vigueur depuis', r_rate='Taux d’importation ordinaire', s_cif='Valeur en douane'))
I18N['homzdoctor'].update(dict(cases_title='Cas enregistrés'))
I18N['procad'].update(dict(svg_title='Coupe ProCAD', svg_desc='Contour de la coupe, 1 mm = 1 unité, vue de dessus.'))

# The customs store prints five components; these name them for the reader.
I18N['customs'].update(dict(
    comp_title='Ce que prélève la frontière',
    comp_pref='Droit préférentiel',
    comp_table='Taxe de barème',
    comp_fixed='Redevance fixe',
    comp_safeguard='Droit de sauvegarde',
    comp_excluded='Le taux de cette ligne n’est pas dans le tarif que nous détenons, donc il n’y a pas de total. Exclu : ',
    comp_needs='Cette ligne exige {v} avant tout chiffre.',
))
I18N['customs'].update(dict(comp_outside='hors de la base de la redevance et de la TVA', comp_why='Pourquoi ce chiffre'))
I18N['customs'].update(dict(comp_needs_cc='selon la cylindrée (cc)'))
I18N['customs'].update(dict(
    ask_label='Qu’importez-vous ?',
    ask_ph='Un code, un lien ou le produit avec vos mots — par exemple : écouteurs sans fil, 40 dollars, de Chine',
    ask_go='Lire',
    ask_photo='Envoyer une photo',
    ask_photo_hint='Une photo ne peut pas montrer de quoi les marchandises sont faites.',
    ask_photo_confirm='Si ce sont les marchandises, confirmez et le montant est calculé pour cette ligne.',
    ask_photo_line='Reconnu sur une photo : {code} — {desc}.',
    ask_photo_yes='Ce sont les marchandises',
    ask_photo_no='Pas celle-ci',
    ask_photo_pick='Choisissez la ligne qui correspond aux marchandises, ou indiquez de quoi elles sont faites.',
    ask_photo_fail='Impossible de lire ce fichier. Essayez une autre photo.',
    ask_hint='Un seul champ — un code, un lien de produit ou une description — et « Lire » affiche le taux publié de cette ligne et, pour l’Égypte, la valeur en douane d’après vos montants ; les droits viennent de la déclaration et de l’évaluation, pas de cette page. Il lit ce que vous avez écrit et affiche le taux publié de cette ligne et, pour l’Égypte, la valeur en douane d’après vos montants. Les droits viennent de la déclaration et de l’évaluation, pas de cette page.',
    ask_line='Ligne tarifaire',
    ask_desc='Description publiée',
    ask_estimate='Ce que prend la douane',
    ask_reading='Lecture…',
    ask_nolink='Ce lien n’a pas pu être lu : la boutique ne répond pas à une requête depuis un serveur, ce qui est le cas d’AliExpress et de Temu. Collez le titre ou la description du produit que vous voyez sur la page.',
    ask_noanswer='Cela n’a pas pu être lu comme un produit. Décrivez-le avec des mots, la matière ou l’usage.',
    ask_choice='Plusieurs lignes publiées correspondent. Choisissez-en une :',
    ask_offline='Le service de lecture n’a pas répondu. La recherche par code ci-dessous fonctionne toujours.',
))

I18N['customs'].update(dict(comp_input_cc='la cylindrée (cc)', comp_brackets='Tranches selon la cylindrée : {v}'))
I18N['customs'].update(dict(ask_total='{total} sur une valeur en douane de {value} ({pct}%)'))
I18N['customs'].update(dict(ask_partial='Certains droits de cette ligne n’ont pas pu être calculés ; voici ce qui est calculé à ce stade.'))
I18N['customs'].update(dict(ask_charges_total='Droits et taxes au total'))
I18N['customs'].update(dict(ask_not_priced='non chiffre dans cette reponse'))
I18N['customs'].update(dict(ask_landed_total='Valeur en douane plus droits et taxes'))
I18N['customs'].update(dict(origin_under='taux selon'))

I18N['customs'].update(dict(
    fx_reading='Lecture du taux…', fx_read='lu {time}',
    fx_cif='Valeur en douane = {v} EGP, convertie à 1 {base} = {rate} EGP.',
    fx_caveat='Un taux de référence. Une déclaration utilise le taux fixé par l’administration le jour de la déclaration ; la valeur déclarée peut donc différer.',
    fx_fail='Le taux en direct n’a pas pu être lu, la valeur n’a donc pas été convertie. Réessayez, ou saisissez la valeur en EGP.'))

I18N['customs'].update(dict(ask_country_ready="Ce pays n'est pas encore chiffré. Ses taux publiés sont ci-dessous ; le montant ne concerne que l'Égypte pour l'instant, parce que seule l'Égypte a toutes les composantes d'un total."))


# A reading that fails says so in this language, from the code the engine sends.
I18N['customs'].update(dict(
    ask_photo_bad='Ce fichier n’est pas une image que cette page peut lire. Utilisez une photo JPEG, PNG ou WebP de 2 MiB au plus, ou décrivez le produit avec des mots.',
    ask_photo_none='La photo ne montrait pas de produit, donc aucune ligne n’a été cherchée. Décrivez-le avec des mots.',
    ask_invalid_code="Ce code tarifaire n’est pas valide. Vérifiez les chiffres et réessayez.",
    ask_chapter_unavailable="Le chapitre de ce code n’a pas pu être chargé. Aucun taux de remplacement n’a été appliqué.",
    ask_read_failed="Cette demande n’a pas pu être lue. Vérifiez la saisie ou cherchez par code ci-dessous.",
    ask_photo_off="La lecture des photos n’est pas disponible pour le moment. Essayez de décrire le produit avec des mots."))

# Innovator: the concept panel, its labels, and the retired patent-draft keys.

PROJECTS['innovator']['t'].update(dict(
    cc_abs='résumé seul',
    cc_based='Construit à partir de l’antériorité ci-dessus',
    cc_chars='{n} caractères',
    cc_clear='Vider la sélection',
    cc_dropped='{n} concepts ont été écartés parce qu’ils ne citaient aucune des notices cochées ou étaient incomplets.',
    cc_failed='Les concepts ne sont pas revenus. Réessayez.',
    cc_field_label='Ce que vous construisez, et pour quoi',
    cc_field_ph='Une brosse de nettoyage de panneaux qu’un atelier peut fabriquer',
    cc_fig_open='ouvrir la figure',
    cc_figs='Figures de l’article d’origine',
    cc_full='texte intégral',
    cc_no_model='Le modèle n’est pas lié à ce déploiement, donc aucun concept n’a été écrit.',
    cc_no_text='Aucune des notices cochées n’a de texte intégral ou de résumé libre que nous puissions lire, donc aucun concept n’a été écrit.',
    cc_none='aucun texte',
    cc_note='Cochez jusqu’à huit notices ci-dessus, puis combinez-les. Chaque concept est construit à partir de ces notices, les cite et indique où il servirait. Ce n’est ni une recherche de nouveauté ni une demande de brevet. Les concepts reviennent en anglais.',
    cc_novelty='Nouveauté non évaluée. Liberté d’exploitation non évaluée.',
    cc_parts='Pièces',
    cc_ready='{n} concepts, construits à partir de l’antériorité cochée.',
    cc_run='Combiner les notices cochées en concepts',
    cc_running='Lecture de {n} notices, puis écriture des concepts…',
    cc_cost='Un clic envoie {n} notices et {chars} caractères à un modèle, qui écrit trois à cinq concepts en un seul appel. Cet appel est pris sur le quota gratuit de modèles de ce site, qui est partagé et se renouvelle une fois par jour à 02:00 heure du Caire. Cette page ne peut pas lire ce qu’il en reste. S’il est épuisé, la réponse le dit et rien n’est écrit.',
    cc_send_preview='Envoi de {n} notices et {chars} caractères de texte ; {k} d’entre elles dépassent ce qu’une notice peut envoyer, leur fin est donc omise.',
    iv_doi_outside='Cette notice date de {d}, hors de la période choisie. Elle s’affiche parce que vous l’avez demandée par son numéro.',
    cc_sch_alt='Schéma des pièces nommées dans ce concept',
    cc_schematic='Schéma illustratif. Pas à l’échelle. Pas un plan de fabrication.',
    cc_sources='Ce que le modèle a lu',
    cc_steps='Étapes de montage',
    cc_title='Des concepts à partir des notices cochées',
    cc_use='Où il sert',
    cc_warn='Ce concept emploie un vocabulaire de nouveauté. Ce n’est pas une conclusion de nouveauté.',
    more='Afficher plus',
    oa='copie en accès ouvert',
    pick='Choisir',
    date_conflict_line='les registres ne sont pas d’accord sur cette date, donc aucune n’est présentée comme acquise', prec_day='jour', prec_month='mois', prec_year='année', prec_label='précision', date_conflict='les registres ne sont pas d’accord sur cette date', date_unknown='aucune date de publication dans la notice', state_retracted='rétractée : le registre indique que ce résultat a été retiré', state_corrected='corrigée : le registre signale une correction de cette notice', ris_note='Dans le fichier RIS, M3 (type de document) reste vide quand le registre n’envoie pas de type ; le type est en général la dernière partie du numéro de publication, comme B1 dans EP0328049B1.', src_answered='a répondu', src_no_answer='n’a pas répondu', src_line='Registres de cette recherche', pick_meta='Métadonnées seulement : aucun texte lisible, donc non sélectionnable', pick_retracted='Rétractée, donc non sélectionnable', pick_one='Choisir {s}',
    results_source_one='1 source a répondu',
    results_sources='{n} sources ont répondu',
    sel_count='{n} sélectionnés',
    sel_max='Huit notices à la fois. Décochez-en une d’abord.',
    sel_none='Cochez des résultats pour les combiner.',
    src_failed='n’a pas répondu ({s})',
    src_matches='{n} correspondances',
    src_returned='{n} sur cette page',
))
I18N['innovator'].update(dict(
    cc_abs='résumé seul',
    cc_based='Construit à partir de l’antériorité ci-dessus',
    cc_chars='{n} caractères',
    cc_dropped='{n} concepts ont été écartés parce qu’ils ne citaient aucune des notices cochées ou étaient incomplets.',
    cc_failed='Les concepts ne sont pas revenus. Réessayez.',
    cc_fig_open='ouvrir la figure',
    cc_figs='Figures de l’article d’origine',
    cc_full='texte intégral',
    cc_img_allowance='Le quota gratuit d’images du jour est épuisé. Le schéma légendé est affiché.',
    cc_img_alt='Illustration de {s}',
    cc_img_loading='Dessin d’une illustration de ce concept…',
    cc_img_note='Une illustration du concept, pas un plan d’ingénierie, et pas à l’échelle.',
    cc_img_unavailable='Le service d’images n’est pas disponible aujourd’hui. Le schéma légendé est affiché.',
    cc_no_model='Le modèle n’est pas lié à ce déploiement, donc aucun concept n’a été écrit.',
    cc_no_text='Aucune des notices cochées n’a de texte intégral ou de résumé libre que nous puissions lire, donc aucun concept n’a été écrit.',
    cc_none='aucun texte',
    cc_novelty='Nouveauté non évaluée. Liberté d’exploitation non évaluée.',
    cc_parts='Pièces',
    cc_ready='{n} concepts, construits à partir de l’antériorité cochée.',
    cc_running='Lecture de {n} notices, puis écriture des concepts…',
    cc_cost='Un clic envoie {n} notices et {chars} caractères à un modèle, qui écrit trois à cinq concepts en un seul appel. Cet appel est pris sur le quota gratuit de modèles de ce site, qui est partagé et se renouvelle une fois par jour à 02:00 heure du Caire. Cette page ne peut pas lire ce qu’il en reste. S’il est épuisé, la réponse le dit et rien n’est écrit.',
    cc_send_preview='Envoi de {n} notices et {chars} caractères de texte ; {k} d’entre elles dépassent ce qu’une notice peut envoyer, leur fin est donc omise.',
    iv_doi_outside='Cette notice date de {d}, hors de la période choisie. Elle s’affiche parce que vous l’avez demandée par son numéro.',
    cc_sch_alt='Schéma des pièces nommées dans ce concept',
    cc_schematic='Schéma illustratif. Pas à l’échelle. Pas un plan de fabrication.',
    cc_sources='Ce que le modèle a lu',
    cc_steps='Étapes de montage',
    cc_use='Où il sert',
    cc_warn='Ce concept emploie un vocabulaire de nouveauté. Ce n’est pas une conclusion de nouveauté.',
    more='Afficher plus',
    oa='copie en accès ouvert',
    pick='Choisir',
    date_conflict_line='les registres ne sont pas d’accord sur cette date, donc aucune n’est présentée comme acquise', prec_day='jour', prec_month='mois', prec_year='année', prec_label='précision', date_conflict='les registres ne sont pas d’accord sur cette date', date_unknown='aucune date de publication dans la notice', state_retracted='rétractée : le registre indique que ce résultat a été retiré', state_corrected='corrigée : le registre signale une correction de cette notice', ris_note='Dans le fichier RIS, M3 (type de document) reste vide quand le registre n’envoie pas de type ; le type est en général la dernière partie du numéro de publication, comme B1 dans EP0328049B1.', src_answered='a répondu', src_no_answer='n’a pas répondu', src_line='Registres de cette recherche', pick_meta='Métadonnées seulement : aucun texte lisible, donc non sélectionnable', pick_retracted='Rétractée, donc non sélectionnable', pick_one='Choisir {s}',
    results_source_one='1 source a répondu',
    results_sources='{n} sources ont répondu',
    sel_count='{n} sélectionnés',
    sel_max='Huit notices à la fois. Décochez-en une d’abord.',
    sel_none='Cochez des résultats pour les combiner.',
    src_failed='n’a pas répondu ({s})',
    src_matches='{n} correspondances',
    src_returned='{n} sur cette page',
))
for _d in (PROJECTS['innovator']['t'], I18N['innovator']):
    for _k in [k for k in list(_d) if k.startswith(('pd_', 'cl_'))]:
        del _d[_k]
PROJECTS['innovator']['notes'][1][1].append('Les concepts reviennent uniquement en anglais, y compris sur la page française : le modèle lit et écrit l’anglais, donc les résumés, les étapes de montage et les phrases d’usage sont en anglais, tandis que la page autour reste dans votre langue.')

# Innovator notes: the bullets the English list gained, and the two that still
# described the old Crossref-only page.
_inn_notes = PROJECTS['innovator']['notes']
_inn_notes[0][1][0] = 'Interroge Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar et Europe PMC depuis un seul champ et affiche le nombre de résultats signalé par chaque source.'
_inn_sentence = 'Cocher des notices les combine en trois à cinq concepts, chacun avec un résumé, une suite de montage ordonnée et une phrase d’usage. Chaque concept nomme les notices dont il vient.'
if len(_inn_notes[0][1]) == 4:
    _inn_notes[0][1][3] = _inn_sentence
elif _inn_sentence not in _inn_notes[0][1]:
    _inn_notes[0][1].append(_inn_sentence)
_inn_notes[1][1].extend(['Le schéma d’un concept est illustratif : pas à l’échelle et pas un plan de fabrication. Les cotes et tolérances ne se déduisent pas du texte de l’antériorité.', 'Les figures sont affichées comme des renvois exacts à l’article d’origine, avec leur légende, et non comme des copies.'])
_inn_notes[2][1][0] = 'API REST Crossref, <a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>, et OpenAlex, <a class="textlink" href="https://api.openalex.org/works" rel="noopener">api.openalex.org</a>. Ni l’une ni l’autre ne demande de clé ni de carte.'
_inn_notes[2][1].append('Le texte intégral vient de l’API de texte intégral d’Europe PMC lorsqu’une copie en accès ouvert existe ; sinon seul le résumé est lu, et la page dit lequel.')
I18N['innovator'].update(dict(
    iv_interp='Recherche : {s}', iv_interp_done='Recherche effectuée : {s}',
    iv_from_sentence='les mots porteurs de sens de votre texte',
    iv_doi='C’est un DOI. Ouverture de sa notice : {s}',
    iv_link_unread_short='le lien n’a pas pu être lu, ce sont donc ses mots qui ont été cherchés',
    iv_index_checked='Vérifié à {t} ; le registre de l’OEB ne contient rien sous cette formulation.', iv_index_pending='Le registre a besoin d’environ une minute pour cette formulation, qu’il n’a jamais lue, donc rien de cette visite n’a été conservé. Essayez moins de mots, ou revenez plus tard.',
    doi_missing='Aucun registre ne contient le DOI {s}. Vérifiez le numéro ou collez plutôt le lien de l’article.',
    reason_not_found='aucune notice pour ce DOI',
    iv_patent='Cela ressemble à un numéro de brevet. Les brevets ne sont pas recherchés ici ; ouvrez-le dans le registre.',
    iv_patent_short='Aucune recherche lancée : les brevets ne sont pas recherchés ici.',
))
I18N['innovator'].update(dict(
    cc_img_note='Illustration générée. Pas à l’échelle. Pas un dessin du dispositif réel.',
    cc_img_alt='Illustration générée de {s}',
    cc_no_text='Ces notices n’ont ni texte intégral ouvert ni résumé que cette page puisse lire ; aucun concept n’a été écrit. Cochez des notices avec texte intégral ou relancez la recherche.',
))
I18N['innovator'].update(dict(iv_future='{n} notices ont été écartées car le registre leur donne une date de publication dans le futur.'))
I18N['innovator'].update(dict(
     tk_h='En parler',
     tk_lede='Dites l’idée avec vos mots, en écrivant ou à la voix. Il demande ce qui manque, vous répondez, et quand l’idée est posée il écrit l’invention complète avec une image.',
     tk_ph='Décrivez l’idée ou répondez à sa question',
     tk_send='Envoyer',
     tk_mic='Parler',
     tk_compose='Écrire l’invention complète',
     tk_thinking='Réflexion...',
))
PROJECTS['innovator']['t'].update(dict(
    tk_h='En parler',
    tk_lede='Dites l’idée avec vos mots, en écrivant ou à la voix. Il demande ce qui manque, vous répondez, et quand l’idée est posée il écrit l’invention complète avec une image.',
    tk_ph='Décrivez l’idée ou répondez à sa question',
    tk_send='Envoyer',
    tk_mic='Parler',
    tk_compose='Écrire l’invention complète',
    tk_thinking='Réflexion...',
))
I18N['innovator'].update(dict(
    tk_you='Vous',
    tk_it='Lui',
    tk_ready='L’idée a ce qu’il faut. Écrivez-la quand vous voulez.',
    tk_still='Encore ouvert : ',
    tk_err='Il n’a pas répondu. Réessayez.',
    tk_measure='À mesurer ou à choisir avant de construire',
    tk_limits='Ce que ce texte ne tranche pas',
    tk_label='Écrit d’après votre description. Pas une recherche d’antériorité.',
    tk_incomplete='Il n’a pas encore pu écrire l’invention complète. Répondez à une question de plus.',
    tk_listening='Écoute...',
    tk_mic_err='Le micro n’a pas répondu. Écrivez à la place.',
))
PROJECTS['innovator']['t'].update(dict(
    tk_you='Vous',
    tk_it='Lui',
    tk_ready='L’idée a ce qu’il faut. Écrivez-la quand vous voulez.',
    tk_still='Encore ouvert : ',
    tk_err='Il n’a pas répondu. Réessayez.',
    tk_measure='À mesurer ou à choisir avant de construire',
    tk_limits='Ce que ce texte ne tranche pas',
    tk_label='Écrit d’après votre description. Pas une recherche d’antériorité.',
    tk_incomplete='Il n’a pas encore pu écrire l’invention complète. Répondez à une question de plus.',
    tk_listening='Écoute...',
    tk_mic_err='Le micro n’a pas répondu. Écrivez à la place.',
))
I18N['innovator'].update(dict(
    tk_changed='Modifié : ',
    tk_revised='Révisé.',
    tk_written='Écrit. Dites ce qu’il faut changer et il change.',
))
PROJECTS['innovator']['t'].update(dict(
    tk_changed='Modifié : ',
    tk_revised='Révisé.',
    tk_written='Écrit. Dites ce qu’il faut changer et il change.',
))
I18N['innovator'].update(dict(cc_secs='{n} s'))
I18N['innovator'].update(dict(ai_fail='Le modèle n’a pas répondu. Rien n’a été écrit.'))
I18N['innovator'].update(dict(cc_too_few='Seuls {n} concepts ont cité les notices cochées et il en faut trois. Cochez des notices avec texte intégral et réessayez.'))
I18N['innovator'].update(dict(cc_model_failed='L’appel au modèle a échoué, donc aucun concept n’a été écrit. Réessayez dans un instant.'))


I18N['customs'].update(dict(
    store_loading='Lecture du chapitre…',
    total_excl_unknown='· {n} sans marché, non comptées',
    not_in_total='pas dans le total',
    rows_one='ligne',
    rows_many='lignes',
    in_force_short='Pas encore en vigueur',
    ask_head_line='Ligne {code} : {list}.',
    ask_head_none="Ligne {code}. Aucun taux ne peut s'exprimer en pourcentage de la valeur.",
    ask_other_code='{country} : le taux publié de ce code est lu ci-dessous. Les droits et le total sont calculés pour l’Égypte seulement.',
    ask_other_words='{country} lit un code dans ce champ, ainsi que des mots ou un lien. Les mots et les liens sont lus pour {words} : saisissez le code, collez un lien de produit ou décrivez la marchandise.',
    confirm_no_done="Rien n'a été accepté. Saisissez le code si vous le connaissez, ou décrivez le produit avec d'autres mots.",
    csv_total='TOTAL valeur en douane (les droits ne sont pas additionnés ici ; les lignes sans marché ne sont pas dans ce total)',
))
I18N['innovator'].update(dict(cc_too_few='Seuls {n} concepts ont cité les notices cochées et il en faut trois. Cochez des notices avec texte intégral et réessayez.'))
I18N['innovator'].update(dict(cc_model_failed='L’appel au modèle a échoué, donc aucun concept n’a été écrit. Réessayez dans un instant.'))

I18N['innovator'].update(dict(
    retry='Réessayer',
    searching='Recherche dans les sources de publications…',
    search_slow='Aucune réponse en {n} secondes. Les sources de publications n’ont pas répondu à temps ; aucun résultat ne s’affiche.',
    search_failed='Les sources de publications n’ont pas répondu. Réessayer.',
))

I18N['innovator'].update(dict(
    cc_img_retry='Dessiner cette image',
    cc_img_queue='Le service d’images gratuit ne dessine qu’une image à la fois, donc celle-ci garde le schéma légendé. Demandez-la seule quand le service se libère.',
    cc_img_waiting='Le service d’images gratuit est occupé. Nouvelle demande dans {s} secondes.',
    iv_searched_on='Le registre a été interrogé sur {w}.',
    iv_index_fetched='Ces lignes ont été lues dans le registre le {d} ; elles sont conservées pour que la prochaine recherche sur ce sujet soit immédiate.',
    iv_also_published='Aussi publié sous',
    iv_families='Les familles sont regroupées : une ligne par invention, les autres numéros de publication figurent sur la ligne.',
    iv_src_all='Tout',
    iv_src_epo='EPO Linked Open Data',
    iv_src_uspto='USPTO Open Data Portal',
    iv_src_needs_key='Ce registre attend une clé USPTO gratuite : le propriétaire du site doit l’installer avec une vérification d’identité. D’ici là, il ne renvoie rien ici.',
    iv_src_waiting='en attente d’une clé gratuite, que le propriétaire du site installe avec une vérification d’identité',
    iv_src_none='pas de réponse',
    iv_src_timeout='Ce registre n’a pas répondu à temps.',
    iv_src_failed='Ce registre n’a pas répondu.',
))

I18N['customs'].update(dict(
    csv_subtotal='Sous-total',
    csv_market_note='{market} seulement',
    csv_span_note='couvre {list}',
    csv_nomarket='Lignes sans marché, hors de tout total',
    csv_total='TOTAL valeur en douane (les droits ne sont pas additionnés ici)',
))

I18N['customs'].update(dict(dup_line='Cette ligne est déjà dans la feuille avec la même valeur : elle n’a pas été ajoutée deux fois. Changez la valeur ou supprimez l’ancienne ligne.'))

I18N['customs'].update(dict(dup_line='Cette ligne est déjà dans la feuille à {v} EGP : elle n’a pas été ajoutée de nouveau. Changez la valeur de cette ligne ou supprimez-la.'))

I18N['innovator'].update(dict(cc_unused='{n} des {total} notices cochées n’avaient pas de texte lisible et n’ont pas été utilisées : {list}. Les concepts ci-dessous ne reposent que sur les notices qui ont été lues.'))
I18N['innovator'].update(dict(tk_no_model='Le modèle n’est pas lié à ce déploiement, donc rien n’a été écrit.', tk_model_failed='L’appel au modèle a échoué, donc rien n’a été écrit.', tk_incomplete_detail='La réponse est trop courte : {parts} pièces et {steps} étapes de montage, alors qu’il en faut au moins 3 et 6.', tk_unreadable='Le modèle a répondu dans une forme que cette page ne peut pas lire.'))
I18N['innovator'].update(dict(cc_img_placeholder='Le service d’images gratuit a répondu par un avis de limite au lieu d’une image, donc celle-ci garde le schéma légendé. Réessayez dans une minute.'))
I18N['customs'].update(dict(
    total_not_added='non additionnés : {list} sont tarifés dans des devises différentes. Le sous-total de chaque marché est au-dessus de ses lignes.',
    total_stale='non actualisé : une valeur ci-dessus n’est pas un nombre',
    csv_not_added='Pas de total général : {list} sont tarifés dans des devises différentes. Les sous-totaux ci-dessus sont par marché.',
))

I18N['customs'].update(dict(confirm_gate='Rien n’est ajouté à la feuille avant votre réponse.'))

I18N['innovator'].update(dict(iv_window='{n} notices ont été écartées parce que leur date sort des dates choisies ; {m} n’avaient pas de date et n’ont pas pu être placées.'))
I18N['innovator'].update(dict(cc_unused='{n} des {total} notices cochées n’avaient pas de texte lisible et n’ont pas été utilisées : {list}. Les concepts ci-dessous ne reposent que sur les notices qui ont été lues.'))

I18N['innovator'].update(dict(tk_no_model='Le modèle n’est pas lié à ce déploiement, donc rien n’a été écrit.', tk_model_failed='L’appel au modèle a échoué, donc rien n’a été écrit.', tk_incomplete_detail='La réponse est trop courte : {parts} pièces et {steps} étapes de montage, alors qu’il en faut au moins 3 et 6.', tk_unreadable='Le modèle a répondu dans une forme que cette page ne peut pas lire.'))

I18N['innovator'].update(dict(cc_img_placeholder='Le service d’images gratuit a répondu par un avis de limite au lieu d’une image, donc celle-ci garde le schéma légendé. Réessayez dans une minute.'))

I18N['innovator'].update(dict(none_but_failed='Aucune notice n’est revenue, et {n} des sources n’ont pas répondu : {list}. Cela ne veut pas dire que rien n’existe.', reason_rate_limited='quota quotidien gratuit épuisé', reason_shared_pool='son quota gratuit partagé est épuisé ; il ne dit pas quand il se recharge', reason_timeout='trop lente pour répondre', reason_upstream='a répondu par une erreur', reason_request='injoignable', iv_relevance='{n} notices ont été écartées parce qu’elles reprenaient trop peu de vos mots ; ce qui reste répond à votre question.', reason_unknown='pas de réponse', cc_model_failed_named='{p} n’a pas écrit les concepts, rien n’a été affiché. Réessayez ou lisez sa réponse dans l’avis ci-dessus.', cc_model_unknown='le modèle'))

I18N['innovator'].update(dict(tk_clear='Effacer', tk_cleared='Effacé. Reprenez avec vos propres mots.'))

I18N['innovator'].update(dict(tk_cited='D’après les notices que vous avez cochées : '))

I18N['innovator'].update(dict(tk_grounded='Fondé sur les {n} notices cochées ({s}).', tk_general='Conversation générale : aucune notice cochée, donc rien ici ne s’appuie sur une source. Cochez des notices dans Sources.', tk_no_register='source non indiquée', type_journal='Article de revue', type_proc='Communication', type_chapter='Chapitre d’ouvrage', type_preprint='Prépublication'))

I18N['innovator'].update(dict(tk_grounded_one='Fondé sur la seule notice cochée ({s}).', tk_render_failed='La réponse est arrivée mais n’a pas pu être affichée. Réessayez.'))

I18N['innovator'].update(dict(iv_window='{n} notices ont été écartées parce que leur date sort des dates choisies ; {m} n’avaient pas de date et n’ont pas pu être placées.'))


I18N['innovator'].update(dict(iv_patents_head='Brevets', iv_state_linked='Le registre détient cette notice ; le lien ouvre son document. Son texte n’a pas été lu ici.', iv_state_present='L’office détient cette notice et son texte a pu être lu.', iv_state_unreadable='L’office détient cette notice, mais ses revendications ou son abrégé n’ont pas pu être lus.', iv_state_withdrawn='Cette publication a été retirée : elle ne dit rien de l’état de la technique.', iv_state_number_unused='Ce numéro n’a jamais été utilisé : il n’y a aucune publication derrière.', iv_state_document_missing='L’office détient la notice mais pas son document ; rien n’a pu être lu.', iv_state_snapshot_miss='Cet instantané daté ne contient pas la notice : une absence dans l’instantané, pas une absence de notice.', iv_state_timeout='L’office n’a pas répondu pour cette notice ; on n’en sait rien.'))

I18N['innovator'].update(dict(cc_evidence_none='Cochez une notice pour voir les preuves que le Studio utiliserait.'))

I18N['innovator'].update(dict(iv_disclose_short='Rien n’a été envoyé. Lisez ci-dessus ce qui quitterait cette page, puis cochez la case.'))

I18N['innovator'].update(dict(cc_model_busy='Le modele est occupe un instant, rien n a ete ecrit. Vos notices restent cochees ; relancez dans une minute.', cc_model_busy_quota='Le modele a ete occupe un instant et le quota gratuit du jour est epuise, rien n a ete ecrit. Relancez dans une minute, ou plus tard aujourd hui apres minuit UTC.', cc_model_quota='Le quota gratuit du jour est epuise, rien n a ete ecrit. Il revient apres minuit UTC.'))
I18N['innovator'].update(dict(cc_model_timeout='Le modele n a pas repondu a temps, rien n a ete ecrit. Vos notices restent cochees ; relancez.', cc_model_failed='Le modele a echoue pendant la redaction, rien n a ete ecrit. Relancez.'))
I18N['innovator'].update(dict(tk_need_text='Écrivez d’abord une question, puis envoyez-la.'))

# Fewer than three concepts is shown, not refused, so the page says how many came back.
I18N['innovator'].update(dict(cc_partial='{n} concepts sur {need} sont revenus et sont affichés ci-dessous. Relancez pour en obtenir plus.'))

I18N['innovator'].update(dict(iv_no_abstract='{n} des {m} notices de cette page sont revenues sans résumé ; les sources qui en portent un n’en avaient pas pour celles-là.', iv_no_venue='{n} des {m} notices de cette page sont revenues sans revue ni lieu de publication.'))

I18N['innovator'].update(dict(cc_patents_head='Brevets dans le dossier', cc_patents_not_sent='Les brevets sont listés avec leur numéro et leur état. Ils ne sont pas envoyés au modèle : les concepts se construisent à partir des publications que vous cochez.'))

I18N['innovator'].update(dict(
    iv_future_few='{n} notices ont été écartées car le registre leur donne une date de publication dans le futur.',
    iv_future_many='{n} notices ont été écartées car le registre leur donne une date de publication dans le futur.',
    iv_future_one='1 notice a été écartée car le registre lui donne une date de publication dans le futur.',
    iv_future_other='{n} notices ont été écartées car le registre leur donne une date de publication dans le futur.',
    iv_future_two='{n} notices ont été écartées car le registre leur donne une date de publication dans le futur.',
    iv_future_zero='{n} notices ont été écartées car le registre leur donne une date de publication dans le futur.',
    iv_no_abstract='Sans résumé : {n} sur {m} sur cette page.',
    iv_no_venue='Sans revue ni lieu : {n} sur {m} sur cette page.',
    iv_nodate_few='{n} notices n’avaient pas de date et n’ont pas pu être placées.',
    iv_nodate_many='{n} notices n’avaient pas de date et n’ont pas pu être placées.',
    iv_nodate_one='1 notice n’avait pas de date et n’a pas pu être placée.',
    iv_nodate_other='{n} notices n’avaient pas de date et n’ont pas pu être placées.',
    iv_nodate_two='{n} notices n’avaient pas de date et n’ont pas pu être placées.',
    iv_nodate_zero='{n} notices n’avaient pas de date et n’ont pas pu être placées.',
    iv_relevance_few='{n} notices ont été écartées car elles portaient trop peu de vos mots ; ce qui est affiché répond donc à la question posée.',
    iv_relevance_many='{n} notices ont été écartées car elles portaient trop peu de vos mots ; ce qui est affiché répond donc à la question posée.',
    iv_relevance_one='1 notice a été écartée car elle portait trop peu de vos mots ; ce qui est affiché répond donc à la question posée.',
    iv_relevance_other='{n} notices ont été écartées car elles portaient trop peu de vos mots ; ce qui est affiché répond donc à la question posée.',
    iv_relevance_two='{n} notices ont été écartées car elles portaient trop peu de vos mots ; ce qui est affiché répond donc à la question posée.',
    iv_relevance_zero='{n} notices ont été écartées car elles portaient trop peu de vos mots ; ce qui est affiché répond donc à la question posée.',
    iv_window_few='{n} notices ont été écartées parce que leur date sort des dates choisies.',
    iv_window_many='{n} notices ont été écartées parce que leur date sort des dates choisies.',
    iv_window_one='1 notice a été écartée parce que sa date sort des dates choisies.',
    iv_window_other='{n} notices ont été écartées parce que leur date sort des dates choisies.',
    iv_window_two='{n} notices ont été écartées parce que leur date sort des dates choisies.',
    iv_window_zero='{n} notices ont été écartées parce que leur date sort des dates choisies.',
    none_but_failed='Aucune notice n’est revenue, et ces sources n’ont pas répondu : {list}. Cela ne veut pas dire que rien n’existe.'))

I18N['innovator'].update(dict(
    reason_rate_limited='bridé par le quota partagé sans clé ; il répond quand il peut',
    iv_pool_note='{name} est bridé par le quota partagé sans clé, donc ses résultats manquent pour le moment. Ce que montre cette page vient des sources qui ont répondu, et {name} répond quand il peut.'))

I18N['innovator'].update(dict(
    only_readable='Seulement les notices que Studio peut utiliser',
    iv_read_yes='texte que cette page peut lire',
    iv_read_no='métadonnées seulement, pas de texte à lire'))

I18N['innovator'].update(dict(
    cc_no_text_named='Aucune des notices cochées n’a de texte que cette page puisse lire, donc aucun concept n’a été écrit. Celles-ci ne sont que des métadonnées : {list}. Utilisez « {only} » pour voir les notices qui fonctionneront.',
    cc_filter_on='La liste ne montre plus que les notices que cette page peut lire. Cochez-en trois et relancez.'))
PROJECTS['innovator']['t']['only_readable']='Seulement les notices que Studio peut utiliser'

I18N['innovator'].update(dict(iv_read_nocite='texte que cette page peut lire, pas de DOI à citer'))

I18N['innovator'].update(dict(iv_read_unknown='pas de texte sur cette fiche ; la copie ouverte l’a peut-être, inconnu avant l’envoi', cc_no_usable='Rien n’a été envoyé : aucune des notices cochées n’est utilisable, et chacune dit pourquoi : {list}. Utilisez « {only} » pour voir celles qui le sont.'))

I18N['innovator'].update(dict(cc_not_sent='{n} des notices cochées n’ont pas été envoyées : {list}. Il manque à chacune un DOI ou un numéro arXiv, ou le texte que cette page peut lire.'))

I18N['innovator'].update(dict(cc_not_sent_one='Une des notices cochées n’a pas été envoyée : {list}. Il lui manque un DOI ou un numéro arXiv, ou le texte que cette page peut lire.', cc_not_sent_other='{n} des notices cochées n’ont pas été envoyées : {list}. Il manque à chacune un DOI ou un numéro arXiv, ou le texte que cette page peut lire.'))

I18N['innovator'].update(dict(cc_ready_read='{n} concepts, construits à partir des notices qui ont été lues.'))


# Claim pass, 23 Dec: the sentences that make each page's own numbers usable.
PROJECTS['homzdoctor']['notes'][1][1][0] = 'Elle ne pose pas de diagnostic, n’évalue pas la gravité et ne recommande pas de traitement. Elle signale des signes d’alerte d’une liste fixe et prépare le dossier pour un professionnel : une aide à la décision, pas un diagnostic ni un service de tri.'
PROJECTS['genopedia']['notes'][1][1].insert(0, 'Le pLDDT est la confiance du modèle pour chaque résidu, pas une erreur mesurée : une valeur élevée signifie qu’AlphaFold est confiant, pas que la structure soit juste.')

PROJECTS['innovator']['notes'][1][1].insert(0, 'Les concepts sont écrits par un modèle de langage à partir des notices que vous avez cochées. Il peut affirmer des choses que ces notices n’étayent pas ; chaque affirmation mérite d’être vérifiée dans la notice citée avant de s’y fier.')

I18N['innovator'].update(dict(
    iv_usable='{n} utilisables (texte que cette page peut lire)',
    iv_none_usable_one='La seule notice trouvée n’est pas utilisable : aucun texte que cette page puisse lire. Élargissez le sujet.',
    iv_none_usable_other='{n} notices trouvées et aucune n’est utilisable : aucune n’a de texte que cette page puisse lire. Élargissez le sujet ou changez de sources.',
    iv_order_note='Les notices dont le texte est lisible passent en premier ; les autres suivent, dans le même ordre.'))
I18N['innovator'].update(dict(cc_capacity_out='L\'etape de composition n\'a plus de capacite gratuite. Elle revient apres {at}. Les fiches cochees sont toujours la.', cc_model_busy_quota_at='Le modele a ete occupe un instant et la capacite gratuite du jour est epuisee, rien n\'a ete ecrit. Relancez dans une minute, ou apres {at} (heure du Caire).', cc_model_quota_at='La capacite gratuite du jour est epuisee, rien n\'a ete ecrit. Elle revient a {at} (heure du Caire).'))
I18N['innovator'].update(dict(cc_img_capacity_out='La capacite gratuite d\'images du jour est epuisee. Elle revient a {at} (heure du Caire). Les schemas annotes restent sur la page.'))
I18N['customs'].update(dict(desc_lang_en='la description publiée est en anglais', desc_missing='aucune description publiée pour cette ligne'))
I18N['customs'].update(dict(desc_lang_ar='publiée en arabe'))

I18N['innovator'].update(dict(iv_sources_note='Avant de lancer une recherche : vos mots, ou un lien que vous collez, quittent ce site pour les registres qu\'il interroge - Crossref, OpenAlex, arXiv, DataCite, Semantic Scholar, Europe PMC, les données ouvertes liées de l\'Office européen des brevets, l\'Office eurasien des brevets et l\'Office des brevets et des marques des États-Unis. Un lien n\'est ouvert par le serveur de ce site, et non par votre navigateur, que s\'il appartient à l\'une de ces sources ; un lien venant d\'ailleurs n\'est pas ouvert du tout, et la page vous demande alors son DOI ou son titre. Quand un lien est ouvert, le site auquel il appartient voit le serveur de ce site plutôt que votre navigateur, et il reçoit l\'adresse telle que vous l\'avez collée, y compris tout ce qui suit un point d\'interrogation. Ce qui quitte cette page, c\'est le terme de recherche ou le lien ; aucune recherche n\'est conservée ici.'))

I18N['innovator'].update(dict(press_search='Appuyez sur Chercher pour lancer la recherche du champ.'))

I18N['innovator'].update(dict(link_unsupported='Ce lien ne fait pas partie des sources que cette page interroge : il n\'a pas été ouvert. Collez son DOI ou son titre et appuyez sur Chercher, ou ouvrez le lien vous-même dans un nouvel onglet.'))
