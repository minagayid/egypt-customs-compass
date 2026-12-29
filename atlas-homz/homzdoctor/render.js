// Shared presentation for the HomzDoctor case: the patient page and the clinic
// page render the same record, so what the clinician approves is exactly what
// the person sees.

import { disposition } from './disposition.mjs';
export const lang = (document.documentElement.lang || 'en').startsWith('ar') ? 'ar' : 'en';
// The correction form needs original entered units and bounds, not canonical
// bounds. Legacy records stored the original report bounds under low/high.
export function labFieldsForEdit(row) {
  const old = (row.note || '').split('+').includes('report-range');
  const ref = row.report_interval_input || row.report_interval || (old ? {low:row.low,high:row.high} : {});
  const marker = row.report_marker || /report-marks-(high|low)/.exec(row.note || '')?.[1];
  return {
    unit: String(row.given_unit ?? row.unit ?? ''),
    low: String(ref.low ?? ''), high: String(ref.high ?? ''),
    marker: marker === 'high' ? 'H' : marker === 'low' ? 'L' : '',
    ...(ref.unit && ref.unit !== (row.given_unit ?? row.unit ?? '') ? {refUnit:ref.unit} : {}),
  };
}


/* Which languages the case's words were in, when the fixed list could not read them. The server
   records {screened:false, reason:'language', languages:['fr']}; a case stored before that field
   existed carries no languages at all, and then the page keeps the sentence it already had. It
   never invents a reason it was not given. */
/* [the English name, the Arabic name]. A flat pair rather than nested tables: two tests in this
   suite slice the source at the translation table's own "en: {" and "ar: {" lines, and a nested
   table up here would move those marks. */
const LANGUAGE_NAMES = {
  en: ['English', 'الإنجليزي'],
  ar: ['Arabic', 'العربي'],
  es: ['Spanish', 'الإسباني'],
  de: ['German', 'الألماني'],
  fr: ['French', 'الفرنساوي'],
  ru: ['Russian', 'الروسي'],
  hi: ['Hindi', 'الهندي'],
  'zh-hans': ['Chinese', 'الصيني'],
};

export function unreadLanguages(triage) {
  const listed = triage && Array.isArray(triage.languages) ? triage.languages : [];
  return listed.filter((code) => code !== 'en' && code !== 'ar');
}

/* The server's reason in the reader's own language: "the words are in French, and this check
   reads English and Arabic only". Empty when the record does not say which languages, so the
   caller prints the older sentence rather than a reason nobody gave. */
export function notScreenedReason(triage, language) {
  const others = unreadLanguages(triage);
  if (!others.length) return '';
  const name = (code) => (LANGUAGE_NAMES[code] ? LANGUAGE_NAMES[code][language === 'ar' ? 1 : 0] : '(' + code + ')');
  const names = others.map(name);
  if (language === 'ar') {
    return 'إشارة محتملة للغة: ' + names.join(' و') + '؛ اللغة والمعنى مش متحقق منهم، والفحص فيه أنماط إنجليزي وعربي بس';
  }
  const list = names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  return 'possible language signal: ' + list + '; language and meaning are not verified, and this check contains English and Arabic patterns only';
}

/* One rule for every caller: a case is drawn as screened unless the server said it was not. A
   caller that forgets this option draws an unscreened case as screened, which is what the flag
   did on 25 December: the renderer supported it and no call site passed it. */
export function screenedFromTriage(triage) {
  return !(triage && triage.screened === false);
}

