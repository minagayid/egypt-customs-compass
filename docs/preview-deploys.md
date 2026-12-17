# Preview deployments: the dispatch ref is the content

A preview deployment is dispatched from the workflow:

```
gh workflow run demo-checks.yml --ref <branch> -f preview_branch=<branch>
```

The publish job checks out **the ref the dispatch runs on**, builds that tree, and
then passes the `preview_branch` input only as the Pages branch label:

```
wrangler pages deploy dist --project-name=atlasworkbench --branch="$PREVIEW_BRANCH"
```

So `--ref main -f preview_branch=feat/something` deploys **main's** bundle under
the `feat-something.atlasworkbench.pages.dev` alias. If the branch carries a
Pages Function that main does not have, the alias loses that function and its
route answers a bare `405` with an empty body, which reads like a method problem
and is really a missing function.

Dispatch on the branch itself:

```
gh workflow run demo-checks.yml --ref feat/something -f preview_branch=feat/something
```

Two habits that would have caught this sooner:

- A bare `405` with `content-length: 0` is not our function answering. Our
  handlers return JSON (`{"error":"method_not_allowed"}`). No JSON, no function.
- After a preview deploy, call one endpoint the branch adds before believing the
  alias is current.

# Redirect modes in Workers

`redirect: 'error'` is accepted by Node and rejected by the Workers runtime, which
throws before the request leaves the isolate. Use `redirect: 'manual'` and treat a
3xx as an upstream error, which is what `functions/_lib/innovator-sources.mjs`
does now. `demo-checks.yml` greps `functions/` for the rejected value and fails
the build, so it cannot come back in a copy-paste.
