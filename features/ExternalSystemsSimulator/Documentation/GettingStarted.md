# Getting started

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Background: [Overview.md](/Home/Development/Tooling/External-Systems-Simulator/Overview)

This guide explains how to use the simulator for an MES integration test, from finding the correct endpoint to restoring the environment afterward. It assumes an existing MES test environment; installation and deployment are outside its scope.

## 1. Confirm the simulator is available

The simulator runs inside the MES stack as a Connect IoT service. You do not start a separate mock server for each test.

### Check availability in the MES UI

1. Open **Automation → Connect IoT** in MES.
2. Select **Refresh** to retrieve the current status.
3. Locate `ExternalSystemsSimulatorManager` and its simulator controller, associated with `ExternalSystemsSimulatorSite`. The instance label may differ by environment.
4. Check that the controller is running and its `RESTServer` driver shows **COMMUNICATING**.

### Confirm the integration prerequisites

A healthy controller and communicating driver do not, by themselves, prove that the selected integration is ready. Also confirm that:

- The required endpoint configuration has been imported and is enabled.
- MES can reach the simulator's HTTP listener and the integration is routed to it, as described in step 3 below.
- Your control client or test runner can reach MessageBus if you need runtime configuration or statistics.

For automated tests, `SimulatorEndpointSetup.ValidateControllerRunning()` provides a programmatic controller-state check for `ExternalSystemsSimulator`. Like the UI status check, it does not replace endpoint, routing, or connectivity verification.

The simulator's internal base address is `http://externalsystemssimulatormanager:8080`. A client outside the environment's network needs an approved access route; do not assume the simulator is available on your computer's localhost.

If these checks fail, resolve them with the environment owner before proceeding. See [Troubleshooting.md](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting).

## 2. Find the integration you want to simulate

Start with the MES operation you want to test and identify the external call it should make. Find that call in [SupportedEndpoints.md](/Home/Development/Tooling/External-Systems-Simulator/SupportedEndpoints) and record:

| Information                            | Why you need it                                                  |
| -------------------------------------- | ---------------------------------------------------------------- |
| External integration and MES operation | Identifies the business flow to execute                          |
| HTTP method and path                   | Identifies where MES must send its request                       |
| Automation Event name                  | Identifies the endpoint to configure or query through MessageBus |
| Default response                       | Determines the endpoint's default response                       |

The HTTP path, Automation Event name, and C# constant name are different identifiers but should refer to the same endpoint. Use the exact event name for MessageBus operations and the method/path for HTTP traffic. Take each identifier from the catalogue rather than deriving one from another, because the names do not always match.

