# Temporal & Slack HITL Patterns

## 1. Slack 3-Second Ack Pattern
1. Verify `X-Slack-Signature` + timestamp (`<= 5 min` skew).
2. Return HTTP `200` immediately (or ack modal submission cleanly within 3 seconds).
3. Enqueue/execute decision validation (`reviewId` + `version` + reviewer RBAC), signal the Temporal workflow, and call `chat.update` to replace action buttons with the audit stamp.

## 2. Long-Lived HITL Wait Loop
- Use `condition(() => decision !== null, '24 hours')` inside a bounded reminder loop to send Slack reminder nudges without blocking worker threads.
- Export sanitized workflow histories to `services/workflows/fixtures/histories/` and run `Worker.runReplayHistory()` whenever modifying live workflow paths.
