# -*- coding: utf-8 -*-
"""Chinese copy for the Atlas Workbench pages.

Same contract as the other copy files. Terminology follows the Chinese the
retired customs demo already shipped where it still describes today’s product
(海关指南针, 关税完税价格, 关税, 增值税, 运费, 保险, 申报, 放行),
and leaves out its simulated payment.
"""

NAV = dict(projects='项目', sources='来源', home='首页',
           theme='切换主题', skip='跳到正文', back='所有项目',
           about='关于此工具')

FOOTER = ('米娜·加伊德做的可用工具。与任何政府机构无关。'
          '不作临床声明，不提供具有约束力的关税估算，不涉及付款。')

CTA = {'homzdoctor': ('打开病例服务', '医生登录'),
       'procad': ('两张 X 光片变一个形状',)}

HOME = dict(title='Atlas Workbench · 六个项目，都在同一张工作台上',
  desc='六个项目：五个在页面上直接干活的工具（Crossref 检索、UniProt 蛋白卡片、结构化病史采集、3D 形态查看器、埃及关税税率工作表），以及第六个 DentaLoop，它自己说是早期外壳。',
  h1='六个项目，都还在早期，都在同一张工作台上。',
  lede='检索登记库、阅读卡片、完成计算。每个工具都在页面上运行，来源和边界都显示在屏幕上。',
  p1='<b>3</b> 个实时公开来源', p2='{NLANGS} 种语言',
  list_h='选择一个工具', open='打开',
  more_h='它是怎么做的', less_h='没有做的事',
  f1h='来源就在屏幕上', f1p='每个数字都说明取自哪个登记库，以及读取它的日期。',
  f2h='边界写清楚', f2p='每个工具都会说明它不做什么。关税页面不会告诉你应缴税额。',
  f3h='没有死路', f3p='检索返回卡片，表单返回摘要，查看器返回测量值。',
  n1='<strong>不涉及付款。</strong>没有收银台，没有银行卡表单，没有模拟放行，全站都没有。',
  n4='<strong>与政府无关。</strong>Atlas Workbench 与埃及海关总署以及任何其他政府机构都没有关系。')

PROJECTS = {}

PROJECTS['innovator'] = dict(name='Innovator', cat='现有技术检索',
  short='在六个出版索引中检索现有技术，并把重要的条目存进案卷。',
  eyebrow='现有技术', h1='Innovator',
  lede='直接在这个页面上检索六个出版索引（其中包括 Crossref 登记库，2026 年 12 月 16 日核对时为 189,934,018 条记录），按发表日期缩小范围，把重要条目存进可以带走的案卷。',
  tags=['实时数据'],
  t=dict(demo_title='现有技术检索', q_label='主题或标题', q_ph='采用被动冷却的建筑',
     cut_label='发表于此前', from_label='发表于此后', optional='可选',
     examples='检索示例', ex1='氢储存', ex2='风机叶片', ex3='太阳能板积尘',
     search='检索', clear='清空', iv_field_note='此字段不会发送给检索登记库。您同意并请求生成后，Atlas 会将该字段作为模型请求的一部分转发。', iv_disclose='在您同意并发送请求后，Atlas 可能将您的问题、对话记录、修订时的发明草稿、字段文本、所选条目标题、DOI 或 arXiv 标识、摘要和可读文本摘录（包括从 PDF 提取的文字）发送给 Groq 或 Cloudflare Workers AI。生成插图时，基于概念的提示词可能发送给 Cloudflare Workers AI、Pollinations 或 Hugging Face Space；生成的插图可能被缓存。请勿提交个人或机密资料。', iv_consent='我明白会发送什么',
     mode_label='检索范围', mode_bib='标题、作者或期刊', mode_title='仅标题',
     type_label='条目类型', type_any='任意类型',
     type_journal='期刊论文', type_proc='会议论文', type_chapter='图书章节', type_preprint='预印本',
     sort_label='排序', sort_new='最新优先', sort_old='最早优先', sort_rel='按相关度', sort_cited='按被引次数',
     rows_label='每次检索结果数', rows_20='20', rows_50='50', rows_100='100', tabs_label='Innovator 分区', tab_sources='来源', tab_chat='对话', tab_studio='工作台', tk_clear='清空', retry='再试一次',
     log_title='检索日志', log_hint='每次检索都会记在这里，这样案卷能显示每条记录是怎么找到的。',
     log_copy='复制日志', log_clear='清空日志', download_btn='下载 .txt', csv='下载 CSV', ris='下载 .ris',
     idle='输入主题，或选一个示例。', dossier='案卷', copy_btn='复制案卷', empty='清空案卷',
     opts='选项', opts_note='日期、类型、排序',
     pd_title='专利草稿', pd_note='用一两句话描述你的发明。模型会用英文写出第一组权利要求，供你核对。',
     pd_cut='模型达到自己的词元上限时会停下，所以最后一句没有写完。',
     pd_rule='模型只读英文。请用英文写描述；草稿也会以英文返回。',
     pd_label='它做什么？（用英文）', pd_ph='A solar dryer with a passive air channel and a chimney that sets the flow',
     pd_run='生成草稿', pd_clear='清空',
     pd_legal='供人工核对的草稿。这不是申请，不是新颖性检索，也不是法律意见。模型只用英文专利训练过，所以描述和草稿都是英文。'),
  notes=[('这个页面做什么', ['从你的浏览器直接检索 Crossref 的公开接口，每次检索返回最多 20 条记录。',
     '按发表日期和条目类型筛选，按新旧、时间或相关度排序。',
     '把选中的条目存在这个浏览器里的案卷中，并把每次检索记进日志，这样案卷能显示每条记录是怎么找到的。案卷可以复制，也可以下载成纯文本，日志附在末尾。']),
    ('它不做什么', ['这不是新颖性或可专利性的结论。没有结果的检索什么也证明不了。',
     '本页不检索专利。该面板中的号码框只查一个您已经有的号码。',
     '案卷只存在这个浏览器里。清除网站数据，它就会消失。']),
    ('数据从哪来', ['Crossref API，<a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>，无需密钥。',
     '每条结果都链接到 doi.org 上它自己的 DOI 记录，也就是出版方自己的记录。'])])

I18N = {}

I18N['innovator'] = dict(searching='正在 Crossref 中检索…', results='{n} 条记录', none='没有匹配的条目。试试更宽的主题或更大的日期范围。',
   failed='Crossref 没有响应。请检查连接后重试。', offline='没有连接。Crossref 需要网络。',
   dateorder='开始日期晚于结束日期。', attach='加入案卷', added='已在案卷中', remove='移除',
   copy='案卷已复制。', copyfail='复制失败。请选中文本手动复制。', dossier_empty='案卷还是空的。',
   took='{n} 毫秒', download='案卷已下载。', downloadname='atlas-innovator-delo.txt',
   count='案卷中共 {n} 条', need='请先输入主题。', records='条记录', absShow='摘要', absHide='收起',
   log_title='检索日志', from_label='从', cut_label='到', mode_title='仅标题', cited='被引用 {n} 次',
   logcopy='日志已复制。', logclear='日志已清空。', removed='已从案卷中移除。', log_run='重试',
   csvdone='案卷已下载为 CSV。', csvname='atlas-innovator-delo.csv',
   risdone='案卷已下载为 RIS。', risname='atlas-innovator-delo.ris',
   doi_found='这个 DOI 就是一条记录，见下方。',
   pd_need='请先描述发明。', pd_writing='正在生成草稿… {n} 秒', pd_waking='模型正在唤醒。{n} 秒后重试…',
   pd_ready='草稿在 {n} 秒内完成。', pd_serving='由 {s} 提供。', pd_done='使用前请逐句核对。',
   pd_english='模型只读英文。请用英文写描述。', pd_long='描述请保持在 4000 个字符以内。',
   pd_failed='草稿没有返回。请重试。', pd_slow='模型响应太慢。请重试。',
   pd_offline='没有连接。生成草稿需要网络。')

PROJECTS['genopedia'] = dict(name='GenoPedia', cat='蛋白卡片',
  short='在 UniProt 里搜索人类蛋白质，每条记录连同它的实验结构和 AlphaFold 预测并排读。',
  eyebrow='蛋白参考', h1='GenoPedia',
  lede='在这个页面上搜索 UniProt 中经审核的人类蛋白质记录，每条记录连同它的规范序列、转录本图谱，以及该蛋白质有的话，来自 PDB 的实验结构和 AlphaFold 预测，并排绘制、从不叠在一起。',
  tags=['实时数据'],
  t=dict(demo_title='蛋白检索', q_label='蛋白、基因或关键词', q_ph='p53, hemoglobin, insulin',
     examples='示例', search='检索', reviewed_only='仅经审核',
     idle='按蛋白名称、基因符号或关键词检索，也可以粘贴像 P04637 这样的标识符。', rows_label='每次检索结果数',
     opts='选项', opts_note='仅经审核'),
  notes=[('这个页面做什么', ['通过本站的一个小型函数查询 UniProt；你的浏览器从不直接连 UniProt。只要人类条目（物种 9606），默认只要经审核的。',
     '在这里读记录：名称、基因、物种、长度和质量、规范序列、PDB 的实验条目及其方法和分辨率、AlphaFold 预测及其平均 pLDDT，以及 RefSeq 转录本图谱。',
     '每个面板都链到它自己的来源记录。两个结构面板按各自的比例绘制，并不对齐，页面在它们下面就这么写。']),
    ('它不做什么', ['这不是临床或诊断工具，也不对任何人的健康状况作任何断言。',
     '它自己不做结构预测：显示的是 AlphaFold DB 的预测，由 EMBL-EBI 和 Google DeepMind 发布。它不解读变异，也不替代基因报告。',
     'UniProt 会持续更新条目；查询日期显示在屏幕上。',
     '屏幕上的数字是已审阅的人类条目数，不是 UniProt 的全部蛋白质数；关掉“已审阅”筛选，数字就会变。']),
    ('数据从哪来', ['UniProt API，<a class="textlink" href="https://rest.uniprot.org/uniprotkb/P04637" rel="noopener">rest.uniprot.org</a>，无需密钥。',
     'uniprot.org 上的条目页面带有审核历史和链接。',
        '实验坐标来自 RCSB PDB，每条记录一个链接条目，取存放链的第一个模型。AlphaFold 模型从 RCSB 的 AlphaFold DB 镜像读取，CC BY 4.0。'])])

I18N['genopedia'] = dict(searching='正在 UniProt 中检索…', results='{n} 条人类记录',
   none='没有匹配的人类记录。试试基因符号，例如 TP53。',
   none_ar='UniProt 条目是英文的。试试英文蛋白名、基因符号或像 P04637 这样的标识符。',
   failed='UniProt 没有响应。请检查连接后重试。', need='请先输入蛋白或基因。',
   reviewed='已审核', unreviewed='未审核', length='{n} 个氨基酸', open='打开条目', genes='基因', organism='物种',
   detail='正在加载卡片…', detailfail='完整卡片没有加载。请在 uniprot.org 上打开条目。',
   function='功能', disease='参与', location='定位', sequence='序列', refs='主要来源',
   nofield='条目中未提供', close='关闭', detailShow='阅读卡片', subunit='与之协作',
   tissue='表达部位', ptm='修饰', keywords='关键词', cofactor='作用所需',
   induction='由以下诱导', similarity='家族', caution='UniProt 备注', structures='结构', more='还有 {n} 条',
   copyseq='复制序列', copied='序列已复制。', copyfail='复制失败。',
   fasta='下载 FASTA', fastadone='FASTA 已下载。', retry='重试',
   offline='没有连接。UniProt 需要网络。', note_english='条目正文是 UniProt 自己的英文文本。',
   copyrec='复制条目', rec_copied='条目已复制。', read_on='已读取',
   reviewed_only='仅经审核', all_records='含未审核', recent='最近',
   cmp_title='与另一条目比较', cmp_label='标识符', cmp_go='比较',
   cmp_need='请输入要比较的标识符。', cmp_fail='这个条目没有加载。',
   cmp_note='它比较两个条目，但不做序列比对。',
   cmp_gene='基因', cmp_length='长度', cmp_mass='分子量', cmp_da='{n} Da', cmp_status='条目',
   cmp_function='功能', cmp_location='定位', cmp_disease='相关疾病',
   cmp_struct='已知结构', cmp_pdb='{n} PDB')

