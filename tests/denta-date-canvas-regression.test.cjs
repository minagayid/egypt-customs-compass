'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname,'..',p),'utf8');

{
const fixture = (function () {
const module={exports:{}};
'use strict';
// Pure offline parser regression; no clinical interpretation, real records, DOM, or requests.
const cases=[
  {
    "text": "crown tooth 16 zirconia A2 due 5 January",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "crown 16 zirconia A2 due Jan 5",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "crown 16 zirconia A2 by 31 December",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-12-31",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 5 Jan. 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due September 6, 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-09-06",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due on 1 May 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-05-01",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 29 February 2028",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2028-02-29",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 31 February",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 by 30 Feb 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 29 February 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 0 January",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 5 Jan 1999",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 5/1",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "crown 16 zirconia A2 by Thursday",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-12-31",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 tomorrow",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-12-29",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 January",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 5 Jann",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown zirconia A2 due 16 January",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-16",
      "teeth": [],
      "rolled": true
    }
  },
  {
    "text": "crown 16 zirconia A2 due 5 Jan 2026",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-01-05",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due Dec. 28",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-12-28",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 15 September, 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-09-15",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown zirconia A2 due January 16",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-16",
      "teeth": [],
      "rolled": true
    }
  },
  {
    "text": "crown 16 zirconia A2 due 15 September,2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-09-15",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 5 January tooth 26",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16,
        26
      ],
      "rolled": true
    }
  },
  {
    "text": "crown zirconia A2 due 31 February",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "crown zirconia A2 due 32 January",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 2027-01-05",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due July 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown zirconia A2 due January 5 27",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 5 Jan 999",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 5 Jan 2101",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown zirconia A2 due 5 January",
    "opts": {
      "today": "2026-12-28",
      "numbering": "universal"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [],
      "rolled": true
    }
  },
  {
    "text": "crown zirconia A2 due 31 February",
    "opts": {
      "today": "2026-12-28",
      "numbering": "universal"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "crown zirconia A2 due 5 January, before 16 February",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "crown tooth 16 zirconia A2 by 5/1 and due 28 January",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "crown 16 zirconia A2 due 28 February and by Jan 20",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  }
];
function runTests(source) {
  const api=new Function('module',source+';return module.exports')({exports:{}});
  return cases.map(({text,opts,expected})=>{
    const r=api.readOrder(text,opts);
    const got={due:r.fields.due??null,teeth:r.teeth,
      rolled:r.warnings.some(w=>w.code==='date_next_year'),missingDue:r.missing.includes('due')};
    return {text,opts,expected,got,pass:got.due===expected.due&&
      JSON.stringify(got.teeth)===JSON.stringify(expected.teeth)&&got.rolled===expected.rolled&&got.missingDue===!expected.due};
  });
}
if(typeof module!=='undefined') module.exports={runTests};

return module.exports;
})();
for (const result of fixture.runTests(read('atlas-dentaloop/lab/lab-order-parse.js'))) {
  test('English named deadline / '+(result.name || result.text), () => assert.ok(result.pass, JSON.stringify(result)));
}
}

