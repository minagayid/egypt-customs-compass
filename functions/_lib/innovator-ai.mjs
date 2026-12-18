/**
 * One way to call a model, so every call goes through AI Gateway.
 *
 * The gateway is where the cache lives: identical requests are answered from
 * Cloudflare's cache instead of the model, which is where most of the saving is.
 * Caching is off by default in AI Gateway and has to be switched on for the
 * gateway this points at; the id comes from AI_GATEWAY_ID and falls back to the
 * account's default gateway, so a deployment needs no new secret.
 *
 * A call with no gateway configured is still a call, so this never silently
 * bypasses the gateway: it passes the default gateway id.
 */

export function gatewayId(env) {
  const id = env && typeof env.AI_GATEWAY_ID === 'string' ? env.AI_GATEWAY_ID.trim() : '';
  return id || 'default';
}

/** Run one model call through the gateway. `opts` may add cache behaviour. */
export function aiRun(env, model, inputs, opts = {}) {
  const options = Object.assign({ gateway: { id: gatewayId(env) } }, opts);
  return env.AI.run(model, inputs, options);
}

/** Whether this deployment can run a model at all. */
export function aiReady(env) {
  return Boolean(env && env.AI && typeof env.AI.run === 'function');
}
