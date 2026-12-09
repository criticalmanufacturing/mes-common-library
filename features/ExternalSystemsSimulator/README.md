# External Systems Simulator

The External Systems Simulator stands in for external systems during MES integration testing. It can return a chosen response, perform configured actions, and record what MES sent. It lets teams exercise success and failure scenarios without depending on a live external system.

## Choose your starting point

| Reader / goal | Start here |
|---|---|
| Business analyst, functional consultant, or first-time reader | [Overview.md](/Home/Development/Tooling/External-Systems-Simulator/Overview) — purpose, benefits, limits, and terminology |
| Tester planning or executing a scenario | [GettingStarted.md](/Home/Development/Tooling/External-Systems-Simulator/GettingStarted) — prerequisites, workflow, and evidence |
| Developer or integration engineer | [Architecture.md](/Home/Development/Tooling/External-Systems-Simulator/Architecture), then [Configuration.md](/Home/Development/Tooling/External-Systems-Simulator/Configuration) |
| Automated-test author | [TestingFramework.md](/Home/Development/Tooling/External-Systems-Simulator/TestingFramework) |
| Support or environment owner | [Troubleshooting.md](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting) |

## Documentation map

| Topic | What it covers |
|---|---|
| [Overview.md](/Home/Development/Tooling/External-Systems-Simulator/Overview) | What it is, when to use it, and what a successful simulation proves |
| [GettingStarted.md](/Home/Development/Tooling/External-Systems-Simulator/GettingStarted) | Step-by-step usage: access, routing, response setup, execution, verification, and cleanup |
| [Architecture.md](/Home/Development/Tooling/External-Systems-Simulator/Architecture) | Interaction sequences for HTTP requests, Document baselines, actions, and MessageBus operations, plus components and stored state |
| [Configuration.md](/Home/Development/Tooling/External-Systems-Simulator/Configuration) | Master data, persistent defaults, one-time overrides, documents, dynamic bodies, and adding endpoints |
| [MessageBus.md](/Home/Development/Tooling/External-Systems-Simulator/MessageBus) | Configure, Retrieve, Clear, payloads, filters, and running modes |
| [Statistics.md](/Home/Development/Tooling/External-Systems-Simulator/Statistics) | What statistics mean, how to retrieve them, and how to use them as test evidence |
| [Actions.md](/Home/Development/Tooling/External-Systems-Simulator/Actions) | LogEvent, CustomCode, dependencies, and side effects |
| [TestingFramework.md](/Home/Development/Tooling/External-Systems-Simulator/TestingFramework) | Current C# helpers, routing setup, test lifecycle, assertions, and cleanup |
| [SupportedEndpoints.md](/Home/Development/Tooling/External-Systems-Simulator/SupportedEndpoints) | Current master-data endpoint catalogue and naming exceptions |
| [Troubleshooting.md](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting) | Symptoms, checks, shared-environment safety, and implementation limitations |

## Before changing anything

- Use an approved test environment, not production integrations.
- Confirm which environment and endpoint you are changing. The simulator is shared state, not a private mock inside one test.
- **One-time** means consumed by the next request to that endpoint, not automatically removed when a test ends.
- HTTP success is not proof that the real external system accepted a transaction.
- Read the [implementation limitations](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting#implementation-limitations) before relying on multiple overrides, combined retrieval, or a running-mode change.