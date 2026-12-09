# MessageBus reference

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Prerequisites: [GettingStarted.md](/Home/Development/Tooling/External-Systems-Simulator/GettingStarted)

## Conventions

Send control messages as **request/reply** messages through an approved MessageBus client. They are not HTTP requests. Payload examples below are JSON; `{}` means an empty JSON object, not omitted data.

`<EventName>` means the exact deployed Automation Event name. For example, Batch Manager Create is `CreateBatch`, not the URL, `BatchManager.CreateBatch`, or the C# symbol `BatchManagerCreateBatch`.

| Operation                  | Topic                                                           | Result / scope                                                                |
| -------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Configure one response     | `ExternalSystemsSimulator.Configure.<EventName>`              | Appends an endpoint configuration; replies with the stored configuration list |
| Read pending responses     | `ExternalSystemsSimulator.Retrieve.Configuration.<EventName>` | Endpoint configuration list                                                   |
| Read recorded calls        | `ExternalSystemsSimulator.Retrieve.Statistics.<EventName>`    | Statistics list                                                               |
| Read running settings      | `ExternalSystemsSimulator.Retrieve`                           | Shared `RunningConfig`                                                      |
| Configure running settings | `ExternalSystemsSimulator.Configure`                          | Updates shared runtime fields                                                 |
| Clear endpoint state       | `ExternalSystemsSimulator.Clear.<EventName>`                  | Intended to remove matching pending configurations and statistics             |
| Clear only configurations  | `ExternalSystemsSimulator.Clear.Configuration.<EventName>`    | Intended to remove matching pending configurations                            |
| Clear only statistics      | `ExternalSystemsSimulator.Clear.Statistics.<EventName>`       | Intended to remove matching recorded statistics                               |
| Clear shared store         | `ExternalSystemsSimulator.Clear`                              | Deletes all non-system persistent keys; destructive                           |

## Configure

Topic: `ExternalSystemsSimulator.Configure.CreateBatch`

```json
{
  "Id": "create-batch-scenario-01",
  "StatusCode": 200,
  "BodyToSend": {
    "Acknowledged": true,
    "BatchName": "{{BatchName}}"
  },
  "ActionsToExecute": []
}
```

