/**
 * The portal's agentgateway base URLs, exported once.
 *
 * Two ports, deliberately separate trust zones:
 *
 *   - AGW_BASE (gateway port, 4000): inference. Customer `zn-` keys and the
 *     portal's own chat key authenticate here exactly as LiteLLM accepted
 *     them — agentgateway validates any key string, so the old `zn-`→`sk-`
 *     rewrite (auth-edge) is gone.
 *   - AGW_ADMIN_BASE (admin port, 15000): the config-resource API the
 *     portal uses to mint/update/revoke keys. It has NO authentication of
 *     its own; in compose it is bound to the container network only and
 *     never published to the host (see docker-compose.yml + config
 *     `adminAddr`). On a dev laptop both default to loopback.
 */

export const AGW_BASE =
  process.env.AGENTGATEWAY_INTERNAL_URL ??
  process.env.LITELLM_INTERNAL_URL ??
  'http://127.0.0.1:4000';

export const AGW_ADMIN_BASE =
  process.env.AGENTGATEWAY_ADMIN_BASE ?? 'http://127.0.0.1:15000';

/** @deprecated transitional alias — scripts/probes still import this name. */
export const LITELLM_BASE = AGW_BASE;

/**
 * Where a route forwarding a CUSTOMER's `zn-` key should send it.
 *
 * agentgateway accepts `zn-` keys on the internal port natively, so this is
 * simply AGW_BASE unless AGENT_API_ORIGIN overrides it (compose sets it to
 * the public API origin, which exercises the same Caddy→gateway path a
 * customer's SDK takes — still a valid choice for the playground).
 */
export const CUSTOMER_KEY_BASE = (
  process.env.AGENT_API_ORIGIN ?? AGW_BASE
).replace(/\/+$/, '');