If the endpoint is not registered, a developer must add and deploy it first. **A runtime Configure request cannot create an endpoint.** For instructions follow [Configuration.md](/Home/Development/Tooling/External-Systems-Simulator/Configuration#adding-an-endpoint-developer-checklist).

## 3. Route the MES integration to the simulator

**Preparing a simulated response does not redirect MES traffic.** The relevant integration configuration must point to the simulator instead of the real external system.

Before changing routing:

1. Confirm you are in the intended test environment.
2. Agree which integration routes may be changed and who else uses them.
3. Capture the original values or use the test framework's configuration-entry manager so they can be restored.

Choose the setup method for your situation:

| How you are working                                      | How to set up routing                                                                                                                                                                                                              |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Automated C# test                                        | Use the relevant `SimulatorEndpointSetup` utility method with a managed `ConfigurationEntryManager`, which allows proper cleanup (more details on [TestingFramework](/Home/Development/Tooling/External-Systems-Simulator/TestingFramework#prerequisites-and-routing))          |
| Manual MES test                                          | Have the integration/environment owner update the integration's MES configuration entries to the simulator address and route, following that integration's configuration model                                                     |
| Direct HTTP smoke check<br />(Validate Simulator config) | Follow [Troubleshooting — Direct HTTP smoke test](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting#direct-http-smoke-test) to confirm HTTP access and send a test request. Beware this checks the simulator but does not establish that MES is routed correctly. |

Integrations may use separate base-address and route settings; others use a complete endpoint URL. Ensure routes match what is set up on the simulator. See [TestingFramework](/Home/Development/Tooling/External-Systems-Simulator/TestingFramework#prerequisites-and-routing) for routing helpers.

## 4. Choose the response behavior

First check whether the deployed default already meets your needs. **You do not need a new configuration for every test.**

| Requirement                                    | What to do                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| Use existing baseline behavior                 | Leave the response unchanged; confirm no pending override takes precedence            |
| Return a different body or status for one call | Add a one-time override through MessageBus or `SimulatorCommon.ConfigureEndpoint()` |
| Provide the same baseline behavior repeatedly | Configure and deploy persistent defaults in the Automation Event's `ExtendedData` JSON; for a Document-backed baseline, set `DocumentName` there to the MES Document name. See [Document-backed defaults](/Home/Development/Tooling/External-Systems-Simulator/Configuration#document-backed-defaults). |
| Perform an MES side effect                     | Configure an action and plan verification and restoration of the affected entity      |

For an override, specify the event name, response status, response body, and any actions. A configuration ID aids traceability; it does not reserve the response for a particular test or request body.

Follow the instructions for your chosen method:

- [Configuration.md](/Home/Development/Tooling/External-Systems-Simulator/Configuration) — persistent defaults, Documents, overrides, and dynamic values.
- [MessageBus.md](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#configure) — request/reply topics and payloads for a MessageBus client.
- [TestingFramework.md](/Home/Development/Tooling/External-Systems-Simulator/TestingFramework) — C# configuration and test lifecycle.
- [Actions.md](/Home/Development/Tooling/External-Systems-Simulator/Actions) — state transitions and custom logic.

Most reviewed endpoints default to HTTP 200 with `{}`, not an echo of the incoming request. Document-backed endpoints use the defaults from the Document referenced by the event's deployed `ExtendedData.DocumentName`. Creating a new Document alone does not change an endpoint's response.

### Establish a clean, isolated baseline

Before configuring or executing:

- Coordinate endpoint use so another caller cannot consume your response.
- Inspect pending overrides through `ExternalSystemsSimulator.Retrieve.Configuration.<EventName>` with payload `{}`.
- If evidence is required, confirm statistics are enabled and inspect existing records through `ExternalSystemsSimulator.Retrieve.Statistics.<EventName>` with payload `{}`.
- Save any evidence that must be retained, clear only the agreed state, and verify cleanup.

Use explicit configuration/statistics retrieval rather than combined retrieval in the inspected implementation. Clear operations also have caveats: a reply alone does not prove state was removed. See [MessageBus.md](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#clear) for details on how to proceed with the requests.

Avoid global running-mode changes for routine testing. They affect other callers, and restoring `Full` has a known implementation limitation (eg: Performance Testing/Parallel runs).

## 5. Execute the MES operation

Perform the normal business operation through MES or the automated test flow. MES should send its external request to the simulator, receive the selected response, and handle it as an integration response.

- **Manual test:** the functional tester performs the MES operation; the technical owner manages routing, response configuration, and evidence retrieval.
- **Automated test:** configure the response, trigger the MES operation, and await the relevant integration completion before asserting on statistics.
- **Direct HTTP check:** useful for checking the endpoint itself, but not a substitute for exercising MES when testing its integration behavior.

An override is consumed by one request to the event. If no request arrives, it remains pending. If several overrides exist, the inspected implementation consumes the newest first. For a sequence of responses, configure and execute one call at a time unless you deliberately account for that ordering.

## 6. Inspect the result

Check both the MES outcome and simulator evidence:

| Check                            | What to inspect                                                        |
| -------------------------------- | ---------------------------------------------------------------------- |
| The integration was called       | Statistics for the intended event and observation period               |
| MES sent the correct data        | `ReceivedBody`, including business identifiers and payload structure |
| The intended response was used   | `ReplySent`, `StatusCodeSent`, and the selected `EndpointConfig` |
| MES handled the result correctly | Expected business outcome, error handling, retry, or entity state      |
| Actions completed as expected    | Actual state of affected entities and relevant logs                    |

Use the statistics MessageBus topic above or `SimulatorCommon.GetEndpointStatistics()`. See [Statistics.md](/Home/Development/Tooling/External-Systems-Simulator/Statistics) for field meanings and limitations.

A deliberately configured HTTP error is not necessarily a simulator failure. Conversely, a successful status or expected call count alone does not prove correctness.

Save the environment, scenario identifier, expected/actual outcome, and relevant evidence before clearing it. Apply normal data-handling rules to saved payloads.

## 7. Clean up and restore

At the end of the test, including when it fails:

1. Preserve required diagnostics and evidence.
2. Remove unused overrides and clear only the state you are authorized to remove; verify through explicit retrieval.
3. Restore MES entities changed by actions or test operations.
4. Restore changed integration routing and shared settings. In C# tests, do this in `[TestCleanup]` by calling `TearDown()` on the retained configuration-entry manager.
5. Release the endpoint for other users.

Clearing simulator state does not restore routing or roll back MES changes. Do not rely on restart to remove overrides, and do not use global Clear while other scenarios are running.

## Ready-to-use checklist

- Simulator available and required connectivity confirmed.
- Endpoint, event name, baseline response, and expected MES outcome identified.
- Integration routed to the simulator; original settings retained.
- Endpoint use coordinated and initial state verified.
- Required response/actions prepared; statistics available if needed.
- MES operation executed and outcome checked against evidence.
- Evidence saved, unused overrides removed, and routing/test data restored.