PROJECTS['homzdoctor'] = dict(name='HomzDoctor', cat='病史采集',
  short='一句话变成一个病例：先查危险信号，再读成病例，交给医生查看。',
  eyebrow='一个输入框', h1='HomzDoctor',
  lede='用你自己的话，一句话写下正在发生什么。这个页面会读取它，对照一份固定的危险信号清单检查，并生成医生要看的病例。如果命中危险信号，页面会在顶部说明，并给出最近的急诊科。',
  tags=['一个输入框', '读取这句话'],
  t=dict(app_note='病例表单和临床医生页面只有英文和阿拉伯文。本页其余内容是你的语言。', demo_title='病史采集', offline='离线 · 样例',
     age_label='年龄组', age1='0-1', age2='2-11', age3='12-17', age4='18-64', age5='65+',
     sex_label='性别', sex_f='女', sex_m='男', sex_n='不填写',
     main_label='主要症状', main_ph='上楼梯时膝盖疼', dur_label='多久了',
     choose='请选择', d1='不到 24 小时', d2='1 到 7 天', d3='1 到 4 周', d4='超过一个月',
     onset_label='怎么开始的', onset_sudden='突然', onset_gradual='逐渐', sev_label='有多严重',
     worse_label='加重因素', better_label='缓解因素', symptoms_label='其他',
     sym1='发热', sym2='咳嗽', sym3='肿胀', sym4='皮疹', sym5='头晕', sym6='恶心', sym7='异常疲劳',
     meds_label='正在服用的药物', meds_ph='名称、剂量和频次，每行一项',
     allergy_label='过敏', history_label='慢性病',
     have_label='已有资料', h1='照片', h2='化验或检查结果', h3='药物清单', h4='病史',
     build='生成摘要', reset='重置', out_title='供转交的摘要', copy='复制摘要', print='打印',
     more='更多细节', more_note='性别、起病、症状',
     save_case='保存这个病例', cases_title='已保存的病例', cases_note='只保存在这个浏览器里，最多十个病例。打开病例会重新填好表单。', cases_download='下载所有病例'),
  notes=[('这个页面做什么', ['把回答变成一份有序的摘要，医生几秒钟就能读完。',
     '此公开演示会把虚构描述发送到网站服务器以进行临时检查，不保存病例。请勿输入真实患者资料。',
     '它会指出还缺什么，并以几个值得带去面诊的问题结尾。',
     '关闭本页后，公开演示不会保留草稿或病例历史。',
     '打印成一页，方便纸质转交。']),
    ('它不做什么', ['不诊断、不评估严重程度、不建议治疗。这个页面上没有任何临床断言。',
     '这不是医疗器械，也不替代就诊。',
     '示例病例只是样例；产品是表单本身。']),
    ('数据从哪来', ['来自你输入的回答，没有别的来源。这个页面背后没有外部服务。'])])

I18N['homzdoctor'] = dict(need='请先选择年龄组和主要症状。',
   built='摘要已生成。没有任何内容离开这个页面。',
   copy='摘要已复制。', copyfail='复制失败。请选中文本手动复制。', reset='已清空。',
   h_age='年龄组', h_concern='主要症状', h_dur='持续时间', h_notes='备注',
   h_have='已附上', h_missing='还缺', none='未填写',
   sample='基于示例病例的摘要。这不是诊断，也不是医疗建议。',
   saved='草稿已保存在这台设备上。', restored='草稿已从这台设备恢复。',
   download='摘要已下载。', downloadname='atlas-svodka-sluchaya.txt',
   questions='面诊时的问题', sev_none='未填写',
   h_reason='面诊时的问题', h_history='就诊原因', h_onset='病史', h_sev='起病',
   h_worse='加重因素', h_better='缓解因素', h_symptoms='程度',
   h_meds='药物', h_allergy='过敏', h_past='既往疾病',
   q1='最可能是什么情况？', q2='需要检查吗，哪一种？',
   q3='如果下次就诊前加重该怎么办？',
   open_case='打开', remove='移除', opened='病例已在这台设备上打开。', case_removed='病例已移除。',
   need_build='请先生成摘要。', case_saved='病例已保存在这台设备上。',
   case_saved_full='病例已保存。最旧的已移除，只保留十个。',
   cases_empty='还没有保存的病例。', cases_done='病例已下载。',
   cases_filename='atlas-homzdoctor-sluchai.txt',
   cases_footer='只存在一个浏览器里。这不是诊断，也不是医疗建议。',
   hint_missing='摘要还缺：{v}', hint_ready='摘要需要的内容都填好了。')

PROJECTS['procad'] = dict(name='ProCAD', cat='由两张 X 光片测量',
  short='打开牙科网格，或取一个示例，在这里测量。',
  eyebrow='牙科网格测量', h1='ProCAD',
  lede='一颗可以用手指转动的牙冠示例，尺寸都从网格本身量出。网格在浏览器里生成，并标注为示例。',
  tags=['浏览器里的 3D'],
  t=dict(demo_title='牙冠网格示例', src='canvas 2D', badge='示例网格',
     alt='旋转的三维示例牙冠',
     zoom='缩放', m1='牙冠宽度', m2='牙冠高度', m3='深度', m4='三角形', m5='网格体积', m6='表面积', ang_label='角度', ang_withheld='未显示', ang_reason='本模型不报告角度：这里的网格是示例，或来自两张 X 光片，两者都没有经过校准的朝向，因此任何角度数值都是编造的。这里留空，不做估算。', unit_model='模型单位', unit_note='模型单位，不是毫米；这个网格没有绝对尺寸。',
     reset='重置视图与切片', spin='自动旋转', hint='拖动即可旋转；双指捏合或拖动滑块缩放。',
     slice_label='截面高度', slice_exact='或输入高度（毫米）',
     slice_area='截面面积', slice_perim='截面周长', slice_wd='截面上的宽 × 深',
     closed_label='网格', units_label='单位', units='文件自带的单位 — STL 不带单位，所以这些是模型单位，不是毫米，除非文件自行声明', export='下载测量值', export_why='示例是算好的示例，不是对您文件的测量。打开您自己的网格后即可下载。',
     section_label='截面，俯视', section_alt='所选高度上的网格截面，俯视',
     svg='下载截面 SVG',
     file_label='打开自己的网格', file_hint='.stl 或 .obj 文件在这个浏览器里读取，从不上传到服务器。页面浏览量以匿名方式统计，不使用 cookie。',
     example='取示例', more='截面与全部测量', more_note='截面、体积、导出',
     verify='在已知形状上运行基准检验', verify_title='基准：答案精确的形状',
     verify_note='两个形状都用页面测量文件时所用的三角形构成。用平面三角形做的球总是略小，这个差距显示网格跟随曲面的精度。'),
  notes=[('这个页面做什么', ['生成牙冠的参数化网格并测量它：外形尺寸、表面积、闭合体积和三角形数量。',
     '打开你自己的 .stl 或 .obj 并测量，可在任意高度切开，报告截面面积和周长。',
     '说明网格是否闭合，因为开放网格的体积只是近似值；数值可以下载成文本文件。',
     '用手指、指针或键盘旋转缩放，不加载任何库也能保持手机帧率。',
     '页面上的每个数字都由显示的网格算出，没有手工填入的。']),
    ('它不做什么', ['这不是扫描仪，也不读取病人的牙齿。示例网格是生成的，打开的文件按原样测量。',
     '测量值以模型空间的毫米为单位。这不是临床测量，就位由牙医的软件决定。',
     '什么都不上传到服务器，任何影像都不离开设备。']),
    ('数据从哪来', ['在这个页面上由一个小型参数曲面函数生成。三角形数、面积和体积都由顶点算出。'])])

I18N['procad'] = dict(
   # Three sentences the page asks for and no table carried. English stands in until the
   # translation lands: PROCAD_TRANSLATION_PENDING in tests/atlas-copy-catalogue.test.mjs names
   # them, and the row carries them as outstanding.
   badfile='That file could not be read.', example='Example mesh restored.', loaded='{name}: {n} triangles',reset='视图已重置。', spin_on='正在旋转。', spin_off='已停止。',
   closed_yes='闭合网格', closed_no='开放边 · 体积近似', yes='是', no='否', open_edges='开放边',
   slice_label='截面高度', slice_area='截面面积', slice_perim='截面周长', slice_wd='截面上的宽 × 深',
   m1='牙冠宽度', m2='牙冠高度', m3='深度', m4='三角形', m5='网格体积', m6='表面积', ang_label='角度', ang_withheld='未显示', ang_reason='本模型不报告角度：这里的网格是示例，或来自两张 X 光片，两者都没有经过校准的朝向，因此任何角度数值都是编造的。这里留空，不做估算。', unit_model='模型单位', unit_note='模型单位，不是毫米；这个网格没有绝对尺寸。',
   example_name='牙冠网格示例', exported='测量值已下载。', section_at='截面位于',
   svgdone='截面已下载为 SVG。', svgnone='请先在网格范围内选择高度。', svgname='atlas-sechenie.svg',
   export_note='在这个浏览器里，按这个文件的三角形测量。这不是临床测量：就位由软件和牙医的判断决定。',
   verify='在已知形状上运行基准检验', verify_title='基准：答案精确的形状',
   verify_cube='边长 20 毫米的立方体', verify_sphere='半径 10 毫米的球',
   verify_vol='测得体积 {vol}，精确值 {exact}，偏差 {pct}',
   verify_area='测得面积 {area}，精确值 {areaexact}',
   verify_note='两个形状都用页面测量文件时所用的三角形构成。用平面三角形做的球总是略小，这个差距显示网格跟随曲面的精度。')

