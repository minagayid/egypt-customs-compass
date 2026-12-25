// version.json says who published the build. It said "unattributed (agent <agent@local>)" on three
// deploys in a row while the real publisher was known in two other places: the commit's author line
// when an agent named itself, and GitHub's own actor on the run that deployed.
//
// The rule lives in scripts/deploy_attribution.py and is run here as it runs in the build, rather
// than restated in JavaScript where the two could drift.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const AGENT = 'agent-01M9ZH9JFJ264SZV84G5ZRJG8P';

function resolve(author, committer, actor = '', event = '') {
  const script = [
    'import sys, json',
    `sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'scripts'))})`,
    'from deploy_attribution import deployed_by',
    `print(json.dumps(deployed_by(${[author, committer, actor, event].map((v) => JSON.stringify(v)).join(', ')})))`,
  ].join('\n');
  const [value, source] = JSON.parse(execFileSync('python3', ['-c', script], { encoding: 'utf8' }));
  return { value, source };
}

test('an agent that named itself is the publisher, from either identity line', () => {
  const author = resolve(`Atlas agent (${AGENT}) <${AGENT}@agents.atlas.invalid>`, 'Instinct agent <agent@instinct.local>');
  assert.equal(author.value, AGENT);
  assert.equal(author.source, 'commit author');
  // A tool that rewrites the committer puts it there instead; that still counts.
  const committer = resolve('agent <agent@local>', `Atlas agent (${AGENT}) <${AGENT}@agents.atlas.invalid>`);
  assert.equal(committer.value, AGENT);
  assert.equal(committer.source, 'commit committer');
});

test('a commit with no agent id names the workflow that published it', () => {
  const got = resolve('agent <agent@local>', 'agent <agent@local>', 'minagayid', 'push');
  assert.equal(got.value, 'minagayid (github actions, push)', 'the publisher was known and still reported as unknown');
  assert.equal(got.source, 'workflow actor');
  // The triggering actor wins over the actor that re-ran the workflow.
  assert.equal(resolve('a <a@b>', 'a <a@b>', 'mina', 'workflow_dispatch').value, 'mina (github actions, workflow_dispatch)');
});

test('nothing is dressed up as an identity when nothing is known', () => {
  const got = resolve('agent <agent@local>', 'agent <agent@local>');
  assert.equal(got.value, 'unattributed (agent <agent@local>)');
  assert.equal(got.source, 'none');
  assert.equal(resolve('', '', '').value, 'unattributed (no commit identity)');
});

test('the build writes the value, where it came from, and how it arrived', () => {
  const source = execFileSync('git', ['show', 'HEAD:scripts/build-atlas.py'], { cwd: ROOT, encoding: 'utf8' });
  /* Each field is named for what it actually says: who is credited, where that came from, and
     how the build reached production. `deployed_by` was one name doing all three jobs. */
  assert.match(source, /_stamp\['attributed_to'\] = _deployed_by/);
  assert.match(source, /_stamp\['attribution_source'\] = _deployed_by_source/);
  assert.match(source, /_stamp\['deployed_via'\] = /);
  assert.match(source, /GITHUB_TRIGGERING_ACTOR/);
  /* The old keys are gone, not kept beside the new ones: a reader who finds both cannot tell
     which one is the answer. */
  assert.doesNotMatch(source, /_stamp\['deployed_by'\]/);
  assert.doesNotMatch(source, /_stamp\['deployed_by_source'\]/);
});
