# Training a tariff classifier from the site's own data

The tariff rows the site already publishes are labelled training data: each one
carries a plain-English description and a national code. That is the only
dataset in this repository big enough to train on, and it belongs to the
product, so nothing has to be scraped or licensed.

## What is here

- `build_dataset.py` turns the published rows into `{"text", "code", "heading"}`
  lines. The heading (first four digits) is the training target: it is the level
  a classifier can learn from a handful of examples per class.
- `eval_baseline.py` is the floor every trained model has to beat: multinomial
  naive Bayes over words, standard library only, so the number is reproducible
  on any machine with no training service reachable.

## The corpus, measured on 21 December 2026

| jurisdiction | rows with a label and a code |
| --- | --- |
| US | 37,295 |
| EG | 19,303 |
| AU | 9,991 |
| EU | 9,439 |

US, headings with at least five rows: 13,113 rows over 700 headings.

## The floor, measured

| model | vocab | top-1 | top-5 |
| --- | --- | --- | --- |
| naive Bayes, unigrams | 9,734 | 0.768 | 0.928 |
| naive Bayes, word bigrams | 47,585 | 0.861 | 0.970 |

80/20 split by row, seed 7, both runs on one CPU in under 30 seconds. The gap
between the two lines is the point: the features matter more than the model at
this size, and the data supports a real classifier.

## What a fine-tune would add, and what it needs

A multilingual encoder fine-tuned on the same pairs should beat both lines,
particularly for Arabic descriptions, which the baseline cannot read at all
because it tokenises Latin words only. That needs a GPU. Kaggle's free GPU is
the intended host and it is blocked: the stored API key reads public datasets
but every kernel push returns `401 Unauthorized`, so the account needs
verification or a fresh token before anything can train there. Hugging Face
free tier has no GPU, and this repository's sandbox has one CPU and 1 GB of RAM.

## Serving, when a model exists

The classifier is a suggestion, never a classification: the page shows the
heading it would pick and the rows behind it, and the person still chooses. Two
free ways to serve it:

1. Ship the weights as a static asset and score in the Worker. The site already
   serves 84 MB of tariff data, so a few megabytes of weights is in keeping, and
   inference is a dot product per heading.
2. Train a small encoder and call it through a Hugging Face Space on the free
   CPU tier. Slower (cold starts) and it adds a third party to a page that
   currently calls none for this step.

Option 1 keeps the free-and-open rule and adds no dependency.