PROJECTS['customs'] = dict(name='海关指南针', cat='埃及关税税率',
  short='输入编码、粘贴商品链接或描述货物，读取已公布的进口关税税率。',
  eyebrow='贸易与海关', h1='海关指南针',
  lede='输入商品编码、粘贴商品链接，或用自己的话描述货物：页面会读取你给出的内容，连同发布机构和读取日期显示已公布的税率，并用发票、运费和保险算出完税价格。把货运行拼成一张工作表，导出为 CSV。税费和总额只对埃及计算；没有收银台。',
  tags=['官方数据', '不作估算'],
  t=dict(comp_title='边境收取什么', demo_title='关税工作表', src='customs.gov.eg',
     code_label='商品编码', code_ph='选择已核对的编码', code_hint='只包含从已公布税则中读到的行。',
        ask_label='你要进口什么？',
        ask_ph='一个编码、一个链接，或用你自己的话描述商品',
        ask_go='读取',
        ask_photo='上传照片',
        ask_photo_hint='照片看不出商品的材质。',
        ask_photo_confirm='如果这就是该商品，请确认，然后按这一行计算金额。',
        ask_photo_line='已从照片识别：{code} — {desc}。',
        ask_photo_yes='就是这件商品',
        ask_photo_no='不是这件',
        ask_photo_pick='请选择与商品相符的行，或输入它由什么材料制成。',
        ask_photo_fail='无法读取该文件。请换一张照片。',
        ask_hint='只有一个输入框 — 编码、商品链接或文字描述 — 点击“读取”后，页面给出该税则行的公布税率，并按埃及计算你输入的金额对应的完税价格；关税本身由申报与估价决定，不由本页决定。',
        ask_line='税则行',
        ask_desc='公布的描述',
        ask_estimate='海关收取的费用',
        ask_reading='正在读取…',
        ask_nolink='无法读取该链接：商店不回应来自服务器的请求。请粘贴页面上看到的商品标题或描述。',
        ask_noanswer='无法将其作为商品读取。请用文字描述。',
        ask_choice='有多个公布的税则行符合。请选择一个：',
        ask_offline='读取服务没有响应。编码搜索仍然可用。',
     inv='发票金额', frt='运费', ins='保险',
     fx_label='货币',
     fx_reading='正在读取汇率…',
     fx_read='读取于 {time}',
     fx_cif='完税价格 = {v} EGP，按 1 {base} = {rate} EGP 折算。',
     fx_caveat='这是参考汇率。报关使用的是主管机关在申报当日确定的汇率，因此申报价格可能不同。',
     fx_fail='未能读取实时汇率，金额未折算。请重试，或以 EGP 填写金额。',
     ask_country_ready='这个国家暂不计算金额。其公布的税率在下方；金额目前只适用于埃及，因为只有埃及具备总额所需的全部组成部分。',
     rate_title='该编码的已公布税率', r_code='编码', r_desc='描述', r_rate='普通进口税率',
     r_eff='公报生效日期', r_seen='税率读取于',
     value_title='完税价格（CIF）', value_note='发票、运费',
     v_inv='发票', v_frt='运费', v_ins='保险', v_cif='完税价格',
     no_duty='仅限埃及。税费和总额按该行已公布的组成项计算。澳大利亚、欧盟和美国只显示已公布的税率，不给金额。',
     missing_title='报关还需要什么',
     m1='带出口商信息的商业发票', m2='提单或空运单', m3='注明数量和重量的装箱单',
     m4='享受任何优惠税率所需的原产地证书', m5='经得起追问的归类，而不只是一个税号',
     download='下载工作表', add_line='加入这一行', sheet_title='工作表',
     s_total='完税价格合计', s_count='行数',
     sheet_note='只有完税价格。税费和总额只对埃及计算；其他国家只显示已公布的税率，不给金额。',
     s_csv='下载 CSV', s_clear='清空工作表'),
  notes=[
    ('这个页面做什么', [
        '从本站加载的四份税则中读取某个商品编码的已公布进口税率：埃及，8,868 个编码、97 章、19,303 条已公布税率；美国，14,415 个编码、98 章、37,295 条已公布税率；澳大利亚，7,654 个编码、96 章、9,992 条已公布税率；欧盟，97 章、9,439 条协定关税税率。每条税率都带有自己的原产地范围、状态和生效日期，以及发布机构和许可。若税则对同一编码印有多栏，每一栏按自己的名称显示：美国税则中普通税率是 General（最惠国）栏，协定税率是 Special 栏，第 2 栏适用于非正常贸易关系。',
        '把发票、运费和保险相加得到完税价格，并显示所用的算式。',
        '在你输入数字时，把真实报关还需要什么留在屏幕上。',
        '把多行拼成一张带完税价格合计的工作表，并下载成任何表格软件都能打开的 CSV。'
    ]),
    ('它不做什么', [
        '金额只对埃及计算：进口关税、增值税、表税、固定费用和国家资源发展费，各自按该行说明的计税基础计算，页面会说明这个总额不覆盖什么。澳大利亚、欧盟和美国只显示已公布的税率，不给金额。',
        '没有付款步骤，也没有模拟收银台。',
        '它与埃及海关总署、美国国际贸易委员会以及任何政府机构都没有关系，也不是归类意见。'
    ]),
    ('数据从哪来', [
        '埃及：埃及海关总署税则，<a class="textlink" href="https://customs.gov.eg/Services/Tarif?type=1" rel="noopener">customs.gov.eg</a>，2026 年 12 月 17 日获取，97 章共 8,868 行，含 19,303 条已公布税率。这是埃及《2002 年第 82 号知识产权法》第 141 条下的官方文件，整份再次发布，保持主管机构自己的顺序，我们没有做任何挑选，也不主张对其享有权利。其中 28 行只印增值税，8 行既不印关税也不印增值税，这些行我们不声称任何税率。协定税率、表列税以及印在行旁的收费行未载入。阿拉伯文和英文的官方核对：<a class="textlink" href="https://www.nafeza.gov.eg/ar/tariff" rel="noopener">nafeza.gov.eg/ar/tariff</a>。',
        '美国：美国协调关税表（Harmonized Tariff Schedule of the United States），2026 年第 24 次修订，2026 年 1 月 1 日生效，98 章共 14,415 行，含 37,295 条已公布税率（第 2 栏、MFN 与优惠税率分别列出），来自美国国际贸易委员会。这是联邦政府出版物，依据 17 U.S.C. 105 在美国不主张版权。第 99 章中没有自己税率的行只计入、不发布，统计后缀沿用其母行的税率。',
        '澳大利亚：Australian Border Force Working Tariff, Schedule 3，2026 年 12 月 17 日读取，96 章内 7,654 个编码、9,992 条已公布税率（第 77 章保留）。由 Department of Home Affairs 发布，按 CC BY 3.0 AU 复用，注明 Australian Government Department of Home Affairs。',
        '欧盟：2026 年综合名称，协定关税，实施条例 (EU) 2025/1926（OJ L 2025/1926，2025 年 10 月 31 日），2026 年 1 月 1 日生效，97 章内 9,439 条已公布税率，来自欧盟委员会（税务与海关同盟总司）。按 2011/833/EU 决定、CC BY 4.0 复用并注明来源。各国增值税和消费税不属于该税则。'
    ])])

I18N['customs'] = dict(r_desc_store='描述（埃及海关总署以阿拉伯文发布的原文）', pick='选择一个编码以读取它已公布的税率。',
   cif='完税价格 = 发票 + 运费 + 保险 = {v} EGP。',
   partial='填写发票、运费和保险即可看到完税价格。',
   missing='还有 {n} 项未完成', allset='清单上的各项都已完成。',
   egp='{v} EGP', nomatch='记录中的行没有匹配的。', count='记录行数：{n}',
   picked='已选择 {code}。', show_all='显示全部行（{n}）', matches='匹配行：{n}',
   download='该行备注已下载。', downloadname='atlas-tarifnaya-stroka.txt',
   added='这一行已加入工作表。', added_after_reprice='已按 {v} EGP 添加，即你最后输入的金额。', removed='这一行已移除。',
   csvdone='工作表已下载为 CSV。', csvname='atlas-tarifnyy-list.csv', remove='移除')

SOURCES = dict(h1='数据从哪来',
  lede='这个网站上的每个实时数字都来自这些登记库之一。读取日期是核对页面的日期，不是登记库最后修改的日期。',
  th=['来源', '用途', '访问方式', '核对日期'],
  rows=[
   ('API Crossref', 'Innovator 中的文献检索', 'api.crossref.org/works，无需密钥', '2026 年 12 月 15 日'),
   ('API UniProt', 'GenoPedia 中的人类蛋白卡片', 'rest.uniprot.org/uniprotkb，无需密钥', '2026 年 12 月 15 日'),
   ('埃及关税税率', '海关指南针中的已公布进口税率', 'customs.gov.eg/Services/Tarif，无 API', '2026 年 12 月 12 日'),
   ('Nafeza 上的税率核对', '官方链接，阿拉伯文和英文', 'nafeza.gov.eg/ar/tariff，无 API', '2026 年 12 月 12 日'),
   ('欧洲专利局公布服务器', '按公布号检索专利', '公开，无需密钥；仅为手动查询提供链接，不自动检索', '2026 年 12 月 15 日'),
  ],
  note_h='这里故意没有什么',
  notes=['这里有两个小型服务器函数：临床病例服务，以及一个供税率参考页使用的税率查询中间层。海关检索两者都不用；你的浏览器直接读取 /data/tariffs/ 下已发布的税率文件，所以中间层看不到你查的编码。',
    '专利登记库需要注册密钥，而免费的途径会拒绝自动查询。Innovator 页面不假装能检索，而是链接到公开登记库。'],
  back='所有项目')

