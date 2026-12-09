# Troubleshooting and operational safety

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Related: [Statistics.md](/Home/Development/Tooling/External-Systems-Simulator/Statistics), [MessageBus.md](/Home/Development/Tooling/External-Systems-Simulator/MessageBus)

## First checks

1. Confirm the environment, source/deployment version, and exact endpoint event name.
2. Confirm whether the call is HTTP traffic or a MessageBus control request.
3. In MES, open **Automation → Connect IoT**, select **Refresh**, and locate `ExternalSystemsSimulatorManager` and its controller associated with `ExternalSystemsSimulatorSite`. Confirm the controller is running and its `RESTServer` driver shows **COMMUNICATING**. The instance label may differ by environment.
4. Check endpoint configuration, integration routing, and caller connectivity separately. A running controller and communicating driver do not prove that the selected integration is ready.
5. Inspect pending configurations and statistics through the explicit subsection topics.
6. Preserve logs/evidence before any destructive reset.

The same UI availability check is described in [GettingStarted.md](/Home/Development/Tooling/External-Systems-Simulator/GettingStarted#check-availability-in-the-mes-ui). Automated tests can use `SimulatorEndpointSetup.ValidateControllerRunning()` to check the simulator controller's state; this does not replace endpoint, routing, or connectivity verification.

## Symptom guide

| Symptom                                                                          | Checks / next action                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Simulator is missing from Connect IoT                                            | Refresh **Automation → Connect IoT** and look for `ExternalSystemsSimulatorManager` and the controller associated with `ExternalSystemsSimulatorSite`; if absent, ask the environment owner to check deployment and imported master data |
| Controller is stopped or test setup says simulator is not running                | Check the simulator controller's state on **Automation → Connect IoT**; coordinate with the environment owner before starting or restarting shared components                                                                                |
| RESTServer is not COMMUNICATING                                                  | Refresh the Connect IoT page and check the simulator's `RESTServer` driver status; ask the environment owner to inspect driver/controller logs and configuration                                                                                  |
| Controller is running and RESTServer is COMMUNICATING, but the integration fails | Verify the required endpoint is imported/enabled, MES routing points to the simulator, and the caller can reach its HTTP listener; check MessageBus separately for control requests                                                                 |
| MessageBus request gets no reply                                                 | Check transport settings, correct topic/event spelling, controller subscription, and logs; a no-reply helper result may mark the test Inconclusive                                                                                                  |
| HTTP request cannot reach the service                                            | Check the caller's network, internal DNS, port 8080 routing, and any local forwarding; MessageBus connectivity does not prove HTTP connectivity                                                                                                     |
| HTTP route is missing or wrong                                                   | Compare deployed `DeviceEventId` and method with the catalogue; confirm changes were imported/deployed                                                                                                                                            |
| Configure succeeds but real system is still called                               | Check MES integration configuration; Configure does not redirect MES routing                                                                                                                                                                        |
| Response body is `{}` rather than the request                                  | Check `DefaultBody`; most reviewed master-data defaults explicitly return `{}`                                                                                                                                                                  |
| Overrides execute in the wrong order                                             | They are a newest-first stack in the inspected code; configure and execute one at a time                                                                                                                                                            |
| Response seems intended for another test                                         | Shared endpoint state; another call may have consumed the override. Reserve/isolate the endpoint                                                                                                                                                    |
| Template value is empty                                                          | Confirm exact request path, case, nesting, and array index; missing/null values become `""`                                                                                                                                                       |
| Template number becomes text                                                     | String interpolation uses `String(value)`; it does not preserve the request field's JSON type                                                                                                                                                     |
| Persistent actions do not run                                                    | Use `DefaultActions` in event/Document defaults, not the runtime field name `ActionsToExecute`                                                                                                                                                  |
| LogEvent fails                                                                   | Verify entity identity/type, permissions, current state, and a valid transition to `ToState`                                                                                                                                                      |
| CustomCode runs but reply is unchanged                                           | Its return value is logged, not used as the HTTP body                                                                                                                                                                                               |
| New Document has no effect | Verify that `DocumentName` inside the Automation Event's deployed `ExtendedData` JSON references the intended MES Document name. Creating a Document alone does not select it. Check that no pending override takes precedence; see [Document-backed defaults](/Home/Development/Tooling/External-Systems-Simulator/Configuration#document-backed-defaults). |
| Document-backed response fails | Check the event's `ExtendedData.DocumentName` reference, imported Document content, JSON validity, access, and download errors. |
| Statistics are null/unavailable                                                  | Check `RunningMode`; `NoStatistics` disables collection and helper retrieval                                                                                                                                                                    |
| Combined query has no arrays                                                     | Use explicit `.Configuration.` and `.Statistics.` requests; combined retrieval is defective in this snapshot                                                                                                                                    |
| Clear replies but state remains                                                  | Verify deletion with explicit retrieval; endpoint filtering has an unawaited asynchronous call                                                                                                                                                      |
| Request times out while actions run                                              | Check missing/circular/failed dependencies, action states, service errors, and driver timeout; do not repeat state-changing calls blindly                                                                                                           |

## Implementation limitations

These are **static source-review findings**, not claims that all deployments exhibit identical symptoms. They are important publication/release checks, not approved behavior to copy into new code.

| Finding                                              | Evidence in inspected implementation                                                    | Documentation / operational consequence                                                    |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Newest override wins                                 | Configure `push()`; main workflow `pop()`                                           | Document LIFO; old FIFO/insertion-order claims are inaccurate                              |
| Typical defaults do not echo                         | Events define `{}`; normal response uses configured body                              | Assert actual baseline instead of relying on the old overview                              |
| Persistent action field mismatch                     | Main workflow reads `DefaultActions`; existing data/examples use `ActionsToExecute` | Use the field actually read; validate after deployment                                     |
| Combined endpoint retrieval returns running settings | Retrieve returns early when subsection is absent                                        | `GetCurrentConfiguration()` is not reliable for its documented combined result           |
| Endpoint Clear passes a Promise to storage           | `GetFilteredList()` is async but not awaited at `store()` call sites                | Verify behavior with the actual framework; do not assert successful cleanup from the reply ([Bug 53758](https://dev.azure.com/criticalmanufacturing/Micron/_workitems/edit/53758)) |
| Restoring numeric `Full` can be ignored            | Global updater tests truthiness; `Full = 0`                                           | A setter/restore call may leave the instance in `NoStatistics` ([User Story 53762](https://dev.azure.com/criticalmanufacturing/Micron/_workitems/edit/53762))                           |
| Global defaults differ by mode                       | Normal response branch does not consult global response defaults; `NoStatistics` does | Do not advertise a single universal default-precedence chain ([User Story 53762](https://dev.azure.com/criticalmanufacturing/Micron/_workitems/edit/53762))                               |
| `NoStatistics` assumes an endpoint config exists   | Response branch directly accesses `endpointConfig.StatusCode` and `.BodyToSend`     | Missing configuration can fail; test intended load behavior separately                     |
| NoStatistics retrieval/cleanup differ                | Explicit subsection retrieval throws; standard helper cleanup returns early             | No evidence is not evidence of no traffic; coordinate reset procedures                     |
| Statistics model is richer than populated records    | `RequestId` declared but not assigned; error branch sets only error/status            | Do not promise complete IDs or payloads for every record                                   |
| Configure retries can duplicate overrides            | Client retries; server appends without ID deduplication                                 | Inspect unexpected remaining responses after uncertain control replies                     |
| Names/constants can disagree                         | PLM `ProcesssedWorkPackage` event versus `ProcessedWorkPackage` helper value        | Verify actual event suffix; coordinate a source fix ([Bug 53765](https://dev.azure.com/criticalmanufacturing/Micron/_workitems/edit/53765))                                        |

No full runtime acceptance suite was executed as part of this documentation draft. Resolve or verify these findings on the intended release before publishing examples as guaranteed behavior.

## Direct HTTP smoke test

In case your configuration is not working as expected, or just want to ensure it is correct, you can use this check to validate the simulator's HTTP listener and a deployed endpoint without triggering an MES business operation. **It does not prove that MES integration routing is correct.** A smoke-test request is real simulator traffic: it can consume an override, execute configured actions, and create statistics.

### Configure the local environment

**The local-based smoke test described here requires a running local MES environment with the simulator deployed.** An HTTP client alone does not provide that environment. Complete the availability checks above before configuring forwarding.

To configure the same access for a manual smoke test:

1. Ensure Docker is running and identify the Docker network containing `externalsystemssimulatormanager`. List networks with `docker network ls`, then check the intended network with `docker network inspect <network-name>`.  For example purposes, `micron-local-11_3_6_default` will be used, replace it with your local environment's actual network name.
2. Ensure host port `8080` is available and no unrelated container already uses the name `port-forwarder` (if so, adjust accordingly). In your devcontainer shell (or equivalent), run the following after adjusting the network name:

   ```powershell
   docker run -d `
       --name port-forwarder `
       --network micron-local-11_3_6_default `
       -p 8080:8080 `
       alpine/socat `
       TCP-LISTEN:8080,fork TCP-CONNECT:externalsystemssimulatormanager:8080
   ```

   Docker must be able to obtain the `alpine/socat` image. The forwarder must share the simulator's network so that its internal hostname resolves.
3. Confirm the forwarder remains running with `docker ps --filter name=port-forwarder`. If it exits or requests fail, inspect `docker logs port-forwarder` and verify the network, simulator availability, and port mapping. A running forwarder alone does not prove that the simulator is healthy.
4. Use `http://127.0.0.1:8080` as the base address in the procedure below. If you deliberately choose another host port, update the manual request URL.

This forwarding only provides direct HTTP access; it does not change MES integration routing or configure MessageBus. The reviewed listener uses HTTP, not HTTPS. Do not expose it publicly. For a non-local environment, use an access route approved by the environment owner instead; do not assume your workstation's localhost reaches a remote simulator.

### Send and verify a smoke-test request

1. Complete the availability checks above and coordinate use of the selected endpoint. Confirm it is imported and enabled, inspect pending overrides through [explicit configuration retrieval](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#retrieve), and verify that its baseline and any actions are safe for the test. Do not consume another scenario's override or clear shared state.
2. Use the local base address configured above. A client already on the MES service network can instead use the internal address `http://externalsystemssimulatormanager:8080`; that does not require the host port forwarder.
3. In an HTTP client such as Postman, prepare a request using the exact method and path from [SupportedEndpoints.md](/Home/Development/Tooling/External-Systems-Simulator/SupportedEndpoints). For example, when the deployed `SamplingSystem` endpoint has its reviewed defaults and no pending override, use:

   | Request setting | Value                                         |
   | --------------- | --------------------------------------------- |
   | Method          | `POST`                                      |
   | URL             | `http://127.0.0.1:8080/api/SamplingSystem/` |
   | Header          | `Content-Type: application/json`            |
   | Raw JSON body   | `{}`                                        |

   For an in-network client, the example URL is `http://externalsystemssimulatormanager:8080/api/SamplingSystem/`. This is an existing endpoint, not a dedicated health-check route.
4. Send **one** request and inspect the HTTP status and body. The reviewed `SamplingSystem` baseline returns **HTTP 200** with `{}`. If deployed defaults have changed or an override is intentionally configured, compare with that expected response instead. Do not blindly retry if configured actions might change MES entities.
5. If statistics are enabled, retrieve `ExternalSystemsSimulator.Retrieve.Statistics.SamplingSystem` with payload `{}` through MessageBus. Check the observation time, `ReceivedBody`, `ReplySent`, and `StatusCodeSent` to confirm the intended endpoint handled the request. See [Statistics.md](/Home/Development/Tooling/External-Systems-Simulator/Statistics). MessageBus access is separate from HTTP access.
6. Preserve required evidence, remove only agreed test state and verify cleanup, and restore any affected entities. If you created the temporary forwarder above, remove it with `docker rm -f port-forwarder` when finished; do not remove a forwarder owned by another user or test. See [GettingStarted.md — Clean up and restore](/Home/Development/Tooling/External-Systems-Simulator/GettingStarted#7-clean-up-and-restore).

If the request cannot connect, check DNS, network access, and port mapping/forwarding before changing endpoint responses. If the route is not found, confirm the deployed method and path. If the response differs, inspect pending overrides and deployed defaults. Use the symptom guide above for further checks.

## Shared-environment safety

- Avoid global Clear and mode changes during other tests or action execution.
- Avoid parallel scenarios on the same endpoint unless the harness provides actual isolation.
- Clearing simulator state does not roll back MES actions or restore integration routing.
- A runtime override is persisted in the workflow store; do not use restart as cleanup.
- Bound test waits and preserve diagnostics when an action cannot complete.
- Keep simulator/control access limited to approved test users and networks. The reviewed HTTP route is not TLS-enabled; external exposure needs a separate security design.
- Treat `CustomCode` as trusted code execution, not a sandboxed expression feature.
- Apply normal data-handling controls to request bodies, logs, and saved evidence.

## Escalation information

Provide the environment, deployed version, event name, HTTP path or MessageBus topic, scenario/business identifier, expected/actual response, operation times, current mode, relevant statistics/logs, and steps already attempted. Redact secrets and sensitive business data.

