/**
 * Gate for scripts that create BlindPay resources. Both conditions are required:
 * the explicit opt-in flag, and the instance reporting `type: "development"` via GET /v1/instances/{id}
 * (OpenAPI: development instances "move no real money"). API keys are instance-scoped, so the instance
 * type is the authoritative "is this a sandbox key" check (https://blindpay.com/docs/learn/api-keys.md).
 */
export type GateResult = { allowed: true } | { allowed: false; reason: string };

export function sandboxWriteGate(
  env: Record<string, string | undefined>,
  instanceType: 'development' | 'production' | 'unknown',
): GateResult {
  if (env.BLINDPAY_ALLOW_SANDBOX_WRITES !== '1') return { allowed: false, reason: 'BLINDPAY_ALLOW_SANDBOX_WRITES is not 1' };
  if (instanceType !== 'development') return { allowed: false, reason: `instance type is ${instanceType}, not development` };
  return { allowed: true };
}