| Field                | Meaning                                                                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Id`               | Optional configuration label; supply one for traceability. The raw handler stores the payload directly and does not guarantee ID generation                 |
| `StatusCode`       | Response HTTP status as a number                                                                                                                            |
| `BodyToSend`       | Response content; supports [dynamic string values](/Home/Development/Tooling/External-Systems-Simulator/Configuration#dynamic-values-in-bodies-and-actions) |
| `ActionsToExecute` | Optional actions executed for the request; see [Actions.md](/Home/Development/Tooling/External-Systems-Simulator/Actions)                                   |

This creates a one-use response, not an endpoint. The implementation stores configurations with `push()` and consumes with `pop()`: newest first. A configuration is selected by event name, not by matching its body or ID. Prefer configure → execute → await → inspect for each expected call.

The C# helper generates a GUID and validates status codes. The raw MessageBus handler does not perform the same validation.

### Example: two pending responses

On an isolated `CreateBatch` endpoint, suppose configurations A and B are sent in that order, with no intervening HTTP request:

| Step | Operation                                                                                        | Pending IDs / selected response                                 |
| ---- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| 1    | Configure `{"Id":"A","StatusCode":200,"BodyToSend":{"Result":"first"},"ActionsToExecute":[]}`  | A                                                               |
| 2    | Configure `{"Id":"B","StatusCode":503,"BodyToSend":{"Result":"second"},"ActionsToExecute":[]}` | A, B                                                            |
| 3    | First HTTP request to `/api/BatchManager/CreateBatch/`                                         | B is consumed: HTTP `503`, `{"Result":"second"}`; A remains |
| 4    | Second HTTP request to the same route                                                            | A is consumed: HTTP `200`, `{"Result":"first"}`             |
| 5    | Third HTTP request                                                                               | No override remains, so the deployed baseline applies           |

Both Configure operations use `ExternalSystemsSimulator.Configure.CreateBatch`. This demonstrates stack order, not a recommended setup for a failure-then-success test: for that scenario, configure and execute each response separately.

## Retrieve

### Pending configurations

Topic: `ExternalSystemsSimulator.Retrieve.Configuration.CreateBatch`

Payload: `{}` to match all, or a partial template such as:

```json
{
  "Id": "create-batch-scenario-01"
}
```

The result contains pending runtime configurations, **not** the master-data default or a fully resolved effective configuration. A consumed override no longer appears in this list.

### Statistics

Topic: `ExternalSystemsSimulator.Retrieve.Statistics.CreateBatch`

Payload: `{}` to match all, or a partial template such as:

```json
{
  "ReceivedBody": {
    "BatchName": "BATCH-EXAMPLE-001"
  }
}
```

The result is an array of `EndpointStatistic` objects. If no store entry exists, a raw client may receive an absent/empty result rather than a JSON array. The C# enumerable deserializer normalizes empty-string/`{}` responses to `[]`.

Matching is recursive: object properties form a partial template, primitive values use exact equality, and arrays must match in length and item order. This is not a wildcard or query-expression language.

### Combined retrieval: documented contract versus implementation

The topic `ExternalSystemsSimulator.Retrieve.<EventName>` is intended to return an object with `EndpointConfig` and `EndpointStatistic` arrays.

### Running configuration

Topic `ExternalSystemsSimulator.Retrieve` with `{}` retrieves shared running settings. Their model is:

| Field                   | Representation                                                 |
| ----------------------- | -------------------------------------------------------------- |
| `DefaultStatusCode`   | String, such as `"200"`                                      |
| `DefaultResponseBody` | String; do not assume a JSON object is parsed from this string |
| `RunningMode`         | Numeric enum: `0` = `Full`, `1` = `NoStatistics`       |

An uninitialized `RunningConfig` can be returned without explicit values. Absence of a mode is distinct from a successful deployment verification, even though response collection normally proceeds unless mode is `1`.

For example, if the instance is already configured with the following values, `ExternalSystemsSimulator.Retrieve` with payload `{}` can return:

```json
{
  "DefaultStatusCode": "200",
  "DefaultResponseBody": "{}",
  "RunningMode": 0
}
```

This is a representative retrieval result, not a reset payload or a guarantee of initialized defaults.

## Clear

**Preserve evidence first. Coordinate with all users of the instance.** A Clear operation removes runtime state; it does not remove Automation Events, Documents, routing configuration, or entity side effects.

### Endpoint and filtered forms

The intended operation is to remove matching entries, not retrieve them. `{}` matches all objects; a partial payload such as `{"Id":"create-batch-scenario-01"}` targets matching objects.

For statistics, filter against statistics fields (for example `EndpointConfig.Id`), not a top-level configuration `Id`.

However, the current endpoint-clear code passes the asynchronous `GetFilteredList()` result into `store()` without awaiting it. Actual deletion/serialization behavior depends on the framework and requires environment verification. A reply is not sufficient proof of successful cleanup: retrieve pending configurations and statistics afterward. (Pending fix from [Bug 53758](https://dev.azure.com/criticalmanufacturing/Micron/_workitems/edit/53758))

#### Example: scoped cleanup and verification

Use only the scope agreed with other users. Each row is a separate request, not a batch to execute unconditionally.

| Intent                                                | Request topic                                                | JSON payload                                             | Verification request                                                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Remove one pending response                           | `ExternalSystemsSimulator.Clear.Configuration.CreateBatch` | `{"Id":"create-batch-scenario-01"}`                    | `ExternalSystemsSimulator.Retrieve.Configuration.CreateBatch` with `{"Id":"create-batch-scenario-01"}` |
| Remove statistics for that response                   | `ExternalSystemsSimulator.Clear.Statistics.CreateBatch`    | `{"EndpointConfig":{"Id":"create-batch-scenario-01"}}` | `ExternalSystemsSimulator.Retrieve.Statistics.CreateBatch` with the same filter                          |
| Clear both lists for an exclusively reserved endpoint | `ExternalSystemsSimulator.Clear.CreateBatch`               | `{}`                                                   | Explicit configuration and statistics retrieval with `{}`                                                |

The intended postcondition is no matching entries in each retrieved result. Because of the implementation limitation above, do not claim success from a Clear reply alone. If matches remain or the reply is malformed, preserve diagnostics and coordinate cleanup with the environment owner. A configuration-ID filter cannot find sparse internal-error records that have no `EndpointConfig`.

### Global clear

Topic `ExternalSystemsSimulator.Clear` with `{}` enumerates persistent keys and removes all keys not starting with `_`. That includes `RunningConfig`, pending responses, statistics, and non-system action state. **Never clear globally while other scenarios are in flight.** (Pending improvement to reset `RunningConfig` to defaults: [User Story 53761](https://dev.azure.com/criticalmanufacturing/Micron/_workitems/edit/53761))

The normal C# `ClearConfiguration()` helper tries to preserve `RunningConfig` by default, which is different from raw global Clear. In `NoStatistics`, its default path returns without clearing. See [TestingFramework.md](/Home/Development/Tooling/External-Systems-Simulator/TestingFramework).

## Global configuration and running modes

Global topic `ExternalSystemsSimulator.Configure` accepts fields from `RunningConfig`, for example:

**Advanced example only:** this payload enables `NoStatistics` for the whole instance. Do not use it for routine testing or send it without an approved reset plan.

```json
{
  "DefaultStatusCode": "200",
  "DefaultResponseBody": "{}",
  "RunningMode": 1
}
```

This is an advanced shared-instance operation, not a recommended first scenario:

- `Full` normally records request/response evidence.
- `NoStatistics` bypasses evidence recording and uses a different response branch.
- Both explicit subsection retrieval forms throw in `NoStatistics`, including configuration-only retrieval. C# statistics/current-configuration helpers return `null` in that mode.
- The updater only applies **truthy** values. Sending numeric `0` does not restore `Full` from `NoStatistics`; empty strings do not clear defaults.
- Global defaults are only used in the `NoStatistics` branch of the inspected response workflow, not as a universal normal-mode fallback.

Do not present “set `NoStatistics`, then restore the previous object” as a safe workflow until the mode-reset issue is addressed and verified. Any approved reset affecting `RunningConfig` must be coordinated with the environment owner. (Pending fix for both issues: [User Story 53762](https://dev.azure.com/criticalmanufacturing/Micron/_workitems/edit/53762))
