/**
 * Production KeyGateway — the agentgateway config-resource adapter.
 *
 * Deliberately thin: every policy decision lives in ./service.ts and
 * ./policy.ts, and every failure-to-decide lives in the service's error
 * mapping. This file translates our vocabulary into the resource API's
 * fields and nothing else, so there is exactly one place to look when
 * the gateway's API moves.
 */

import { deleteKey, generateKey, getKeyInfo } from '@/lib/agentgateway/client';
import type {
  GatewayGenerateInput,
  GatewayGenerateResult,
  KeyGateway,
} from '@/lib/keys/types';

export const gateway: KeyGateway = {
  async generate(input: GatewayGenerateInput): Promise<GatewayGenerateResult> {
    const issued = await generateKey({
      key: input.key,
      keyAlias: input.keyAlias,
      organizationId: input.organizationId,
      userId: input.userId,
      models: input.models,
    });

    return {
      key: issued.key,
      keyName: issued.key_name,
      token: issued.token,
    };
  },

  /**
   * `token` is the key-resource id — the only identifier the resource
   * routes accept. Deleting revokes immediately; the portal's own row is
   * marked revoked by the service only after this confirms.
   */
  async revoke(token: string): Promise<void> {
    await deleteKey(token);
  },

  async info(token: string) {
    const info = await getKeyInfo(token);
    return {
      // agentgateway exposes no per-key last-used field; the portal's own
      // lastUsedAt column (written by the collector) is the fallback the
      // service already applies.
      lastUsed: info.last_active ?? null,
      models: info.models ?? [],
    };
  },
};