BRIEF = dict(title='Atlas Workbench · 投资人说明',
  desc='六个项目今天做到什么，2026 年 12 月 15 日和 16 日测到了什么，还缺什么。',
  eyebrow='投资人说明',
  h1='六个项目今天做到什么，已测量',
  lede='五个在浏览器里运行的工具，加上第六个用公开手术视频训练的项目：它们在 2026 年 12 月 15 日和 16 日各自给出的数字，以及诚实地还缺什么。',
  how='怎么读这份说明',
  how_items=[
   '下面每个数字都是测出来的，不是估的。五个工具在 2026 年 12 月 15 日和 16 日于线上站点 atlasworkbench.pages.dev、以 390 像素的手机宽度测量；机器人外科的数字来自 2026 年 12 月 16 日记录在这个项目仓库里的训练。凡是没有核对的地方，页面会说明是哪一部分。',
   '问题描述写的是使用者一侧。这些不是访谈记录：还没有做过用户访谈，页面也不假装做过。',
   '这里没有市场规模、没有收入模型、没有价格、没有产品计划，因为这些都还不存在。',
   '五个浏览器工具在页面上运行，语言是：{LANGS}，无需登录。临床复核页面是例外：它把医生账号和发给他的病例存在网站服务器上，病例 120 天后过期。第六个，机器人外科，不是页面：它的结果来自另一个仓库里的训练，这一节没有可点的东西，其中也没有任何部分控制设备。',
   '一个项目页面的文件——HTML 加 CSS 和脚本——压缩后合计 14 到 18 KB（2026 年 12 月 15 日在构建包上测得），没有一个加载框架或网络字体。',
   '英文和阿拉伯文的全部 20 个页面在 2026 年 12 月 16 日以 390 像素手机宽度打开，控制台零报错，也没有横向滚动；最慢的一个 0.7 秒加载完。其他所有语言的页面同一天在 390 和 1280 像素下打开，同样控制台无报错、无横向滚动。',
   '英文和阿拉伯文全部 20 个页面的正文对背景在浅色主题下至少 4.8 比 1，深色主题下 5.9 比 1，2026 年 12 月 16 日逐个元素核对；正文的 AA 门槛是 4.5 比 1。',
   '七个主要页面上的全部 228 个按钮、链接和字段都有读屏软件能读出的名称（2026 年 12 月 16 日核对）。'],
  labels=dict(problem='使用者一侧的问题',
    does='今天怎么做',
    measured='2026 年 12 月 15 日和 16 日测到什么',
    missing='还缺什么'),
  items=[
   dict(name='Innovator', kind='在 Crossref 登记库中检索现有技术',
    problem='在花几个月做一个想法之前，我需要知道已经存在什么。这个登记库免费但不好用，而我保存的东西是一个 PDF 文件夹，之后没法再检索。我需要能按日期和类型缩小的检索，以及一份选出来的清单，附上我是怎么找到它们的。',
    does=['在页面上检索整个 Crossref 登记库——2026 年 12 月 16 日核对时为 189,934,018 条记录——带发表日期范围、条目类型、排序（最新、最早、相关度、被引次数）以及每次 20、50 或 100 条结果。',
     '显示每条记录被引用了多少次，并能用粘贴的 DOI 打开单条记录。',
     '案卷在两次访问之间保留，可以逐行删除，并把每次检索记进日志，日志随案卷一起进入可下载的 .txt；日志里任何一行都能一键重跑。',
     '把案卷下载成纯文本、CSV，或文献管理软件能打开的 .ris 文件。',
     '用检索自己的链接重跑，打开链接时会重新读取。'],
    measured=['英文下 20 条记录 448 毫秒，阿拉伯文下 235 毫秒；50 条记录 698 毫秒。',
     '按被引排序的检索里，20 条结果中有 20 条带被引次数，前三条分别是 5,994、4,474 和 3,693 次。',
     '粘贴的 DOI 解析到它自己的那条记录；不存在的 DOI 给出错误提示，检索仍然可用。',
     '从另一个页面打开检索链接后，它重跑了同一个查询。',
     '在新到旧排序的 50 条样本里，每条都带 DOI，2 条带 Crossref 摘要，1 条有被引次数：摘要和被引只出现在登记库有的地方，不是全都有。'],
    missing=['没有任何专利登记库。它们需要注册密钥，而免费的途径会拒绝自动查询，所以页面链接到公开登记库，而不是假装能检索。',
     '没有全文，也没有权利要求比对，所以不可能给出新颖性结论。它只读 Crossref 的元数据。',
     '每次最多 100 条结果，不能继续翻页；没有保存的清单，没有账号，也没有跨设备同步。']),
   dict(name='GenoPedia', kind='UniProt 中的人类蛋白卡片',
    problem='我需要知道一个蛋白做什么、在哪里、序列长什么样，而且要在同一个地方看到，不是六个标签页。登记库是原始出处；读它才是慢的部分。',
    does=['检索 UniProt 中经审核的人类蛋白卡片，带未审核条目的开关，每次 10、25 或 50 条结果。',
     '在页面上读取卡片：功能、亚基、定位、疾病关联、组织、辅因子、诱导、修饰、家族、UniProt 自己的备注、关键词、带编号的序列、PDB 与 AlphaFold 结构，以及主要来源。',
     '复制序列并下载为 FASTA，把整张卡片复制成纯文本，用标识符直接打开条目，并把最近打开的六条留成标签。',
     '把打开的卡片与第二个标识符逐字段比较：基因、长度、分子量、审核状态、功能、定位、相关疾病和已知结构。'],
    measured=['p53 的卡片显示 13 个部分、6 个带名称的来源、161 个 PubMed 链接、8 个 PDB 结构，以及 393 个氨基酸序列对应的 1 条 AlphaFold 记录。',
     '血红蛋白 beta 的卡片在阿拉伯文页面上显示 11 个有标题的部分。',
     '检索 "hemoglobin" 返回 10 张人类卡片；粘贴进字段的标识符约三秒打开它自己的条目。',
     '血红蛋白 alpha（P69905）与 beta（P68871）的比较一步填满八行：HBA1、HBA2 对 HBB；142 对 147 个氨基酸；15,258 对 15,998 Da；356 对 350 个 PDB 结构，各自带一个 AlphaFold 模型；以及两者各自的相关疾病。'],
    missing=['不解读变异，没有结构查看器，没有通路交叉引用，也没有任何临床断言。',
     '卡片正文保持英文，因为 UniProt 就是这样发布的；标签已翻译。',
     '每次最多 50 条结果，不能继续翻页；没有保存的清单。']),
   dict(name='HomzDoctor', kind='结构化病史采集，最后是给医生的一页纸',
    problem='我知道自己的病史，但不会按医生需要的顺序讲出来，所以就诊的头几分钟都花在我本可以在来之前回答的问题上。',
    does=['问的是医生会问的那些字段：年龄组、性别、主要症状、持续时间、起病方式、严重程度、什么加重什么缓解、其他症状、用药、过敏、慢性病，以及已经有的资料。',
     '生成一份有序的摘要并打印在一页上；草稿在关闭页面后还能恢复，最多十个病例留在浏览器里，可下载成一个文本文件。'],
    measured=['填好的采集在英文下给出 27 行摘要，在阿拉伯文下也是 27 行。',
     '刷新页面后草稿恢复了，年龄组和症状没有变。',
     '摘要分八个部分，结尾是三个面诊时该问的问题。'],
    missing=['不诊断、不按紧急程度排序、没有严重程度量表；页面在每一屏都这样说。',
     '表单里没有医生名录；最多十个病例，它们留在同一个浏览器里，直到你自己下载文件。把病例送到复核页面是唯一会存到服务器的一步，病例 120 天后过期。',
     '打印按钮已接好，打印样式表里的每个选择器在摘要生成时都与它对应（2026 年 12 月 15 日在线上页面核对）；纸面排版本身没有在打印预览里核对过。']),
   dict(name='ProCAD', kind='在浏览器里测量牙科网格并切片',
    problem='别人把牙冠文件发给我时，我需要它的尺寸、体积，以及我自己选的高度上的截面。查看器只显示形状，然后就停了。',
    does=['打开你自己的 .stl（二进制或 ASCII）或 .obj，从文件里测量外形尺寸、体积、表面积和三角形数量。',
     '说明网格是否闭合，因为开放网格的体积只是近似值。',
     '在任意高度切开，报告截面的面积、周长、宽度和深度，把截面画在网格上、再按比例俯视画一次，把数值下载成文本文件，把轮廓按毫米 1:1 导出为 SVG。',
     '用立方体和球检验自己的计算，这两个形状的答案已知，并显示它偏了多少。'],
    measured=['示例牙冠测得 9.3 × 8.6 × 9.3 毫米、2,944 个三角形、425 立方毫米和 288 平方毫米，网格闭合、没有开放边。',
     '2.1 毫米处的截面给出 56.5 平方毫米的面积和 26.7 毫米的周长；在 30% 高度处是 59.5 平方毫米和 27.4 毫米。',
     '上传的二进制 STL 测出 4 个三角形和 167 立方毫米；不是网格的文件被拒绝并给出提示，之前的网格留在屏幕上。',
     '10 毫米球体的 STL，51,200 个三角形（2.5 MB），393 毫秒内打开并测完：体积 4,187 立方毫米，精确球体为 4,189；面积 1,256 平方毫米对 1,257；平均截面 314.1 对 314.2。闭合检查标出生成球体本来就有的四条开放边，页面把体积标为近似值。',
     '页面自带的检验把 20 毫米立方体量成正好 8,000 立方毫米和 2,400 平方毫米，把 10 毫米半径、3,968 个三角形的球量成 4,132 立方毫米，精确球体是 4,189（低 1.4%），面积 1,254 对 1,257。',
     '最宽的截面按 1:1 导出为 SVG：带 1 毫米边距的 11.3 毫米方块（9.3 毫米截面加 2），129 个点，轮廓面积与页面为同一截面给出的 62.8 平方毫米吻合到 0.01%。'],
    missing=['不编辑、不做布尔运算、不导出 STL，也没有牙科库。SVG 带的是一个截面的轮廓，不是实体。',
     '不核对就位，也不做临床评估：测量值以模型的毫米为单位，页面说明它们不是临床测量。',
     '不是扫描仪，也没有病人数据。']),
   dict(name='海关指南针', kind='埃及税则的已公布税率，带工作表',
    problem='在报出一个货件的价格之前，我需要正确编码的已公布税率，连同它出自的那页公报，而且要把货运行放在一起。我不需要再多一个自己辩护不了的数字。',
    does=['在记录的税则行里按编码检索，用阿拉伯语和英语，并显示税率、公报页面、生效日期，以及读到税率的日期。',
     '用发票、运费和保险算出完税价格，并显示算式。',
     '把多行拼成一张带完税价格合计的工作表，并下载为 CSV。'],
    measured=['21 条记录的税则行，每一条都带公报页面和生效日期；税率于 2026 年 12 月 12 日从税则中读取。',
     '在阿拉伯文页面上，"قهوة" 返回六条咖啡行，"٠٩٠١" 返回 09.01 这一章，"شاشة" 返回笔记本电脑和两条显示模组行。',
     '两行的工作表给出 37,000.00 EGP 的完税价格，并下载为 CSV。'],
    missing=['有意不给关税、增值税和最终金额：应缴金额由申报和估价决定。',
     '不是整本税则，而是 21 条记录行，也没有对 Nafeza 的实时请求，因为没有公开 API。',
     '不给归类意见，也与埃及海关总署或任何政府机构无关。']),
   dict(name='机器人外科', kind='用公开手术视频训练并测量的组织与器械分割',
    problem='我有一个安全和仿真的代码库，但没有训练的那一半：适配器一个文件都没读过，预训练器只统计了数据、从未优化，整条流水线给出 0.0，而它自己的门槛是 0.60。在模型用真实手术视频训练过、旁边摆着数字和距离之前，我说不出这里面有什么是有用的。',
    does=['训练一个小分割网络——U-Net，535,997 个参数，每一层都是卷积、池化或最近邻上采样——用三个公开数据集，按它们记录的许可：17 例腹腔镜胆囊切除视频的 8,080 帧，带 13 类掩膜（CholecSeg8k，CC BY-NC-SA 4.0）；590 帧胃肠内镜，带器械掩膜（Kvasir-Instrument）；598 张全景牙片，每颗牙都有多边形标注（CC0）。',
     '腹腔镜数据集按视频切分，保证两个测试视频从不在训练里；两个同源数据集按图像切分。',
     '把训练好的模型导出成 int8 权重，在不用框架的 NumPy 里再跑一遍，然后核对两条路径给出同一个答案。',
     '在仿真的平面两连杆机械臂上用强化学习训练抓取策略，因为唯一带真实机器人运动学的公开数据集要求签署学术用途声明。'],
    measured=['全部记录在 2026 年 12 月 16 日的项目仓库里，一张 Tesla T4：主训练跑 4,240 帧、320×320、60 个轮次，用了 1 小时 35 分钟。',
     '在两个留出视频上的 13 类腹腔镜分割：平均 IoU 0.2209，像素准确率 0.6215。"全部标成背景"会给出 0.8524 的像素准确率，也就是说按这个指标模型还不如什么都不做；它的平均 IoU 高于平凡预测器（约 0.07），那才是说明它学到了东西的数字。没有一个是好的。',
     '同一划分上的三次训练：160 像素下 1,430 帧得 0.1608，160 像素下 3,250 帧得 0.1979，320 像素下 4,240 帧配按类均衡采样得 0.2209。分辨率和采样推动了它，训练长度没有。各次之间的波动约为正负 0.01。',
     '胃肠内镜中的器械：IoU 0.473，Dice 0.642。牙齿：IoU 0.507，Dice 0.673。',
     '在四个留出帧上比较 Torch 与 NumPy 的 int8 路径：95.0%、95.2%、95.9% 和 95.1% 的像素得到同一个类别，平均 95.32%。权重是 36 个张量共 720,215 字节，哈希核对在关闭所有套接字的干净容器里进行。',
     '200 个评估回合的强化学习：训练后的策略在 3.5% 的回合里到达目标，随机动作是 2.0%，平均回报 -79.1 对 -123.7，到目标的最终距离缩短 35%。在 200 个回合上，成功率差异在统计上不显著。'],
    missing=['到手术室的距离，一句话：给外科医生提供信息的分割模型必须准到九十多，而不是走到五分之一；而这里从未对照临床终点评估过，只对照了留出视频上的像素重叠。',
     '两处说出来而不是填满的空缺：不存在规模合适的公开标注兽医手术语料，而 JIGSAWS 是唯一带 da Vinci 真实运动学的公开数据集，要求研究者签署学术用途声明，所以学动作的那一半是在没有组织、没有力、没有接触模型的玩具机械臂上训练的。',
     '这里没有任何东西控制设备，训练好的模型按设计就在任何控制回路之外：机器人需要一层带硬约束的确定性运动层，以及一个不询问模型就能让机械臂停下的独立安全控制器。',
     '没有多中心数据，没有知情同意和伦理批准，没有标注者之间的一致性，也没有监管文件。手术数据集要么非商业，要么属于作者，权重放在私有仓库里，因为发表的事还没有决定。'])])

BRIEF_CLOSING = dict(title='这个页面不展示什么',
  items=['没有任何用户访谈。问题描述是我们对使用者一侧的理解，页面这样说，而不是把它们当作研究。',
   '没有市场规模，没有价格，没有收入模型，没有产品计划。',
   '没有客户数据库，也没有使用追踪。一个小存储保存医生账号和送去复核的病例，病例 120 天后过期。',
   '没有任何临床断言。机器人外科的数字是留出公开视频上的像素重叠和一个仿真抓取任务，页面说明它离手术室有多远，而不是暗示它很近。'])


