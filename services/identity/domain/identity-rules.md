# Identity & RBAC Domain Rules

- Roles: `admin`, `operator`, `viewer`. Every operator must hold at least one role.
- Internal JWTs are signed with `EdDSA` (`Ed25519`), `iss: "cilqe-identity"`, `aud: "cilqe-internal"`, and `exp - iat <= 300` seconds.
- Sign-in uses sliding-window rate limiting per IP and per email, returning generic `401 Invalid email or password` without leaking email existence.
