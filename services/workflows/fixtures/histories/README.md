# Temporal Replay Histories

Store sanitized JSON workflow execution histories exported from Temporal (`temporal workflow show --output json`) in this directory.

Once live/staging workflows run, add replay assertions in `src/__tests__/` using `Worker.runReplayHistory()` to guarantee every workflow change preserves determinism for in-flight HITL executions.
