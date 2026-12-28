"""Localized, separately labelled Atlas Form reference samples."""
from html import escape

# Fields: title, boundary, models (skull, tibia, molar), zoom, reset,
# interaction help, loading, ready, read failure, graphics unavailable.
COPY = {
    'en': ('Explore anatomy in 3D', 'These are reference meshes, not results from a scan. The mesh inspector above is separate. Not for clinical use.', 'Skull', 'Tibia', 'Molar', 'Zoom', 'Reset view', 'Drag or use the arrow keys to rotate. Use the zoom slider or + / − keys.', 'Loading anatomy…', 'Anatomy loaded.', 'Could not load this model. Select it again to retry.', '3D is unavailable on this device.'),
    'ar': ('استكشف التشريح ثلاثي الأبعاد', 'هذه نماذج تشريحية مرجعية وليست نتائج أشعة أو مسح. عارض ملفاتك بالأعلى منفصل. ليست للاستخدام السريري.', 'الجمجمة', 'قصبة الساق', 'ضرس', 'التكبير', 'إعادة ضبط العرض', 'اسحب النموذج أو حرّكه بمفاتيح الأسهم. قرّب أو بعّد بمنزلق التكبير أو مفتاحَي + و−.', 'جارٍ تحميل النموذج…', 'تم تحميل النموذج.', 'تعذّر تحميل النموذج. اختره مرة أخرى لإعادة المحاولة.', 'العرض ثلاثي الأبعاد غير متاح على هذا الجهاز.'),
    'de': ('Anatomie in 3D erkunden', 'Dies sind Referenznetze, keine Scanergebnisse. Die Dateiansicht oben ist getrennt. Nicht zur klinischen Verwendung.', 'Schädel', 'Schienbein', 'Backenzahn', 'Zoom', 'Ansicht zurücksetzen', 'Ziehen oder Pfeiltasten zum Drehen. Zoomen mit dem Regler oder + / −.', 'Anatomie wird geladen…', 'Anatomie geladen.', 'Modell konnte nicht geladen werden. Zum Wiederholen erneut auswählen.', '3D ist auf diesem Gerät nicht verfügbar.'),
    'fr': ('Explorer l’anatomie en 3D', 'Ces maillages servent de référence et ne sont pas les résultats d’un scan. L’inspecteur ci-dessus est distinct. Pas d’usage clinique.', 'Crâne', 'Tibia', 'Molaire', 'Zoom', 'Réinitialiser la vue', 'Faites glisser ou utilisez les flèches pour tourner. Zoomez avec le curseur ou + / −.', 'Chargement de l’anatomie…', 'Anatomie chargée.', 'Impossible de charger le modèle. Sélectionnez-le de nouveau.', 'La 3D n’est pas disponible sur cet appareil.'),
    'es': ('Explorar anatomía en 3D', 'Son mallas de referencia, no resultados de un escaneo. El inspector de archivos de arriba es independiente. No apto para uso clínico.', 'Cráneo', 'Tibia', 'Molar', 'Zoom', 'Restablecer vista', 'Arrastra o usa las flechas para girar. Ajusta el zoom con el control o + / −.', 'Cargando anatomía…', 'Anatomía cargada.', 'No se ha podido cargar el modelo. Vuelve a seleccionarlo.', 'El 3D no está disponible en este dispositivo.'),
    'ru': ('Анатомия в 3D', 'Это справочные модели, а не результаты сканирования. Просмотр ваших файлов выше работает отдельно. Не для клинического применения.', 'Череп', 'Большеберцовая кость', 'Моляр', 'Масштаб', 'Сбросить вид', 'Вращайте перетаскиванием или стрелками. Масштаб меняется ползунком или клавишами + / −.', 'Загрузка модели…', 'Модель загружена.', 'Не удалось загрузить модель. Выберите её снова.', '3D недоступно на этом устройстве.'),
    'hi': ('3D में शरीर रचना देखें', 'ये संदर्भ मॉडल हैं, स्कैन के परिणाम नहीं। ऊपर अपना फ़ाइल व्यूअर अलग है। नैदानिक उपयोग के लिए नहीं।', 'खोपड़ी', 'टिबिया', 'दाढ़', 'ज़ूम', 'दृश्य रीसेट करें', 'घुमाने के लिए खींचें या तीर कुंजियाँ दबाएँ। ज़ूम के लिए स्लाइडर या + / − दबाएँ।', 'मॉडल लोड हो रहा है…', 'मॉडल लोड हो गया।', 'मॉडल लोड नहीं हुआ। फिर से चुनकर प्रयास करें।', 'इस डिवाइस पर 3D उपलब्ध नहीं है।'),
    'zh-hans': ('探索三维解剖模型', '以下是参考网格，不是扫描结果。上方的文件查看器独立运行。不得用于临床。', '颅骨', '胫骨', '磨牙', '缩放', '重置视图', '拖动或按方向键旋转；用滑块或 + / − 键缩放。', '正在加载模型…', '模型已加载。', '无法加载模型，请重新选择。', '此设备不支持三维视图。'),
}

