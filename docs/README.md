# VeySur documentation

Developer and operator documentation for the self-hostable VeySur. Start with the document that
matches what you are doing.

| Document | Read it to |
|---|---|
| [architecture.md](./architecture.md) | Understand the services, routing, data and scheduling model |
| [deployment.md](./deployment.md) | Install a self-hosted instance and create the first account |
| [maintenance.md](./maintenance.md) | Upgrade, back up, restore, move to another server, and run day-to-day operations |
| [configuration.md](./configuration.md) | Look up every `.env` key and the values fixed at image build time |
| [email.md](./email.md) | Set up the SMTP relay and sender address, and test it |
| [storage.md](./storage.md) | Choose local disk or S3 file storage and see how files are served |
| [tls.md](./tls.md) | Choose and troubleshoot HTTPS |
| [development.md](./development.md) | Run the live-reload dev loop, run tests, contribute |
| [trunk-based-development.md](./trunk-based-development.md) | Understand the branching, merge and release workflow |
| [releasing.md](./releasing.md) | Cut a release with `scripts/release.sh`, step by step |
| [lockfiles.md](./lockfiles.md) | Change a dependency, including in a submodule, without leaving a lockfile stale |
| [model-types.md](./model-types.md) | See how model types and constructor defaults come from DataCapy schemas |
| [timestamps.md](./timestamps.md) | See how timestamps are stored, transmitted, filtered and displayed |
| [survey-publishing.md](./survey-publishing.md) | Understand how a survey is published and snapshotted |
| [snapshot-hash-deduplication.md](./snapshot-hash-deduplication.md) | Understand how identical snapshots are reused |
| [publication-response-merge.md](./publication-response-merge.md) | Understand how responses merge across publications |
| [survey-language-loading.md](./survey-language-loading.md) | Understand how survey language variants load |

The runtime is Docker Compose. Everything an operator needs is in `deploy/`; the `deploy/README.md`
holds a short quickstart that points back here.
