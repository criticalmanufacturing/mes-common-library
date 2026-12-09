# Configuration

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Related: [MessageBus.md](/Home/Development/Tooling/External-Systems-Simulator/MessageBus), [SupportedEndpoints.md](/Home/Development/Tooling/External-Systems-Simulator/SupportedEndpoints)

## Choose the right kind of configuration

| Need                                               | Mechanism                                                                                                                                 | Lifetime / scope                               |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Define an HTTP route or repeated baseline response | Automation Event master data; the baseline can be inline or Document-backed through `DocumentName` in the event's `ExtendedData` JSON | Deployed baseline for that endpoint            |
| Change one response for a scenario                 | Endpoint Configure MessageBus request / C# helper                                                                                         | One request; pending until consumed or cleared |
| Change shared runtime mode or defaults             | Global `RunningConfig`                                                                                                                  | Shared instance state; not a one-time override |

Master-data changes need the normal import/deployment procedure for the target environment.

The examples below are configuration fragments, not standalone import files. Merge them into the existing master-data groups using the project's schema and unique row keys, then import/deploy through the normal process. Example baseline changes affect every caller of the endpoint.

## Persistent defaults through master data

The primary endpoint definitions are in the simulator test master data.

### Automation Event

| Field                          | Meaning / expected value                                               |
| ------------------------------ | ---------------------------------------------------------------------- |
| `AutomationDriverDefinition` | `ExternalSystemsSimulatorRestServer`                                 |
| `Name`                       | Unique event name; also the endpoint's MessageBus suffix and store key |
| `Description`                | Description of the integration being simulated                         |
| `DeviceEventId`              | Exact HTTP path, conventionally `/api/{System}/{Operation}/`         |
| `IsEnabled`                  | `Yes`                                                                |
| `IsTemplate`                 | `No`                                                                 |
| `ExtendedData`               | JSON text with HTTP-driver and simulator settings                      |

#### Extended data

The following is an example of the **parsed** extended-data object for an inline baseline (no `DocumentName`). In an Automation Event master-data row it is stored as JSON text, not as an unescaped nested object.

```json
{
  "requestMethod": "POST",
  "automaticReply": false,
  "automaticReplyStatusCode": "200",
  "timeout": "60000",
  "DefaultBody": {
    "Acknowledged": true,
    "Order": "{{ProductionOrderName}}"
  },
  "DefaultStatusCode": 200,
  "DefaultActions": []
}
```

