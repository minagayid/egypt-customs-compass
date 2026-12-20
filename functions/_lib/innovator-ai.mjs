/** Run Innovator user-input calls through AI Gateway without caching or logs. */

export function gatewayId(env) {
  const id = env && typeof env.AI_GATEWAY_ID === 'string' ? env.AI_GATEWAY_ID.trim() : '';
  return id || 'default';
}

/** Cache and log overrides cannot be enabled for Innovator user inputs. */
export function aiRun(env, model, inputs, opts = {}) {
  const options = { ...opts, gateway: { id: gatewayId(env), skipCache: true, collectLog: false } };
  return env.AI.run(model, inputs, options);
}

/** Whether this deployment can run a model at all. */
export function aiReady(env) {
  return Boolean(env && env.AI && typeof env.AI.run === 'function');
}