const T = {
  en: {
    appTitle: 'HomzDoctor',
    caseEyebrow: 'HomzDoctor · case',
    'age.0-1': '0–1', 'age.2-11': '2–11', 'age.12-17': '12–17', 'age.18-64': '18–64', 'age.65+': '65 and over',
    'sex.f': 'Female', 'sex.m': 'Male', 'sex.n': 'Rather not say',
    'dur.d1': 'Under 24 hours', 'dur.d2': '1–7 days', 'dur.d3': '1–4 weeks', 'dur.d4': 'Longer than a month',
    'onset.sudden': 'Suddenly', 'onset.gradual': 'Gradually',
    'sym.fever': 'Fever', 'sym.cough': 'Cough', 'sym.swelling': 'Swelling', 'sym.rash': 'Rash',
    'sym.dizzy': 'Dizziness', 'sym.vomit': 'Vomiting', 'sym.tired': 'Unusual tiredness',
    'miss.sex': 'Sex was not given', 'miss.onset': 'How it started was not given',
    'miss.symptoms': 'No other symptoms were listed', 'miss.triggers': 'What makes it worse or better was not given',
    'miss.meds': 'No medicines were listed', 'miss.allergies': 'Allergies were not recorded',
    'miss.history': 'Long-term conditions were not recorded', 'miss.labs': 'No lab values were attached',
    'miss.images': 'No photographs were attached',
    'flag.low': 'below interval', 'flag.high': 'above interval', 'flag.normal': 'inside interval', 'flag.unknown': 'not compared',
    'note.under-18': 'No interval applied: the table holds adult intervals only.',
    'note.unit-not-recognised': 'Unit not recognised, so this value was not compared.',
    'note.converted': 'Conversion to the usual unit was calculated.',
    'note.not-in-table': 'Not one of the values this page interprets. A clinician reads it.',
    'note.sex-range': 'Not compared: the interval depends on sex. Add the sex.',
    'note.report-range-invalid': 'Reference interval is incomplete or inconsistent; it was not compared.',
    'note.fasting-status-required': 'Fasting status was not specified or this is a non-fasting test. No default fasting interval was applied; use the original laboratory interval and clinician review.',
    'note.unit-required': 'Not compared: no unit was given with the value, and a number without its unit cannot be compared to an interval. Add the unit.',
    'note.report-range': 'Compared to the interval printed on the report itself.',
    'note.report-marks-high': 'The report marks this value high, and the interval applied here does not agree.',
    'note.report-marks-low': 'The report marks this value low, and the interval applied here does not agree.',
    sexF: 'Female', sexM: 'Male', 'interval.fasting': 'fasting',
    'med.matched': 'resolved', 'med.closest': 'closest candidate, not an exact match',
    'med.closestAlso': 'also considered: {names}', 'med.interactionExact': 'exact name: {name}',
    'med.interactionClosest': 'closest candidate: {name}',
    'med.not-found': 'not found in RxNav', 'med.unavailable': 'RxNav unreachable',
    'prov.intake': 'Form validated', 'prov.red-flags': 'Warning patterns checked', 'prov.labs': 'Lab values interpreted',
    'prov.red-flags-unread': 'Warning patterns not checked',
    'provUnreadSource': 'the words are not in a language this check reads',
    'prov.medicines': 'Medicine lookup', 'prov.medicines-lookup': 'Medicine lookup', 'prov.medicines-budget': 'Interaction check timing',
    'prov.medicines-deferred': 'Interaction check deferred', 'prov.medicines-late': 'Interaction check finished',
    'prov.storage': 'Case storage', 'prov.clinical-check': 'Clinical check', 'prov.clinical-narrowing': 'Clinical check narrowed',
    'prov.rxnav-name': 'Medicine name resolved',
    'prov.fda-label': 'Product label read', 'prov.fda-interactions': 'Label mentions checked', 'prov.images': 'Photographs stored',
    statusWaiting: 'Saved for review',
    statusApproved: 'Reviewed and approved by Mina Gayid, the clinician who owns this tool',
    statusCorrections: 'Mina Gayid, the clinician who owns this tool, has asked for corrections',
    statusDemo: 'Demonstration',
    'statusNote.demo': 'This case was prepared and shown in a demonstration, and it was not saved as a case in this site\'s storage. No case id exists, so it cannot be opened again, reviewed by a clinician, or deleted here.',
    demoRef: 'not stored',
    'statusNote.waiting': 'Your case is saved. No clinician is on call, so nobody will reply on this page. If you are worried, or it gets worse, contact a doctor or your local emergency number now. You can print this page and take it with you.',
    'statusNote.waitingEmergency': 'The case is saved, and it was flagged as an emergency when it was written. Do not wait for a review on this page: call the emergency number above, or go to the nearest emergency department now. You can print this page and take it with you.',
    'statusNote.approved': 'Mina Gayid, the clinician who owns this tool, has read this case and approved it as complete. His note is below. This is the product owner reviewing his own product, not an independent clinical validation.',
    'statusNote.corrections': 'Mina Gayid, the clinician who owns this tool, has read this case and listed what needs correcting. Fix those and send it back. This is the product owner reviewing his own product, not an independent clinical validation.',
    'statusNote.clinician.waiting': 'This case is waiting for your review. The person who sent it sees your decision and your note on their own case page.',
    'statusNote.clinician.waitingEmergency': 'This case was flagged as an emergency when it was written, and the person was told not to wait for a review. Read it now.',
    'statusNote.clinician.approved': 'You approved this case as complete. Your note is on the record.',
    'statusNote.clinician.corrections': 'You asked for corrections. The person sees the list on their own case page.',
    'statusNote.clinician.submitted': 'This case was sent for review and is waiting in the queue.',
    secPresentation: 'Presentation', secSymptoms: 'Symptoms', secMedicines: 'Medicines',
    secLabs: 'Lab values', secPhotos: 'Photographs', secMissing: 'What is still missing',
    secQuestions: 'Questions to bring to the visit', secProvenance: 'What this page did, and where it looked',
    secReview: 'Clinician review', secTriage: 'Emergency check', lDisposition: 'What this page decided',
    lAppointment: 'Appointment', lStory: 'In their words', noAppointment: 'No appointment given',
    triageEmergency: 'This was flagged as an emergency', triageUrgent: 'This was flagged as needing care today',
    /* The first line of the emergency card, which is read before anything under it.
       A label states what the system decided; a person holding the page needs to be
       told what to do with it. The chip in the clinic list keeps the label: it is a
       tag on a row there, not the line someone reads instead of the instructions. */
    triageEmergencyHeader: 'Treat this as an emergency',
    triageNone: 'No warning pattern was found in the words typed', triageRoutine: 'No warning pattern matched',
    /* The patient page has two states and no third: this looks urgent, or this was not checked.
       A line that says nothing was found reads as clearance, and a fixed list cannot give clearance.
       The clinic page keeps the pattern names; a clinician reading a record needs them. */
    triagePatientNotChecked: 'Not checked',
    patientNotCheckedNote: 'This was not checked as a medical assessment. The page can tell you when its fixed list of warning patterns finds an emergency. It cannot tell you that nothing is wrong, so treat this as unchecked rather than as reassurance. If you are worried, or it gets worse, contact a doctor or your local emergency number.',
    'sevClass.routinePatient': 'Not checked',
    recOtcPatient: 'The list below is general self-care information, not a prescription and not a decision about how serious this is: check it with a pharmacist, and come back if it gets worse.',
    provRoutinePatient: 'checked against the fixed list; that is not a medical assessment',
    // A third state. The screen reads English and Arabic only, so words in another language
    // were not checked, and saying "no pattern matched" about them is the page reassuring
    // somebody in a language it cannot read.
    triageNotScreened: 'Not screened: language not verified for this limited English/Arabic pattern check',
    triagePatternsNotScreened: 'Not checked: the language or meaning could not be verified',
    notScreenedNote: 'This limited English/Arabic warning-pattern check did not evaluate the input. Language and meaning were not verified. That is not reassurance or a clinical assessment: qualified human review is required. If anything here worries you, get help now.',
    triageCaveat: 'The check reads the words against a fixed list of warning patterns in Arabic and English. It is a prompt to seek care, not a diagnosis, it cannot catch everything, and a case with no flag is not a case that is safe.',
    lScreened: 'Screened at', lPatterns: 'Patterns matched',
    secAssessment: 'Clinical check', secDifferential: 'What a clinician will consider',
    secTests: 'Tests that would rule out the dangerous ones', lDangerous: 'dangerous if missed',
    lTestKind: 'Kind', lExcludes: 'Would rule out', lResult: 'What the result said',
    assessmentRaised: 'The results raised this case above the first reading, and the page follows the higher one: what came back still left something dangerous possible.',
    assessmentNote: 'This is drafted by a model from your words, for a clinician to review. It is not a diagnosis, it does not replace an examination, and nothing here is a prescription. The model\'s reading is a suggestion: the fixed warning-pattern check decides how urgent this is, and it can only raise that, never lower it. Photographs and scans are not read by the model. The check runs on a limited free daily allowance, and when that is used up the case stops at the warning-pattern check above.',    assessmentNote: 'This is drafted by a model from your words, for a clinician to review. It is not a diagnosis, it does not replace an examination, and nothing here is a prescription. The model\'s reading is a suggestion: the fixed warning-pattern check decides how urgent this is, and it can only raise that, never lower it. Photographs and scans are not read by the model. The check runs on a limited free daily allowance, and when that is used up the case stops at the warning-pattern check above.',
    /* The same card in the mode where nothing is stored. The stored sentence says the draft is for a
       clinician to review, and on a demonstration nobody will: the page says so itself, three lines
       above. So this one says what the draft is for and what this deployment does with it. */
    assessmentNoteDemo: 'This is drafted by a model from your words. This demonstration does not save the case in this site\'s storage, so nobody will review it here: the draft is what a clinician would read if the case were sent to one. It is not a diagnosis, it does not replace an examination, and nothing here is a prescription. The model\'s reading is a suggestion: the fixed warning-pattern check decides how urgent this is, and it can only raise that, never lower it. Photographs and scans are not read by the model.',
    assessmentRun: 'Run the clinical check', assessmentRunning: 'Reading the case…',
    assessmentOff: 'The clinical check is not set up on this deployment, so this case has only the fields you wrote and the lab readings. Nothing is missing from the case because of it.',
    assessmentNeedsCase: 'The clinical check runs on a stored case, so a clinician can read what it produced and answer it. This demonstration does not save the case, so it stops at the screening above and the handover sheet below.',
    // Why a model answer is sometimes missing, said on the page rather than left to be noticed. The
    // free daily allowance is shared with the rest of this site, so the model can be absent on a day
    // when nothing is wrong with the case in front of the reader.
    assessmentAllowance: 'The model does not always run. Its free daily allowance is small and shared with the rest of this site, and when it is used up this page answers from the fixed warning-pattern screen alone, which always runs. Nothing is lowered when the model is absent.',
    handoverTitle: 'Handover sheet', handoverTag: 'print this',
    handoverNote: 'The case on one sheet, for the visit. The clinician fills the fields below and signs.',
    handoverScreen: 'Screening', handoverRef: 'Case reference', handoverNoRef: 'none: this demonstration stored nothing',
    handoverClinician: 'For the clinician', handoverImpression: 'Impression or diagnosis',
    handoverMedicine: 'Medicine and dose', handoverInstructions: 'Instructions to the person',
    handoverFollowUp: 'Follow-up', handoverName: 'Name and registration', handoverSignature: 'Signature',
    handoverDate: 'Date', handoverRule: 'Not a prescription. Nothing here may be dispensed until a clinician has filled this in, signed it and approved the case.',
    handoverPrint: 'Print this sheet',
    assessmentQueued: 'The detailed reading is queued: the free daily allowance for the model is used up, so it has not run yet. The level below comes from the warning-pattern check, which always runs, and the reading fills in on the next attempt after the allowance resets. Nothing was lowered while it waits.',
    assessmentFloor: 'The level below comes from the warning-pattern check alone: this presentation matches a pattern that needs care now, so the page did not wait for a model and did not spend the allowance. The list is the patterns that matched, not a diagnosis.',
    assessmentFloorOnly: 'The detailed reading did not finish, so the level below comes from the fixed warning-pattern check alone, which always runs. Nothing here is a model reading, and nothing was lowered while it failed.',
    assessmentFailed: 'The clinical check did not finish, so nothing was added to this case. The case itself is saved.',
    assessmentTimedOut: 'The clinical check did not answer in time, so nothing was added to this case. The case itself is saved, and you can press the check again.',
    sendResults: 'Send the results back', resultsNote: 'Type what each result said, in your own words. The differential is narrowed from them, and a clinician sees both.',
    narrowedTitle: 'After the results', recommendation: 'What the next step looks like',
    recEmergency: 'Something dangerous is still possible. Go to the nearest emergency department now rather than waiting.',
    recPrescription: 'A medicine is needed and a clinician has to approve it before it reaches you. It is in their queue now.',
    recPrescriptionHeld: 'A medicine may be needed, and nothing is prescribed yet: a clinician has to open this case and decide first.',
    recOtc: 'Nothing dangerous is left in the list. What follows is general self-care information, not a prescription: check it with a pharmacist, and come back if it gets worse.',
    otcTitle: 'Usually safe to take', otcDose: 'Usual dose', otcSafety: 'Before you take it',
    rxTitle: 'Prescription', rxDraft: 'A clinician is reviewing this prescription. Nothing is released until they approve it.',
    rxApproved: 'Approved by a clinician', rxRejected: 'A clinician refused this prescription', rxReviewedBy: 'Reviewed by',
    rxEmpty: 'No prescription has been written for this case.',
    rxHeld: 'A clinician has to open this case before any prescription is prepared for it, because of how urgent it was screened.',
    'sevClass.emergency': 'Emergency', 'sevClass.urgent': 'Needs care today', 'sevClass.routine': 'No warning pattern matched',
    lConditions: 'conditions', callNow: 'Call 123', findNearby: 'Find the nearest emergency department',
    triageFromAssessment: 'The fixed warning-pattern check found none of its patterns in your words. The clinical check below read it as urgent, and this page follows the more cautious of the two.',
    placeLabel: 'Or type an area or a landmark', placeHint: 'Dokki, Giza', placeSubmit: 'Find the nearest',
    placeBad: 'Type an area or a landmark, at least two letters.',
    medicinesPending: 'The medicine check is running now. This line goes away when it finishes; if it stays, the check could not be completed and a pharmacist or the prescriber should check interactions themselves.',
    medicinesIncomplete: 'The medicine check did not finish, so interactions between these medicines are not confirmed. A pharmacist or the prescriber should check them.',
    medicinesLate: 'The medicine check finished after the case was sent, so these results are newer than the case.',
    otcWithheld: 'No medicine is named here, and no dose: your allergies and the medicines you take now are not both known yet, and a clinician has not opened this case. Ask a pharmacist or the clinician what is safe for you.',
    otcNotVerified: 'The medicine the model suggested is not on the list of over-the-counter medicines this tool can verify, so it is not shown and no dose is given. A clinician will review this case. Ask a pharmacist what is safe for you in the meantime.',
    /* The same fact in the mode where nothing is stored. The stored sentence promises a review, and
       on a demonstration that promise cannot be kept - the same page says three lines up that the
       case has no id and cannot be reviewed. A maybe would be worse than either: "may not be
       reviewed" is read as a yes by somebody who is frightened, so this says the true thing flatly. */
    otcNotVerifiedDemo: 'The medicine the model suggested is not on the list of over-the-counter medicines this tool can verify, so it is not shown and no dose is given. This demonstration does not save the case in this site\'s storage, so nobody will review it here. Ask a pharmacist what is safe for you right now.',
    assessmentEchoRefused: 'The reading came back describing something you did not say, so it is not shown. What is above is the fixed warning-pattern check, which reads your own words, and it still stands. Tell a clinician what you actually feel.',
    otcNeedsAnswers: 'One medicine is ready to show. Two answers come first, because the tool cannot know them:',
    otcAskAllergies: 'Your allergies',
    otcAskMedicines: 'The medicines you take now',
    reviewerIsOwner: 'Mina Gayid, the clinician who owns this tool, reviews the cases on this deployment, and no reviewer account has been appointed yet. A reviewer account, when one is, is checked against its licence before it can act: it reads what was released and can veto it, and it cannot release a case in place of the doctor.',
    decisionsTitle: 'Decisions waiting for you',
    decisionsLead: 'Questions about how this tool behaves, which only a clinician can answer.',
    decisionsAnswered: 'Answered',
    decisionsChoose: 'Choose one',
    decisionsNote: 'Why (optional)',
    decisionsSave: 'Record this answer',
    decisionsSaved: 'Recorded. It is kept with your name and the time.',
    decisionsNone: 'Nothing is waiting for a decision.',
    notReviewer: 'You are signed in, but this page belongs to the reviewing doctor. Nothing here is yours to approve.',
    notReviewerLink: 'Go to your own cases',
    lTest: 'Test', lAge: 'Age band', lSex: 'Sex', lMain: 'Main concern', lDuration: 'Going on for', lSeverity: 'How bad, 0 to 10',
    lOnset: 'How it started', lWorse: 'Worse with', lBetter: 'Better with', lMeds: 'Medicines listed',
    lAllergy: 'Allergies', lHistory: 'Long-term conditions', lValue: 'Value', lInterval: 'Interval applied', lRead: 'Reading',
    lSource: 'Source', lWhen: 'When', lResult: 'Result', lStep: 'Step', lReviewer: 'Reviewed by',
    lDecision: 'Decision', lNote: 'Note', lCorrections: 'What needs correcting', lOriginal: 'Original', lRevision: 'Revision',
    none: 'None given', notGiven: 'Not given', yes: 'Yes', no: 'No',
    approved: 'Approved', corrections: 'Corrections requested', interactionWarn: 'The product label names the other medicine',
    adultIntervals: 'Adult reference intervals, as published in standard laboratory references. The laboratory that ran the test publishes the interval that governs this report.',
    notDiagnosis: 'This page reads what you write, flags warning patterns, and prepares a case with a list of possibilities and the tests that would rule out the dangerous ones. That is decision support, not a diagnosis: it can be wrong, it does not examine you, and no medicine reaches you without a clinician approving it. It is not a certified medical device.',
    preparedAt: 'Prepared', caseRef: 'Case', photosNote: 'Stored with the case and shown to the clinician who reviews it.',
    labName: 'Test name', labValue: 'Value', unit: 'Unit',
    labRefToggle: 'Range printed on the report', labRef: 'Lowest', labRefHigh: 'Highest', labRefUnit: 'Range unit (if different)',
    labMarker: 'Report says',
    labImport: 'Read a lab report',
    labImportHint: 'A PDF, a photo or a scan, a text file, or the pasted report. It is read on this device and nothing is uploaded. A photo downloads the reader once, about 7 MB.',
    labImportPick: 'Choose a lab report',
    labImportPaste: 'Or paste the report text here',
    labImportRun: 'Read it',
    labImportReading: 'Reading…',
    labImportFound: '{n} rows read. Check them before you add them.',
    labImportUnread: '{n} line(s) looked like a result and were not read. Type them in by hand if they matter:',
    labImportAdd: 'Add these rows',
    labImportAdded: '{n} rows added to the form.',
    labImportFull: 'The form takes {max} rows, so {n} were added and {rest} were left out.',
    labImportOverflow: 'The form takes {max} rows. {n} more line(s) were read and did not fit, so they are not added:',
    labFormFull: 'The form already has {max} rows, which is the most it takes. Remove one to add another.',
    labImportNone: 'No lab rows were found in that file. Type the values instead.',
    labImportScan: 'That PDF is a scan with no text in it. Type the values, or attach a photo of the report.',
    labOcrDownload: 'Fetching the reader, about 7 MB, once. It stays in this browser.',
    labOcrPreparing: 'Preparing the picture…',
    labOcrReading: 'Reading the report…',
    labOcrNone: 'No test rows were found in that picture. Type the values instead.',
    labOcrFill: 'read this number yourself',
    labOcrLow: 'the reader was unsure of this number, so it is left for you',
    labOcrMissing: 'this number could not be found in the picture, so it is left for you',
    labOcrNothing: 'Every number in that report still needs filling in.',
    labReferenceUnresolved: 'A printed reference interval is detached or conflicts with another. Check the source and enter the corrected rows manually.',
    labOcrUnresolved: '{n} row(s) still need source review. Fill the blank values before adding the rows.',
    labOcrShotAlt: 'the report you chose, as the reader saw it',
    labOcrCropAlt: 'the cell this number was read from',
    labRefHint: 'Only when the report prints its own interval or marks the value H or L. The printed interval wins over the usual one.',
    'field.main': 'Main concern', 'field.duration': 'How long', 'field.severity': 'Severity',
    'field.onset': 'How it started', 'field.symptoms': 'Symptoms', 'field.meds': 'Medicines',
    'field.allergies': 'Allergies', 'field.history': 'Long-term conditions', 'field.labs': 'Lab values',
    'field.images': 'Photographs', 'field.other': 'Something else',
    labValueBad: 'That value is not a number. Write it as it appears on the report, for example 12.5, or leave it empty.',
    exampleNote: 'An example is filled in. Change anything you like, and it is your case once you press Prepare.',
    detailsGiven: '{filled} of {total} details given',
    storyTruncated: 'That is longer than the 4,000 characters one case holds. The first 4,000 are kept and the case is marked as shortened, so a clinician knows the note is not all of what you wrote.',
    storyCount: '{n} of {max} characters',
    'cases.title': 'Your cases on this device',
    'cases.note': 'Kept on this device only, up to {max}. Deleting one case deletes it on the server too; removing the list here does not.',
    'cases.show': 'Show the cases', 'cases.hide': 'Hide the cases',
    demoNotice: 'Demonstration: this case was prepared and shown, and it was not saved as a case in this site\'s storage.',
    'cases.draftOpened': 'Your earlier draft is in the form now. Nothing has been sent.',
    'cases.draftUnreadable': 'That draft could not be read, so the form was left as it was. It is still on this device.',
    'cases.clear': 'Remove the cases from this device',
    'cases.clearArmed': 'Tap again. This removes the list, the case this page reopens by itself, and any draft, from this device only. Nothing is deleted on the server.',
    'cases.cleared': 'Removed from this device. Nothing was deleted on the server.',
    'cases.open': 'Open', 'cases.delete': 'Delete',
    'cases.deleteArmed': 'Tap again to delete',
    'cases.deleting': 'Deleting…',
    'cases.deleted': 'Deleted from the server.',
    'cases.gone': 'It was already gone from the server, so it is off the list.',
    'cases.kept': 'The server did not confirm the delete, so the case is still listed.',
  },
  ar: {
    appTitle: 'HomzDoctor',
    caseEyebrow: 'HomzDoctor · حالة',
    'age.0-1': '0‎–‎1', 'age.2-11': '2‎–‎11', 'age.12-17': '12‎–‎17', 'age.18-64': '18‎–‎64', 'age.65+': '65 وأكتر',
    'sex.f': 'أنثى', 'sex.m': 'ذكر', 'sex.n': 'مش عايز أقول',
    'dur.d1': 'أقل من 24 ساعة', 'dur.d2': 'من يوم لأسبوع', 'dur.d3': 'من أسبوع لأربع أسابيع', 'dur.d4': 'أكتر من شهر',
    'onset.sudden': 'مرة واحدة', 'onset.gradual': 'بالراحة',
    'sym.fever': 'سخونية', 'sym.cough': 'كحة', 'sym.swelling': 'تورم', 'sym.rash': 'طفح',
    'sym.dizzy': 'دوخة', 'sym.vomit': 'ترجيع', 'sym.tired': 'تعب غير معتاد',
    'miss.sex': 'النوع مش مكتوب', 'miss.onset': 'بداية الشكوى مش مكتوبة',
    'miss.symptoms': 'مفيش أعراض تانية مذكورة', 'miss.triggers': 'إيه اللي بيزيد أو بيخف مش مكتوب',
    'miss.meds': 'مفيش أدوية مذكورة', 'miss.allergies': 'الحساسية مش مسجّلة',
    'miss.history': 'الأمراض المزمنة مش مسجّلة', 'miss.labs': 'مفيش تحاليل مرفقة',
    'miss.images': 'مفيش صور مرفقة',
    'flag.low': 'أقل من المدى', 'flag.high': 'أعلى من المدى', 'flag.normal': 'جوه المدى', 'flag.unknown': 'مش متقارن',
    'note.under-18': 'مفيش مدى متطبّق: الجدول فيه مديات الكبار بس.',
    'note.unit-not-recognised': 'الوحدة مش معروفة، فالرقم ده مش اتقارن.',
    'note.converted': 'تم حساب التحويل إلى الوحدة المعتادة.',
    'note.not-in-table': 'مش من القيم اللي الصفحة بتفسّرها. الدكتور هو اللي يقراها.',
    'note.sex-range': 'مش اتقارن: المدى بيعتمد على النوع. ضيف النوع.',
    'note.report-range-invalid': 'المدى المرجعي ناقص أو مش متسق؛ الرقم ده مش اتقارن.',
    'note.fasting-status-required': 'الصيام غير محدد أو التحليل غير صائم. لم يُستخدم مدى الصيام الافتراضي؛ راجع مدى المعمل الأصلي والطبيب.',
    'note.unit-required': 'مش اتقارن: الرقم مش مكتوب معاه الوحدة، والرقم من غير وحدته مش ينفع يتقارن بمدى. اكتب الوحدة.',
    'note.report-range': 'اتقارن بالمدى اللي مطبوع على التقرير نفسه.',
    'note.report-marks-high': 'التقرير معلّم القيمة دي عالية، والمدى اللي اتطبّق هنا مش متفق.',
    'note.report-marks-low': 'التقرير معلّم القيمة دي واطية، والمدى اللي اتطبّق هنا مش متفق.',
    sexF: 'أنثى', sexM: 'ذكر', 'interval.fasting': 'صايم',
    'med.matched': 'اتعرّف عليه', 'med.closest': 'أقرب احتمال، مش تطابق بالظبط',
    'med.closestAlso': 'الاحتمالات التانية: {names}', 'med.interactionExact': 'الاسم بالظبط: {name}',
    'med.interactionClosest': 'أقرب احتمال: {name}',
    'med.not-found': 'مش موجود في RxNav', 'med.unavailable': 'RxNav مش متاح',
    'prov.intake': 'الاستمارة اتأكدت', 'prov.red-flags': 'اتفحصت أنماط الإنذار', 'prov.labs': 'التحاليل اتفسّرت',
    'prov.red-flags-unread': 'أنماط الإنذار ما اتفحصتش',
    'provUnreadSource': 'الكلام مش باللغة اللي الفحص بيقراها',
    'prov.medicines': 'بحث الأدوية', 'prov.medicines-lookup': 'بحث الأدوية', 'prov.medicines-budget': 'وقت فحص التفاعلات',
    'prov.medicines-deferred': 'فحص التفاعلات مؤجل', 'prov.medicines-late': 'فحص التفاعلات خلص',
    'prov.storage': 'تخزين الحالة', 'prov.clinical-check': 'الفحص السريري', 'prov.clinical-narrowing': 'الفحص السريري ضيّق الاحتمالات',
    'prov.rxnav-name': 'اسم الدواء اتعرّف عليه',
    'prov.fda-label': 'نشرة الدواء اتقرت', 'prov.fda-interactions': 'اتفحص ذكر الدوا التاني', 'prov.images': 'الصور اتخزنت',
    statusWaiting: 'اتحفظت للمراجعة',
    statusApproved: 'مينا جايد، الدكتور اللي صاحب الأداة دي، راجعها واعتمدها',
    statusCorrections: 'مينا جايد، الدكتور اللي صاحب الأداة دي، طلب تصحيحات',
    statusDemo: 'عرض تجريبي',
    'statusNote.demo': 'الحالة دي اتجهزت واتعرضت في عرض تجريبي، ومااتحفظتش كحالة في تخزين الموقع. مفيش رقم حالة، فمش ممكن تتفتح تاني ولا دكتور يراجعها ولا تتشال من هنا.',
    demoRef: 'مش متخزنة',
    'statusNote.waiting': 'الحالة اتحفظت. مفيش دكتور متاح دلوقتي، يعني محدش هيرد هنا. لو قلقان أو الحالة بتزيد، كلّم دكتور أو اتصل بالإسعاف دلوقتي. تقدر تطبع الصفحة وتاخدها معاك.',
    'statusNote.waitingEmergency': 'الحالة اتحفظت، واتحط عليها علامة طارئ وقت ما اتكتبت. ما تستناش مراجعة هنا: اتصل بالرقم اللي فوق أو روح أقرب استقبال طوارئ دلوقتي. تقدر تطبع الصفحة وتاخدها معاك.',
    'statusNote.approved': 'مينا جايد، الدكتور اللي صاحب الأداة دي، قرا الحالة واعتمدها كاملة. ملاحظته تحت. ده صاحب المنتج بيراجع منتجه، مش تحقق إكلينيكي مستقل.',
    'statusNote.corrections': 'مينا جايد، الدكتور اللي صاحب الأداة دي، قرا الحالة وكتب اللي محتاج تصحيح. صحّحه وابعتها تاني. ده صاحب المنتج بيراجع منتجه، مش تحقق إكلينيكي مستقل.',
    'statusNote.clinician.waiting': 'الحالة دي مستنية مراجعتك. اللي بعتها بيشوف قرارك وملاحظتك على صفحة حالته.',
    'statusNote.clinician.waitingEmergency': 'الحالة دي اتعلّم عليها طارئ وقت ما اتكتبت، واللي بعتها اتقاله ما يستناش مراجعة. اقراها دلوقتي.',
    'statusNote.clinician.approved': 'انت اعتمدت الحالة دي كاملة. ملاحظتك على السجل.',
    'statusNote.clinician.corrections': 'انت طلبت تصحيحات. اللي بعتها بيشوف القايمة على صفحة حالته.',
    'statusNote.clinician.submitted': 'الحالة دي اتبعتت للمراجعة ومستنية في الطابور.',
    secPresentation: 'العرض', secSymptoms: 'الأعراض', secMedicines: 'الأدوية',
    secLabs: 'التحاليل', secPhotos: 'الصور', secMissing: 'اللي لسه ناقص',
    secQuestions: 'أسئلة تاخدها معاك للزيارة', secProvenance: 'الصفحة عملت إيه، وبصّت فين',
    secReview: 'مراجعة الدكتور', secTriage: 'فحص الطوارئ', lDisposition: 'الصفحة قررت إيه',
    lAppointment: 'الموعد', lStory: 'بكلامه', noAppointment: 'مفيش موعد مكتوب',
    triageEmergency: 'اتحط عليه علامة طارئ', triageUrgent: 'اتحط عليه علامة محتاج رعاية النهاردة',
    triageEmergencyHeader: 'اتعامل مع الحالة دي كطارئ',
    triageNone: 'مفيش كلمة إنذار اتلقت في الكلام المكتوب', triageRoutine: 'مفيش نمط إنذار اتطابق',
    // Written as Arabic: the patient page has two states, and this is the second one.
    triagePatientNotChecked: 'ما اتفحصش',
    patientNotCheckedNote: 'دي مش فحص طبي. الصفحة تقدر تقولك لما قايمة علامات الإنذار الثابتة تلاقي حاجة طارئة، لكنها ما تقدرش تقولك إن مفيش حاجة. اعتبرها مش متفحصة، مش تطمين. لو قلقان أو الحالة زادت، كلّم دكتور أو رقم الطوارئ.',
    'sevClass.routinePatient': 'ما اتفحصش',
    recOtcPatient: 'اللي تحت ده معلومات رعاية عامة، مش روشتة ومش حكم على خطورة الحالة: راجعه مع صيدلي، وارجع لو الحالة زادت.',
    provRoutinePatient: 'اتفحص على القايمة الثابتة، وده مش فحص طبي',
    triageNotScreened: 'ما اتفحصتش: اللغة مش متحقق منها للفحص المحدود بأنماط إنجليزي وعربي',
    triagePatternsNotScreened: 'ما اتفحصش: اللغة أو المعنى مش متحقق منهم',
    notScreenedNote: 'الفحص المحدود لأنماط الإنذار بالإنجليزي والعربي ما فحصش المدخل ده. اللغة والمعنى مش متحقق منهم. ده مش طمأنة أو تقييم طبي؛ لازم مراجعة من مختص. لو في حاجة هنا مقلقاك، اطلب مساعدة دلوقتي.',
    triageCaveat: 'الفحص بيدوّر على كلمات معيّنة في قايمة ثابتة بالعربي والإنجليزي. ده تنبيه إنك تدور على رعاية، مش تشخيص، ومش بيمسك كل حاجة، والحالة اللي من غير تنبيه مش معناها إنها سليمة.',
    lScreened: 'اتفحصت', lPatterns: 'كلمات اتلقت',
    secAssessment: 'الفحص السريري', secDifferential: 'اللي الدكتور هيفكر فيه',
    secTests: 'تحاليل وأشعة تستبعد الأخطر', lDangerous: 'خطر لو اتأخر',
    lTestKind: 'النوع', lExcludes: 'بيستبعد', lResult: 'النتيجة قالت إيه',
    assessmentRaised: 'النتايج رفعت الحالة فوق القراءة الأولى، والصفحة بتمشي على الأعلى: اللي رجع لسه سايب احتمال حاجة خطرة.',
    assessmentNote: 'ده مكتوب بموديل من كلامك، عشان دكتور يراجعه. مش تشخيص، ومش بديل عن الكشف، ومفيش هنا روشتة. قراية الموديل اقتراح: الفحص الثابت للكلمات هو اللي بيحدد الاستعجال، وبيرفعه بس، وما بينزّلوش أبدًا. الصور والأشعة الموديل مش بيقراها. الفحص شغال على رصيد مجاني محدود في اليوم، ولما يخلص الحالة بتوقف عند فحص الكلمات اللي فوق.',    assessmentNote: 'ده مكتوب بموديل من كلامك، عشان دكتور يراجعه. مش تشخيص، ومش بديل عن الكشف، ومفيش هنا روشتة. قراية الموديل اقتراح: الفحص الثابت للكلمات هو اللي بيحدد الاستعجال، وبيرفعه بس، وما بينزّلوش أبدًا. الصور والأشعة الموديل مش بيقراها. الفحص شغال على رصيد مجاني محدود في اليوم، ولما يخلص الحالة بتوقف عند فحص الكلمات اللي فوق.',
    // Written as Arabic: on a demonstration nobody is going to look at this case, and it says so.
    assessmentNoteDemo: 'ده مكتوب بموديل من كلامك. العرض التجريبي ده مش بيحفظ الحالة في تخزين الموقع، فمحدش هيراجعها هنا: المسودة دي هي اللي دكتور هيقراها لو الحالة اتبعتت لحد. مش تشخيص، ومش بديل عن الكشف، ومفيش هنا روشتة. قراية الموديل اقتراح: الفحص الثابت للكلمات هو اللي بيحدد الاستعجال، وبيرفعه بس، وما بينزّلهوش أبدًا. الصور والأشعة مش بتتقرا بالموديل.',
    assessmentRun: 'شغّل الفحص السريري', assessmentRunning: 'بيقرا الحالة…',
    assessmentOff: 'الفحص السريري مش متظبط على النسخة دي، فالحالة فيها بس اللي انت كتبته وقراءة التحاليل. مفيش حاجة ناقصة في الحالة بسبب كده.',
    assessmentNeedsCase: 'الفحص السريري بيشتغل على حالة متخزّنة، عشان الدكتور يقرا اللي طلع منها ويرد عليه. النسخة دي مش بتخزّن الحالة، فبتوقف عند الفحص اللي فوق والورقة اللي تحت.',
    assessmentAllowance: 'الموديل مش بيشتغل دايمًا. رصيده المجاني اليومي صغير ومشترك مع باقي الموقع، ولما يخلص الصفحة دي بترد من فحص الكلمات الثابت بس، وهو شغال دايمًا. مفيش حاجة بتتخفض لما الموديل يغيب.',
    handoverTitle: 'ورقة الزيارة', handoverTag: 'اطبعها',
    handoverNote: 'الحالة في ورقة واحدة، تاخدها معاك للزيارة. الدكتور بيكمّل الخانات اللي تحت ويمضي.',
    handoverScreen: 'الفحص', handoverRef: 'رقم الحالة', handoverNoRef: 'مفيش: النسخة دي مش بتخزّن حاجة',
    handoverClinician: 'للدكتور', handoverImpression: 'الانطباع أو التشخيص',
    handoverMedicine: 'الدوا والجرعة', handoverInstructions: 'تعليمات للمريض',
    handoverFollowUp: 'المتابعة', handoverName: 'الاسم ورقم التسجيل', handoverSignature: 'التوقيع',
    handoverDate: 'التاريخ', handoverRule: 'دي مش روشتة. مفيش حاجة تتصرف من الورقة دي قبل ما الدكتور يكمّلها ويمضيها ويعتمد الحالة.',
    handoverPrint: 'اطبع الورقة',
    assessmentQueued: 'القراية التفصيلية في الانتظار: الرصيد المجاني اليومي للموديل خلص، فما اشتغلش لسه. المستوى اللي تحت جاي من فحص الكلمات الثابت، وهو شغال دايمًا، والقراية بتتضاف أول محاولة بعد ما الرصيد يتجدد. مفيش حاجة اتخفضت وهي مستنية.',
    assessmentFloor: 'المستوى اللي تحت جاي من فحص الكلمات لوحده: الوصف بيطابق نمط محتاج رعاية فورية، فالصفحة ما استنتش موديل وما صرفتش من الرصيد. القايمة دي هي الأنماط اللي اتطابقت، مش تشخيص.',
    assessmentFloorOnly: 'القراية التفصيلية ما كملتش، فالمستوى اللي تحت جاي من فحص الكلمات الثابت لوحده، وهو شغال دايمًا. مفيش هنا قراية موديل، ومفيش حاجة اتخفضت وهو بيفشل.',
    assessmentFailed: 'الفحص السريري ما كملش، فمفيش حاجة اتضافت للحالة. الحالة نفسها محفوظة.',
    assessmentTimedOut: 'الفحص السريري ما ردش في الوقت المتوقع، فمفيش حاجة اتضافت للحالة. الحالة نفسها محفوظة، وتقدر تدوس على الفحص تاني.',
    sendResults: 'ابعت النتايج', resultsNote: 'اكتب كل نتيجة قالت إيه بكلامك. الترشيح بيتضيّق على أساسها، والدكتور بيشوف الاتنين.',
    narrowedTitle: 'بعد النتايج', recommendation: 'الخطوة الجاية شكلها إيه',
    recEmergency: 'لسه في احتمال خطر. روح أقرب استقبال طوارئ دلوقتي بدل ما تستنى.',
    recPrescription: 'محتاج دوا، ودكتور لازم يعتمده قبل ما يوصلك. الحالة في طابوره دلوقتي.',
    recPrescriptionHeld: 'ممكن تحتاج دوا، ومفيش حاجة اتكتبت لسه: دكتور لازم يفتح الحالة ويقرر الأول.',
    recOtc: 'مفيش حاجة خطرة فاضلة في القايمة. اللي جاي معلومة عامة للرعاية الذاتية، مش روشتة: راجعها مع صيدلي، وارجع لو الحالة زادت.',
    otcTitle: 'غالبًا آمن', otcDose: 'الجرعة المعتادة', otcSafety: 'قبل ما تاخده',
    rxTitle: 'الروشتة', rxDraft: 'دكتور بيراجع الروشتة دي. مفيش حاجة بتطلع لحد ما يعتمدها.',
    rxApproved: 'دكتور اعتمدها', rxRejected: 'دكتور رفض الروشتة دي', rxReviewedBy: 'راجعها',
    rxEmpty: 'مفيش روشتة مكتوبة للحالة دي.',
    rxHeld: 'دكتور لازم يفتح الحالة الأول قبل ما تتكتب أي روشتة، بسبب درجة الاستعجال اللي اتفحصت بيها.',
    'sevClass.emergency': 'طارئ', 'sevClass.urgent': 'محتاج رعاية النهاردة', 'sevClass.routine': 'مفيش نمط إنذار',
    lConditions: 'احتمالات', callNow: 'اتصل بـ123', findNearby: 'أقرب استقبال طوارئ فين',
    triageFromAssessment: 'الفحص الثابت للكلمات ما لقاش أي نمط من عنده. الفحص السريري تحت قراها مستعجلة، والصفحة بتمشي على الأكثر حذرًا من الاتنين.',
    placeLabel: 'أو اكتب المنطقة أو علامة قريبة', placeHint: 'الدقي، الجيزة', placeSubmit: 'دوّر على الأقرب',
    placeBad: 'اكتب المنطقة أو علامة قريبة، حرفين على الأقل.',
    medicinesPending: 'مراجعة الأدوية شغالة دلوقتي. السطر ده بيختفي لما تخلص؛ ولو فضل، يبقى المراجعة ما كملتش والصيدلي أو الدكتور لازم يراجع التداخلات بنفسه.',
    medicinesIncomplete: 'مراجعة الأدوية ما كملتش، فالتفاعلات بين الأدوية دي مش متأكدين منها. الصيدلي أو الدكتور لازم يراجعوها.',
    medicinesLate: 'مراجعة الأدوية كملت بعد ما الحالة اتبعتت، فالنتايج دي أحدث من الحالة.',
    otcWithheld: 'مفيش دوا مكتوب هنا ولا جرعة: الحساسية والأدوية اللي بتاخدها مش معروفين الاتنين، ومفيش دكتور فتح الحالة. اسأل صيدلي أو الدكتور إيه الآمن ليك.',
    otcNotVerified: 'الدوا اللي الموديل اقترحه مش موجود في قايمة الأدوية اللي بتتصرف من غير روشتة واللي الأداة دي تقدر تتأكد منها، فمش مكتوب هنا ومفيش جرعة. الحالة هتروح لدكتور يراجعها. في الوقت ده اسأل صيدلي إيه الآمن ليك.',    otcNotVerified: 'الدوا اللي الموديل اقترحه مش موجود في قايمة الأدوية اللي بتتصرف من غير روشتة واللي الأداة دي تقدر تتأكد منها، فمش مكتوب هنا ومفيش جرعة. الحالة هتروح لدكتور يراجعها. في الوقت ده اسأل صيدلي إيه الآمن ليك.',
    // Written as Arabic rather than translated word for word: the demonstration keeps nothing, so
    // nobody is going to look at this case, and it says that in the words a person would use.
    otcNotVerifiedDemo: 'الدوا اللي الموديل اقترحه مش في قايمة الأدوية اللي بتتصرف من غير روشتة واللي الأداة دي بتتأكد منها، فمش بنعرضه ومش بنكتب جرعة. العرض التجريبي ده مش بيحفظ الحالة في تخزين الموقع، فمحدش هيراجعها هنا. اسأل صيدلي إيه الآمن ليك دلوقتي.',
    assessmentEchoRefused: 'القراءة رجعت بتوصف حاجة إنت ماقولتهاش، فمش بنعرضها. اللي فوق هو فحص العلامات الثابت، وهو بيقرا كلامك إنت، ولسه شغال. قول للدكتور إنت حاسس بإيه بالظبط.',
    otcNeedsAnswers: 'في دوا جاهز يظهر. بس قبله سؤالين، لأن الأداة مش بتعرفهم:',
    otcAskAllergies: 'الحساسية عندك',
    otcAskMedicines: 'الأدوية اللي بتاخدها دلوقتي',
    reviewerIsOwner: 'على النسخة دي اللي بيراجع الحالات هو صاحب الأداة، ومفيش حساب مراجع متعيّن لسه. حساب المراجع، لما يتعيّن، بيتفحص ترخيصه قبل ما يشتغل: بيقرا اللي اتعتمد ويقدر يوقفه، ومش بيقدر يعتمد حالة مكان الدكتور.',
    decisionsTitle: 'قرارات مستنية منك',
    decisionsLead: 'أسئلة عن طريقة شغل الأداة، ومحدش غير الدكتور يقدر يجاوبها.',
    decisionsAnswered: 'اتجاوب',
    decisionsChoose: 'اختار واحد',
    decisionsNote: 'ليه (اختياري)',
    decisionsSave: 'سجّل الإجابة',
    decisionsSaved: 'اتسجلت، ومعاها اسمك والوقت.',
    decisionsNone: 'مفيش حاجة مستنية قرار.',
    notReviewer: 'انت مسجل دخول، بس الصفحة دي بتاعة الدكتور اللي بيراجع. مفيش حاجة هنا بتخصك توافق عليها.',
    notReviewerLink: 'روح لحالاتك',
    lTest: 'التحليل', lAge: 'الفئة العمرية', lSex: 'النوع', lMain: 'الشكوى الأساسية', lDuration: 'بقالها قد إيه', lSeverity: 'شدتها من 0 لـ10',
    lOnset: 'بدأت إزاي', lWorse: 'بتزيد مع', lBetter: 'بتخف مع', lMeds: 'الأدوية المذكورة',
    lAllergy: 'الحساسية', lHistory: 'أمراض مزمنة', lValue: 'القيمة', lInterval: 'المدى المتطبّق', lRead: 'القراءة',
    lSource: 'المصدر', lWhen: 'الوقت', lResult: 'النتيجة', lStep: 'الخطوة', lReviewer: 'راجعها',
    lDecision: 'القرار', lNote: 'ملاحظة', lCorrections: 'اللي محتاج تصحيح', lOriginal: 'الأصلي', lRevision: 'النسخة',
    none: 'مفيش', notGiven: 'مش مكتوب', yes: 'أيوه', no: 'لأ',
    approved: 'معتمدة', corrections: 'مطلوب تصحيح', interactionWarn: 'نشرة الدواء بتذكر الدوا التاني',
    adultIntervals: 'مديات مرجعية للكبار، زي ما هي منشورة في المراجع المعملية المعتادة. المعمل اللي عمل التحليل هو اللي مداه هو الحاكم في التقرير ده.',
    notDiagnosis: 'الصفحة دي بتقرا اللي بتكتبه، وبتنبّه على كلمات الإنذار، وبتجهّز حالة فيها قايمة احتمالات والتحاليل اللي تستبعد الخطير. ده دعم للقرار مش تشخيص: ممكن يغلط، ومش بيكشف عليك، ومفيش دوا بيوصلك غير بعد ما دكتور يعتمده. ومش جهاز طبي معتمد.',
    preparedAt: 'اتجهّزت', caseRef: 'الحالة', photosNote: 'متخزنة مع الحالة وبتتعرض على الدكتور اللي بيراجعها.',
    labName: 'اسم التحليل', labValue: 'القيمة', unit: 'الوحدة',
    labRefToggle: 'المدى المكتوب في التقرير', labRef: 'الأقل', labRefHigh: 'الأعلى', labRefUnit: 'وحدة المدى (لو مختلفة)',
    labMarker: 'التقرير بيقول',
    labImport: 'اقرا تقرير تحاليل',
    labImportHint: 'PDF أو صورة أو سكان أو ملف نص، أو الصق التقرير. بيتقرا على الجهاز ومفيش حاجة بتترفع. الصورة بتنزّل القارئ مرة واحدة، حوالي ٧ ميجا.',
    labImportPick: 'اختار تقرير تحاليل',
    labImportPaste: 'أو الصق نص التقرير هنا',
    labImportRun: 'اقرا',
    labImportReading: 'بيقرا…',
    labImportFound: 'اتقرا {n} سطر. راجعهم قبل ما تضيفهم.',
    labImportUnread: '{n} سطر شبه النتيجة وما اتقراش. اكتبهم بإيدك لو مهمين:',
    labImportAdd: 'ضيف السطور دي',
    labImportAdded: 'اتضاف {n} سطر للفورم.',
    labImportFull: 'الفورم بياخد {max} سطر، فاتضاف {n} وساب {rest}.',
    labImportOverflow: 'الفورم بياخد {max} سطر. {n} سطر كمان اتقروا وملهمش مكان، فمتضافوش:',
    labFormFull: 'الفورم فيه {max} سطر، وهو أقصى حاجة بياخدها. شيل سطر عشان تضيف غيره.',
    labImportNone: 'مفيش سطور تحاليل اتلقت في الملف ده. اكتب القيم بنفسك.',
    labImportScan: 'الـPDF ده سكان مفيش فيه نص. اكتب القيم، أو ارفق صورة للتقرير.',
    labOcrDownload: 'بننزّل القارئ، حوالي ٧ ميجا، مرة واحدة. بيفضل في المتصفح ده.',
    labOcrPreparing: 'بنجهّز الصورة…',
    labOcrReading: 'بنقرا التقرير…',
    labOcrNone: 'مفيش سطور تحاليل اتلقت في الصورة دي. اكتب القيم بنفسك.',
    labOcrFill: 'اكتب الرقم ده بنفسك',
    labOcrLow: 'القارئ ما كانش متأكد من الرقم ده، فسايبينه لك',
    labOcrMissing: 'الرقم ده ما اتلقاش في الصورة، فسايبينه لك',
    labOcrNothing: 'كل الأرقام في التقرير ده لسه محتاجة تتكتب.',
    labReferenceUnresolved: 'مدى مرجعي مطبوع غير مرتبط أو متعارض. راجع المصدر واكتب السطور الصحيحة يدويًا.',
    labOcrUnresolved: 'لسه {n} سطر محتاج مراجعة المصدر. اكتب القيم الناقصة قبل الإضافة.',
    labOcrShotAlt: 'التقرير اللي اخترته، زي ما القارئ شافه',
    labOcrCropAlt: 'الخانة اللي الرقم ده اتقرا منها',
    labRefHint: 'بس لو التقرير كاتب مداه أو حاطط H أو L على القيمة. المدى المكتوب هو اللي بيتحسب قبل المدى المعتاد.',
    'field.main': 'الشكوى الأساسية', 'field.duration': 'المدة', 'field.severity': 'الشدة',
    'field.onset': 'البداية', 'field.symptoms': 'الأعراض', 'field.meds': 'الأدوية',
    'field.allergies': 'الحساسية', 'field.history': 'أمراض مزمنة', 'field.labs': 'التحاليل',
    'field.images': 'الصور', 'field.other': 'حاجة تانية',
    labValueBad: 'القيمة دي مش رقم. اكتبها زي ما هي في التقرير، مثلاً 12.5، أو سيبها فاضية.',
    exampleNote: 'حطينا مثال. غيّر فيه اللي تحبه، وبمجرد ما تدوس جهّز الحالة يبقى حالتك انت.',
    detailsGiven: '{filled} من {total} تفصيلة مكتوبة',
    storyTruncated: 'الكلام أطول من 4000 حرف، وده اللي الحالة الواحدة بتاخده. أول 4000 حرف هما اللي بيتحفظوا، والحالة بتتعلّم إن الكلام مختصر، عشان الدكتور يعرف إن ده مش كل اللي كتبته.',
    storyCount: '{n} من {max} حرف',
    'cases.title': 'حالاتك على الجهاز ده',
    'cases.note': 'محفوظة على الجهاز ده بس، لغاية {max} حالة. اللي بتحذفه من حالة واحدة بيتحذف من السيرفر كمان، لكن مسح القايمة من الجهاز مش بيمسح حاجة من السيرفر.',
    'cases.show': 'اعرض الحالات', 'cases.hide': 'اخفي الحالات',
    demoNotice: 'ده عرض تجريبي: الحالة اتجهزت واتعرضت، ومااتحفظتش كحالة في تخزين الموقع.',
    'cases.draftOpened': 'مسودتك القديمة بقت في الخانة. مفيش حاجة اتبعتت.',
    'cases.draftUnreadable': 'المسودة دي ما اتقريتش، فالخانة سيبتها زي ما هي. المسودة لسه على الجهاز ده.',
    'cases.clear': 'امسح الحالات من الجهاز ده',
    'cases.clearArmed': 'دوس تاني. ده بيمسح القايمة، والحالة اللي الصفحة بتفتحها لوحدها، وأي مسودة، من الجهاز ده بس. مفيش حاجة بتتحذف من السيرفر.',
    'cases.cleared': 'اتشالت من الجهاز. مفيش حاجة اتحذفت من السيرفر.',
    'cases.open': 'افتح', 'cases.delete': 'احذف',
    'cases.deleteArmed': 'دوس تاني عشان تحذف',
    'cases.deleting': 'بيحذف…',
    'cases.deleted': 'اتحذفت من السيرفر.',
    'cases.gone': 'كانت اتحذفت من السيرفر خلاص، فشلناها من القايمة.',
    'cases.kept': 'السيرفر ما أكّدش الحذف، فالحالة لسه في القايمة.',
  },
};