# Tooth samples from the Denta Lab library, in the same order as the SOURCES entries
# below that follow the three body meshes: incisor, canine, maxillary molar,
# mandibular molar.
# The sentence that points at the mesh inspector is only true on the page that
# has one (ProCAD). Pages that show the gallery on its own pass inspector=False
# and the sentence is left out instead of pointing at nothing.
INSPECTOR_CLAUSE = {
    'en': 'The mesh inspector above is separate.',
    'ar': 'عارض ملفاتك بالأعلى منفصل.',
    'de': 'Die Dateiansicht oben ist getrennt.',
    'fr': 'L’inspecteur ci-dessus est distinct.',
    'es': 'El inspector de archivos de arriba es independiente.',
    'ru': 'Просмотр ваших файлов выше работает отдельно.',
    'hi': 'ऊपर अपना फ़ाइल व्यूअर अलग है।',
    'zh-hans': '上方的文件查看器独立运行。',
}
TOOTH_NAMES = {
    'en': ('Incisor', 'Canine', 'Maxillary molar', 'Mandibular molar'),
    'ar': ('قاطع', 'ناب', 'ضرس علوي', 'ضرس سفلي'),
    'de': ('Schneidezahn', 'Eckzahn', 'Oberkiefermolar', 'Unterkiefermolar'),
    'fr': ('Incisive', 'Canine', 'Molaire maxillaire', 'Molaire mandibulaire'),
    'es': ('Incisivo', 'Canino', 'Molar maxilar', 'Molar mandibular'),
    'ru': ('Резец', 'Клык', 'Моляр верхней челюсти', 'Моляр нижней челюсти'),
    'hi': ('कृंतक', 'रदनक', 'ऊपरी जबड़े का दाढ़', 'निचले जबड़े का दाढ़'),
    'zh-hans': ('切牙', '尖牙', '上颌磨牙', '下颌磨牙'),
}

SCALE_NOTE = {
    "en": "Each sample is sized to fit the viewer, not shown to scale.",
    "ar": "كل نموذج مضبوط على مساحة العرض، وليس بمقياس الحجم الحقيقي.",
    "de": "Jedes Modell wird an die Ansicht angepasst und nicht maßstabsgetreu dargestellt.",
    "es": "Cada modelo se ajusta al visor; no se muestra a escala.",
    "fr": "Chaque modèle est ajusté à la vue et n’est pas affiché à l’échelle.",
    "ru": "Размер каждой модели подогнан под окно просмотра, масштаб не соблюдён.",
    "hi": "हर नमूने का आकार व्यूअर के अनुसार बदला गया है; यह वास्तविक माप में नहीं है।",
    "zh-hans": "每个模型都单独缩放以适应视窗，并非按实际比例显示。"
}

