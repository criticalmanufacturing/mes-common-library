# External Systems Simulator

The External Systems Simulator stands in for external systems during MES integration testing. It can return a chosen response, perform configured actions, and record what MES sent. It lets teams exercise success and failure scenarios without depending on a live external system.

## Choose your starting point

| Reader / goal | Start here |
|---|---|
| Business analyst, functional consultant, or first-time reader | [Overview.md](Documentation/Overview.md) — purpose, benefits, limits, and terminology |
| Tester planning or executing a scenario | [GettingStarted.md](Documentation/GettingStarted.md) — prerequisites, workflow, and evidence |
| Developer or integration engineer | [Architecture.md](Documentation/Architecture.md), then [Configuration.md](Documentation/Configuration.md) |
| Automated-test author | [TestingFramework.md](Documentation/TestingFramework.md) |
| Support or environment owner | [Troubleshooting.md](Documentation/Troubleshooting.md) |

## Documentation map

| Topic | What it covers |
|---|---|
| [Overview.md](Documentation/Overview.md) | What it is, when to use it, and what a successful simulation proves |
| [GettingStarted.md](Documentation/GettingStarted.md) | Step-by-step usage: access, routing, response setup, execution, verification, and cleanup |
| [Architecture.md](Documentation/Architecture.md) | Interaction sequences for HTTP requests, Document baselines, actions, and MessageBus operations, plus components and stored state |
| [Configuration.md](Documentation/Configuration.md) | Master data, persistent defaults, one-time overrides, documents, dynamic bodies, and adding endpoints |
| [MessageBus.md](Documentation/MessageBus.md) | Configure, Retrieve, Clear, payloads, filters, and running modes |
| [Statistics.md](Documentation/Statistics.md) | What statistics mean, how to retrieve them, and how to use them as test evidence |
| [Actions.md](Documentation/Actions.md) | LogEvent, CustomCode, dependencies, and side effects |
| [TestingFramework.md](Documentation/TestingFramework.md) | Current C# helpers, routing setup, test lifecycle, assertions, and cleanup |
| [SupportedEndpoints.md](Documentation/SupportedEndpoints.md) | Current master-data endpoint catalogue and naming exceptions |
| [Troubleshooting.md](Documentation/Troubleshooting.md) | Symptoms, checks, shared-environment safety, and implementation limitations |

## Before changing anything

- Use an approved test environment, not production integrations.
- Confirm which environment and endpoint you are changing. The simulator is shared state, not a private mock inside one test.
- **One-time** means consumed by the next request to that endpoint, not automatically removed when a test ends.
- HTTP success is not proof that the real external system accepted a transaction.
- Read the [implementation limitations](Documentation/Troubleshooting.md#implementation-limitations) before relying on multiple overrides, combined retrieval, or a running-mode change.