/* t() falls back to English, which is right for a stray key and wrong for a whole page: an Arabic
   reader gets one English line among Arabic ones and it reads as carelessness. This lists the keys
   that would take that fallback, so a test can refuse them. */
export function missingTranslations() {
  const en = T.en || {};
  const ar = T.ar || {};
  return Object.keys(en).filter((key) => !(key in ar)).concat(Object.keys(ar).filter((key) => !(key in en)).map((key) => 'ar-only:' + key));
}

/* The sentences on the patient page that assume a stored case.
 *
 * A demonstration keeps nothing, so a sentence that promises a review, a saved case, or a delete on
 * the server is false there. The four below are not reachable on the public deployment today - the
 * demo path never calls the clinical check, never shows the cases note, and deletes on the device -
 * and that is a property worth holding rather than a fact worth remembering: the test beside this
 * file fails if a new sentence starts talking about the server without being named here, so the
 * list cannot go stale by omission.
 *
 * It is a list of keys, not of strings, so the English and the Arabic are covered by the same
 * declaration: the Arabic table is a second copy of the copy, and it is where a false promise
 * survives a fix to the English.
 */
export const SERVER_ONLY_COPY = [
  'statusNote.waiting',            // "Your case is saved..."
  'statusNote.waitingEmergency',   // "The case is saved, and it was flagged..."
  'assessmentFailed',              // "...The case itself is saved."
  'assessmentTimedOut',            // "...The case itself is saved, and you can press the check again."
  'cases.note',                    // "Deleting one case deletes it on the server too..."
  'cases.deleted',                 // "Deleted from the server."
  'otcNotVerified',                // "...A clinician will review this case." (the stored variant)
  'assessmentNote',                // "...for a clinician to review." (the stored variant)
];

