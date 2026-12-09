# Statistics

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Technical reference: [MessageBus.md](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#retrieve)

## What are they?

Simulator statistics are the recorded evidence of requests handled and responses produced by the simulator. They help answer:

- Did the intended external-system call happen?
- What data did MES actually send?
- What body and HTTP status did the simulator return?
- Which response configuration was selected?
- Was an internal error recorded?

They are not a latency dashboard, business audit trail, or proof that a real external transaction completed.

## How to use them

1. Establish a baseline for the agreed endpoint before the scenario; verify cleanup rather than assuming it succeeded.
2. Configure a response if the default is not appropriate.
3. Execute the MES operation and wait for its outbound integration to complete.
4. Retrieve statistics for the exact Automation Event.
5. Identify the business request and compare its payload, response, status, and MES outcome with the expected result.
6. Save required evidence before clearing it.

For non-technical review, summarize the business identifier, expected/actual request, simulated response, observed MES result, and pass/fail. The raw JSON can be retained as supporting technical evidence.

## Retrieval example

Send a MessageBus request to `ExternalSystemsSimulator.Retrieve.Statistics.CreateMetadata` with `{}`. A representative successful record is:

```json
[
  {
    "EndpointConfig": {
      "Id": "scenario-sap-failure-01",
      "StatusCode": 500,
      "BodyToSend": {
        "Error": "Simulated external-system failure"
      },
      "ActionsToExecute": []
    },
    "ReceivedBody": {
      "ProductionOrderName": "PO-EXAMPLE-001"
    },
    "ReplySent": {
      "Error": "Simulated external-system failure"
    },
    "StatusCodeSent": 500
  }
]
```

This example is a **configured HTTP failure**, not a simulator exception. A deliberately configured 500 response may have no `Error` field.

## Fields and interpretation

| Field              | Meaning and caveat                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| `EndpointConfig` | Configuration actually used, including a runtime override or a configuration constructed from defaults |
| `ReceivedBody`   | Incoming request body; use this to validate outbound MES formatting                                    |
| `ReplySent`      | Body selected/interpolated by the response workflow                                                    |
| `StatusCodeSent` | Status selected by the workflow                                                                        |
| `Error`          | Error object on the error path; format is not a single guaranteed `ErrorMessage` schema              |
| `RequestId`      | Declared in the model, but not populated by the inspected response-recording code                      |

## Useful assertions

| Assertion                          | What it demonstrates                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| Expected number of calls           | The flow made the expected outbound calls in the observed period               |
| Business identifier matches        | Evidence belongs to the intended scenario                                      |
| Payload values and structure match | MES formatted the integration request correctly                                |
| Sent status/body match             | The intended simulated response was selected                                   |
| No unexpected internal error       | The simulator did not report an internal workflow failure on the recorded path |
| MES result/entity state matches    | MES handled the response and any actions as expected                           |

Do not use configuration ID alone as isolation: an unrelated request can consume an override. Do not assume request ordering from concurrent callers.

## Availability, retention, and confidentiality

- Statistics are shared per event and collected only in the normal/full path.
- In `NoStatistics`, retrieval is unavailable through the standard statistics path; this does not mean no calls occurred.
- No automatic retention cap or expiry was identified in the workflows; records append to the persistent store until cleared.
- No timestamp/duration is populated in the inspected statistics model. Capture observation times externally if needed.
- A record describes the workflow's selected reply; it is not independent proof that the caller received it across the network.
- Request bodies and logs may contain sensitive business data. Apply environment access, evidence-redaction, and retention policies.

For C# examples see [TestingFramework.md](/Home/Development/Tooling/External-Systems-Simulator/TestingFramework). For unexpected empty or incomplete data see [Troubleshooting.md](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting).
