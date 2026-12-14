# Gemini local configuration and transient failures

Set `Ai__ApiKey` only in the server environment. Never put it in source, GitHub, frontend or screenshots. Optional `Ai__Model` overrides the default `gemini-flash-lite-latest`. This alias can change provider versions over time; pin an explicitly supported model for deployments where version/pricing stability is required. No automatic fallback to a different model is performed.

The previously hardcoded `gemini-2.5-flash` returned 404 for the local user's request. On 15 December 2026, a minimal generateContent request and a two-activity draft through the local application succeeded with `gemini-flash-lite-latest`. A later user request returned 503; this is a transient provider failure, not evidence of an invalid key. See Google's [retry guidance](https://aistudio.google.com/docs/troubleshooting#retry-strategy) and [model lifecycle](https://aistudio.google.com/docs/deprecations).

The app retries the same model/payload for HTTP 502/503/504, at most three total attempts, with exponential delay (1s, 2s) and jitter. Retry-After is respected; a cooldown over 8 seconds ends the request instead of retrying too early. All attempts share a 70-second deadline and propagate client cancellation. Network failures/timeouts show sanitized messages; they are not blindly replayed. HTTP 400/401/403/404/429 are not automatically retried. Retries can incur provider usage; no unlimited loop, model escalation or hidden switch to rules is used.

Successful generation still creates only a draft; explicit confirmation is required to change the official itinerary. Exhausted attempts cannot save a partial draft or activity. If Gemini remains unavailable, wait and retry or explicitly uncheck Gemini for the labeled rule template.

19 isolated mock assertions cover temporary failure then recovery, bounded failures, original payload/model, no retries on permanent errors/quota, long cooldown and cancellation. Mock recovery is not evidence that Google's live service is always available. Existing API and money regressions remain in place.