/** Every copy key in the table, for the guard that keeps the list above honest. */
export function copyKeys() {
  return [...new Set([...Object.keys(T.en || {}), ...Object.keys(T.ar || {})])];
}

/** The text of one key in one language, or '' when the key is not in that table. */
export function copyText(key, language) {
  const table = T[language === 'ar' ? 'ar' : 'en'] || {};
  return typeof table[key] === 'string' ? table[key] : '';
}

export function t(key, params) {
  let value = (T[lang] && T[lang][key]) || (T.en && T.en[key]) || key;
  if (params) for (const [k, v] of Object.entries(params)) value = value.split('{' + k + '}').join(String(v));
  return value;
}

/* Which of the two names in an interaction check was exact and which was nearest, in the reader's
   language. The pair is checked either way; what differs is how much the pair can be trusted, and
   that is the reader's business, not the server's. */
function interactionMatchLine(interaction) {
  const pairs = Object.entries(interaction.matched || {});
  if (!pairs.length) return '';
  return pairs.map(([name, how]) => t(how === 'exact' ? 'med.interactionExact' : 'med.interactionClosest', { name })).join(' · ');
}

/* The queue's answer, read as what it means rather than as a status code. A refusal from the
   release layer is not a failure of the request: the request was fine, the review surface is not
   open on this deployment. Telling the two apart is what lets the page say which one it is
   instead of printing an error line under a heading with nothing under it. */