{
const fixture = (function () {
const module={exports:{}};
'use strict';
// Offline fictional administrative deadline parser regression. No actual cases,
// patient/clinical data, storage, network or treatment/design output are used.
const cases=[
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 فبراير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-02-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 مارس",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-03-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 أبريل",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-04-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 مايو",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-05-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 يونيو",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-06-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 يوليو",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-07-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 أغسطس",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-08-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 سبتمبر",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-09-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 أكتوبر",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-10-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 نوفمبر",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-11-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 ديسمبر",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-12-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد التسليم في ٥ يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 قبل ۳۱ ديسمبر",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-12-31",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم ٢٩ فبراير ٢٠٢٨",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2028-02-29",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 31 فبراير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد 29 فبراير 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 التسليم 16 يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-16",
      "teeth": [],
      "rolled": true
    }
  },
  {
    "text": "تاج زركونيا A2 التسليم 5 يناير",
    "opts": {
      "today": "2026-12-28",
      "numbering": "universal"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [],
      "rolled": true
    }
  },
  {
    "text": "تاج زركونيا A2 التسليم 31 فبراير",
    "opts": {
      "today": "2026-12-28",
      "numbering": "universal"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 موعد 5 يناير 27",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد 5 يناير 999",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد 5 يناير 2101",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 يناير 2026",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-01-05",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد يوليو 5",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-07-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 يونيه",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-06-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 يوليه",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-07-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد 5 يناير، 2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد 5 يناير،2027",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 التسليم 16 كانون الثاني",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 التسليم كانون الثاني 16",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 28 ينارير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 28",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5 يناير وموعد 28 فبراير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 due Jan 5 وموعد 28 فبراير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5/1 وموعد 28 فبراير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 قبل 5 يناير tooth 26",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16,
        26
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم 5/1",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 بكرة",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-12-29",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 التسليم الخميس",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-12-31",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 مَوْعِد 5 أُكْتُوبِر",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-10-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد 0 يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 التسليم 32 يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 موعد ينارير 28",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 موعد سن 16",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج A2 موعد زركونيا 28",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false,
      "material": "zirconia"
    }
  }
];
function runTests(source) {
  const api=new Function('module',source+';return module.exports')({exports:{}});
  return cases.map(({text,opts,expected})=>{
    const r=api.readOrder(text,opts);
    const got={due:r.fields.due??null,teeth:r.teeth,
      rolled:r.warnings.some(w=>w.code==='date_next_year'),missingDue:r.missing.includes('due'),
      material:r.fields.material??null};
    return {text,opts,expected,got,pass:got.due===expected.due&&
      JSON.stringify(got.teeth)===JSON.stringify(expected.teeth)&&got.rolled===expected.rolled&&
      got.missingDue===!expected.due&&(!expected.material||got.material===expected.material)};
  });
}
if(typeof module!=='undefined') module.exports={runTests};

return module.exports;
})();
for (const result of fixture.runTests(read('atlas-dentaloop/lab/lab-order-parse.js'))) {
  test('Arabic named deadline / '+(result.name || result.text), () => assert.ok(result.pass, JSON.stringify(result)));
}
}

{
const fixture = (function () {
const module={exports:{}};
'use strict';
// Synthetic-only administrative delivery-date parser regression, no real cases.
// Run with exact source string; no storage, medical advice, network or public action.
const cases=[
  {
    "text": "تاج سن 16 زركونيا A2 للتسليم ٥ يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 بالتسليم ٥ يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 فالتسليم ٥ يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 وللتسليم ٥ يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 لموعد ٥ يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 ٥ يناير التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 ٥ يناير للتسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 يناير ٥ موعد التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [
        16
      ],
      "rolled": true
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 ٣١ ديسمبر للتسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-12-31",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 ٢٩ فبراير ٢٠٢٨ للتسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2028-02-29",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 ٢٩ فبراير ٢٠٢٧ للتسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 ١٦ يناير التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2027-01-16",
      "teeth": [],
      "rolled": true
    }
  },
  {
    "text": "تاج زركونيا A2 ٣١ فبراير التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 ٥ يناير ٢٧ التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 ٥ يناير ٢٠٢٦ التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": "2026-01-05",
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 ٥ يناير التسليم و٢٨ فبراير موعد التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 للتسليم ٥ يناير و٢٨ فبراير موعد التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 due Jan 5 و٢٨ فبراير موعد التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 5/1 و٢٨ فبراير موعد التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 ٢٨ ينارير التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 ينارير ٢٨ التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 سن 16 التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 16 كانون الثاني التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 16 رمضان التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 للتسليم 16 رمضان",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 16 جمادى الأولى 1448 هـ التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 16 رمضان 1448هـ التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 للتسليم 16 يناير 2027 هجري",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 16 يناير 2027هـ التسليم",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج سن 16 زركونيا A2 5 يناير",
    "opts": {
      "today": "2026-12-28"
    },
    "expected": {
      "due": null,
      "teeth": [
        16
      ],
      "rolled": false
    }
  },
  {
    "text": "تاج زركونيا A2 ٥ يناير التسليم",
    "opts": {
      "today": "2026-12-28",
      "numbering": "universal"
    },
    "expected": {
      "due": "2027-01-05",
      "teeth": [],
      "rolled": true
    }
  },
  {
    "text": "تاج زركونيا A2 ٥ رمضان التسليم",
    "opts": {
      "today": "2026-12-28",
      "numbering": "universal"
    },
    "expected": {
      "due": null,
      "teeth": [],
      "rolled": false
    }
  }
];
function runTests(source) {
  const api=new Function('module',source+';return module.exports')({exports:{}});
  return cases.map(({text,opts,expected})=>{
    const r=api.readOrder(text,opts);
    const got={due:r.fields.due??null,teeth:r.teeth,
      rolled:r.warnings.some(w=>w.code==='date_next_year'),missingDue:r.missing.includes('due')};
    return {text,opts,expected,got,pass:got.due===expected.due&&
      JSON.stringify(got.teeth)===JSON.stringify(expected.teeth)&&got.rolled===expected.rolled&&got.missingDue===!expected.due};
  });
}
if(typeof module!=='undefined') module.exports={runTests};

return module.exports;
})();
for (const result of fixture.runTests(read('atlas-dentaloop/lab/lab-order-parse.js'))) {
  test('Arabic attached/trailing deadline / '+(result.name || result.text), () => assert.ok(result.pass, JSON.stringify(result)));
}
}

