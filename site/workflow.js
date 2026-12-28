(function (root) {
  'use strict';

  const PAYMENT_MODE = 'simulation';
  const PENDING = new Set(['pending_review', 'changes_requested', 'awaiting_payment', 'paid']);

  function normalizedText(value) {
    return String(value ?? '').trim();
  }

  function normalizeDigits(value) {
    return normalizedText(value)
      .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
      .replace(/٫/g, '.');
  }

  function normalizeCode(value) {
    return normalizeDigits(value).replace(/[.\s-]/g, '');
  }

  function moneyInPiastres(value, errorMessage) {
    const decimal = normalizeDigits(value);
    if (!/^\d{1,11}(?:\.\d{1,2})?$/.test(decimal)) throw new Error(errorMessage);
    const [pounds, piastres = ''] = decimal.split('.');
    return Number(pounds) * 100 + Number(piastres.padEnd(2, '0'));
  }

  // The trader form requires a whole quantity from 1 through 100,000,000.
  // Require that same explicit input at the shared browser/SQLite boundary:
  // an absent quantity must never silently become a fabricated single item.
  function wholeQuantity(value) {
    const decimal = normalizeDigits(value);
    const number = Number(decimal);
    if (!/^\d+$/.test(decimal) || !Number.isSafeInteger(number) || number < 1 || number > 100000000) {
      throw new Error('أدخل كمية صحيحة من ١ إلى ١٠٠٬٠٠٠٬٠٠٠.');
    }
    return number;
  }

  function roundPercent(piastres, percent) {
    const basisPoints = BigInt(Math.round(percent * 100));
    return Number((BigInt(piastres) * basisPoints + 5000n) / 10000n);
  }

  function validRate(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
      && Math.abs(value * 100 - Math.round(value * 100)) < 0.000001;
  }

  function estimate(input, tariffs = []) {
    const code = normalizeCode(input.code);
    const direction = input.direction ?? 'import';
    if (!['import', 'export'].includes(direction)) throw new Error('اختر الاستيراد أو التصدير.');

    const invoice = moneyInPiastres(input.value, 'أدخل قيمة الفاتورة بالجنيه المصري.');
    const freight = moneyInPiastres(input.freight || 0, 'أدخل تكلفة شحن صحيحة.');
    const insurance = moneyInPiastres(input.insurance || 0, 'أدخل تكلفة تأمين صحيحة.');
    if (!invoice) throw new Error('يجب أن تكون قيمة الفاتورة أكبر من صفر.');

    const valuation = invoice + freight + insurance;
    const customsValue = valuation / 100;
    const matches = tariffs.filter(row => normalizeCode(row.code) === code && row.kind === 'demo');
    const row = matches.length === 1 ? matches[0] : undefined;
    if (direction === 'export') return { available: false, reason: 'export_review_required', code, customsValue };
    if (!/^\d{6,12}$/.test(code) || !row || !validRate(row.dutyRate) || !validRate(row.vatRate)) {
      return { available: false, reason: 'tariff_unavailable', code, customsValue };
    }

    const duty = roundPercent(valuation, row.dutyRate);
    const vat = roundPercent(valuation + duty, row.vatRate);
    return {
      available: true, reason: null, code, customsValue,
      dutyRate: row.dutyRate, vatRate: row.vatRate,
      duty: duty / 100, vat: vat / 100, total: (duty + vat) / 100,
      source: row.source ?? null, kind: row.kind,
    };
  }

  function normalizeInput(input) {
    const product = normalizedText(input.product);
    const origin = normalizedText(input.origin);
    const code = normalizeCode(input.code);
    if (!product) throw new Error('أدخل وصف السلعة.');
    if (!origin) throw new Error('أدخل بلد المنشأ.');
    if (code && !/^\d{6,12}$/.test(code)) throw new Error('أدخل رمزًا جمركيًا من ٦ إلى ١٢ رقمًا.');
    return {
      product, origin, code,
      direction: input.direction ?? 'import',
      value: moneyInPiastres(input.value, 'أدخل قيمة الفاتورة بالجنيه المصري.') / 100,
      freight: moneyInPiastres(input.freight || 0, 'أدخل تكلفة شحن صحيحة.') / 100,
      insurance: moneyInPiastres(input.insurance || 0, 'أدخل تكلفة تأمين صحيحة.') / 100,
      quantity: wholeQuantity(input.quantity),
      port: normalizedText(input.port),
      reference: normalizedText(input.reference),
      documentName: normalizedText(input.documentName),
    };
  }

  function makeReference(prefix, now) {
    const random = globalThis.crypto.getRandomValues(new Uint32Array(2));
    const suffix = [...random].map(value => value.toString(36).padStart(7, '0')).join('').toUpperCase();
    return `${prefix}-${now.slice(0, 10).replace(/-/g, '')}-${suffix}`;
  }

  function createDeclaration(input, tariffs) {
    const fields = normalizeInput(input);
    const assessment = estimate(fields, tariffs);
    const now = new Date().toISOString();
    return {
      ...fields, id: makeReference('EG', now), status: 'pending_review', assessment,
      payment: null, reviewNote: '', createdAt: now, updatedAt: now,
      events: [{ action: 'submit', at: now, note: '' }],
    };
  }

  function assertStatus(declaration, expected) {
    if (declaration.status !== expected) throw new Error('لا يمكن تنفيذ هذا الإجراء في حالة البيان الحالية.');
  }

  function requireNote(note) {
    if (!note) throw new Error('أدخل سبب القرار.');
  }

  // Recheck the stored demo snapshot at each financial transition, even
  // after a browser reload. Never derive settlement from reference rates.
  function assertAssessment(row) {
    const a = row.assessment;
    const message = 'التقدير التجريبي غير متسق. أعد مراجعة التصريح قبل المتابعة.';
    if (a?.available !== true || a.code !== row.code || !Number.isFinite(a.total) || a.total < 0) {
      throw new Error(message);
    }
    if (a.kind === 'manual_demo') {
      requireNote(normalizedText(row.reviewNote));
      moneyInPiastres(a.total, message);
      return;
    }
    if (a.kind !== 'demo' || row.direction !== 'import' || !validRate(a.dutyRate) || !validRate(a.vatRate)) {
      throw new Error(message);
    }
    const value = moneyInPiastres(row.value, message)
      + moneyInPiastres(row.freight, message) + moneyInPiastres(row.insurance, message);
    const duty = roundPercent(value, a.dutyRate);
    const vat = roundPercent(value + duty, a.vatRate);
    if (a.customsValue !== value / 100 || a.duty !== duty / 100 ||
        a.vat !== vat / 100 || a.total !== (duty + vat) / 100) {
      throw new Error(message);
    }
  }

  function transition(declaration, action, details = {}) {
    const note = normalizedText(details.note);
    const now = new Date().toISOString();
    let changed;

    switch (action) {
      case 'approve': {
        assertStatus(declaration, 'pending_review');
        let assessment = declaration.assessment;
        if (details.manualTotal !== undefined && normalizedText(details.manualTotal)) {
          requireNote(note);
          const total = moneyInPiastres(details.manualTotal, 'أدخل إجمالي رسوم تجريبي صحيح.') / 100;
          assessment = {
            available: true, reason: null, code: declaration.code,
            customsValue: assessment?.customsValue ?? null,
            dutyRate: null, vatRate: null, duty: null, vat: null, total,
            source: null, kind: 'manual_demo',
          };
        }
        if (!assessment?.available) throw new Error('سجّل مبلغ الرسوم التجريبي وسبب التقدير قبل الاعتماد.');
        assertAssessment({ ...declaration, assessment, reviewNote: note });
        changed = { status: 'awaiting_payment', assessment, reviewNote: note };
        break;
      }
      case 'request_changes':
      case 'reject':
        assertStatus(declaration, 'pending_review');
        requireNote(note);
        changed = { status: action === 'reject' ? 'rejected' : 'changes_requested', reviewNote: note };
        break;
      case 'resubmit': {
        assertStatus(declaration, 'changes_requested');
        const fields = normalizeInput({ ...declaration, ...details.input });
        const assessment = estimate(fields, details.tariffs);
        changed = { ...fields, assessment, status: 'pending_review' };
        break;
      }
      case 'pay':
        assertStatus(declaration, 'awaiting_payment');
        if (!declaration.assessment?.available) throw new Error('لا يوجد تقدير معتمد يمكن سداده.');
        assertAssessment(declaration);
        if (declaration.payment) throw new Error('سُجلت تسوية تجريبية لهذا التصريح بالفعل.');
        changed = {
          status: 'paid',
          payment: {
            reference: makeReference('TEST', now), amount: declaration.assessment.total,
            paidAt: now, mode: PAYMENT_MODE,
          },
        };
        break;
      case 'release': {
        assertStatus(declaration, 'paid');
        assertAssessment(declaration);
        const receipt = declaration.payment;
        if (receipt?.mode !== PAYMENT_MODE || receipt.amount !== declaration.assessment.total ||
            !/^TEST-\d{8}-[0-9A-Z]{14}$/.test(receipt.reference)) {
          throw new Error('إيصال المحاكاة مفقود أو غير مطابق للتقدير المعتمد.');
        }
        changed = { status: 'released' };
        break;
      }
      default:
        throw new Error('إجراء غير معروف.');
    }

    return {
      ...declaration, ...changed, updatedAt: now,
      events: [...declaration.events, { action, at: now, note }],
    };
  }

  function aggregate(declarations, groupBy) {
    const groups = new Map();
    for (const declaration of declarations) {
      const label = groupBy(declaration);
      const group = groups.get(label) ?? { label, imports: 0, exports: 0, count: 0 };
      if (declaration.direction === 'import') group.imports += 1;
      if (declaration.direction === 'export') group.exports += 1;
      group.count += 1;
      groups.set(label, group);
    }
    return [...groups.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ar'));
  }

  function statistics(declarations) {
    const assessed = declarations.filter(row => ['awaiting_payment', 'paid', 'released'].includes(row.status));
    const sum = rows => rows.reduce((total, row) => total + Math.round((row ?? 0) * 100), 0) / 100;
    return {
      total: declarations.length,
      imports: declarations.filter(row => row.direction === 'import').length,
      exports: declarations.filter(row => row.direction === 'export').length,
      pending: declarations.filter(row => PENDING.has(row.status)).length,
      cleared: declarations.filter(row => row.status === 'released').length,
      assessedTotal: sum(assessed.map(row => row.assessment?.total)),
      paymentsTotal: sum(declarations.map(row => row.payment?.amount)),
      byCategory: aggregate(declarations, row => row.code ? `HS ${row.code.slice(0, 2)}` : 'غير مصنف'),
      byPort: aggregate(declarations, row => row.port || 'غير محدد'),
    };
  }

  function seedDeclarations(tariffs = []) {
    const demoRows = tariffs.filter(row => row.kind === 'demo');
    const defaults = {
      value: 18000, quantity: 4, freight: 1200, insurance: 300,
      product: 'معدات مكتبية', origin: 'الصين', port: 'ميناء الإسكندرية',
    };
    const queued = createDeclaration({
      ...defaults, code: demoRows[0]?.code ?? '', product: demoRows[0]?.label ?? defaults.product,
    }, tariffs);
    const exported = createDeclaration({
      ...defaults, code: '080510', product: 'برتقال طازج', origin: 'مصر', direction: 'export',
      value: 26400, port: 'ميناء دمياط',
    }, tariffs);
    const changes = createDeclaration({
      ...defaults, code: demoRows[1]?.code ?? '', product: demoRows[1]?.label ?? 'أجهزة صغيرة',
      origin: 'ألمانيا', port: 'ميناء بورسعيد',
    }, tariffs);
    const assessed = transition(exported, 'approve', { manualTotal: 0, note: 'تقدير يدوي لأغراض المحاكاة.' });
    return [
      queued,
      transition(changes, 'request_changes', { note: 'يرجى إرفاق بيان المواصفات الفنية.' }),
      transition(transition(assessed, 'pay'), 'release'),
    ];
  }

  const workflow = Object.freeze({ createDeclaration, estimate, seedDeclarations, statistics, transition });
  if (typeof module !== 'undefined' && module.exports) module.exports = workflow;
  else root.CustomsWorkflow = workflow;
})(globalThis);