export function queueRefusal(result) {
  if (!result) return 'error';
  if (result.status === 401) return 'signed-out';
  if (result.status === 403 && result.data && result.data.error === 'clinical_release_disabled') return 'closed';
  // Signed in, and not the person this page is for. Its own answer, because the page has something
  // useful to say and a place to send them.
  if (result.status === 403 && result.data && result.data.error === 'not_reviewer') return 'not-reviewer';
  return result.ok ? 'ok' : 'error';
}

/* What the page says when the release layer is shut. It has to be true on the deployment it is
   read on: signing in works, the role and the grant are in place, and what is closed is the
   release of clinical records. It also has to leave the person somewhere to go, so it names the
   case page, which needs no account. */
export function closedCopy(lang = 'en') {
  if (lang === 'ar') return 'سطح المراجعة مقفول هنا. السجلات السريرية بتفتح بس على موقع سريري منفصل، بعد قرار إتاحة سريري، فمفيش حالة تتنقرأ ولا قرار يتسجل هنا لسه. عشان تشوف الأداة بتعمل إيه بجملة، افتح صفحة الحالة - مش محتاجة حساب.';
  return 'The review surface is closed here. Clinical records open only on a separate clinical site, after a clinical release decision, so no case can be read and no decision can be recorded here yet. To see what the tool does with a sentence, open the case page - it needs no account.';
}

// Whether a medicine name or a dose may be printed at all. The server already
// refuses to send one without allergies, current medicines and a clinician who
// has opened the case; this is the page's own copy of the same rule, so a record
// that arrives with an otc block anyway cannot put a dose in front of a person.
/* The two answers an over-the-counter medicine waits on. Not a permission and not a review: the
   person knows them, and the page asks rather than sending the case to a queue. */
export function otcAnswersKnown(record) {
  const allergies = String((record && record.intake && record.intake.allergies) || '').trim();
  const meds = record && record.intake && Array.isArray(record.intake.meds) ? record.intake.meds.filter(Boolean) : [];
  return Boolean(allergies && meds.length);
}

export function doseAllowed(record) {
  const allergies = String((record && record.intake && record.intake.allergies) || '').trim();
  const meds = record && record.intake && Array.isArray(record.intake.meds) ? record.intake.meds.filter(Boolean) : [];
  return Boolean(allergies && meds.length && record && record.clinician_opened_at);
}

/* The severity a person set, or null. An empty string is not an answer: it used to render as a
   blank bold value with "/ 10" beside it, which reads as a number that went missing rather than a
   question nobody answered. */