- `requestMethod` selects the HTTP method. All events in the reviewed catalogue use `POST`.
- `automaticReply` must be `false` so that the simulator workflow supplies the response.
- `automaticReplyStatusCode` is not the workflow's response-status setting.
- `timeout` is the driver reply timeout in milliseconds; the current definitions use `60000`.
- `DefaultBody` and `DefaultStatusCode` define the baseline response.
- `DocumentName` is also defined in this extended-data object when the baseline is Document-backed. Set it to the MES Document name, not its filename. Omit it for inline-only defaults. See [Document-backed defaults](/Home/Development/Tooling/External-Systems-Simulator/Configuration#document-backed-defaults) for selection behavior and deployment prerequisites.
- **`DefaultActions` is the field read by the main workflow for persistent actions.** Existing Wiki examples and master data often use `ActionsToExecute` here, but that name is used for runtime `EndpointConfig` actions and is not read as the persistent default-action field by the inspected main workflow.

For example, the `SubstrateMapAPI` master-data definition includes `"DocumentName": "SubstrateMapAPIData"` **inside the Automation Event's `ExtendedData` JSON**, alongside `requestMethod` and the other settings. It is not a separate Automation Event field. See the [Micron ADO master-data definition](https://dev.azure.com/criticalmanufacturing/Micron/_git/Micron?path=/Cmf.Custom.Tests/MasterData/Files/050-Tests-ExternalSystemsSimulator.json&version=GBdevelopment&line=747&lineEnd=748&lineStartColumn=1&lineEndColumn=1&lineStyle=plain&_a=contents).

Most existing events define `DefaultBody: {}` and `DefaultStatusCode: 200`. An empty object is an explicit response body, not a request-echo instruction.

#### Example: Automation Event row

This illustrates an inline acknowledgement baseline for the `SamplingSystem` endpoint. The `ExtendedData` value is an escaped JSON string, as required by the master-data format.

```json
{
  "AutomationDriverDefinition": "ExternalSystemsSimulatorRestServer",
  "Name": "SamplingSystem",
  "Description": "Sampling system acknowledgement",
  "DeviceEventId": "/api/SamplingSystem/",
  "IsEnabled": "Yes",
  "ExtendedData": "{\"requestMethod\":\"POST\",\"automaticReply\":false,\"automaticReplyStatusCode\":\"200\",\"timeout\":\"60000\",\"DefaultBody\":{\"Acknowledged\":true,\"Order\":\"{{ProductionOrderName}}\"},\"DefaultStatusCode\":200,\"DefaultActions\":[]}",
  "EntityPicture": "",
  "IsTemplate": "No"
}
```

After deployment, with no pending override, a `POST` to `/api/SamplingSystem/` containing `{"ProductionOrderName":"PO-EXAMPLE-001"}` should return HTTP 200 with `{"Acknowledged":true,"Order":"PO-EXAMPLE-001"}`. This is an example baseline change, not the current catalogue's default `{}` response.

### Automation Event Properties

Every Automation Event requires these two property mappings:

| Automation property | Order | Purpose                    |
| ------------------- | ----- | -------------------------- |
| `RequestId`       | 1     | Driver request identifier  |
| `MessageBody`     | 2     | Incoming HTTP request body |

Both mappings reference the same driver definition and the event being added. In the master-data JSON, these appear under `AutomationEventProperties`; follow the existing file's schema rather than inventing a new entity group.

#### Example: property mappings

For the `SamplingSystem` event above, the corresponding mappings are shown below. The numeric row keys are illustrative; preserve existing mappings and use unused keys when adding a new event.

```json
{
  "AutomationEventProperties": {
    "1": {
      "AutomationDriverDefinition": "ExternalSystemsSimulatorRestServer",
      "AutomationEvent": "SamplingSystem",
      "AutomationProperty": "RequestId",
      "Order": "1",
      "ExtendedData": "{}",
      "Description": "",
      "EntityPicture": "",
      "IsTemplate": "No"
    },
    "2": {
      "AutomationDriverDefinition": "ExternalSystemsSimulatorRestServer",
      "AutomationEvent": "SamplingSystem",
      "AutomationProperty": "MessageBody",
      "Order": "2",
      "ExtendedData": "{}",
      "Description": "",
      "EntityPicture": "",
      "IsTemplate": "No"
    }
  }
}
```

## Document-backed defaults

Document-backed defaults are part of the endpoint's baseline response, not a separate runtime configuration mechanism. Use a Document when the default body is large or better maintained separately.

**The Automation Event's extended data must already have `DocumentName` configured and deployed before the simulator can use that Document.** Creating a new MES Document alone does not associate it with an endpoint or change its response. If the event has no `DocumentName`, the new Document will not take effect until that event configuration is updated and imported/deployed.

1. Add the extended-data JSON content alongside the existing simulator Document content.
2. Create/register the MES Document in master data, including its `Name`, `Filename`, and `RelativeFileLocation`.
3. Set `DocumentName` in the Automation Event's extended data to that MES Document name, or verify that it already references the intended Document.
4. Import the Document content and endpoint configuration using the approved deployment process.
5. Verify the response and substituted values in the target environment.

The inspected definitions use `SubstrateMapAPIData` and `SDMPORecoverData`. The latter returns a success message containing `{{ProdOrderName}}`.

**Selection rule:** only when there is no one-time override does the workflow download a configured Document. Its content **replaces** the workflow's event-default object; it is not merged field by field. Supply the necessary default body, status, and `DefaultActions` in that Document. The HTTP route/method remains defined by the Automation Event/driver.

A missing, inaccessible, or malformed Document is an error to investigate, not a guaranteed fallback to inline defaults.

### Example: SDMPORecover Document-backed baseline

The three pieces below must agree. They illustrate the existing `SDMPORecover` integration, with `DefaultActions` spelled as read by the workflow.

**1. Automation Event extended data:** set the following parsed JSON as the event's `ExtendedData` JSON string. The Document name is inside this object, not a separate Automation Event field.

```json
{
  "requestMethod": "POST",
  "automaticReply": false,
  "automaticReplyStatusCode": "200",
  "timeout": "60000",
  "DocumentName": "SDMPORecoverData"
}
```

**2. Document registration:** the following is an excerpt of the relevant fields from the existing `<DM>Document` record. Retain the other fields required by the existing master-data schema. `RelativeFileLocation` is the content path resolved by the importer, not the HTTP endpoint.

```json
{
  "Name": "SDMPORecoverData",
  "Type": "Generic",
  "ContentStorageType": "Internal",
  "Folder": "Documents",
  "Filename": "SDMPORecoverData.json",
  "RelativeFileLocation": "ExternalSystemsSimulator/ExtendedData/SDMPORecoverData.json",
  "IsTemplate": "No"
}
```

**3. Document content:** the downloaded JSON supplies the baseline response object, including body, status, and actions.

```json
{
  "DefaultBody": {
    "Success": true,
    "Message": "SDMPORecover command accepted for {{ProdOrderName}}."
  },
  "DefaultStatusCode": 200,
  "DefaultActions": []
}
```

After importing/deploying both the event configuration and Document content, and confirming no override is pending, send `POST /api/Material/SDMPORecover` with `{"ProdOrderName":"PO-EXAMPLE-001"}`. With the example content, expect HTTP 200 and `{"Success":true,"Message":"SDMPORecover command accepted for PO-EXAMPLE-001."}`. Use a reachable simulator base address; the route intentionally has no trailing slash.

## One-time overrides

Configure an existing event with a MessageBus request to `ExternalSystemsSimulator.Configure.<EventName>` or use `SimulatorCommon.ConfigureEndpoint()`.

```json
{
  "Id": "scenario-ack-01",
  "StatusCode": 200,
  "BodyToSend": {
    "Acknowledged": true,
    "Batch": "{{BatchName}}"
  },
  "ActionsToExecute": []
}
```

- A configuration is consumed by one request to that event, regardless of the request body.
- When several configurations are pending, the inspected implementation uses `push()` and `pop()`: **last configured, first consumed (LIFO)**.
- A runtime configuration is selected as a whole. Omitted runtime actions/body are not automatically inherited from master-data defaults.
- A Configure request does not create a new HTTP endpoint.
- `Id` helps identify a configuration; it does not match the configuration to a particular business request.

For ordered failure-then-success tests, configure one response, execute and await the call, then configure the next. Avoid preloading a sequence unless stack order and isolation are explicitly part of the test.

### Example: configure the same override from C#

Within an initialized Micron test context, reserve `CreateBatch` and verify its pending state before configuring it:

```csharp
SimulatorCommon.ConfigureEndpoint(
  new JObject(new JProperty("Acknowledged", true),
    new JProperty("Batch", "{{BatchName}}")),
  SimulatorTopic.BatchManagerCreateBatch,
  HttpStatusCode.OK);
```

This requires the simulator utilities/models, `Newtonsoft.Json.Linq`, and `System.Net`. The helper generates a configuration ID. Trigger one integration call with `{"BatchName":"BATCH-EXAMPLE-001"}`; expect HTTP 200 and `{"Acknowledged":true,"Batch":"BATCH-EXAMPLE-001"}`. Then inspect evidence and remove any unused override in your test's `[TestCleanup]`. See the [complete test lifecycle example](/Home/Development/Tooling/External-Systems-Simulator/TestingFramework#example-isolated-integration-test).

## How the response is selected

In normal statistics-enabled operation:

1. Consume the newest pending runtime configuration, if any.
2. Otherwise, read the Automation Event's `ExtendedData`: use its inline defaults when no `DocumentName` is configured, or download the referenced Document and use its replacement defaults when `DocumentName` is configured.
3. For a selected configuration, send its body, falling back to `{}` if that body is null/absent, and its status, falling back to `200`.
4. Only when no endpoint configuration is selected does the response workflow fall back to the request body (or `{}`) and a status fallback of `200`.

Global response defaults are **not** a universal fallback in this mode. The `NoStatistics` response branch differs; see [Troubleshooting.md](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting#implementation-limitations).

### Example: response precedence

Assume an isolated endpoint has the inline baseline `{"Source":"inline"}` with status `200`. If a Document is selected, assume it contains `{"Source":"document"}` with status `202`. Each row is a separate scenario, not a sequence of calls.

| Pending override                               | Event's `ExtendedData.DocumentName` | Selected HTTP response                                           |
| ---------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------- |
| Status `503`, body `{"Source":"override"}` | Configured or absent                  | `503`, `{"Source":"override"}`; baseline is not selected     |
| None                                           | Absent                                | `200`, `{"Source":"inline"}`                                 |
| None                                           | References the example Document       | `202`, `{"Source":"document"}`; inline fields are not merged |
| None                                           | References an inaccessible Document   | Investigate the Document error; do not expect an inline fallback |

After the override in the first row is consumed, the next call uses the applicable baseline unless another override remains. For shared running-setting payloads and mode restrictions, see [Global configuration and running modes](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#global-configuration-and-running-modes).

## Dynamic values in bodies and actions

Place a request-body path inside `{{...}}` in a string value:

Request:

```json
{
  "ProductionOrderName": "PO-EXAMPLE-001",
  "Materials": [{ "Name": "LOT-EXAMPLE-001" }]
}
```

Response template:

```json
{
  "Order": "{{ProductionOrderName}}",
  "FirstMaterial": "{{Materials[0].Name}}",
  "Message": "Accepted {{ProductionOrderName}}"
}
```

Result:

```json
{
  "Order": "PO-EXAMPLE-001",
  "FirstMaterial": "LOT-EXAMPLE-001",
  "Message": "Accepted PO-EXAMPLE-001"
}
```

Interpolation recursively visits string values in objects and arrays, including selected action parameters. It uses dot paths and numeric array indexes; it is not a general query language or script evaluator. Missing/null paths become an empty string. Substituted values are converted to text, so `"{{Quantity}}"` produces a string, not a numeric JSON value. Object keys are not interpolated. Use literal JSON numbers/booleans where fixed typed values are required.

For example, with request `{"Quantity":5}`, the template `{"AsText":"{{Quantity}}","FixedNumber":5,"Missing":"{{Unknown}}"}` resolves to `{"AsText":"5","FixedNumber":5,"Missing":""}`. For interpolated action parameters, see the [CustomCode example](/Home/Development/Tooling/External-Systems-Simulator/Actions#customcode).

## Adding an endpoint: developer checklist

1. Define the HTTP contract, baseline response, and whether any MES side effect is needed.
2. Add a uniquely named Automation Event and its two Event Properties.
3. Define the Automation Event's `ExtendedData` JSON. For a Document-backed baseline, add/register the MES Document and set `DocumentName` in that JSON to its name; creating the Document alone has no effect.
4. Add or update `SimulatorTopic` and `SimulatorEndpoints` constants for C# consumers.
5. Add the relevant routing setup in `SimulatorEndpointSetup` if MES needs new configuration entries. `SetupAll()` only covers the groups implemented there.
6. Import/deploy the changes and validate the controller is running.
7. Verify exact event/topic/path spelling, default response, one-time response, statistics, and cleanup.
8. Add/update automated coverage and the [SupportedEndpoints.md](/Home/Development/Tooling/External-Systems-Simulator/SupportedEndpoints) catalogue in the same change.

An endpoint entry and properties are necessary but may not be sufficient: routing, Document registration, helpers, and deployment must also agree.

### Example: identifiers for a new endpoint

For a hypothetical `ExampleAcknowledgement` event at `/api/Example/Acknowledge/`, create the event and property mappings using the earlier examples with the new identifiers. Add a constant to each relevant class:

| Class                  | Declaration to add                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `SimulatorTopic`     | `public const string ExampleAcknowledgement = "ExampleAcknowledgement";`            |
| `SimulatorEndpoints` | `public const string ExampleAcknowledgementEndpoint = "/api/Example/Acknowledge/";` |

After deployment, configure it through `ExternalSystemsSimulator.Configure.ExampleAcknowledgement` and send HTTP traffic to `/api/Example/Acknowledge/` at the reachable simulator base address. These illustrative identifiers are **not currently deployed endpoints**. Add integration-specific routing settings only when an MES flow needs them; constants and Configure requests alone do not register the route.