SOURCES = (
    ('skull', '22 skull bones assembled from the library · BodyParts3D 4.0 · CC BY 4.0', 'https://atlasworkbench.pages.dev/assets/anatomy/library/', .32, -.18),
    ('tibia', 'Right tibia, skel-right-tibia · BodyParts3D 4.0 · CC BY 4.0', 'https://atlasworkbench.pages.dev/assets/anatomy/library/', .5, -.13),
    ('molar', 'Upper right first molar, tooth-16 · BodyParts3D 4.0 · CC BY 4.0', 'https://atlasworkbench.pages.dev/assets/anatomy/library/', .3, -.17),
    ('tooth-incisor', 'Upper right central incisor, tooth-11 · BodyParts3D 4.0 · CC BY 4.0', 'https://atlasworkbench.pages.dev/assets/anatomy/library/', .34, -.22),
    ('tooth-canine', 'Upper right canine, tooth-13 · BodyParts3D 4.0 · CC BY 4.0', 'https://atlasworkbench.pages.dev/assets/anatomy/library/', .3, -.26),
    ('tooth-maxillary-molar', 'Upper left first molar, tooth-26 · BodyParts3D 4.0 · CC BY 4.0', 'https://atlasworkbench.pages.dev/assets/anatomy/library/', .26, -.3),
    ('tooth-mandibular-molar', 'Lower left first molar, tooth-36 · BodyParts3D 4.0 · CC BY 4.0', 'https://atlasworkbench.pages.dev/assets/anatomy/library/', .26, -.3),
)

def gallery(lang, version, inspector=True, skip=()):
    title, note, skull, tibia, molar, zoom, reset, help_, loading, ready, failed, unavailable = map(escape, COPY[lang])
    if not inspector:
        note = ' '.join(note.replace(escape(INSPECTOR_CLAUSE[lang]), '').split())
    names = (skull, tibia, molar) + tuple(map(escape, TOOTH_NAMES[lang]))
    # A page about teeth does not offer a shin bone, so a caller can leave
    # samples out by slug instead of carrying a second copy of this markup.
    pairs = [(n, src) for n, src in zip(names, SOURCES) if src[0] not in skip]
    buttons = ''.join(
        f'<button class="btn ghost small" type="button" aria-pressed="{str(i == 0).lower()}" '
        f'data-mesh="/assets/anatomy/{slug}.obj?v={version}" data-credit="{escape(link)}" '
        f'data-credit-text="{escape(credit)}" data-yaw="{yaw}" data-pitch="{pitch}">{name}</button>'
        for i, (name, (slug, credit, link, yaw, pitch)) in enumerate(pairs)
    )
    return f'''<section class="tool atlas-anatomy" data-anatomy-gallery aria-labelledby="atlas-anatomy-h"
      data-loading="{loading}" data-ready="{ready}" data-failed="{failed}" data-unavailable="{unavailable}">
      <h2 id="atlas-anatomy-h">Atlas Form · {title}</h2>
      <p class="sub">{note} {escape(SCALE_NOTE[lang])}</p>
      <div class="actions">{buttons}</div>
      <div class="anatomy-stage">
        <canvas tabindex="0" role="img" aria-label="{skull}" aria-describedby="atlas-anatomy-help"></canvas>
        <img data-anatomy-still class="anatomy-still" alt="" decoding="async" hidden>
        <span class="anatomy-model" data-model-label aria-hidden="true">{skull}</span>
      </div>
      <p class="fine" id="atlas-anatomy-help">{help_}</p>
      <div class="anatomy-view-controls">
        <label class="anatomy-range"><span>{zoom}</span><input type="range" min="65" max="230" value="100"></label>
        <button type="button" class="btn ghost small" data-reset>{reset}</button>
      </div>
      <p class="status" role="status" aria-live="polite"></p>
      <a class="textlink fine" data-model-credit hidden></a>
    </section>'''


