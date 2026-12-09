# Overview

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Next: [GettingStarted.md](/Home/Development/Tooling/External-Systems-Simulator/GettingStarted)

## What is it?

The **External Systems Simulator** is a service that imitates the HTTP responses of Micron's external systems. Instead of MES sending a request to the actual SAP, Batch Manager, or another integration, a test environment can route that request to the simulator.

For example, a tester can ask: “What should MES do if the external system rejects this production-order message?” The simulator can return an agreed error response so that the team can check MES's behavior without causing a real external-system failure.

## Why use it?

Testing against a real external system depends on that system being available, having suitable test data, and producing the response the scenario requires. Error conditions can be especially difficult to reproduce without disrupting other users or coordinating changes across teams.

The simulator gives the team control over the external response so it can focus on **whether MES sends the right information and handles the outcome correctly**.

- **Reduce external dependencies:** continue testing supported MES integration flows when the real system or its test environment is unavailable.
- **Make scenarios repeatable:** prepare a known response instead of relying on changing external data or conditions.
- **Test failure handling deliberately:** check MES's behavior when an external service returns a rejection or error, without forcing that failure in the real system.
- **Find integration issues earlier:** inspect the outgoing request and compare it with the agreed contract before scheduling real-system testing.
- **Give functional and technical teams shared evidence:** connect the expected business outcome with the request and response recorded by the simulator.
- **OOB functionality only:** even on environments where other tools are not available (for example, Collaboration Hub environments), simulating external systems is still possible.
- **Always on:** because it resides inside the MES stack, it is available as soon as it is installed.

The goal is to make MES-side testing more controlled and easier to diagnose—not to replace acceptance testing with the real external system. Shared simulator state and test data still need coordination.

## What can it do?

- Provide repeatable responses for supported integration endpoints.
- Return different HTTP status codes and response bodies for test scenarios.
- Fill response text using values from the incoming request.
- Record received requests and sent responses when statistics are enabled.
- Run configured actions, such as changing an MES entity's state.
- Support C# integration tests through Micron's simulator utilities.

See [SupportedEndpoints.md](/Home/Development/Tooling/External-Systems-Simulator/SupportedEndpoints) for the actual configured interfaces. The existence of an endpoint does **not** mean all of that external system's business behavior is reproduced.

## When should it be used?

| Situation                                                   | Value of the simulator                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------- |
| The real external system is unavailable                     | Continue testing MES's side of a supported integration         |
| A specific failure is difficult to reproduce                | Return an explicit failure status and body                     |
| A request's contents must be verified                       | Inspect the recorded incoming payload                          |
| A repeatable automated integration test is needed           | Configure a response, trigger MES, then assert on the evidence |
| An external operation normally triggers an MES state change | Configure an action, then verify the resulting entity state    |

## Defaults versus overrides

**Persistent default:** baseline behavior delivered through master data, either inline or backed by an MES Document that the Automation Event references through `DocumentName` in its `ExtendedData`. Use it for a behavior that should be available repeatedly after the configuration is deployed. See [Document-backed defaults](/Home/Development/Tooling/External-Systems-Simulator/Configuration#document-backed-defaults).

**One-time override:** a runtime instruction for one request to an existing endpoint. Use it for an individual test scenario. Once consumed, the endpoint returns to its default unless another override remains.

**Global running configuration:** shared runtime settings, including statistics mode. These are not the same as version-controlled master data. Changes affect other users of the instance and have implementation caveats.

> **Actual default matters:** older documentation describes an HTTP 200 response that echoes the request. In the inspected master data, most endpoints explicitly configure HTTP 200 with `{}` as the body. Two endpoints use document-backed responses. Do not assume an echo response.

## Working safely with other users

Coordinate ownership of an endpoint during a test. Another request can consume your one-time response, and clearing shared state can remove someone else's evidence. A configured action can also change real MES data in that test environment.

Non-technical users do not need to understand the workflow code to define a scenario. They should agree the input, expected simulated response, expected MES result, and evidence with the technical test owner.

## Glossary

| Term                    | Plain-language meaning                                                        |
| ----------------------- | ----------------------------------------------------------------------------- |
| MES                     | Manufacturing Execution System; the application being integrated and tested   |
| External system         | A system MES communicates with, such as SAP or a batch-management service     |
| Endpoint                | A specific HTTP address that accepts a request                                |
| HTTP status code        | A response indicator, such as 200 for success or 500 for a server error       |
| Request / response body | Data sent to / returned by an endpoint, usually JSON                          |
| Master data             | Deployed configuration that defines the simulator and its baseline behavior   |
| Override                | A temporary response configuration consumed by the next request to that endpoint           |
| MessageBus topic        | The named destination for a simulator-control message; not an HTTP URL        |
| Automation Event        | The Connect IoT definition connecting an HTTP route to a simulator event name |
| Action                  | Extra simulator work performed before replying; it may change MES state       |
| Statistics              | Recorded request/response evidence, not a performance dashboard               |
