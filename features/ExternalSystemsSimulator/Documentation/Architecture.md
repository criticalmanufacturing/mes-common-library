# Architecture

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Audience: developers, integration engineers, environment owners

## At a glance

The simulator is an HTTP REST server implemented on MES Connect IoT. Its master data defines the manager, controller, REST driver, events, and workflows. It is a shared environment service rather than an in-process test double.

The sequences below focus on the simulator's interactions, not the surrounding test setup or MES business flow. Drivers, workflows, handlers, and the persistent store are simulator components. HTTP callers, MessageBus clients, and MES services are external participants. MessageBus transport is omitted for readability.

### HTTP request and response

This shows normal statistics-enabled request handling. Baseline loading and action execution are expanded in the following diagrams. Error responses and `NoStatistics` have separate implementation behavior; see [Implementation limitations](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting#implementation-limitations).

```mermaid
sequenceDiagram
    participant Caller as HTTP caller
    participant REST as REST driver
    participant Workflows as Main and response workflows
    participant Store as Persistent store

    Caller->>REST: HTTP request to a registered route
    REST->>Workflows: Automation Event with RequestId and MessageBody
    Workflows->>Store: Read pending configurations for the event
    Store-->>Workflows: Pending configuration list
    alt An override is pending
        Workflows->>Workflows: Select the newest override
        Workflows->>Store: Store the list with that override removed
    else No override is pending
        Workflows->>Workflows: Resolve inline or Document-backed baseline
    end
    Workflows->>Workflows: Substitute request values
    opt Actions are configured
        Workflows->>Workflows: Execute actions and await completion
    end
    Workflows->>Store: Append request and response statistics
    Workflows->>REST: Reply command with status and body
    REST-->>Caller: HTTP response
```

### Baseline resolution and Document download

This occurs only when no one-time override is selected. `DocumentName` must already be configured in the Automation Event's deployed `ExtendedData` JSON. A Document's content replaces the inline default-data object rather than merging with it.

```mermaid
sequenceDiagram
    participant Main as Main workflow
    participant Docs as MES Document services

    Main->>Main: Read Automation Event ExtendedData
    alt DocumentName is configured
        Main->>Docs: Load and download the named Document
        Docs-->>Main: Document content
        Main->>Main: Parse content and replace inline defaults
    else No DocumentName is configured
        Main->>Main: Use inline defaults
    end
    Main->>Main: Build baseline body, status and actions
```

Creating a Document alone does not select it. See [Document-backed defaults](/Home/Development/Tooling/External-Systems-Simulator/Configuration#document-backed-defaults) for registration and deployment requirements.

### LogEvent action

The coordinator dispatches a `Created` action only when all its dependencies are `Processed`. `LogEvent` calls MES services and can change a real entity in the test environment.

```mermaid
sequenceDiagram
    participant Coordinator as Action coordinator
    participant Store as Persistent store
    participant Action as LogEvent action workflow
    participant MES as MES business services

    Coordinator->>Store: Mark eligible action Requested
    Coordinator->>Action: Dispatch action parameters
    Action->>MES: Load entity by ID or name
    MES-->>Action: Entity and current state
    Action->>MES: Request valid transition to ToState
    MES-->>Action: Service result or error
    Action->>Store: Record Processed or Failed
    Coordinator->>Store: Read action state
    Store-->>Coordinator: Updated state
```

### CustomCode action

`CustomCode` uses the same dependency and state tracking as `LogEvent`, but executes its configured JavaScript inside the simulator. Its return value is logged, not used as the HTTP response body.

```mermaid
sequenceDiagram
    participant Coordinator as Action coordinator
    participant Store as Persistent store
    participant Action as CustomCode action workflow

    Coordinator->>Store: Mark eligible action Requested
    Coordinator->>Action: Dispatch function and named arguments
    Action->>Action: Construct and execute JavaScript function
    opt Execution succeeds
        Action->>Action: Log the return value
    end
    Action->>Store: Record Processed or Failed
    Coordinator->>Store: Read action state
    Store-->>Coordinator: Updated state
```

The action diagrams show dispatch and completion reporting, not guaranteed recovery. Failed or missing dependencies can block other actions, and side effects are not automatically rolled back. See [Actions.md](/Home/Development/Tooling/External-Systems-Simulator/Actions).

### Configure a one-time response

Topic: `ExternalSystemsSimulator.Configure.<EventName>`. This stores a response for an existing endpoint, not a new HTTP route.

```mermaid
sequenceDiagram
    participant Client as MessageBus client
    participant Handler as Configure handler
    participant Store as Persistent store

    Client->>Handler: Endpoint configuration request
    Handler->>Store: Read event configuration list
    Store-->>Handler: Current pending configurations
    Handler->>Handler: Append the supplied configuration
    Handler->>Store: Store the updated list
    Handler-->>Client: Reply with configuration list
    Note over Handler,Store: The next HTTP call consumes the newest override
```

### Retrieve configurations, statistics or running settings

Use `ExternalSystemsSimulator.Retrieve.Configuration.<EventName>` and `.Retrieve.Statistics.<EventName>` for endpoint data, or `ExternalSystemsSimulator.Retrieve` for shared running settings. Retrieval does not consume pending responses.

```mermaid
sequenceDiagram
    participant Client as MessageBus client
    participant Handler as Retrieve handler
    participant Store as Persistent store

    Client->>Handler: Retrieve request with optional filter
    Handler->>Store: Read RunningConfig
    Store-->>Handler: Shared running settings
    alt Retrieve shared running settings
        Handler-->>Client: Reply with RunningConfig
    else Retrieve an explicit endpoint subsection
        Note over Handler: Requires statistics-enabled operation in this implementation
        Handler->>Store: Read event configurations or statistics
        Store-->>Handler: Stored entries
        Handler->>Handler: Apply partial-template filter
        Handler-->>Client: Reply with matching entries
    end
```

Do not rely on combined endpoint retrieval in this snapshot. Pending configuration results do not include the master-data baseline. See [Retrieve](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#retrieve).

### Clear runtime state

Endpoint topics select configurations, statistics, or both. Raw `ExternalSystemsSimulator.Clear` targets all non-system persistent keys, including running settings and action state. It is not an environment rollback.

```mermaid
sequenceDiagram
    participant Client as MessageBus client
    participant Handler as Clear handler
    participant Store as Persistent store

    Client->>Handler: Clear request with agreed scope
    alt Explicit store-key array
        Handler->>Store: Request deletion of supplied keys
    else Endpoint or subsection topic
        Handler->>Store: Read selected endpoint entries
        Store-->>Handler: Configurations or statistics
        Handler->>Store: Attempt to store entries not matching the filter
    else Global Clear
        Handler->>Store: Enumerate persistent keys
        Store-->>Handler: Store keys
        Handler->>Store: Request deletion of non-system keys
    end
    Handler-->>Client: Clear reply
    Note over Client,Store: A reply does not prove deletion - verify with explicit retrieval
```

Filtered clearing and unawaited store operations have known limitations. Preserve evidence first and verify the result using the [Clear guidance](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#clear).

### Update shared running settings

Topic: `ExternalSystemsSimulator.Configure` without an event suffix. This changes shared `RunningConfig`, not an endpoint baseline or a one-time response.

```mermaid
sequenceDiagram
    participant Client as MessageBus client
    participant Handler as Configure handler
    participant Store as Persistent store

    Client->>Handler: RunningConfig update request
    Handler->>Store: Read RunningConfig
    Store-->>Handler: Current settings or an uninitialized model
    Handler->>Handler: Apply truthy supplied fields
    Handler->>Store: Store updated RunningConfig
    Handler-->>Client: Reply with updated settings
```

The truthiness check means numeric `0` does not restore `Full` from `NoStatistics`. See [Global configuration and running modes](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#global-configuration-and-running-modes) before changing shared settings.

## Two interfaces, two purposes

| Interface                                                                       | Used by                                      | Purpose                                 |
| ------------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------- |
| HTTP route, such as `/api/SAP/CreateMetadata/`                                | MES integration or a smoke-test HTTP client  | Behave like the external API            |
| MessageBus topic, such as `ExternalSystemsSimulator.Configure.CreateMetadata` | Test utilities or an approved control client | Configure or inspect simulator behavior |

The **Automation Event name**, not the HTTP path or C# constant name, identifies the endpoint's stored state. For example, `SimulatorTopic.BatchManagerCreateBatch` has value `CreateBatch`; the topic suffix is therefore `CreateBatch`, not `BatchManager.CreateBatch`.

## Request lifecycle

1. The REST driver maps the HTTP call to an Automation Event and supplies `RequestId` and `MessageBody`.
2. The main workflow looks for an endpoint-specific runtime override. It removes the **last** stored configuration, so multiple overrides behave as a stack: newest first.
3. If no override exists, it reads the Automation Event's `ExtendedData` JSON. Without `DocumentName`, it uses the inline defaults; with `DocumentName`, it downloads the referenced MES Document, whose content replaces the workflow's default-data object. Creating a Document alone does not select it: the event's `ExtendedData.DocumentName` reference must be configured and deployed.
4. It interpolates request values into the selected configuration and action parameters.
5. Configured actions execute and their state is tracked.
6. The response workflow sends the result and, in normal mode, stores request/response statistics.

See [Configuration.md](/Home/Development/Tooling/External-Systems-Simulator/Configuration) for exact selection rules and [Troubleshooting.md](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting#implementation-limitations) for the differences between intended behavior and the inspected code.

## Main components

| Component                                          | Responsibility                                                |
| -------------------------------------------------- | ------------------------------------------------------------- |
| `ExternalSystemsSimulatorSite`                   | Site used by the test setup to locate the controller instance |
| `ExternalSystemsSimulatorManager`                | Hosts the Connect IoT simulator deployment                    |
| `ExternalSystemsSimulatorRestServer`             | Automation driver definition exposing the REST routes         |
| Automation Events and Event Properties             | Register route/method definitions and extract request data    |
| Main and response workflows                        | Select the response, interpolate values, and record evidence  |
| Action workflows                                   | Dispatch and execute actions                                  |
| MessageBus workflows                               | Manage runtime endpoint configurations, queries, and clearing |
| `SimulatorCommon` and `SimulatorEndpointSetup` | C# control helpers and MES routing setup                      |

## Stored state and lifetime

| Store key                                             | Contents                                    |
| ----------------------------------------------------- | ------------------------------------------- |
| Event name, such as `CreateBatch`                   | Pending one-time `EndpointConfig` objects |
| Event name plus `Stat`, such as `CreateBatchStat` | Recorded `EndpointStatistic` objects      |
| `RunningConfig`                                     | Shared runtime defaults and running mode    |
| Action ID                                             | Temporary action execution state            |

The workflows use the Connect IoT **Persistent** store. “Runtime override” does not mean “guaranteed to disappear on restart.” Backend retention, redeployment behavior, and operational limits were not established by this documentation review. Consume or explicitly clear overrides rather than relying on a restart.

There is no request-body matching when selecting an override: the next request to that event can consume it, regardless of the configuration's `Id`. That ID is a label, not an isolation mechanism.

## Deployment and connectivity

The C# endpoint base URL is `http://externalsystemssimulatormanager:8080`. This is an internal service address. A developer's `localhost:8080` is usable only if an environment-specific port mapping or forwarding route has been established (see [Direct HTTP smoke test](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting#direct-http-smoke-test) for more details). MessageBus access alone does not prove HTTP reachability, and vice versa.

For environment checks and security boundaries, see [Troubleshooting.md](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting).
