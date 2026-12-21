/** Run Innovator user-input calls through AI Gateway without caching or logs. */

export function gatewayId(env) {
  const id = env && typeof env.AI_GATEWAY_ID === 'string' ? env.AI_GATEWAY_ID.trim() : '';
  return id || 'default';
}

/** Cache and log overrides cannot be enabled for Innovator user inputs. */
/* Workers AI is on, on the free plan. It was switched off for an hour on
   21 December 2026 while the account's plan was checked; the check found the free
   tier, where exceeding the allocation fails the request instead of charging, so
   it is back. The switch stays as a kill switch: WORKERS_AI_ENABLED=false turns
   every call off without a code change, and anything else, including no value at
   all, leaves it on. */
export function workersEnabled(env) {
  const flag = String((env && env.WORKERS_AI_ENABLED) || '').trim().toLowerCase();
  return flag !== 'false' && flag !== 'off' && flag !== '0';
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