export function severityValue(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

export function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const pad = (n) => String(n).padStart(2, '0');
export function when(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function rows(pairs) {
  return pairs.filter((p) => p && p[1]).map(([label, value]) => `<dt>${esc(label)}</dt><dd>${value}</dd>`).join('');
}

// The red-flag line, above everything else on the page, in the same words the
// person saw while typing. It is drawn from the stored screening, so a case that
// was flagged stays flagged after a reload, in the queue, and in print.
// The loudest thing anything said about this case. The pattern screen and the
// clinical check each produce a level, and a page that shows both without
// reconciling them says "emergency" and "no warning pattern found" at once, which
// is what QA found. So the banner takes the higher of the two, and when the higher
// one came from the clinical check the banner says so.
// The patterns a reader is shown, which is not the same list as the patterns that matched.
//
// «الخراج عامل تورم في وشي» matches the dental abscess rule and the medicine-or-food reaction
// rule, because facial swelling is both. The level and the reason come from the dental rule, and
// they are right; what was wrong was printing "medicine or food reaction" beside a dental
// abscess, which tells a clinician something false. So when a specific dental rule matched, the
// generic one is not listed. Nothing about the decision changes: the rule is still matched, still
// escalates, and a sentence that only matches the generic rule still shows it.
//
// The alternative — narrowing the anaphylaxis rule so it cannot match facial swelling — is how a
// real anaphylaxis goes quiet, which is a worse trade than a redundant label.
const GENERIC_BESIDE_SPECIFIC = new Set(['anaphylaxis']);

export function listedPatterns(matches) {
  const list = Array.isArray(matches) ? matches : [];
  const specific = list.some((match) => match && String(match.id || '').startsWith('dental-'));
  const kept = specific ? list.filter((match) => !GENERIC_BESIDE_SPECIFIC.has(String(match && match.id))) : list;
  return kept.map((match) => (lang === 'ar' ? match.ar : match.en)).filter(Boolean);
}

export function effectiveLevel(record) {
  if (record && record.assessment && record.assessment.effective_level) return record.assessment.effective_level;
  const rank = { routine: 0, urgent: 1, emergency: 2 };
  const screened = (record && record.triage && record.triage.level) || 'routine';
  const assessed = (record && record.assessment && record.assessment.severity_class) || 'routine';
  return rank[assessed] > rank[screened] ? assessed : screened;
}

// The line under a disposition. A rule layer is not a clinician either, and the page says so
// in the same place it says what it decided.
//
// This is the template for every decision line the page shows: say what the decision is based on
// ("the words you wrote and the numbers you chose"), and say what it is not ("not an examination").
// Mina asked for that phrasing to be kept, so a new decision line reuses this function rather than
// writing a fifth variation of the same sentence.
function dispositionCaveat(level, lang = 'en') {
  const ar = lang === 'ar';
  if (level === 'routine') {
    return ar
      ? 'ده مش تشخيص. القايمة الثابتة مش بتمسك كل حاجة، ولو الحالة زادت أو قلقان، اطلب رعاية.'
      : 'This is not a diagnosis. The fixed list cannot catch everything, and if it gets worse or you are worried, seek care.';
  }
  return ar
    ? 'القرار ده مبني على الكلمات اللي كتبتها وعلى الأرقام اللي اخترتها، مش على فحص.'
    : 'This is based on the words you wrote and the numbers you chose, not on an examination.';
}

/* Which layer decides, when the two layers disagree.
 *
 * The fixed screen decides urgency. The reader may raise it and may never lower it, so a case
 * whose words tripped no pattern can still be shown as needing care today because the reader
 * read it that way. That leaves two levels on one sheet — "urgent" in the assessment and "no
 * pattern matched" in the disposition — and without a sentence between them a clinician reads a
 * contradiction rather than two layers of one check. So when the reader is ahead of the screen,
 * the sheet says it: the reader flagged it, the screen did not, the screen is what decides, and
 * the named conditions are why the reader's reading is worth their attention.
 */
function modelAheadOfScreen(record, assessed, decided) {
  if (!assessed || !decided) return '';
  const rank = { routine: 0, urgent: 1, emergency: 2 };
  if (!(rank[assessed] > rank[decided.level])) return '';
  const ar = lang === 'ar';
  const named = ((record.assessment && record.assessment.differential) || [])
    .filter((item) => item && item.dangerous && item.condition)
    .map((item) => String(item.condition))
    .slice(0, 3);
  const list = named.length ? named.join(ar ? '، ' : ', ') : '';
  const level = t('sevClass.' + assessed);
  if (ar) {
    return `<p class="sub" data-layers="reader-ahead">الفحص السريري قرا الحالة دي: ${esc(level)}${list ? '، وسمّى: ' + esc(list) : ''}. الفحص الثابت للكلمات ما لقاش نمط، وقراره فضل زي ما هو تحت. القرار ده هو اللي بيحدد الخطورة، والفحص السريري يقدر يرفعها ومش يقدر ينزّلها. القايمة الثابتة مش شايفاها الحالات اللي الفحص السريري سماها، والدكتور يقرأها قبل ما يعتمد على القرار.</p>`;
  }
  return `<p class="sub" data-layers="reader-ahead">The clinical check read this case as ${esc(level)}${list ? ' and named ' + esc(list) : ''}, and the fixed pattern screen found no pattern, so its disposition stands as shown below. The disposition is the screen's, and the screen decides urgency on this page: the check can raise it and can never lower it, which is why the more cautious of the two is what the banner shows. What the check adds is the conditions it named, which the screen cannot see; a clinician should read them before relying on the disposition.</p>`;
}

export function triageBanner(record) {
  const level = effectiveLevel(record);
  if (!level || level === 'routine') return '';
  const screened = (record.triage && record.triage.level) || 'routine';
  const fromAssessment = level !== screened;
  const emergency = level === 'emergency';
  const head = emergency ? t('triageEmergencyHeader') : t('triageUrgent');
  const line = emergency
    ? (lang === 'ar'
      ? 'اتصل بـ123 دلوقتي لو انت في مصر (112 في أوروبا، 911 في أمريكا وكندا، 999 في بريطانيا)، أو روح أقرب استقبال طوارئ. ما تستناش المراجعة ولا الموعد.'
      : 'Call 123 now if you are in Egypt (112 in the EU, 911 in the US and Canada, 999 in the UK), or go to the nearest emergency department. Do not wait for the review or for the appointment.')
    : (lang === 'ar'
      ? 'محتاج رعاية النهاردة. كلّم دكتور أو عيادة النهاردة بدل ما تستنى الموعد.'
      : 'This may need care today. Contact a doctor or a clinic today rather than waiting for the appointment.');
  const actions = emergency ? emergencyActions() : '';
  // Which level the clinical check read, named: the line used to say "urgent"
  // even when the check had raised the case to an emergency.
  const source = fromAssessment
    ? `<p class="sub">${esc(lang === 'ar'
      ? 'الفحص السريري تحت قرا الحالة ' + ({ emergency: 'طارئة', urgent: 'محتاجة رعاية النهاردة' }[level] || 'عادية') + '، وده أعلى من الفحص الثابت للكلمات، والصفحة بتمشي على الأكثر حذرًا من الاتنين.'
      : 'The clinical check below read this case as ' + ({ emergency: 'an emergency', urgent: 'needing care today' }[level] || 'routine') + ', which is more cautious than the fixed pattern screen, and this page follows the more cautious of the two.')}</p>`
    : '';
  return `<div class="hd-emergency" data-level="${emergency ? 'emergency' : 'urgent'}">
  <p class="hd-emergency-head">${esc(head)}</p>
  ${source}
  <p>${esc(line)}</p>
  <p class="sub">${esc(t('triageCaveat'))}</p>
  ${actions}
</div>`;
}

// One copy of the emergency actions, used by the form view and the case view. The
// place field is always here, not a fallback that appears after a location fails: a
// patient in a hurry may not grant location, and someone may be typing this on
// another person's behalf.
export function emergencyActions() {
  return `<div class="hd-emergency-actions">
    <a class="btn small" href="tel:123">${esc(t('callNow'))}</a>
    <button class="btn ghost small" type="button" data-act="nearby">${esc(t('findNearby'))}</button>
  </div>
  <form class="hd-nearby-form" data-place>
    <p class="sub hd-nearby-label">${esc(t('placeLabel'))}</p>
    <div class="row tight">
      <input type="text" name="place" autocomplete="off" maxlength="80" placeholder="${esc(t('placeHint'))}" aria-label="${esc(t('placeLabel'))}">
      <button class="btn small" type="submit">${esc(t('placeSubmit'))}</button>
    </div>
  </form>
  <div class="hd-nearby" hidden></div>`;
}

// The clinical check: what a clinician will consider, and what would rule the
// dangerous entries out. Every string here says "a clinician will consider",
// never "you have", because the model drafted it and a person has not seen it.
export function assessmentCard(record, options = {}) {
  // A public demo has no persisted case identity, so it cannot run the clinical check against a
  // stored case. A reading that came back from the demonstration route is different: it was
  // computed and handed to this page, and a card that hid it would be the page dropping an answer
  // it was given.
  if (record?.status === 'demo' && !record.assessment) return '';
  const assessment = record && record.assessment;
  const narrowed = assessment && assessment.narrowed;
  // The same level the banner shows. The results stage can raise it (the model
  // said something dangerous was still possible), and a card that kept the
  // earlier level while the banner shouted emergency put two answers on one
  // screen again.
  const level = assessment ? effectiveLevel(record) : null;
  const raisedAfterResults = Boolean(assessment) && level !== assessment.severity_class;
  const out = [];

  /* The same two states on this card as on the screening card: a routine reading is "not checked"
     for a patient, because "no warning pattern matched" is a clearance and the page does not give
     clearances. A clinician still needs the level itself. */
  const patient = !options.clinician;
  const levelText = (value) => t(value === 'routine' && patient ? 'sevClass.routinePatient' : 'sevClass.' + value);
  const levelFlag = (value) => (value === 'routine' && patient ? 'unknown' : value === 'emergency' ? 'high' : value === 'urgent' ? 'unknown' : 'normal');
  out.push(`<section class="hd-card hd-assess"><div class="hd-card-head"><h2>${esc(t('secAssessment'))}</h2>
  ${level ? `<span class="hd-flag" data-flag="${levelFlag(level)}">${esc(levelText(level))}</span>` : ''}</div>`);

  if (!assessment) {
    if (options.aiConfigured === false) {
      out.push(`<p class="sub">${esc(t('assessmentOff'))}</p></section>`);
      return out.join('\n');
    }
    if (options.canAssess === false) {
      // A demonstration case has no id and no token, so the request behind this button
      // cannot be answered. A button that does nothing when pressed reads as a page that
      // ignored the person; the sentence says why instead.
      out.push(`<p class="sub" data-assess-note>${esc(t('assessmentNeedsCase'))}</p>`);
      // The reader is told why a model answer can be missing before they notice one is missing.
      out.push(`<p class="sub" data-assess-allowance>${esc(t('assessmentAllowance'))}</p>`);
    } else {
      // The record's own status decides which of the two sentences is true; see SERVER_ONLY_COPY.
      const noteKey = record && record.status === 'demo' ? 'assessmentNoteDemo' : 'assessmentNote';
      out.push(`<p class="sub" data-assess-note>${esc(t(noteKey))}</p>
    <p class="sub" data-assess-allowance>${esc(t('assessmentAllowance'))}</p>
    <div class="actions" style="margin-top:10px"><button class="btn ghost small" type="button" data-act="assess">${esc(t('assessmentRun'))}</button></div>`);
    }
    out.push('</section>');
    return out.join('\n');
  }

  // What the reading actually is, said before anything it says: a queued case
  // has no reading yet, and an emergency answered by the floor has no model
  // reading at all. Neither may look like one.
  const assessState = ['queued', 'floor', 'unavailable', 'echo_mismatch'].includes(assessment.status) ? assessment.status : 'model';
  const stateKey = assessState === 'queued' ? 'assessmentQueued'
    : assessState === 'floor' ? 'assessmentFloor'
      : assessState === 'echo_mismatch' ? 'assessmentEchoRefused'
        : assessState === 'unavailable' ? 'assessmentFloorOnly'
          // Same choice as the note above: on a demonstration nobody reviews, so the state line says
          // what the draft is for rather than promising a review.
          : (record && record.status === 'demo' ? 'assessmentNoteDemo' : 'assessmentNote');
  out.push(`<p class="sub" data-assess-state="${assessState}">${esc(t(stateKey))}</p>`);
  if (raisedAfterResults) out.push(`<p class="sub" data-assess-raised>${esc(t('assessmentRaised'))}</p>`);
  if (assessment.summary) out.push(`<p class="hd-assess-sum">${esc(assessment.summary)}</p>`);

  if (narrowed) {
    out.push(`<h3 class="hd-sub">${esc(t('narrowedTitle'))}</h3>`);
    const remaining = narrowed.differential || [];
    out.push(`<ul class="dlist hd-diff">${remaining.map((row) => `<li><b>${esc(row.condition)}</b>${row.dangerous ? ` <span class="hd-flag" data-flag="high">${esc(t('lDangerous'))}</span>` : ''}<br><span class="sub">${esc(row.why)}</span></li>`).join('') || `<li>${esc(t('none'))}</li>`}</ul>`);
    const rec = narrowed.recommendation;
    /* "Nothing dangerous is left in the list" is a clearance, and the patient page does not give
       clearances. The clinic page keeps the sentence: a clinician reading the record needs to know
       the check found nothing dangerous, and can judge it. */
    const recText = rec === 'emergency' ? t('recEmergency')
      : rec === 'prescription' ? (narrowed.withheld ? t('recPrescriptionHeld') : t('recPrescription'))
        : t(options.clinician ? 'recOtc' : 'recOtcPatient');
    out.push(`<div class="hd-recommend" data-rec="${esc(rec)}"><p><b>${esc(t('recommendation'))}:</b> ${esc(recText)}</p></div>`);
    // A medicine on the verified list needs the two answers and no clinician; a prescription keeps
    // the whole gate it always had.
    const otcShown = Boolean(narrowed.otc) && otcAnswersKnown(record);
    if (narrowed.otc_withheld === 'needs_answers') {
      // The page asks. It does not withhold and it does not queue: what is missing is something
      // only the person can say, so it is two questions with the fields they belong to.
      const ask = Array.isArray(narrowed.otc_questions) ? narrowed.otc_questions : ['allergies', 'medicines'];
      const links = ask.map((what) => what === 'medicines'
        ? `<a class="textlink" href="#hd-meds">${esc(t('otcAskMedicines'))}</a>`
        : `<a class="textlink" href="#hd-allergy">${esc(t('otcAskAllergies'))}</a>`).join(' · ');
      out.push(`<p class="sub" data-otc-questions="${esc(ask.join(','))}">${esc(t('otcNeedsAnswers'))}</p>
      <p class="sub" data-otc-ask>${links}</p>`);
    } else if (narrowed.otc_withheld || (narrowed.otc && !otcShown)) {
      // "We could not verify this medicine" is a different sentence from "your allergies and
      // medicines are not known yet", and the person is owed the one that is true.
      /* Which sentence is true depends on the record, not on the deployment: a demonstration case
         has no id and nothing stored, so the review promise in the stored sentence would be a
         promise about a person's health that nothing can keep. The record's own status decides, so
         the same record prints the same sentence on any surface. */
      const demoCase = record && record.status === 'demo';
      const key = narrowed.otc_withheld === 'otc_not_verified'
        ? (demoCase ? 'otcNotVerifiedDemo' : 'otcNotVerified')
        : 'otcWithheld';
      out.push(`<p class="sub" data-otc-withheld="${esc(narrowed.otc_withheld || 'unknown')}">${esc(t(key))}</p>`);
    }
    if (otcShown) {
      out.push(`<h3 class="hd-sub">${esc(t('otcTitle'))}</h3>
      <dl class="kv hd-kv">${rows([
        [t('otcTitle'), esc(narrowed.otc.name)],
        [t('otcDose'), esc(narrowed.otc.dose)],
        [t('lNote'), esc(narrowed.otc.why)],
      ])}</dl>
      ${narrowed.otc.safety && narrowed.otc.safety.length ? `<h4 class="hd-sub">${esc(t('otcSafety'))}</h4><ul class="dlist">${narrowed.otc.safety.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`);
    }
    if (narrowed.note_for_clinician) {
      out.push(`<p class="sub"><b>${esc(t('lNote'))}:</b> ${esc(narrowed.note_for_clinician)}</p>`);
    }
  } else {
    const diff = assessment.differential || [];
    if (diff.length) {
      out.push(`<h3 class="hd-sub">${esc(t('secDifferential'))}</h3>
      <details class="hd-diff-wrap"><summary>${esc(String(diff.length))} ${esc(t('lConditions'))}</summary>
      <ul class="dlist hd-diff">${diff.map((row) => `<li><b>${esc(row.condition)}</b>${row.dangerous ? ` <span class="hd-flag" data-flag="high">${esc(t('lDangerous'))}</span>` : ''}<br><span class="sub">${esc(row.why)}</span></li>`).join('')}</ul></details>`);
    }
    const tests = assessment.tests || [];
    if (tests.length) {
      // Sending a result back is a write onto a stored case. A demonstration case has no id and
      // no token, so the request behind that button could never be answered: the list of tests
      // stays, and the field and the button that would fail are left out.
      const canSendResults = options.canAssess !== false && record.status !== 'demo';
      out.push(`<h3 class="hd-sub">${esc(t('secTests'))}</h3>
      ${canSendResults ? `<p class="sub">${esc(t('resultsNote'))}</p>` : ''}
      <ul class="hd-tests">${tests.map((row, i) => `<li>
        <b>${esc(row.test)}</b> <span class="hd-flag" data-flag="unknown">${esc(row.kind)}</span>
        ${row.excludes && row.excludes.length ? `<br><span class="sub">${esc(t('lExcludes'))}: ${esc(row.excludes.join(' · '))}</span>` : ''}
        ${canSendResults ? `<input type="text" data-finding="${i}" data-test="${esc(row.test)}" placeholder="${esc(t('lResult'))}" aria-label="${esc(row.test)} — ${esc(t('lResult'))}">` : ''}
      </li>`).join('')}</ul>
      ${canSendResults ? `<div class="actions" style="margin-top:10px"><button class="btn ghost small" type="button" data-act="narrow">${esc(t('sendResults'))}</button></div>` : ''}`);
    }
  }
  out.push('</section>');
  return out.join('\n');
}

// The prescription, as the person sees it: nothing until a clinician approves it.
export function prescriptionCard(record) {
  const rx = record && record.prescription;
  if (!rx) return '';
  const status = rx.status || 'draft';
  if (status === 'draft') {
    return `<section class="hd-card"><div class="hd-card-head"><h2>${esc(t('rxTitle'))}</h2>
    <span class="hd-flag" data-flag="unknown">${esc(status)}</span></div>
    <p class="sub">${esc(t('rxDraft'))}</p></section>`;
  }
  const items = (rx.items || []).map((row) => `<tr><th scope="row">${esc(row.drug)}</th><td>${esc(row.dose)}</td><td>${esc(row.route || '')}</td><td>${esc(row.frequency || '')}</td><td>${esc(row.duration || '')}</td></tr>`).join('');
  const head = status === 'approved' ? t('rxApproved') : t('rxRejected');
  return `<section class="hd-card hd-rx" data-status="${esc(status)}"><div class="hd-card-head"><h2>${esc(t('rxTitle'))}</h2>
  <span class="hd-flag" data-flag="${status === 'approved' ? 'normal' : 'high'}">${esc(head)}</span></div>
  ${status === 'approved' ? `<div class="hd-scroll"><table class="hd-table hd-prov"><thead><tr><th scope="col">${esc(t('rxTitle'))}</th><th scope="col">${esc(t('otcDose'))}</th><th scope="col">${esc(t('lTestKind'))}</th><th scope="col">${esc(t('lWhen'))}</th><th scope="col">${esc(t('lNote'))}</th></tr></thead><tbody>${items}</tbody></table></div>` : `<p class="sub">${esc(rx.note || '')}</p>`}
  <dl class="kv hd-kv" style="margin-top:10px">${rows([
    [t('rxReviewedBy'), esc(rx.reviewed_by ? rx.reviewed_by.name : '')],
    [t('lWhen'), esc(when(rx.reviewed_at))],
    [t('lNote'), esc(rx.note || t('none'))],
  ])}</dl></section>`;
}

export function statusBanner(record, options = {}) {
  const status = record.status || 'waiting';
  const flagged = record.triage && record.triage.level === 'emergency';
  // "saved for review, nobody will reply on this page" is the truth for an
  // ordinary case and the wrong sentence for an emergency, where waiting is the
  // thing that kills people. The note says the true thing for each.
  //
  // The clinician's page is not the person's page either: "no clinician is on call, so nobody will
  // reply" is written for the person waiting and is the wrong thing to show the clinician doing the
  // reviewing. The same status gets a note per audience rather than one sentence reworded for both.
  const key = status === 'waiting' && flagged ? 'waitingEmergency' : status;
  const note = options.clinician ? t('statusNote.clinician.' + key) : t('statusNote.' + key);
  return `<div class="hd-banner" data-status="${esc(status)}">
  <span class="hd-dot" aria-hidden="true"></span>
  <div><b>${esc(t('status' + status.charAt(0).toUpperCase() + status.slice(1)))}</b><p>${esc(note)}</p></div>
</div>`;
}

// What is still missing, said the way each language says it.
//
// Two faults lived here. A case with no completeness block fell back to a literal
// "0 of 9", a number nothing had measured, under a heading that reads "what is
// still missing". And the two languages counted different things: English counted
// what was given, Arabic what was missing, so a reader switching language was told
// a different fact. This counts what is missing in both, because that is what the
// card is about and what the list underneath it shows, and it uses the Arabic form
// each count actually takes: one, two, three to ten, and eleven and up.
export function detailsMissingText(missing, total, lang = 'en') {
  const m = Number.isFinite(Number(missing)) ? Math.max(0, Math.round(Number(missing))) : 0;
  const all = Number.isFinite(Number(total)) && Number(total) > 0 ? Math.round(Number(total)) : 0;
  if (!all) return '';
  if (m === 0) return lang === 'ar' ? 'مفيش حاجة ناقصة' : 'Nothing is missing';
  if (lang !== 'ar') return `${m} of ${all} details still to add`;
  const digits = (value) => String(value);
  if (m === 1) return 'تفصيلة واحدة لسه ناقصة';
  if (m === 2) return 'تفصيلتين لسه ناقصين';
  if (m <= 10) return `${digits(m)} تفاصيل لسه ناقصة`;
  return `${digits(m)} تفصيلة لسه ناقصة`;
}

export function renderCase(record, options = {}) {
  // Whether the fixed warning check could read the words at all. Every place that states a level
  // reads this one flag, so the card, the provenance row and the handover sheet cannot disagree.
  const canRead = options.screened !== false;
  /* The reason the server gave, when it gave one. The two rows that record the screening print
     it instead of the generic "not in a language this check reads": the reader is told which
     language the words were in, which is the fact the check is missing. */
  const unreadReason = canRead ? '' : notScreenedReason(record.triage, lang);
  const unreadLine = (prefixEn, prefixAr) => (unreadReason
    ? (lang === 'ar' ? prefixAr : prefixEn) + unreadReason
    : t('triagePatternsNotScreened'));
  const intake = record.intake || {};
  const labs = record.labs;
  const meds = record.medicines;
  const review = record.review;
  const out = [];

  if (intake.story) {
    out.push(`<section class="hd-card"><div class="hd-card-head"><h2>${esc(t('lStory'))}</h2></div>
    <p class="hd-story-text" dir="auto">${esc(intake.story)}</p></section>`);
  }

  out.push(`<section class="hd-card">
  <div class="hd-card-head"><h2>${esc(t('secPresentation'))}</h2>
  <span class="tag">${esc(t('lRevision'))} ${esc(record.revision || 1)}</span></div>
  <dl class="kv hd-kv">${rows([
    intake.story ? null : [t('lMain'), esc(intake.main || t('notGiven'))],
    [t('lAppointment'), intake.appointment ? esc(intake.appointment) : (intake.no_appointment ? esc(t('noAppointment')) : '')],
    [t('lAge'), intake.age ? esc(t('age.' + intake.age)) : esc(t('notGiven'))],
    [t('lSex'), intake.sex ? esc(t('sex.' + intake.sex)) : ''],
    [t('lDuration'), intake.duration ? esc(t('dur.' + intake.duration)) : ''],
    [t('lSeverity'), severityValue(intake.severity) === null ? '' : `<bdi dir="ltr"><b>${esc(severityValue(intake.severity))}</b> / 10</bdi>`],
    [t('lOnset'), intake.onset ? esc(t('onset.' + intake.onset)) : ''],
    [t('lWorse'), esc(intake.worse || '')],
    [t('lBetter'), esc(intake.better || '')],
    [t('lAllergy'), esc(intake.allergies || '')],
    [t('lHistory'), esc(intake.history || '')],
  ])}</dl>`);

  if (intake.symptoms && intake.symptoms.length) {
    out.push(`<h3 class="hd-sub">${esc(t('secSymptoms'))}</h3><ul class="dlist hd-chips">${intake.symptoms.map((s) => `<li>${esc(t('sym.' + s))}</li>`).join('')}</ul>`);
  }

  if (intake.meds && intake.meds.length) {
    out.push(`<h3 class="hd-sub">${esc(t('secMedicines'))}</h3><ul class="dlist hd-chips">${intake.meds.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`);
    // When the check ran out of its budget, the case says so plainly and shows no
    // matched names: a partial reading presented as a result is the failure this
    // whole path exists to avoid.
    if (meds && meds.pending) {
      out.push(`<div class="hd-alert" data-meds="pending"><b>${esc(t('medicinesPending'))}</b></div>`);
    } else if (meds && meds.timed_out) {
      out.push(`<div class="hd-alert" data-meds="incomplete"><b>${esc(t('medicinesIncomplete'))}</b></div>`);
    } else if (meds && meds.rows && meds.rows.length) {
      if (meds.late) out.push(`<p class="sub" data-meds="late">${esc(t('medicinesLate'))}</p>`);
      /* "resolved" and "closest candidate" are different claims, and the row makes the second one
         say so: the score it was given, and the names it was chosen over. A nearest candidate drawn
         as a match is a guess wearing a result's clothes, and this row feeds the interaction check. */
      const medRow = (r) => {
        const alternatives = Array.isArray(r.alternatives) && r.alternatives.length
          ? ` <span class="sub">${esc(t('med.closestAlso', { names: r.alternatives.map((a) => a.name).filter(Boolean).join(', ') }))}</span>`
          : '';
        const score = r.status === 'closest' && r.score != null ? ` <span class="mono">score ${esc(r.score)}</span>` : '';
        return [r.input, `${esc(r.name || '—')} <span class="hd-flag" data-flag="${r.status === 'matched' ? 'normal' : 'unknown'}">${esc(t('med.' + r.status))}</span>${r.rxcui ? ` <span class="mono">RxCUI ${esc(r.rxcui)}</span>` : ''}${score}${r.status === 'closest' ? alternatives : ''}`];
      };
      out.push(`<dl class="kv hd-kv">${rows(meds.rows.map(medRow))}</dl>`);
    }
    if (meds && !meds.timed_out && meds.interactions && meds.interactions.length) {
      out.push(`<div class="hd-alert"><b>${esc(t('interactionWarn'))}</b><ul class="dlist">${meds.interactions.map((i) => `<li><b>${esc((i.pair || []).join(' + '))}</b>${i.matched ? `<br><span class="sub">${esc(interactionMatchLine(i))}</span>` : ''}<br><span class="sub">${esc(i.excerpt || '')}</span><br><span class="sub mono">${esc(i.source || '')}</span></li>`).join('')}</ul></div>`);
    }
  }
  out.push('</section>');

  if (labs && labs.rows && labs.rows.length) {
    const body = labs.rows.map((r) => {
      const sep = lang === 'ar' ? '، ' : ', ';
      const formatRange = ({low,high}) => low != null && high != null ? `${low}–${high}` : high != null ? `< ${high}` : low != null ? `> ${low}` : '—';
      const interval = r.report_interval ? formatRange(r.report_interval)
        : r.range_f && r.range_m
        ? `${t('sexF')} ${formatRange(r.range_f)}${sep}${t('sexM')} ${formatRange(r.range_m)}`
        : formatRange(r);
      const intervalUnit = interval === '—' ? '' : `${esc(r.report_interval?.unit ?? r.unit ?? '')}${r.interval_label ? ' ' + esc(t('interval.' + r.interval_label)) : ''}`;
      const note = (r.note || '').split('+').filter(Boolean).map(key => `<br><span class="sub">${esc(t('note.' + key))}</span>`).join('');
      return `<tr><th scope="row">${esc(r.name)}</th><td class="mono">${esc(r.value)} <span class="sub">${esc(r.given_unit || '')}</span></td>
      <td class="mono">${esc(interval)} <span class="sub">${intervalUnit}</span></td>
      <td><span class="hd-flag" data-flag="${esc(r.flag)}">${esc(t('flag.' + r.flag))}</span>${note}</td></tr>`;
    }).join('');
    out.push(`<section class="hd-card"><div class="hd-card-head"><h2>${esc(t('secLabs'))}</h2>
    <span class="tag num ${labs.counts.high || labs.counts.low ? 'sample' : ''}">${labs.counts.high + labs.counts.low} / ${labs.rows.length}</span></div>
    <div class="hd-scroll"><table class="hd-table"><thead><tr><th scope="col">${esc(t('lTest'))}</th><th scope="col">${esc(t('lValue'))}</th><th scope="col">${esc(t('lInterval'))}</th><th scope="col">${esc(t('lRead'))}</th></tr></thead><tbody>${body}</tbody></table></div>
    <p class="sub" style="margin-top:10px">${esc(t('adultIntervals'))}</p></section>`);
  }

  if (record.images && record.images.length) {
    const list = record.images.map((img, i) => {
      const src = options.imageUrl ? options.imageUrl(i) : '#';
      return `<li><a href="${esc(src)}" target="_blank" rel="noopener"><img src="${esc(src)}" alt="${esc(img.name)}" width="${esc(img.width || 160)}" height="${esc(img.height || 120)}" loading="lazy"></a>
      <span class="sub">${esc(img.mime)} · ${esc(Math.round((img.bytes || 0) / 1024))} KB · SHA-256 ${esc((img.sha256 || '').slice(0, 12))}</span></li>`;
    }).join('');
    out.push(`<section class="hd-card"><div class="hd-card-head"><h2>${esc(t('secPhotos'))}</h2><span class="tag">${record.images.length}</span></div>
    <ul class="hd-photos">${list}</ul><p class="sub">${esc(t('photosNote'))}</p></section>`);
  }

  out.push(assessmentCard(record, options));
  if (!options.clinician) out.push(prescriptionCard(record));

  const missing = (record.completeness && record.completeness.missing) || [];
  // No completeness block means nothing was measured, so nothing is claimed: no
  // tag, rather than a zero standing in for a number.
  const counted = record.completeness
    ? detailsMissingText(missing.length, record.completeness.total, lang)
    : '';
  out.push(`<section class="hd-card"><div class="hd-card-head"><h2>${esc(t('secMissing'))}</h2>
  ${counted ? `<span class="tag num">${esc(counted)}</span>` : ''}</div>
  ${missing.length ? `<ul class="dlist">${missing.map((m) => `<li>${esc(t('miss.' + m))}</li>`).join('')}</ul>` : `<p class="sub">${esc(t('none'))}</p>`}
  <h3 class="hd-sub">${esc(t('secQuestions'))}</h3>
  <ul class="dlist">${questions(record).map((q) => `<li>${esc(q)}</li>`).join('')}</ul></section>`);

  const stepLabel = (step) => { const key = 'prov.' + step; const value = t(key); return value === key ? String(step).replace(/[-_]/g, ' ') : value; };
  // The step decides the service that answered it, so a case stored before a
  // lookup moved still names the right one.
  // Arabic pages print Latin digits, main's rule of 17 December: the reader's own
  // system may not have the Arabic-Indic forms, and a number is a number.
  const arDigits = (s) => String(s);
  // Every string the worker can put in the provenance table is translated here, not
  // left to the server: one stored case is rendered in both languages, so the page is
  // the only place that knows which language it is being read in. A string this table
  // does not know stays as it came, which is visible rather than silently English.
  const AR_SOURCE = {
    'this form': 'الاستمارة دي',
    'the sentence you wrote': 'الجملة اللي كتبتها',
    'typical adult reference intervals': 'مديات مرجعية للكبار',
    'uploaded photographs': 'الصور المرفوعة',
    'fixed warning-pattern list, Arabic and English': 'قائمة إنذارات ثابتة، عربي وإنجليزي',
    'the words are not in a language this check reads': 'الكلام مش باللغة اللي الفحص بيقراها',
    'not run on a demonstration': 'مش بيشتغل في العرض التجريبي',
    'this deployment': 'النشر ده',
  };
  const AR_LEVEL = { routine: 'روتيني', urgent: 'عاجل', emergency: 'طارئ' };
  const AR_CALL = { otc: 'من غير وصفة', prescription: 'بوصفة', emergency: 'طارئ' };
  const AR_DETAIL = {
    'validated on the server': 'اتأكدت على السيرفر',
    'no values supplied': 'مفيش قيم اتقدمت',
    'the medicine lookup is skipped because nothing is stored': 'بحث الأدوية اتخطى لأن مفيش حاجة متخزنة',
    'demonstration: nothing was written': 'عرض تجريبي: مفيش حاجة اتكتبت',
    'the check finished': 'الفحص خلص',
    'the check is deferred and runs after the case is answered': 'الفحص مؤجل وبيتشغل بعد ما الحالة تتجاوب',
    'the check ran out of its budget; interactions are not confirmed': 'الفحص خلص وقته؛ التفاعلات مش متأكدة',
    'the check runs after the case is answered': 'الفحص بيتشغل بعد ما الحالة تتجاوب',
    'the check finished after the case was sent; the interactions are confirmed now': 'الفحص خلص بعد ما الحالة اتبعتت؛ التفاعلات اتأكدت دلوقتي',
    'ran out of its budget': 'خلص وقته',
    'the lookup failed': 'البحث فشل',
    'skipped-budget': 'اتخطى: الوقت خلص',
    'skipped-fewer-than-two': 'اتخطى: أقل من دواين',
    'no-match': 'مفيش تطابق',
  };
  const detailAr = (raw) => {
    const text = String(raw == null ? '' : raw).trim();
    if (!text || AR_DETAIL[text]) return AR_DETAIL[text] || text;
    let m;
    if ((m = /^(\d+) values interpreted$/.exec(text))) return arDigits(m[1]) + ' قيمة اتفسّرت';
    if ((m = /^(\d+) stored$/.exec(text))) return m[1] === '0' ? 'مفيش حاجة اتخزنت' : arDigits(m[1]) + ' اتخزنت';
    if ((m = /^(routine|urgent|emergency) · (\d+) patterns?$/.exec(text))) return AR_LEVEL[m[1]] + ' · ' + arDigits(m[2]) + ' نمط';
    if ((m = /^(routine|urgent|emergency) · (\d+) conditions · (\d+) tests( · model answer raised to the screened level)?$/.exec(text))) {
      return AR_LEVEL[m[1]] + ' · ' + arDigits(m[2]) + ' احتمال · ' + arDigits(m[3]) + ' تحليل' + (m[4] ? ' · إجابة الموديل اترفعت لمستوى الفرز' : '');
    }
    if ((m = /^(otc|prescription|emergency) · (\d+) conditions left( · something dangerous remains)?( · prescription held until a clinician opens the case)?$/.exec(text))) {
      return AR_CALL[m[1]] + ' · ' + arDigits(m[2]) + ' احتمال فاضل' + (m[3] ? ' · فيه حاجة خطيرة لسه' : '') + (m[4] ? ' · الوصفة متوقفة لحد ما دكتور يفتح الحالة' : '');
    }
    if ((m = /^([^:]{1,40}): no-match$/.exec(text))) return m[1] + ': مفيش تطابق';
    return text;
  };
  const stepSource = (p) => {
    const step = String(p.step || '');
    if (step.startsWith('fda')) return 'api.fda.gov';
    if (step.startsWith('rxnav')) return 'rxnav.nlm.nih.gov';
    const raw = p.source || '';
    return lang === 'ar' && AR_SOURCE[raw] ? AR_SOURCE[raw] : raw;
  };
  const stepDetail = (p) => (lang === 'ar' ? detailAr(p.detail) : (p.detail || ''));
  // The provenance table is a claim about what ran. When the fixed screen could not read the
  // words, the row that records it must say so: on 25 December it printed "Warning patterns
  // checked" beside "routine · 0 patterns" on a French sentence the check had not read, four
  // lines under a card that correctly said it had not been checked.
  const prov = (record.provenance || []).map((p) => {
    const unread = !canRead && String(p.step || '') === 'red-flags';
    const label = unread ? t('prov.red-flags-unread') : stepLabel(p.step);
    const source = unread ? t('provUnreadSource') : stepSource(p);
    /* A routine result in this table read "no pattern matched" - a clearance in a table of facts.
       The patient page says what ran and that it is not a medical assessment; the clinic page keeps
       the result, because a clinician reads it as a result. */
    const routineRow = !options.clinician && !unread && String(p.step || '') === 'red-flags'
      && String(record.triage && record.triage.level || 'routine') === 'routine';
    const detail = unread ? unreadLine('not screened: ', 'ما اتفحصش: ') : routineRow ? t('provRoutinePatient') : stepDetail(p);
    return `<tr${unread ? ' data-not-screened="1"' : ''}><th scope="row">${esc(label)}</th><td class="mono">${esc(source)}<br><span class="sub">${esc(when(p.at))}</span></td><td>${esc(detail)}</td></tr>`;
  }).join('');
  out.push(`<section class="hd-card"><div class="hd-card-head"><h2>${esc(t('secProvenance'))}</h2></div>
  <div class="hd-scroll"><table class="hd-table hd-prov"><thead><tr><th scope="col">${esc(t('lStep'))}</th><th scope="col">${esc(t('lSource'))}</th><th scope="col">${esc(t('lResult'))}</th></tr></thead><tbody>${prov}</tbody></table></div></section>`);

  if (review) {
    const corrections = (review.corrections || []).map((c) => `<li><b>${esc(c.text)}</b>${c.before ? `<br><span class="sub">${esc(t('lOriginal'))}: ${esc(c.before)}</span>` : ''}</li>`).join('');
    out.push(`<section class="hd-card hd-review" data-decision="${esc(review.decision)}"><div class="hd-card-head"><h2>${esc(t('secReview'))}</h2>
    <span class="hd-flag" data-flag="${review.decision === 'approved' ? 'normal' : 'high'}">${esc(t(review.decision === 'approved' ? 'approved' : 'corrections'))}</span></div>
    <dl class="kv hd-kv">${rows([
      [t('lReviewer'), esc(review.reviewer ? review.reviewer.name : '')],
      [t('lWhen'), esc(when(review.at))],
      [t('lNote'), esc(review.note || t('none'))],
    ])}</dl>
    ${corrections ? `<h3 class="hd-sub">${esc(t('lCorrections'))}</h3><ul class="dlist">${corrections}</ul>` : ''}</section>`);
  }

  if (record.triage) {
    // Three states, not two: a pattern matched, no pattern matched, and not screened because
    // the words were in a language the fixed list does not read. The third state exists because
    // a French sentence describing chest pain was shown "No warning pattern matched", which is
    // the page reassuring somebody in a language it cannot read.
    const screened = canRead;
    const matched = listedPatterns(record.triage.matches || []);
    // The level the page actually acts on, so this card cannot say "needs care
    // today" under a banner that says emergency.
    const assessed = record.assessment ? effectiveLevel(record) : null;
    // A case stored before the disposition existed still gets one, from the same rules the
    // service runs, so the page never shows a screening with no answer attached to it.
    const decided = record.disposition || disposition(record.intake || {}, record.triage);
    const disagreed = assessed && assessed !== record.triage.level && record.triage.level === 'routine';
    /* The patient page has two states and no third.
     *
     * Mina's rule, 25 December: the screening may raise urgency and must never reassure. "No warning
     * pattern matched" reads as clearance, and a fixed list cannot give clearance. So a patient sees
     * "this looks urgent" or "not checked", and the second says why. The clinic page keeps the
     * pattern names, which is why this branch is the patient's alone. */
    const patient = !options.clinician;
    const level0 = record.triage.level || 'routine';
    const routineHere = level0 !== 'emergency' && level0 !== 'urgent';
    const patientUnchecked = patient && (routineHere || !screened);
    const flag = !screened || patientUnchecked
      ? 'unknown'
      : level0 === 'emergency' ? 'high' : level0 === 'urgent' ? 'unknown' : 'normal';
    const flagText = patientUnchecked
      ? t('triagePatientNotChecked')
      : screened ? t('triage' + level0.charAt(0).toUpperCase() + level0.slice(1)) : t('triageNotScreened');
    /* What matched is still listed when something did, because a person may want to see it. An empty
       list is not printed at all on the patient page: "none" is the reassurance this card must not
       give, and on a case that is already urgent it read as "nothing was found" beside "a pattern
       matched" - two answers on one card. The clinic page keeps both, including "none". */
    const patternRow = !screened
      // Why the words were not read is not a reassurance: it stays on both surfaces, in the page's
      // own language, because "not checked" without a reason is the page being coy about a fact
      // the person can act on (have it read, or have someone read it).
      ? [t('lPatterns'), esc(unreadLine('Not checked: ', 'ما اتفحصش: '))]
      : patient
        ? (matched.length ? [t('lPatterns'), esc(matched.join(' · '))] : null)
        : [t('lPatterns'), esc(matched.length ? matched.join(' · ') : t('triageNone'))];
    out.push(`<section class="hd-card"><div class="hd-card-head"><h2>${esc(t('secTriage'))}</h2>
    <span class="hd-flag" data-flag="${flag}" data-screened="${screened ? 'yes' : 'no'}"${patientUnchecked ? ' data-patient-state="not-checked"' : ''}>${esc(flagText)}</span></div>
    <dl class="kv hd-kv">${rows([
      [t('lScreened'), esc(when(record.triage.screened_at))],
      patternRow,
      // Not screened means there is no disposition to state: the service's reason says "no
      // warning pattern from the fixed list matched", which is the sentence this card exists
      // to stop printing when the words were never in a language the list reads. On the patient
      // page a routine disposition is the same sentence wearing a decision, so it goes too.
      screened && decided && !patientUnchecked ? [t('lDisposition'), esc(lang === 'ar' ? decided.reason.ar : decided.reason.en)] : null,
      disagreed ? [t('secAssessment'), esc(t(patient && assessed === 'routine' ? 'sevClass.routinePatient' : 'sevClass.' + assessed))] : null,
    ])}</dl>
    ${!screened ? `<p class="sub" data-not-screened="1">${esc(t('notScreenedNote'))}</p>` : ''}
    ${patientUnchecked ? `<p class="sub" data-patient-not-checked="1">${esc(t('patientNotCheckedNote'))}</p>` : ''}
    ${screened && decided && !patientUnchecked ? `<p class="sub" data-disposition="${esc(decided.code)}">${esc(dispositionCaveat(decided.level, lang))}</p>` : ''}
    ${modelAheadOfScreen(record, assessed, decided)}</section>`);
  }

  if (options.patient) out.push(handoverCard(record, options));
  out.push(`<p class="sub hd-boundary">${esc(t('notDiagnosis'))}</p>`);
  return out.join('\n');
}

// What the person leaves with. Not a diagnosis and not a prescription: the case on one
// sheet they can hand over, with the fields a clinician fills and signs. The clinic page
// fills them after review; this page never prints a medicine a clinician has not
// approved, and the sheet says so on its face.
export function handoverCard(record, options = {}) {
  const intake = (record && record.intake) || {};
  const triage = record && record.triage;
  const level = record && record.assessment ? effectiveLevel(record) : (triage && triage.level) || 'routine';
  const reference = record && record.id ? String(record.id).slice(0, 8) : '';
  const line = (label) => `<tr><th scope="row">${esc(label)}</th><td class="hd-blank"></td></tr>`;
  // A number and its slash must read in the order they were written: inside an
  // Arabic paragraph "6 / 10" comes out as "10 / 6" without an explicit direction.
  const ltr = (value) => `<bdi dir="ltr">${esc(value)}</bdi>`;
  /* This sheet is the person's, and it is the sheet they hand over. A routine screening printed here
     as "No warning pattern matched" is the reassurance the page no longer gives, so the sheet says
     the same thing the card above it says: not checked. */
  const levelKey = level === 'routine' ? 'triagePatientNotChecked'
    : 'triage' + (level || 'routine').charAt(0).toUpperCase() + (level || 'routine').slice(1);
  // The handover sheet is the sheet a clinician reads. It may not state a screening level for a
  // case the check never read: that row said "No warning pattern matched" on the same screen as
  // the card saying the words were not checked.
  const canRead = options.screened !== false;
  /* The sheet is the line a clinician reads. "The words are in French" tells them what to do
     next - have it read by someone, or do not rely on it - where "this check reads English and
     Arabic only" tells them only what the check cannot do. Same sentence as the activity row,
     and the older one when the record does not say which languages. */
  const unread = canRead ? '' : notScreenedReason(triage, lang);
  // The public non-English/non-Arabic landing renders this English-only sheet.
  // Mark the language of the labels without assuming the person's own story.
  const pageLang=(document.documentElement.lang || 'en').toLowerCase();
  const fallback=lang==='en' && !pageLang.startsWith('en');
  const languageAttrs=fallback?' lang="en" dir="ltr"':'';
  const storyText=intake.story && fallback
    ? `<span lang="" dir="auto">${esc(intake.story)}</span>`
    : esc(intake.story || t('notGiven'));
  return `<section class="hd-card hd-handover" data-handover="1"${languageAttrs}>
  <div class="hd-card-head"><h2>${esc(t('handoverTitle'))}</h2><span class="tag">${esc(t('handoverTag'))}</span></div>
  <p class="sub">${esc(t('handoverNote'))}</p>
  <dl class="kv hd-kv">${rows([
    [t('lStory'), storyText],
    [t('lAge'), intake.age ? esc(t('age.' + intake.age)) : esc(t('notGiven'))],
    [t('lDuration'), intake.duration ? esc(t('dur.' + intake.duration)) : ''],
    [t('lSeverity'), severityValue(intake.severity) === null ? '' : ltr(`${severityValue(intake.severity)} / 10`)],
    [t('handoverScreen'), esc(canRead ? t(levelKey) : (unread ? (lang === 'ar' ? 'ما اتفحصش: ' : 'Not screened: ') + unread : t('triageNotScreened')))],
    [t('handoverRef'), reference ? ltr(reference) : esc(t('handoverNoRef'))],
  ])}</dl>
  <h3 class="hd-sub">${esc(t('handoverClinician'))}</h3>
  <div class="hd-scroll"><table class="hd-form"><tbody>
    ${line(t('handoverImpression'))}
    ${line(t('handoverMedicine'))}
    ${line(t('handoverInstructions'))}
    ${line(t('handoverFollowUp'))}
    ${line(t('handoverName'))}
    ${line(t('handoverSignature'))}
    ${line(t('handoverDate'))}
  </tbody></table></div>
  <p class="sub hd-handover-rule">${esc(t('handoverRule'))}</p>
  <div class="actions hd-print-hide" style="margin-top:10px"><button class="btn ghost small" type="button" data-act="print">${esc(t('handoverPrint'))}</button></div>
</section>`;
}

// Questions are derived from what the case does not say, so they are real and
// case-specific rather than a fixed list.
export function questions(record) {
  const intake = record.intake || {};
  const missing = (record.completeness && record.completeness.missing) || [];
  const list = [];
  const ar = lang === 'ar';
  for (const key of missing) {
    const map = {
      sex: ar ? 'إيه النوع المسجّل في الأوراق؟' : 'What sex is recorded for this person?',
      onset: ar ? 'الشكوى بدأت مرة واحدة ولا بالراحة؟' : 'Did this start suddenly or gradually?',
      symptoms: ar ? 'في أعراض تانية مع الشكوى؟' : 'Is anything else going on alongside this?',
      triggers: ar ? 'إيه اللي بيزيد الوجع وإيه اللي بيخففه؟' : 'What makes it worse, and what makes it better?',
      meds: ar ? 'بتاخد أدوية إيه دلوقتي، وجرعاتها قد إيه؟' : 'Which medicines are being taken now, at what dose?',
      allergies: ar ? 'في حساسية من دوا معيّن؟' : 'Is there any allergy to a medicine?',
      history: ar ? 'في أمراض مزمنة أو عمليات قبل كده؟' : 'Any long-term conditions or past operations?',
      labs: ar ? 'تقدر تجيب نتيجة التحليل بورقة المعمل؟' : 'Can you bring the lab report itself?',
      images: ar ? 'تقدر تصوّر المنطقة بصورة واضحة؟' : 'Can you add a clear photograph of the area?',
    };
    if (map[key]) list.push(map[key]);
  }
  if (record.labs && record.labs.rows) {
    const off = record.labs.rows.filter((r) => r.flag === 'high' || r.flag === 'low');
    if (off.length) list.push(ar ? `التحاليل دي بره المدى: ${off.map((r) => r.name).join('، ')}. اسأل عن سببها.` : `These values sit outside the interval: ${off.map((r) => r.name).join(', ')}. Ask what explains them.`);
  }
  if (record.medicines && record.medicines.timed_out) {
    list.push(ar ? 'مراجعة الأدوية ما كملتش. الدكتور لازم يراجع التداخلات بنفسه.' : 'The medicine check did not finish. A prescriber has to check the interactions themselves.');
  } else if (record.medicines && record.medicines.interactions && record.medicines.interactions.length) {
    list.push(ar ? 'في تداخل محتمل بين الأدوية. اسأل لو لازم يتغيّر حاجة.' : 'A possible interaction was flagged. Ask whether anything needs to change.');
  }
  if (!list.length) list.push(ar ? 'الحالة كاملة من ناحية البيانات. اسأل عن الخطوة الجاية.' : 'The case is complete as data. Ask what the next step is.');
  return list.slice(0, 8);
}

export function casePayload(record) {
  return {
    intake: record.intake,
    labs: (record.labs && record.labs.rows || []).map((r) => ({ name: r.name, value: r.value, unit: r.given_unit ?? r.unit ?? '' })),
  };
}
