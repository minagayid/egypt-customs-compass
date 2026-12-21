# HomzDoctor — what the model is, and what it is not

Written 21 December 2026. This separates two things the project has been conflating: a release gate over structured evidence, and a triage model. Every number below was measured today, on this machine, with the code and data named beside it.

## 1. The shipped model abstains on every real question

`minagayid/ELLM-triage-v3` (Apache 2.0, LoRA on SmolLM2-135M-Instruct) labels a **structured evidence summary** — 20 fields such as claim age, citation presence, contradiction status — as `RELEASE`, `WAIT`, `ABSTAIN` or `HUMAN_REVIEW`, following a deterministic policy rule.

Given 60 real biomedical questions from PubMedQA PQA-L (question plus context in place of the evidence fields, answer never shown), it returned **ABSTAIN on all 60**, with zero invalid outputs.

That is the safe direction — it does not invent a release for a question it does not understand — and it is also the whole answer: outside its schema the model has one behaviour.

Control, because "abstains on everything" is also what a broken load looks like: the same adapter on the first 60 rows of its own frozen synthetic test split scores **0.6333 exact accuracy against the published 0.633**, with the expected confusion matrix. The adapter loads and works. The abstention is a property of the model, not of the harness.

## 2. The task is learnable from real open data

PubMedQA PQA-L: 1,000 expert-labelled questions, answer yes / no / maybe, MIT licence, no key. Trained a TF-IDF plus logistic-regression classifier on question plus context (800 rows), with an abstain threshold at 0.5 on the predicted probability.

| Measurement | Answered | Abstained | Accuracy overall | Accuracy when answered |
|---|---|---|---|---|
| ELLM-triage-v3 on the 60 probe questions | 0 | 60 | 0% (answers nothing) | — |
| Classifier on the same 60 questions | 48 | 12 | 61.7% | 66.7% |
| Classifier on a held-out 140 questions | 111 | 29 | 58.6% | 62.2% |

Majority-class baseline on the held-out split: 55.7%.

So real data does move the abstain count, and the abstain stays where it belongs: about one question in five.

## 3. Why the ELLM adapter could not simply be retrained on this data

ELLM's labels are produced by a policy rule over structured evidence. PubMedQA's labels are expert answers to research questions. There is no mapping from one to the other, so training the adapter on PubMedQA would mean training a different task with the wrong targets and calling it the same model. What was trained instead is a classifier for the question the page implies — can a model answer a real clinical question and say "I don't know" when it cannot.

The classifier is not the 135M language model either. LoRA training on one CPU with 1 GB of RAM is not possible on this machine; the same box kills a 0.5B model at load.

## 4. What does not follow

PubMedQA is question answering over research abstracts, not triage. 61.7% on "does this abstract support the claim" says nothing about urgency, and no urgency claim follows from it.

Real triage acuity needs MIMIC-IV-ED, which requires CITI training and a signed data use agreement in the account holder's name. That stays a ceiling, and the product page states it rather than papering over it.

The classifier is a research result. It is not wired into the intake flow, and the product page does not claim it.
