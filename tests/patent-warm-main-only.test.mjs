import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const workflow=readFileSync(new URL('../.github/workflows/patent-index-warm.yml',import.meta.url),'utf8');
const push=workflow.slice(workflow.indexOf('\n  push:'),workflow.indexOf('\n  schedule:'));
test('production warming on push is restricted to main, not QA branches',()=>{
 assert.match(push,/\n    branches:\s*\[main\](?:\n|$)/);
 assert.match(push,/functions\/api\/patent\.js/);
 assert.match(push,/atlas-pages\/innovator\.js/);
});
test('warm job cannot run on non-main dispatch or tag',()=>{
 assert.match(workflow,/\n  warm:\n(?:[ \t]*#[^\n]*\n)*    if: github\.ref == 'refs\/heads\/main'\n/);
 assert.match(workflow,/workflow_dispatch:/);
});
test('the established hourly schedule and six-hour floor stay intact',()=>{
 assert.match(workflow,/cron: '17 \* \* \* \*'/);
 assert.match(workflow,/21600000/);
 assert.match(workflow,/steps\.fresh\.outputs\.skip/);
});
