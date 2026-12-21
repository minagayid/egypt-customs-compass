#!/usr/bin/env python3
"""Fine-tune a multilingual encoder on the tariff pairs. Runs as a Kaggle kernel.

It is written to be pushed as-is once the account can push kernels:

    kaggle kernels push -p tools/tariff-train/kaggle

What it does:
  1. clones the public repository and builds the pairs with build_dataset.py,
     so the training data is the same rows the site serves;
  2. fine-tunes distilbert-base-multilingual-cased on description -> heading for
     the languages we hold (US and EG), which the naive Bayes baseline cannot
     read in Arabic at all;
  3. prints top-1 and top-5 on a held-out 20% so the number is comparable with
     the baseline in README.md;
  4. saves the model to /kaggle/working, and pushes it to the Hugging Face Hub
     when HF_TOKEN is set in the kernel's secrets.

Nothing here spends money: Kaggle's GPU is free, the model is small, and the
Hub push is to a public repository.
"""
import json
import os
import subprocess
import sys

REPO = 'https://github.com/minagayid/egypt-customs-compass.git'
WORK = '/kaggle/working/atlas'
EPOCHS = int(os.environ.get('EPOCHS', '3'))
BATCH = int(os.environ.get('BATCH', '32'))
BASE = os.environ.get('BASE_MODEL', 'distilbert-base-multilingual-cased')


def build_pairs():
    if not os.path.isdir(WORK):
        subprocess.run(['git', 'clone', '--depth', '1', REPO, WORK], check=True)
    rows = []
    for juris in ('US', 'EG'):
        part = f'/kaggle/working/{juris}.jsonl'
        subprocess.run([sys.executable, f'{WORK}/tools/tariff-train/build_dataset.py',
                        '--jurisdiction', juris, '--out', part], check=True)
        with open(part, encoding='utf-8') as fh:
            rows.extend(json.loads(line) for line in fh)
    return rows


def main():
    import numpy as np
    import torch
    from datasets import Dataset
    from transformers import (AutoModelForSequenceClassification, AutoTokenizer,
                              Trainer, TrainingArguments)

    rows = build_pairs()
    labels = sorted({r['heading'] for r in rows})
    index = {label: i for i, label in enumerate(labels)}
    print(json.dumps({'rows': len(rows), 'headings': len(labels)}))

    ds = Dataset.from_dict({
        'text': [r['text'] for r in rows],
        'label': [index[r['heading']] for r in rows],
    }).train_test_split(test_size=0.2, seed=7)

    tokenizer = AutoTokenizer.from_pretrained(BASE)

    def encode(batch):
        return tokenizer(batch['text'], truncation=True, padding='max_length', max_length=64)

    encoded = ds.map(encode, batched=True)

    model = AutoModelForSequenceClassification.from_pretrained(BASE, num_labels=len(labels))
    args = TrainingArguments(
        output_dir='/kaggle/working/model',
        per_device_train_batch_size=BATCH,
        per_device_eval_batch_size=BATCH,
        num_train_epochs=EPOCHS,
        learning_rate=3e-5,
        eval_strategy='epoch',
        save_strategy='no',
        report_to='none',
        fp16=torch.cuda.is_available(),
    )
    trainer = Trainer(model=model, args=args, train_dataset=encoded['train'], eval_dataset=encoded['test'])
    trainer.train()

    logits = trainer.predict(encoded['test']).predictions
    order = np.argsort(-logits, axis=1)
    truth = np.array(encoded['test']['label'])
    top1 = float((order[:, 0] == truth).mean())
    top5 = float((order[:, :5] == truth[:, None]).any(axis=1).mean())
    print(json.dumps({'top1': round(top1, 4), 'top5': round(top5, 4), 'test': len(truth)}))

    model.save_pretrained('/kaggle/working/model')
    tokenizer.save_pretrained('/kaggle/working/model')
    with open('/kaggle/working/model/labels.json', 'w', encoding='utf-8') as fh:
        json.dump(labels, fh)

    token = os.environ.get('HF_TOKEN')
    if token:
        from huggingface_hub import HfApi
        api = HfApi(token=token)
        repo = os.environ.get('HF_REPO', 'minagayid/atlas-tariff-headings')
        api.create_repo(repo, exist_ok=True)
        api.upload_folder(folder_path='/kaggle/working/model', repo_id=repo)
        print('pushed', repo)


if __name__ == '__main__':
    main()