{
const fixture = (function () {
const module={exports:{}};
'use strict';
// Offline synthetic canvas coordinate fidelity only. No image file, anatomy,
// clinical accuracy inference, network or medical case; existing scale math unchanged.
function runTests(source,mathSource){
  const start=source.indexOf(source.includes("function rxImageSize(){")?"function rxImageSize(){":"function rxDraw(){");
  const end=source.indexOf("\nfunction rxPick(file){",start);
  if(start<0||end<0)throw Error('source shape');
  const mathStart=mathSource.indexOf("export function distancePx");
  const mathEnd=mathSource.indexOf("\n/* One decimal place",mathStart);
  if(mathStart<0||mathEnd<0)throw Error('math source shape');
  const helpers=mathSource.slice(mathStart,mathEnd).replaceAll('export function ','function ');
  const body=source.slice(start,end);
  function make(iw=1000,ih=501){
    return new Function(helpers+`
var calls=[],rect={left:40,top:30,width:520,height:261};
var g={clearRect(){},drawImage(){},beginPath(){},arc(x,y){calls.push(['arc',x,y])},fill(){},moveTo(x,y){calls.push(['move',x,y])},lineTo(x,y){calls.push(['line',x,y])},stroke(){}};
var canvas={hidden:true,width:300,height:150,getContext:()=>g,getBoundingClientRect:()=>rect};
var document={getElementById:()=>canvas};
var RX_MAX_W=520,RX={scaleFrom,measureMm};
var rx={img:{naturalWidth:${JSON.stringify(iw)},naturalHeight:${JSON.stringify(ih)}},points:[],knownMm:20,scale:null,cal:null,reading:null,k:1};
function rxSay(){}
`+body+`
return {rx,canvas,calls,draw:rxDraw,click:rxClick,
  rect(v){rect=v},clickAt(x,y){rxClick({currentTarget:canvas,clientX:x,clientY:y})},
  point(x,y){rxClick({currentTarget:canvas,clientX:rect.left+x*rect.width/rx.img.naturalWidth,clientY:rect.top+y*rect.height/rx.img.naturalHeight})}};
`)();
  }
  const result=[],near=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-8,
    ck=(name,fn)=>{try{result.push({name,pass:!!fn()})}catch(e){result.push({name,pass:false})}};
  ck('rounded backing canvas dimensions retained',()=>{const a=make();a.draw();return a.canvas.width===520&&a.canvas.height===261});
  ck('responsive shrink maps natural x/y with offset',()=>{const a=make();a.draw();a.rect({left:40,top:30,width:260,height:130.5});a.point(300,210);return near(a.rx.points[0].x,300)&&near(a.rx.points[0].y,210)});
  ck('desktop maps intrinsic coordinates',()=>{const a=make();a.draw();a.point(300,210);return near(a.rx.points[0].x,300)&&near(a.rx.points[0].y,210)});
  ck('nonuniform CSS scales map both axes independently',()=>{const a=make();a.draw();a.rect({left:23,top:71,width:400,height:100});a.point(700,320);return near(a.rx.points[0].x,700)&&near(a.rx.points[0].y,320)});
  ck('zoomed CSS box maps intrinsic coordinates',()=>{const a=make();a.draw();a.rect({left:70,top:10,width:780,height:391.5});a.point(300,210);return near(a.rx.points[0].x,300)&&near(a.rx.points[0].y,210)});
  ck('calibration points taken before and after resize share one basis',()=>{const a=make(1000,500);a.draw();a.point(100,200);a.rect({left:50,top:60,width:260,height:130});a.point(400,200);return near(a.rx.cal.px,300)&&near(a.rx.cal.mm,20)});
  ck('measurement after calibration at different CSS size shares same synthetic length',()=>{const a=make(1000,500);a.draw();a.point(100,200);a.point(400,200);a.rect({left:0,top:0,width:260,height:130});a.point(200,200);a.point(500,200);return near(a.rx.reading.px,300)&&near(a.rx.reading.mm,20)});
  ck('both within- and cross-resize marks use same x/y basis',()=>{const a=make(1000,500);a.draw();a.point(100,100);a.rect({left:10,top:20,width:260,height:100});a.point(400,100);a.rect({left:20,top:10,width:400,height:200});a.point(200,100);a.rect({left:5,top:5,width:600,height:90});a.point(500,100);return near(a.rx.cal.px,300)&&near(a.rx.reading.px,300)&&near(a.rx.reading.mm,20)});
  ck('overlay marker aligns to rounded backing x and y',()=>{const a=make();a.draw();a.rx.points=[{x:333,y:500}];a.draw();const arc=a.calls.filter(x=>x[0]==='arc').at(-1);return near(arc[1],333*520/1000)&&near(arc[2],500*261/501)});
  ck('overlay line endpoints align after canvas rounding',()=>{const a=make();a.draw();a.rx.points=[{x:100,y:50},{x:900,y:499}];a.draw();const line=a.calls.filter(x=>x[0]==='line').at(-1);return near(line[1],900*520/1000)&&near(line[2],499*261/501)});
  ck('zero width rect rejected',()=>{const a=make();a.draw();a.rect({left:40,top:30,width:0,height:260});a.clickAt(40,30);return a.rx.points.length===0});
  ck('zero height rect rejected',()=>{const a=make();a.draw();a.rect({left:40,top:30,width:260,height:0});a.clickAt(40,30);return a.rx.points.length===0});
  ck('infinite rect dimension rejected',()=>{const a=make();a.draw();a.rect({left:40,top:30,width:Infinity,height:260});a.clickAt(40,30);return a.rx.points.length===0});
  ck('nonfinite click rejected',()=>{const a=make();a.draw();a.clickAt(NaN,30);return a.rx.points.length===0});
  ck('outside left rejected',()=>{const a=make();a.draw();a.clickAt(39,30);return a.rx.points.length===0});
  ck('outside bottom rejected',()=>{const a=make();a.draw();a.clickAt(40,292);return a.rx.points.length===0});
  ck('hidden canvas rejected',()=>{const a=make();a.draw();a.canvas.hidden=true;a.clickAt(40,30);return a.rx.points.length===0});
  ck('zero backing width rejected',()=>{const a=make();a.draw();a.canvas.width=0;a.clickAt(40,30);return a.rx.points.length===0});
  ck('invalid image dimensions rejected',()=>{const a=make(0,501);a.draw();a.canvas.hidden=false;a.clickAt(40,30);return a.rx.points.length===0});
  ck('zero-length calibration refused by unchanged helper',()=>{const a=make();a.draw();a.point(100,100);a.point(100,100);return a.rx.cal===null});
  ck('edge maps to natural image extent',()=>{const a=make();a.draw();a.rect({left:5,top:7,width:250,height:120});a.clickAt(255,127);return near(a.rx.points[0].x,1000)&&near(a.rx.points[0].y,501)});
  ck('same CSS scale within calibration and measurement cancels in synthetic ratio',()=>{const a=make(1000,500);a.draw();a.rect({left:0,top:0,width:260,height:130});a.point(100,100);a.point(400,100);a.point(200,100);a.point(500,100);return near(a.rx.reading.mm,20)});
  ck('display width no longer changes the reported intrinsic pixel distance',()=>{const a=make(1000,500),b=make(1000,500);a.draw();b.draw();b.rect({left:0,top:0,width:520*208/300,height:260*208/300});a.point(100,100);a.point(400,100);b.point(100,100);b.point(400,100);return near(a.rx.cal.px,300)&&near(b.rx.cal.px,300)});
  return result;
}
if(typeof module!=='undefined') module.exports={runTests};

return module.exports;
})();
for (const result of fixture.runTests(read('atlas-dentaloop/lab/denta.js'),read('lib/dental/radiograph.mjs'))) {
  test('Canvas coordinate fidelity / '+(result.name || result.text), () => assert.ok(result.pass, JSON.stringify(result)));
}
}
