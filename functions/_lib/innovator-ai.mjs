/** Run Innovator user-input calls through AI Gateway without caching or logs. */

export function gatewayId(env) {
  const id = env && typeof env.AI_GATEWAY_ID === 'string' ? env.AI_GATEWAY_ID.trim() : '';
  return id || 'default';
}

/** Cache and log overrides cannot be enabled for Innovator user inputs. */
/* Workers AI is switched off across this deployment on 21 December 2026, at the
   account owner's instruction, while the account's plan is checked after a day of
   429s. Nothing below calls it unless the deployment sets WORKERS_AI_ENABLED=true:
   absence of the variable means off, so a deployment that forgets it cannot spend
   by accident. Groq is free and is unaffected; concepts and talk keep working. */
export function workersEnabled(env) {
  return String(env && env.WORKERS_AI_ENABLED || '').trim().toLowerCase() === 'true';
}

export function aiRun(env, model, inputs, opts = {}) {
  if (!workersEnabled(env)) {
    throw Object.assign(new Error('workers_ai_disabled'), { reason: 'workers_ai_disabled' });
  }
  const options = { ...opts, gateway: { id: gatewayId(env), skipCache: true, collectLog: false } };
  return env.AI.run(model, inputs, options);
}

/** Whether this deployment can run a model at all. Off unless explicitly enabled. */
export function aiReady(env) {
  return workersEnabled(env) && Boolean(env && env.AI && typeof env.AI.run === 'function');
}