# The library browser: the same component on every page that offers it, with the
# page's own heading. A dental page opens on the teeth; a page about bones opens
# on every region.
LIBRARY_COPY = {
    'en': ('Browse the structures', 'Every structure the library ships: its id, its region, the measured size of its mesh, and the mesh itself. Search a name, an id or an FDI number. The primary teeth are shapes generated from published crown and root dimensions, not scans.'),
    'ar': ('تصفّح البنى', 'كل تركيب في المكتبة: معرّفه، ومنطقته، ومقاس مجسمه المقاس، والمجسم نفسه. ابحث بالاسم أو المعرّف أو رقم FDI. الأسنان اللبنية أشكال مُولَّدة من أبعاد التاج والجذر المنشورة، وليست مسحًا.'),
    'de': ('Strukturen durchsuchen', 'Jede Struktur der Bibliothek: ihre Id, ihre Region, die gemessene Größe ihres Netzes und das Netz selbst. Suche nach Name, Id oder FDI-Nummer. Die Milchzähne sind aus veröffentlichten Kronen- und Wurzelmaßen erzeugte Formen, keine Scans.'),
    'es': ('Explorar las estructuras', 'Cada estructura de la biblioteca: su id, su región, el tamaño medido de su malla y la malla misma. Busca por nombre, id o número FDI. Los dientes temporales son formas generadas a partir de dimensiones publicadas de corona y raíz, no escaneos.'),
    'fr': ('Parcourir les structures', 'Chaque structure de la bibliothèque : son id, sa région, la taille mesurée de son maillage et le maillage lui-même. Cherchez par nom, id ou numéro FDI. Les dents temporaires sont des formes générées à partir de dimensions publiées de couronne et de racine, pas des scans.'),
    'ru': ('Просмотр структур', 'Каждая структура библиотеки: её id, область, измеренный размер сетки и сама сетка. Ищите по названию, id или номеру FDI. Молочные зубы — формы, построенные по опубликованным размерам коронки и корня, а не снимки.'),
    'hi': ('संरचनाएँ देखें', 'लाइब्रेरी की हर संरचना: उसका id, क्षेत्र, मेश का मापा गया आकार और मेश स्वयं। नाम, id या FDI संख्या से खोजें। दूध के दाँत प्रकाशित क्राउन और जड़ के माप से बनी आकृतियाँ हैं, स्कैन नहीं।'),
    'zh-hans': ('浏览结构', '库中的每一个结构：它的 id、所属区域、网格的实测尺寸以及网格本身。可按名称、id 或 FDI 编号搜索。 乳牙是按已发表的牙冠与牙根尺寸生成的形状，不是扫描。'),
}


def library_panel(lang, default_region=''):
    title, lede = (escape(x) for x in LIBRARY_COPY[lang])
    # The licensor's sentence, verbatim and untranslated, wherever the geometry appears: these
    # meshes are CC BY 4.0 from the LSDB archive, and attribution is the whole of the obligation.
    # The sample gallery above used to serve Commons and mirror copies under CC BY-SA 2.1 JP;
    # on 25 December those seven samples were rebuilt from this library's own CC BY 4.0 meshes,
    # so every mesh on the page now carries the same licence and the same attribution.
    # A grep for "CC BY-SA" on this page still finds one hit, and it is meant to be there: it is
    # the terms sentence below, which says the older BodyParts3D header text is superseded. It is
    # a statement about the licence, not a licence claim over any file served here - every mesh on
    # this page is CC BY 4.0 and its button's credit is derived from that mesh's own header.
    credit = ('BodyParts3D, © The Database Center for Life Science licensed under '
              'CC Attribution 4.0 International. Coccyx mesh: Oregon State University | '
              'Ecampus, CC BY 4.0.')
    terms = 'يُشترط نسب العمل إلى مصدره فقط، دون اشتراط الترخيص بالمثل: يمكنك البناء على هذه الشبكات، وإعادة تشكيلها شبكيًا، وإعادة توزيع عملك الخاص مع ذكر النسب المذكور أعلاه. وقد حلّ إشعار الجهة المانحة للترخيص الصادر في 26 نوفمبر 2026 محلّ شروط ملفات BodyParts3D القديمة التي تحمل في ترويستها عبارة CC BY-SA 2.1 Japan.' if lang == 'ar' else "Attribution only, no share-alike: build on these meshes, remesh them and redistribute your own work, with the credit above. Older BodyParts3D files whose header says CC BY-SA 2.1 Japan are superseded by the licensor's own notice of 26 November 2026."
    return (f'<section class="tool atlas-library" data-anatomy-library '
            f'data-default-region="{escape(default_region)}" aria-labelledby="atlas-library-h">\n'
            f'  <h2 id="atlas-library-h">{title}</h2>\n'
            f'  <p class="sub">{lede}</p>\n'
            f'  <p class="fine" data-library-credit dir="ltr">{credit} '
            f'<a class="textlink" href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC BY 4.0</a></p>\n'
            f'  <p class="fine" data-library-terms>{escape(terms)}</p>\n'
            f'</section>')