# Labels added after this module was written (the customs rewrite and the
# medicine list). Each key goes where the English copy keeps it, label or demo
# string, sorted so every module appends in the same order.
PROJECTS['customs']['t'].update(dict(
    chapter_not_covered="第 {chapter} 章不在本库中，本库有 {chapters} 各章的 {n} 条记录。这是我们的覆盖范围，不是对税则的断言：范围外的编码在这里没有覆盖，也不代入任何税率。",
    cite_label="出处",
    comp_duty="进口关税",
    comp_vat="增值税",
    dest_label="进口国",
    drug_list_label="药品名称建议",
    drug_none="词典里没有以这些字开头的名称。请按自由文本输入；词典里没有某个产品，不能证明它不存在。",
    drug_note="仅名称。产品词典取自美国 FDA 的 <bdi dir=\"ltr\">openFDA</bdi> 药品目录，快照 <bdi dir=\"ltr\">{coverage}</bdi>。这不是临床指导：没有剂量、没有适应症、没有相互作用、没有建议，这里的内容也没有与本病例核对。品牌名是美国名称；埃及的商品名不同，请读包装。<bdi dir=\"ltr\">openFDA</bdi> 声明其数据未经过临床决策验证。<bdi dir=\"ltr\">openFDA</bdi> 的数据依 <bdi dir=\"ltr\">CC0 1.0</bdi> 属公有领域，我们因此才能发布它。<bdi dir=\"ltr\">RxCUI</bdi> 代码由美国国家医学图书馆提供；<bdi dir=\"ltr\">NLM</bdi> 不对本产品负责，也不为其背书。",
    eg_note='埃及：完整的已公布税则，97 章共 8,868 行，含 19,303 条已公布税率，来自埃及海关总署，2026 年 12 月 17 日获取。核对会打开主管机构自己的页面。',
    extract_chapters="覆盖章节：{list}",
    extract_dated="取自 {date} {time} 的已公布税则摘录",
    extract_headings="覆盖品目：{list}",
    extract_named="已公布摘录：{tag}",
    in_force="生效中",
    loaded_note="已加载：{chapters} 中的 {n}。版本自 {eff} 起生效。{extract}。下方每个税率都带有自己的来源、生效日期和状态，以及发布方和许可。",
    loaded_partial_note="目前已加载：{chapters} 中的 {n}，税则其余部分尚未读取。版本自 {eff} 起生效。{extract}。下方每个税率都带有自己的来源、生效日期和状态，以及发布方和许可。",
    no_desc="本摘录中没有这一行的描述；编码就是发布方的标识。",
    not_found="该编码不在已加载的章节中。不代入任何税率。",
    not_in_force="尚未生效，自 {date} 起",
    not_loaded_body="我们还没有为 {country} 加载官方税则，也不会显示我们可能无权发布的 HS6 税率。",
    not_loaded_title="该国尚未加载税则",
    origin_all="所有原产地",
    origin_only="仅 {scope}",
    prefix_note="关税定在八位编码 {code} 这一行；这就是显示的税率。",
    r_eff_store="生效日期",
    r_origin="原产地范围",
    r_rate_pref="优惠税率",
    total_all_markets="(所有市场)",
    confirm_q="你输入的是文字，因此为你匹配了这一行：{code} — {desc}。这是你要进口的东西吗？",
    confirm_yes="是，就是这一行",
    confirm_no='不是，不是这一行',
    download_btn='下载此行说明（.txt）',
    excl_title="这个估算不包含什么",
    estimate_kind="根据已公布税则行做的估算。它不是申报，也不是归类裁定。",
    sheet_local="只保存在此设备上的这个浏览器里。用完后请用下面的按钮清除。",
    sheet_unknown="市场未知（在表格开始记录市场之前保存）",
    save_failed="此浏览器拒绝保存工作表，所以这一行只在这个屏幕上。请下载 CSV 保留。",
    cleared_all="此设备上的工作表已清除。",
    bad_number="这个数字我不能用：请输入数字金额，最多两位小数，不能为负。",
    r_rate_col2="第2栏税率（非正常贸易关系）",
    regime_mfn="普通（最惠国）",
    regime_col2="第2栏（非正常贸易关系）",
    regime_pref="优惠",
    regime_add="附加税",
    rates_one="已公布税率",
    rates_many="已公布税率",
    r_status="状态",
    scope_as_published="按公布",
    scope_most_favoured_nation="最惠国",
    source_tag="来源标记 <bdi dir=\"ltr\">{tag}</bdi>。",
    store_hint="输入编码，或描述货物后按“读取”。",
))
I18N['customs'].update(dict(
    chapter_not_covered="第 {chapter} 章不在本库中，本库有 {chapters} 各章的 {n} 条记录。这是我们的覆盖范围，不是对税则的断言：范围外的编码在这里没有覆盖，也不代入任何税率。",
    comp_duty="进口关税",
    comp_vat="增值税",
    dest_label="进口国",
    drug_list_label="药品名称建议",
    drug_none="词典里没有以这些字开头的名称。请按自由文本输入；词典里没有某个产品，不能证明它不存在。",
    drug_note="仅名称。产品词典取自美国 FDA 的 <bdi dir=\"ltr\">openFDA</bdi> 药品目录，快照 <bdi dir=\"ltr\">{coverage}</bdi>。这不是临床指导：没有剂量、没有适应症、没有相互作用、没有建议，这里的内容也没有与本病例核对。品牌名是美国名称；埃及的商品名不同，请读包装。<bdi dir=\"ltr\">openFDA</bdi> 声明其数据未经过临床决策验证。<bdi dir=\"ltr\">openFDA</bdi> 的数据依 <bdi dir=\"ltr\">CC0 1.0</bdi> 属公有领域，我们因此才能发布它。<bdi dir=\"ltr\">RxCUI</bdi> 代码由美国国家医学图书馆提供；<bdi dir=\"ltr\">NLM</bdi> 不对本产品负责，也不为其背书。",
    eg_note='埃及：完整的已公布税则，97 章共 8,868 行，含 19,303 条已公布税率，来自埃及海关总署，2026 年 12 月 17 日获取。核对会打开主管机构自己的页面。',
    extract_chapters="覆盖章节：{list}",
    extract_dated="取自 {date} {time} 的已公布税则摘录",
    extract_headings="覆盖品目：{list}",
    extract_named="已公布摘录：{tag}",
    in_force="生效中",
    loaded_note="已加载：{chapters} 中的 {n}。版本自 {eff} 起生效。{extract}。下方每个税率都带有自己的来源、生效日期和状态，以及发布方和许可。",
    loaded_partial_note="目前已加载：{chapters} 中的 {n}，税则其余部分尚未读取。版本自 {eff} 起生效。{extract}。下方每个税率都带有自己的来源、生效日期和状态，以及发布方和许可。",
    no_desc="本摘录中没有这一行的描述；编码就是发布方的标识。",
    not_found="该编码不在已加载的章节中。不代入任何税率。",
    not_in_force="尚未生效，自 {date} 起",
    not_loaded_body="我们还没有为 {country} 加载官方税则，也不会显示我们可能无权发布的 HS6 税率。",
    not_loaded_title="该国尚未加载税则",
    origin_all="所有原产地",
    origin_only="仅 {scope}",
    prefix_note="关税定在八位编码 {code} 这一行；这就是显示的税率。",
    r_eff_store="生效日期",
    r_origin="原产地范围",
    r_rate_pref="优惠税率",
    total_all_markets="(所有市场)",
    confirm_q="你输入的是文字，因此为你匹配了这一行：{code} — {desc}。这是你要进口的东西吗？",
    confirm_yes="是，就是这一行",
    confirm_no='不是，不是这一行',
    excl_title="这个估算不包含什么",
    estimate_kind="根据已公布税则行做的估算。它不是申报，也不是归类裁定。",
    sheet_local="只保存在此设备上的这个浏览器里。用完后请用下面的按钮清除。",
    sheet_unknown="市场未知（在表格开始记录市场之前保存）",
    save_failed="此浏览器拒绝保存工作表，所以这一行只在这个屏幕上。请下载 CSV 保留。",
    cleared_all="此设备上的工作表已清除。",
    bad_number="这个数字我不能用：请输入数字金额，最多两位小数，不能为负。",
    r_rate_col2="第2栏税率（非正常贸易关系）",
    regime_mfn="普通（最惠国）",
    regime_col2="第2栏（非正常贸易关系）",
    regime_pref="优惠",
    regime_add="附加税",
    rates_one="已公布税率",
    rates_many="已公布税率",
    r_status="状态",
    scope_as_published="按公布",
    source_tag="来源标记 <bdi dir=\"ltr\">{tag}</bdi>。",
    store_hint="输入编码，或描述货物后按“读取”。",
))
PROJECTS['homzdoctor']['t'].update(dict(
    drug_list_label="药品名称建议",
    drug_note="仅名称。产品词典取自美国 FDA 的 <bdi dir=\"ltr\">openFDA</bdi> 药品目录，快照 <bdi dir=\"ltr\">{coverage}</bdi>。这不是临床指导：没有剂量、没有适应症、没有相互作用、没有建议，这里的内容也没有与本病例核对。品牌名是美国名称；埃及的商品名不同，请读包装。<bdi dir=\"ltr\">openFDA</bdi> 声明其数据未经过临床决策验证。<bdi dir=\"ltr\">openFDA</bdi> 的数据依 <bdi dir=\"ltr\">CC0 1.0</bdi> 属公有领域，我们因此才能发布它。<bdi dir=\"ltr\">RxCUI</bdi> 代码由美国国家医学图书馆提供；<bdi dir=\"ltr\">NLM</bdi> 不对本产品负责，也不为其背书。",
))
I18N['homzdoctor'].update(dict(
    drug_list_label="药品名称建议",
    drug_none="词典里没有以这些字开头的名称。请按自由文本输入；词典里没有某个产品，不能证明它不存在。",
    drug_note="仅名称。产品词典取自美国 FDA 的 <bdi dir=\"ltr\">openFDA</bdi> 药品目录，快照 <bdi dir=\"ltr\">{coverage}</bdi>。这不是临床指导：没有剂量、没有适应症、没有相互作用、没有建议，这里的内容也没有与本病例核对。品牌名是美国名称；埃及的商品名不同，请读包装。<bdi dir=\"ltr\">openFDA</bdi> 声明其数据未经过临床决策验证。<bdi dir=\"ltr\">openFDA</bdi> 的数据依 <bdi dir=\"ltr\">CC0 1.0</bdi> 属公有领域，我们因此才能发布它。<bdi dir=\"ltr\">RxCUI</bdi> 代码由美国国家医学图书馆提供；<bdi dir=\"ltr\">NLM</bdi> 不对本产品负责，也不为其背书。",
))

# The hub names the sixth project and says what it is: an early shell.
HOME.update(dict(sixth="第六个项目 DentaLoop 是一个早期外壳，它自己也这么说：渲染是真的，流程还没有建起来。<a href=\"/zh-hans/dentaloop/\">打开 DentaLoop</a>。"))

