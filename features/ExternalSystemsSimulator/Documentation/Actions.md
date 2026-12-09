# Actions

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Related: [Configuration.md](/Home/Development/Tooling/External-Systems-Simulator/Configuration)

## What is an action?

An action is extra work the simulator performs while handling a request, before its normal reply. A response says what the simulated external service returned; an action can for instance reproduce an MES-side effect that the scenario also needs.

For example, returning HTTP 200 does not itself change an MES entity's state. A `LogEvent` action can request a valid state transition. These changes happen to real entities in the selected test environment.

## Where to configure actions

| Configuration kind                           | Field read by the implementation           |
| -------------------------------------------- | ------------------------------------------ |
| Runtime endpoint override                    | `ActionsToExecute` on `EndpointConfig` |
| Persistent inline or Document-backed default | `DefaultActions` in extended data        |

## Shared action structure

```json
{
  "Id": "action-example-01",
  "ActionType": "LogEvent",
  "ActionParameter": {
    "EntityType": "Cmf.Navigo.BusinessObjects.Resource",
    "EntityName": "{{ResourceName}}",
    "ToState": "Engineering",
    "IgnoreLastServiceId": false
  },
  "DependsOn": [],
  "ActionState": 0
}
```

| Field               | Meaning                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| `ActionType`      | Supported dispatcher type: `LogEvent` or `CustomCode`                                                       |
| `ActionParameter` | Parameters specific to the action type                                                                          |
| `Id`              | Action identifier. Supply a unique value when another action depends on it                                      |
| `DependsOn`       | IDs of actions in the same action list that must complete successfully first                                    |
| `ActionState`     | Execution lifecycle state from `ActionStates`; see the values below. Defaults to `Created (0)` when omitted |

IDs are also persistent-store keys while the action runs. Reusing a fixed ID in overlapping requests risks interference; prefer unique IDs per scenario/request. Generated fallback IDs include the request ID and action index.

### Action states

The `ActionStates` are used to track the execution state of the Actions. The JSON `ActionState` field uses the numeric value; the shared example above starts at `0`.

| Value | State         | Meaning                                                                                                                                                                 |
| ----- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0` | `Created`   | Initial state. The action has not been dispatched; it waits until all actions listed in `DependsOn` are `Processed`. This is the default when no state is supplied. |
| `1` | `Requested` | The coordinator has marked and stored the action for dispatch to its action workflow. Execution has been requested, but successful completion is not yet confirmed.     |
| `2` | `Processed` | The action workflow has completed successfully. This satisfies dependencies that reference the action's `Id`.                                                         |
| `3` | `Failed`    | The action workflow reported an error. This is a terminal state for that action.                                                                                        |

For a new action, omit `ActionState` or set it to `0` (`Created`); let the simulator update it during execution. Do not set `Requested`, `Processed`, or `Failed` to request execution or force a result: the coordinator dispatches only `Created` actions. See [Dependencies and completion](/Home/Development/Tooling/External-Systems-Simulator/Actions#dependencies-and-completion) for blocked dependencies and failure handling.

## LogEvent

`LogEvent` loads an MES entity and looks for a valid transition from its current main state to `ToState`. It does not bypass the entity's state model.

### Parameters

| Parameter               | Purpose                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `EntityType`          | Full MES business-object type name                                                                    |
| `EntityId`            | Entity identifier; attempted first when supplied                                                      |
| `EntityName`          | Entity name; supports request-value interpolation                                                     |
| `ToState`             | Destination state; must be reachable from the current state                                           |
| `IgnoreLastServiceId` | Passed to the log-event operation; keep `false` unless the scenario specifically requires otherwise |

### Example

```json
{
  "Id": "logevent-example-01",
  "ActionType": "LogEvent",
  "ActionParameter": {
    "EntityType": "Cmf.Navigo.BusinessObjects.Resource",
    "EntityName": "{{ResourceName}}",
    "ToState": "Engineering",
    "IgnoreLastServiceId": false
  },
  "DependsOn": [],
  "ActionState": 0
}
```

### Behavior and safety

Validate the actual state model and permissions before executing. Capture the original state and restore it through an approved valid transition after the scenario. Do not assume every Batch Manager endpoint automatically logs a batch transition: the reviewed event defaults do not configure those actions.

## CustomCode

`CustomCode` executes a JavaScript function body with named parameters. Its return value is logged, not used as the HTTP reply body.

### Parameters

| Parameter          | Purpose                                                                            |
| ------------------ | ---------------------------------------------------------------------------------- |
| `ParameterNames` | Names of the function arguments; must match the length and order of `Parameters` |
| `Parameters`     | Values supplied to the named arguments; supports request-value interpolation       |
| `Function`       | JavaScript function body executed with the supplied arguments                      |

### Example

```json
{
  "Id": "custom-example-01",
  "ActionType": "CustomCode",
  "ActionParameter": {
    "ParameterNames": ["batchName"],
    "Parameters": ["{{BatchName}}"],
    "Function": "return `Received batch ${batchName}`;"
  },
  "DependsOn": [],
  "ActionState": 0
}
```

### Behavior and safety

`ParameterNames` and `Parameters` should have matching lengths and order. The implementation constructs a function with `new Function(...)`, executes it, and logs the result. That return value **does not replace or modify the HTTP reply body**. Define the response through `BodyToSend` / `DefaultBody` instead.

Only trusted developers/operators should configure this action. No sandbox boundary is established by the inspected code; never accept arbitrary untrusted scripts as scenario input. Avoid secrets or sensitive payloads in logged results.

## Dependencies and completion

Actions progress through `Created (0)`, `Requested (1)`, `Processed (2)`, or `Failed (3)`. A dependent action starts only after **all** referenced dependencies are `Processed`.

For a two-step transition, give the first action an ID and reference it in the second action's `DependsOn`. Array position alone should not be used as an execution-order guarantee.

The coordinator waits for action completion and removes action state on completion of the list. Missing dependency IDs, circular dependencies, or a dependency that fails can leave dependent actions unable to progress. No dedicated dependency timeout/recovery policy was established in this review. Inspect workflow logs and the driver reply timeout rather than waiting indefinitely.

Do not assume actions are rolled back when a later action or the reply fails. Check actual MES side effects and restore test data explicitly.