# The Innovator claims panel is built on feat/innovator-groq. Its strings sit in
# the same dict as the rest of the page, so the panel is translated the day it lands.
I18N['innovator'].update(dict(
    cl_title='从简述写出权利要求',
    cl_note='写下简述，读出它提到的部件，核对并修改这份清单，再从清单写出权利要求。清单上没有的部件，不会被写成权利要求。',
    cl_rule='仅英文：模型只读英文，权利要求也以英文返回，供人核对。',
    cl_limit='免费方案：每天约 50 次，之后暂停，直到 UTC 00:00。',
    cl_label='简述（用英文写）',
    cl_ph='带被动风道和决定流量烟囱的太阳能干燥器',
    cl_read='读部件',
    cl_clear='清空',
    cl_features='简述提到的部件',
    cl_features_hint='每个部件都带着它出自的原词。改正名称，删掉简述没有提到的部件，补上漏掉的，然后写权利要求。',
    cl_write='按这份清单写权利要求',
    cl_claims='权利要求',
    cl_checks='核对',
    cl_legal='供人核对的草稿。不是申请，不是新颖性检索，也不是法律意见。',
    cl_need='先写简述。',
    cl_short='太短了，读不出部件。用几句话描述这个装置。',
    cl_reading='正在读部件...',
    cl_refused='没有写出权利要求。{r}',
    cl_noparts='这份简述没有读出任何部件，所以没有写权利要求。',
    cl_failed='模型没有回答，所以什么都没写。再试一次。',
    cl_writing='正在按你的清单写权利要求...',
    cl_ready='权利要求在 {n} 秒内写完。',
    cl_unchecked='有些核对没有通过，未通过的部分在下面标出。',
    cl_unsourced='在权利要求里出现，但简述里没有：{l}',
    cl_truncated='在结尾前就停了',
    cl_covers='在权利要求 {l} 中重述',
    cl_recites='重述：{l}',
    cl_nocover='没有在任何权利要求中重述',
    cl_allgood='清单上每个部件都被重述，权利要求里也没有超出简述的内容。',
    cl_src_title='相关研究',
    cl_src_note='用几个公开的检索词搜索公开数据库。不要把简述粘进去：未申请的发明并不公开，检索框就是一次披露。',
    cl_src_label='检索词（公开）',
    cl_src_ph='光伏板 除尘 旋转刷',
    cl_src_run='检索来源',
    cl_src_busy='正在检索...',
    cl_src_patents='授权专利',
    cl_src_papers='论文',
    cl_src_sources='来源',
    cl_src_nopatents='本地试点没有匹配。它收录 {n} 件光伏板清洁专利，{a} 至 {b}，这不是全部专利的检索。',
    cl_src_nopapers='没有论文匹配这些词。',
    cl_src_papersfail='论文来源没有回答，所以这不是零结果。',
    cl_src_ok='已回答',
    cl_src_failed='没有回答：{r}',
    cl_src_notconf='尚未配置',
    cl_src_coverage='{n} 条记录，{a} 至 {b}',
    cl_src_needed='先输入几个公开检索词。',
    cl_src_short='用两到八个短词，不要写发明的描述。',
    cl_src_fail='来源查询没有回答，所以没有添加任何内容。',
))

# The defaults these pages fall back to when a dictionary is short. They are the
# same words the page already shows, so the fallback can never disagree with it.
I18N['customs'].update(dict(r_desc='描述', r_eff='公报生效日期', r_rate='普通进口税率', s_cif='完税价格'))
I18N['homzdoctor'].update(dict(cases_title='已保存的病例'))
I18N['procad'].update(dict(svg_title='ProCAD 剖面', svg_desc='切口轮廓，1 毫米 = 1 单位，俯视。'))

# The customs store prints five components; these name them for the reader.
I18N['customs'].update(dict(
    comp_title='边境收取什么',
    comp_pref='优惠关税',
    comp_table='表列税',
    comp_fixed='固定收费',
    comp_safeguard='保障措施关税',
    comp_excluded='这一行的税率不在我们持有的税则里，所以没有合计。未计入：',
    comp_needs='这一行需要 {v} 才能给出任何数字。',
))
I18N['customs'].update(dict(comp_outside='在收费与增值税基数之外', comp_why='为什么是这个数字'))
I18N['customs'].update(dict(comp_needs_cc='取决于发动机排量（cc）'))
I18N['customs'].update(dict(
    ask_label='你要进口什么？',
    ask_ph='一个编码、一个链接，或用你自己的话描述商品——例如：无线耳机，40 美元，来自中国',
    ask_go='读取',
    ask_photo='上传照片',
    ask_photo_hint='照片看不出商品的材质。',
    ask_photo_confirm='如果这就是该商品，请确认，然后按这一行计算金额。',
    ask_photo_line='已从照片识别：{code} — {desc}。',
    ask_photo_yes='就是这件商品',
    ask_photo_no='不是这件',
    ask_photo_pick='请选择与商品相符的行，或输入它由什么材料制成。',
    ask_photo_fail='无法读取该文件。请换一张照片。',
    ask_hint='只有一个输入框 — 编码、商品链接或文字描述 — 点击“读取”后，页面给出该税则行的公布税率，并按埃及计算你输入的金额对应的完税价格；关税本身由申报与估价决定，不由本页决定。它读取你写的内容，给出该税则行的公布税率，并按埃及计算你输入的金额对应的完税价格。关税本身由申报与估价决定，不由本页决定。',
    ask_line='税则行',
    ask_desc='公布的描述',
    ask_estimate='海关收取的费用',
    ask_reading='正在读取…',
    ask_nolink='无法读取该链接：商店不回应来自服务器的请求，AliExpress 和 Temu 都是这样。请粘贴页面上看到的商品标题或描述。',
    ask_noanswer='无法将其作为商品读取。请用文字描述，说明材料或用途。',
    ask_choice='有多个公布的税则行符合。请选择一个：',
    ask_offline='读取服务没有响应。下方的编码搜索仍然可用。',
))

I18N['customs'].update(dict(comp_input_cc='发动机排量（cc）', comp_brackets='按发动机排量分档：{v}'))
I18N['customs'].update(dict(ask_total='{total}，海关价值 {value}（{pct}%）'))
I18N['customs'].update(dict(ask_partial='该税则行的部分费用无法计算，这是目前算出的金额。'))
I18N['customs'].update(dict(ask_charges_total='费用合计'))
I18N['customs'].update(dict(ask_not_priced='本答复中未计价'))
I18N['customs'].update(dict(ask_landed_total='海关价值加费用'))
I18N['customs'].update(dict(origin_under='税率依据'))

I18N['customs'].update(dict(
    fx_reading='正在读取汇率…', fx_read='读取于 {time}',
    fx_cif='完税价格 = {v} EGP，按 1 {base} = {rate} EGP 折算。',
    fx_caveat='这是参考汇率。报关使用的是主管机关在申报当日确定的汇率，因此申报价格可能不同。',
    fx_fail='未能读取实时汇率，金额未折算。请重试，或以 EGP 填写金额。'))

I18N['customs'].update(dict(ask_country_ready='这个国家暂不计算金额。其公布的税率在下方；金额目前只适用于埃及，因为只有埃及具备总额所需的全部组成部分。'))


# A reading that fails says so in this language, from the code the engine sends.
I18N['customs'].update(dict(
    ask_photo_bad='该文件不是本页能读取的图片。请使用 JPEG、PNG 或 WebP 照片，大小不超过 2 MiB，或用文字描述产品。',
    ask_photo_none='照片中没有识别出产品，因此没有检索税则行。请用文字说明。',
    ask_invalid_code="该税则号无效。请检查数字后重试。",
    ask_chapter_unavailable="无法加载该税号对应的章节，未使用替代税率。",
    ask_read_failed="无法读取此请求。请检查输入，或在下方按税号搜索。",
    ask_photo_off="照片读取当前不可用。请尝试用文字描述产品。"))

# Innovator: the concept panel, its labels, and the retired patent-draft keys.

PROJECTS['innovator']['t'].update(dict(
    cc_abs='仅摘要',
    cc_based='基于上方的现有技术',
    cc_chars='{n} 个字符',
    cc_clear='清空选择',
    cc_dropped='有 {n} 个概念被丢弃，因为它们没有引用任何勾选的记录，或不完整。',
    cc_failed='概念没有返回。请再试一次。',
    cc_field_label='你要做什么，用在何处',
    cc_field_ph='工厂能制造的面板清洁刷',
    cc_fig_open='打开插图',
    cc_figs='原文中的插图',
    cc_full='全文',
    cc_no_model='模型未绑定到此部署，因此没有撰写概念。',
    cc_no_text='勾选的记录都没有可读的免费全文或摘要，因此没有撰写概念。',
    cc_none='没有文本',
    cc_note='在上方勾选最多八条记录，然后合并。每个概念都由这些记录构成，注明来源，并说明用在哪里。这不是新颖性检索，也不是专利申请。概念以英文返回。',
    cc_novelty='未评估新颖性。未评估自由实施。',
    cc_parts='零件',
    cc_ready='{n} 个概念，基于所勾选的现有技术。',
    cc_run='把勾选的记录合并成概念',
    cc_running='正在读取 {n} 条记录，然后撰写概念…',
    cc_cost='按下后会向一个模型发送 {n} 条记录、{chars} 个字符，它会在一次调用中写出三到五个构想。这次调用计入本站的免费模型额度，该额度是共享的，每天开罗时间 02:00 重置。本页无法读取还剩多少。若已用尽，回答会说明，并且不会写出任何内容。',
    cc_send_preview='正在发送 {n} 条记录、{chars} 个字符；其中 {k} 条超过单条记录可发送的长度，末尾已略去。',
    iv_doi_outside='这条记录日期为 {d}，不在你设定的时间范围内。它会出现，是因为你按编号直接查询了它。',
    cc_sch_alt='本概念所列零件的示意图',
    cc_schematic='示意草图。不按比例。不是制造图纸。',
    cc_sources='模型读了什么',
    cc_steps='装配步骤',
    cc_title='用你勾选的记录生成概念',
    cc_use='用在哪里',
    cc_warn='这个概念使用了新颖性措辞。这不是新颖性结论。',
    more='显示更多',
    oa='开放获取副本',
    pick='选择',
    date_conflict_line='各登记库对这一日期说法不一，因此不把任何一个当作确定日期', prec_day='日', prec_month='月', prec_year='年', prec_label='精度', date_conflict='各登记库对这一日期说法不一', date_unknown='记录中没有发布日期', state_retracted='已撤稿：登记库称该结论已被撤回', state_corrected='已更正：登记库称该记录有更正', ris_note='在 RIS 文件中，若登记库未提供文献类型，M3（文献类型）留空；类型通常是公开号的最后一段，例如 EP0328049B1 中的 B1。', src_answered='已作答', src_no_answer='没有作答', src_line='本次检索的登记库', pick_meta='仅元数据：没有可读正文，因此无法选择', pick_retracted='已撤稿，因此无法选择', pick_one='选择 {s}',
    results_source_one='1 个来源已响应',
    results_sources='{n} 个来源已响应',
    sel_count='已选 {n} 条',
    sel_max='一次最多八条。请先取消一条。',
    sel_none='勾选结果以便合并。',
    src_failed='没有响应（{s}）',
    src_matches='{n} 条匹配',
    src_returned='本页 {n} 条',
))
I18N['innovator'].update(dict(
    cc_abs='仅摘要',
    cc_based='基于上方的现有技术',
    cc_chars='{n} 个字符',
    cc_dropped='有 {n} 个概念被丢弃，因为它们没有引用任何勾选的记录，或不完整。',
    cc_failed='概念没有返回。请再试一次。',
    cc_fig_open='打开插图',
    cc_figs='原文中的插图',
    cc_full='全文',
    cc_img_allowance='今天的免费图像额度已用完。已显示带标注的示意图。',
    cc_img_alt='{s} 的插图',
    cc_img_loading='正在为这个概念绘制插图…',
    cc_img_note='概念的插图，不是工程图，也不按比例。',
    cc_img_unavailable='图像服务今天不可用。已显示带标注的示意图。',
    cc_no_model='模型未绑定到此部署，因此没有撰写概念。',
    cc_no_text='勾选的记录都没有可读的免费全文或摘要，因此没有撰写概念。',
    cc_none='没有文本',
    cc_novelty='未评估新颖性。未评估自由实施。',
    cc_parts='零件',
    cc_ready='{n} 个概念，基于所勾选的现有技术。',
    cc_running='正在读取 {n} 条记录，然后撰写概念…',
    cc_cost='按下后会向一个模型发送 {n} 条记录、{chars} 个字符，它会在一次调用中写出三到五个构想。这次调用计入本站的免费模型额度，该额度是共享的，每天开罗时间 02:00 重置。本页无法读取还剩多少。若已用尽，回答会说明，并且不会写出任何内容。',
    cc_send_preview='正在发送 {n} 条记录、{chars} 个字符；其中 {k} 条超过单条记录可发送的长度，末尾已略去。',
    iv_doi_outside='这条记录日期为 {d}，不在你设定的时间范围内。它会出现，是因为你按编号直接查询了它。',
    cc_sch_alt='本概念所列零件的示意图',
    cc_schematic='示意草图。不按比例。不是制造图纸。',
    cc_sources='模型读了什么',
    cc_steps='装配步骤',
    cc_use='用在哪里',
    cc_warn='这个概念使用了新颖性措辞。这不是新颖性结论。',
    more='显示更多',
    oa='开放获取副本',
    pick='选择',
    date_conflict_line='各登记库对这一日期说法不一，因此不把任何一个当作确定日期', prec_day='日', prec_month='月', prec_year='年', prec_label='精度', date_conflict='各登记库对这一日期说法不一', date_unknown='记录中没有发布日期', state_retracted='已撤稿：登记库称该结论已被撤回', state_corrected='已更正：登记库称该记录有更正', ris_note='在 RIS 文件中，若登记库未提供文献类型，M3（文献类型）留空；类型通常是公开号的最后一段，例如 EP0328049B1 中的 B1。', src_answered='已作答', src_no_answer='没有作答', src_line='本次检索的登记库', pick_meta='仅元数据：没有可读正文，因此无法选择', pick_retracted='已撤稿，因此无法选择', pick_one='选择 {s}',
    results_source_one='1 个来源已响应',
    results_sources='{n} 个来源已响应',
    sel_count='已选 {n} 条',
    sel_max='一次最多八条。请先取消一条。',
    sel_none='勾选结果以便合并。',
    src_failed='没有响应（{s}）',
    src_matches='{n} 条匹配',
    src_returned='本页 {n} 条',
))
for _d in (PROJECTS['innovator']['t'], I18N['innovator']):
    for _k in [k for k in list(_d) if k.startswith(('pd_', 'cl_'))]:
        del _d[_k]
PROJECTS['innovator']['notes'][1][1].append('概念只用英文返回，中文页面也是如此：模型只读写英文，所以摘要、装配步骤和用途说明都是英文，页面其余部分保持中文。')

# Innovator notes: the bullets the English list gained, and the two that still
# described the old Crossref-only page.
_inn_notes = PROJECTS['innovator']['notes']
_inn_notes[0][1][0] = '通过一个输入框检索 Crossref、OpenAlex、arXiv、DataCite、Semantic Scholar 和 Europe PMC，并显示每个来源报告的匹配数量。'
_inn_sentence = '勾选记录会把它们组合成三到五个概念，每个概念都有摘要、按顺序的装配步骤和用途说明，并注明它来自哪些记录。'
if len(_inn_notes[0][1]) == 4:
    _inn_notes[0][1][3] = _inn_sentence
elif _inn_sentence not in _inn_notes[0][1]:
    _inn_notes[0][1].append(_inn_sentence)
_inn_notes[1][1].extend(['概念的示意图只是示意：不按比例，也不是制造图纸。尺寸和公差无法从现有技术的文本中得出。', '插图以原文的精确引用形式显示，并附有图注，而不是副本。'])
_inn_notes[2][1][0] = 'Crossref REST API，<a class="textlink" href="https://api.crossref.org/works" rel="noopener">api.crossref.org</a>，以及 OpenAlex，<a class="textlink" href="https://api.openalex.org/works" rel="noopener">api.openalex.org</a>。两者都不需要密钥或银行卡。'
_inn_notes[2][1].append('有开放获取副本时，全文来自 Europe PMC 的全文 API；否则只读取摘要，页面会说明读的是哪一种。')
I18N['innovator'].update(dict(
    iv_interp='正在检索：{s}', iv_interp_done='已检索：{s}',
    iv_from_sentence='从你写的内容中提取的有意义的词',
    iv_doi='这是一个 DOI。正在打开它的记录：{s}',
    iv_link_unread_short='链接无法读取，所以搜索了其中的词',
    iv_index_checked='已于 {t} 查询；EPO 登记库中没有这组词的记录。', iv_index_pending='登记库需要大约一分钟读取这组新词，因此本次访问的内容没有保存。可以少写几个词，或稍后再来。',
    doi_missing='没有登记库收录这个 DOI：{s}。请核对编号，或粘贴文章链接。',
    reason_not_found='没有这个 DOI 的记录',
    iv_patent='这看起来像专利号。本页不检索专利；请在注册库中打开它。',
    iv_patent_short='未执行检索：本页不检索专利。',
))
I18N['innovator'].update(dict(
    cc_img_note='生成的示意图。不按比例。不是实际设备的图纸。',
    cc_img_alt='{s} 的生成示意图',
    cc_no_text='这些记录没有本页可读取的开放全文或摘要，因此没有写出任何构想。请勾选有全文的记录，或重新检索。',
))
I18N['innovator'].update(dict(iv_future='有 {n} 条记录被排除，因为注册库给它们的出版日期在未来。'))
I18N['innovator'].update(dict(
     tk_h='聊出想法',
     tk_lede='用你自己的话说出想法，打字或说话都行。它会问还缺什么，你回答，想法定了它就写出完整发明和一张图。',
     tk_ph='描述想法，或回答它的问题',
     tk_send='发送',
     tk_mic='说话',
     tk_compose='写出完整发明',
     tk_thinking='思考中...',
))
PROJECTS['innovator']['t'].update(dict(
    tk_h='聊出想法',
    tk_lede='用你自己的话说出想法，打字或说话都行。它会问还缺什么，你回答，想法定了它就写出完整发明和一张图。',
    tk_ph='描述想法，或回答它的问题',
    tk_send='发送',
    tk_mic='说话',
    tk_compose='写出完整发明',
    tk_thinking='思考中...',
))
I18N['innovator'].update(dict(
    tk_you='你',
    tk_it='它',
    tk_ready='想法需要的都齐了。准备好就写出来。',
    tk_still='还差：',
    tk_err='它没有回应。再试一次。',
    tk_measure='建造前先测量或选定',
    tk_limits='这份说明没有确定的事',
    tk_label='按你的描述写成。不是新颖性检索。',
    tk_incomplete='还写不出完整发明。再回答一个问题。',
    tk_listening='正在听...',
    tk_mic_err='麦克风没有回应。改用打字。',
))
PROJECTS['innovator']['t'].update(dict(
    tk_you='你',
    tk_it='它',
    tk_ready='想法需要的都齐了。准备好就写出来。',
    tk_still='还差：',
    tk_err='它没有回应。再试一次。',
    tk_measure='建造前先测量或选定',
    tk_limits='这份说明没有确定的事',
    tk_label='按你的描述写成。不是新颖性检索。',
    tk_incomplete='还写不出完整发明。再回答一个问题。',
    tk_listening='正在听...',
    tk_mic_err='麦克风没有回应。改用打字。',
))
I18N['innovator'].update(dict(
    tk_changed='已改：',
    tk_revised='已修订。',
    tk_written='已写好。说要改什么，它就会改。',
))
PROJECTS['innovator']['t'].update(dict(
    tk_changed='已改：',
    tk_revised='已修订。',
    tk_written='已写好。说要改什么，它就会改。',
))
I18N['innovator'].update(dict(cc_secs='{n} 秒'))
I18N['innovator'].update(dict(ai_fail='模型没有回应。没有写出任何内容。'))
I18N['innovator'].update(dict(cc_too_few='只有 {n} 个构想引用了你勾选的记录，需要三个。请勾选有全文的记录后再试。'))
I18N['innovator'].update(dict(cc_model_failed='模型调用失败，没有写出任何构想。请稍后再试。'))


I18N['customs'].update(dict(
    store_loading='正在读取章节…',
    total_excl_unknown='· {n} 行无市场，未计入',
    not_in_total='不计入合计',
    rows_one='行',
    rows_many='行',
    in_force_short='尚未生效',
    ask_head_line='税则号 {code}：{list}。',
    ask_head_none='税则号 {code}。其中没有可按价值百分比表示的税率。',
    ask_other_code='{country}：该编码的公布税率见下方。费用和合计只按埃及计算。',
    ask_other_words='{country} 在此框中读取编码，也读取文字或链接。文字和链接按 {words} 读取：请输入编码、粘贴商品链接，或描述货物。',
    confirm_no_done='未接受任何结果。知道编码就请输入，或用不同的说法重新描述产品。',
    csv_total='合计完税价格（此处不累加关税；无市场的行不计入此合计）',
))
I18N['innovator'].update(dict(cc_too_few='只有 {n} 个构想引用了你勾选的记录，需要三个。请勾选有全文的记录后再试。'))
I18N['innovator'].update(dict(cc_model_failed='模型调用失败，没有写出任何构想。请稍后再试。'))

I18N['innovator'].update(dict(
    retry='再试一次',
    searching='正在检索出版物来源…',
    search_slow='{n} 秒内没有响应。出版物来源未能及时响应，因此不显示任何内容。',
    search_failed='出版物来源没有响应。请重试。',
))

I18N['innovator'].update(dict(
    cc_img_retry='绘制这张图',
    cc_img_queue='免费图像服务一次只画一张，所以这里保留标注示意图。等服务空闲时单独请求这一张。',
    cc_img_waiting='免费图像服务正忙，{s} 秒后再次请求。',
    iv_searched_on='登记库按 {w} 检索。',
    iv_index_fetched='这些行于 {d} 从登记库读取；它们被保留，以便下次检索该主题时即时返回。',
    iv_also_published='同族其他公布号',
    iv_families='同族已合并：每项发明一行，其余公布号列在该行内。',
    iv_src_all='全部',
    iv_src_epo='EPO Linked Open Data',
    iv_src_uspto='USPTO Open Data Portal',
    iv_src_needs_key='该登记库正在等待免费的 USPTO 密钥：站主需完成身份验证后设置。在此之前，它在这里不返回任何内容。',
    iv_src_waiting='等待免费密钥，由站主完成身份验证后设置',
    iv_src_none='无应答',
    iv_src_timeout='该登记库未及时应答。',
    iv_src_failed='该登记库未应答。',
))

I18N['customs'].update(dict(
    csv_subtotal='小计',
    csv_market_note='仅 {market}',
    csv_span_note='涵盖 {list}',
    csv_nomarket='无市场的行，不计入任何合计',
    csv_total='合计完税价格（此处不累加关税）',
))

I18N['customs'].update(dict(dup_line='该行已以相同金额在表格中，未重复添加。请修改金额或先删除旧行。'))

I18N['customs'].update(dict(dup_line='该行已以 {v} EGP 在表格中，未再次添加。请修改该行金额或先删除该行。'))

I18N['innovator'].update(dict(cc_unused='{total} 条勾选记录中有 {n} 条没有可读全文，未被使用：{list}。下面的概念只基于已读取的记录。'))
I18N['innovator'].update(dict(tk_no_model='模型未绑定到此次部署，因此没有写入任何内容。', tk_model_failed='模型调用失败，因此没有写入任何内容。', tk_incomplete_detail='回答太短：{parts} 个部件、{steps} 个装配步骤，至少需要 3 个部件和 6 个步骤。', tk_unreadable='模型的回答格式本页无法读取。'))
I18N['innovator'].update(dict(cc_img_placeholder='免费图像服务返回的是限额提示而不是图片，所以这里保留标注示意图。请一分钟后再试。'))
I18N['customs'].update(dict(
    total_not_added='未相加：{list} 以不同货币计价。各市场的小计显示在其行上方。',
    total_stale='未更新：上方有金额不是数字',
    csv_not_added='没有总计：{list} 以不同货币计价。上方的小计按市场分别列出。',
))

I18N['customs'].update(dict(confirm_gate='在您回答之前，不会向表格添加任何内容。'))

I18N['innovator'].update(dict(iv_window='有 {n} 条记录因日期在你选择的日期之外而未列出；另有 {m} 条没有日期，无法归入。'))
I18N['innovator'].update(dict(cc_unused='{total} 条勾选记录中有 {n} 条没有可读全文，未被使用：{list}。下面的概念只基于已读取的记录。'))

I18N['innovator'].update(dict(tk_no_model='模型未绑定到此次部署，因此没有写入任何内容。', tk_model_failed='模型调用失败，因此没有写入任何内容。', tk_incomplete_detail='回答太短：{parts} 个部件、{steps} 个装配步骤，至少需要 3 个部件和 6 个步骤。', tk_unreadable='模型的回答格式本页无法读取。'))

I18N['innovator'].update(dict(cc_img_placeholder='免费图像服务返回的是限额提示而不是图片，所以这里保留标注示意图。请一分钟后再试。'))

I18N['innovator'].update(dict(none_but_failed='没有返回任何记录，且有 {n} 个来源没有响应：{list}。这并不表示不存在相关内容。', reason_rate_limited='免费每日额度已用完', reason_shared_pool='共享的免费额度已用尽，且未说明何时恢复', reason_timeout='响应太慢', reason_upstream='返回了错误', reason_request='无法连接', iv_relevance='有 {n} 条记录被略去，因为它们包含的关键词太少；显示的内容回答的是您的问题。', reason_unknown='没有响应', cc_model_failed_named='{p} 没有写出概念，因此没有显示内容。请再试一次，或阅读上方通知中它的回复。', cc_model_unknown='模型'))

I18N['innovator'].update(dict(tk_clear='清空', tk_cleared='已清空。请用你自己的话重新开始。'))

I18N['innovator'].update(dict(tk_cited='来自你勾选的记录：'))

I18N['innovator'].update(dict(tk_grounded='基于你勾选的 {n} 条记录（{s}）。', tk_general='一般对话：没有勾选记录，因此这里的内容不基于任何来源。请在“来源”中勾选记录。', tk_no_register='未注明来源', type_journal='期刊论文', type_proc='会议论文', type_chapter='书籍章节', type_preprint='预印本'))

I18N['innovator'].update(dict(tk_grounded_one='基于你勾选的那一条记录（{s}）。', tk_render_failed='回复已到达，但无法显示。请重试。'))

I18N['innovator'].update(dict(iv_window='有 {n} 条记录因日期在你选择的日期之外而未列出；另有 {m} 条没有日期，无法归入。'))


I18N['innovator'].update(dict(iv_patents_head='专利', iv_state_linked='登记库中有这一条；链接会打开其原始文件。此处未读取其正文。', iv_state_present='主管局的记录中有这一条，且其文本可以读取。', iv_state_unreadable='主管局的记录中有这一条，但其权利要求或摘要无法读取。', iv_state_withdrawn='该公布已被撤回，因此对现有技术状况没有任何说明。', iv_state_number_unused='该号码从未使用，其后没有公布。', iv_state_document_missing='记录中有这一条，但没有其文件，因此无法读取任何内容。', iv_state_snapshot_miss='该日期的快照中没有这一条：这是快照中的缺失，而不是记录不存在。', iv_state_timeout='主管局对该条未作回应，因此对它一无所知。'))

I18N['innovator'].update(dict(cc_evidence_none='勾选一条记录，即可看到工作室将使用的证据。'))

I18N['innovator'].update(dict(iv_disclose_short='尚未发送任何内容。请先阅读上方会离开此页的内容，然后勾选方框。'))

I18N['innovator'].update(dict(cc_model_busy='模型暂时繁忙，因此没有写出任何内容。你的记录仍处于勾选状态；请一分钟后再次运行。', cc_model_busy_quota='模型刚才繁忙，且今天的免费额度已用完，因此没有写出任何内容。请一分钟后再次运行，或在今天 UTC 午夜之后运行。', cc_model_quota='今天的免费额度已用完，因此没有写出任何内容。UTC 午夜之后会恢复。'))
I18N['innovator'].update(dict(cc_model_timeout='模型没有及时回应，因此没有写出任何内容。你的记录仍处于勾选状态；请再运行一次。', cc_model_failed='模型在撰写时失败，因此没有写出任何内容。请再运行一次。'))
I18N['innovator'].update(dict(tk_need_text='先输入问题，再发送。'))

# Fewer than three concepts is shown, not refused, so the page says how many came back.
I18N['innovator'].update(dict(cc_partial='返回了 {need} 个概念中的 {n} 个，显示在下方。再次运行可获得更多。'))

I18N['innovator'].update(dict(iv_no_abstract='本页 {m} 条记录中有 {n} 条没有摘要；提供摘要的来源对这些记录也没有摘要。', iv_no_venue='本页 {m} 条记录中有 {n} 条没有期刊或发表出处。'))

I18N['innovator'].update(dict(cc_patents_head='档案中的专利', cc_patents_not_sent='专利按其编号和登记状态列出。它们不会发送给模型：概念由你勾选的出版物构建。'))

I18N['innovator'].update(dict(
    iv_future_few='被排除的记录：{n}（登记库给它们的公布日期在未来）。',
    iv_future_many='被排除的记录：{n}（登记库给它们的公布日期在未来）。',
    iv_future_one='被排除的记录：{n}（登记库给它们的公布日期在未来）。',
    iv_future_other='被排除的记录：{n}（登记库给它们的公布日期在未来）。',
    iv_future_two='被排除的记录：{n}（登记库给它们的公布日期在未来）。',
    iv_future_zero='被排除的记录：{n}（登记库给它们的公布日期在未来）。',
    iv_no_abstract='没有摘要：本页 {n} / {m}。',
    iv_no_venue='没有期刊或发表地：本页 {n} / {m}。',
    iv_nodate_few='没有日期、无法安置的记录：{n}。',
    iv_nodate_many='没有日期、无法安置的记录：{n}。',
    iv_nodate_one='没有日期、无法安置的记录：{n}。',
    iv_nodate_other='没有日期、无法安置的记录：{n}。',
    iv_nodate_two='没有日期、无法安置的记录：{n}。',
    iv_nodate_zero='没有日期、无法安置的记录：{n}。',
    iv_relevance_few='被排除的记录：{n}（它们包含的您的词太少，所以显示的内容回答的是您提出的问题）。',
    iv_relevance_many='被排除的记录：{n}（它们包含的您的词太少，所以显示的内容回答的是您提出的问题）。',
    iv_relevance_one='被排除的记录：{n}（它们包含的您的词太少，所以显示的内容回答的是您提出的问题）。',
    iv_relevance_other='被排除的记录：{n}（它们包含的您的词太少，所以显示的内容回答的是您提出的问题）。',
    iv_relevance_two='被排除的记录：{n}（它们包含的您的词太少，所以显示的内容回答的是您提出的问题）。',
    iv_relevance_zero='被排除的记录：{n}（它们包含的您的词太少，所以显示的内容回答的是您提出的问题）。',
    iv_window_few='被排除的记录：{n}（它们的日期在您选择的日期之外）。',
    iv_window_many='被排除的记录：{n}（它们的日期在您选择的日期之外）。',
    iv_window_one='被排除的记录：{n}（它们的日期在您选择的日期之外）。',
    iv_window_other='被排除的记录：{n}（它们的日期在您选择的日期之外）。',
    iv_window_two='被排除的记录：{n}（它们的日期在您选择的日期之外）。',
    iv_window_zero='被排除的记录：{n}（它们的日期在您选择的日期之外）。',
    none_but_failed='没有返回任何记录，这些来源没有回答：{list}。这并不表示什么都不存在。'))

I18N['innovator'].update(dict(
    reason_rate_limited='受共享无密钥配额限制；能回答时会回来',
    iv_pool_note='{name} 受共享的无密钥配额限制，所以它现在的结果缺失。本页显示的内容来自已回答的来源，{name} 能回答时会回来。'))

I18N['innovator'].update(dict(
    only_readable='只看 Studio 能使用的记录',
    iv_read_yes='本页能读取的文本',
    iv_read_no='只有元数据，没有可读文本'))

I18N['innovator'].update(dict(
    cc_no_text_named='你勾选的记录中没有任何一条含有本页能读取的文本，所以没有写出概念。这些只有元数据：{list}。使用“{only}”查看能用的记录。',
    cc_filter_on='列表现在只显示本页能读取的记录。勾选三条后再次运行。'))
PROJECTS['innovator']['t']['only_readable']='只看 Studio 能使用的记录'

I18N['innovator'].update(dict(iv_read_nocite='本页能读取的文本，但没有可引用的 DOI'))

I18N['innovator'].update(dict(iv_read_unknown='卡片上没有文本；开放副本可能有，发送后才知道', cc_no_usable='没有发送任何内容：你勾选的记录都用不了，每条都说明了原因：{list}。使用“{only}”查看可用的记录。'))

I18N['innovator'].update(dict(cc_not_sent='勾选的记录中有 {n} 条没有发送：{list}。它们或缺少 DOI / arXiv 编号，或缺少本页能读取的文本。'))

I18N['innovator'].update(dict(cc_not_sent_one='勾选的记录中有 1 条没有发送：{list}。它缺少 DOI / arXiv 编号，或缺少本页能读取的文本。', cc_not_sent_other='勾选的记录中有 {n} 条没有发送：{list}。它们缺少 DOI / arXiv 编号，或缺少本页能读取的文本。'))

I18N['innovator'].update(dict(cc_ready_read='基于实际读取的记录，得到 {n} 个概念。'))


# Claim pass, 23 Dec: the sentences that make each page's own numbers usable.
PROJECTS['homzdoctor']['notes'][1][1][0] = '它不做诊断、不评定严重程度、不建议治疗。它按一份固定清单标出警示信号，并把病例整理好交给医生：这是决策支持，不是诊断，也不是分诊服务。'
PROJECTS['genopedia']['notes'][1][1].insert(0, 'pLDDT 是模型对每个残基的自身置信度，不是实测误差：数值高只说明 AlphaFold 有把握，不代表结构正确。')

PROJECTS['innovator']['notes'][1][1].insert(0, '这些方案由语言模型根据你勾选的文献写成。它可能说出这些文献并不支持的内容；依赖任何说法之前，请回到所引用的文献核对。')

I18N['innovator'].update(dict(
    iv_usable='{n} 条可用（本页能读取的文本）',
    iv_none_usable_one='只找到 1 条记录，而这一条用不了：它没有本页能读取的文本。请把主题放宽一些。',
    iv_none_usable_other='找到 {n} 条记录，但没有一条用得了：它们都没有本页能读取的文本。请把主题放宽，或换一组来源。',
    iv_order_note='本页能读取的记录排在前面，其余按同样顺序排在后面。'))
I18N['innovator'].update(dict(cc_capacity_out='组合步骤的免费额度已用完，{at} 之后恢复。您勾选的记录还在。', cc_model_busy_quota_at='模型暂时繁忙，今日免费额度也已用完，因此没有写入任何内容。请一分钟后或 {at}（开罗时间）之后重试。', cc_model_quota_at='今日免费额度已用完，因此没有写入任何内容。{at}（开罗时间）恢复。'))
I18N['innovator'].update(dict(cc_img_capacity_out='今日免费图像额度已用完，{at}（开罗时间）恢复。带标注的示意图仍在页面上。'))
I18N['customs'].update(dict(desc_lang_en='公布描述为英文', desc_missing='此行没有公布描述'))
I18N['customs'].update(dict(desc_lang_ar='公布描述为阿拉伯文'))

I18N['innovator'].update(dict(iv_sources_note='开始搜索前：您输入的词，或您粘贴的链接，会从本站发送到它所检索的登记库——Crossref、OpenAlex、arXiv、DataCite、Semantic Scholar、Europe PMC、欧洲专利局的关联开放数据、欧亚专利局以及美国专利商标局。 只有当链接属于上述来源之一时，本页才由本站的服务器（而不是您的浏览器）打开；来自其他任何地方的链接完全不会被打开，页面会转而向您索取它的 DOI 或标题。链接被打开时，其所属网站看到的是本站的服务器而不是您的浏览器，并且它收到的是您粘贴的原样地址，包括问号之后的全部内容。 离开本页的是检索词或链接；这里不保存任何检索。'))

I18N['innovator'].update(dict(press_search='按“检索”运行框中的检索。'))

I18N['innovator'].update(dict(link_unsupported='该链接不属于本页检索的来源之一，因此没有被打开。请粘贴它的 DOI 或标题后按“检索”，或您自己在新标签页中打开该链接。'))
