# Testing framework

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Audience: automated-test authors

## How does it work?

Micron's C# utilities send MessageBus control requests to the shared simulator. The application under test still sends its normal HTTP integration request. A test arranges the simulated response, exercises an MES flow, then asserts on request evidence and MES outcomes.

These helpers do not create a private simulator per test, install master data, or automatically restore MES entities modified by actions.

## Prerequisites and routing

- Initialize the normal Micron test context and its MessageBus settings.
- Ensure the simulator controller is running and the relevant master data is deployed.
- Use `SimulatorEndpointSetup` to direct the appropriate MES integration settings to the simulator, and retain the returned `ConfigurationEntryManager` for teardown.
- Use the relevant setup method where possible. `SetupAll()` changes multiple integration routes and only covers groups explicitly implemented in that method; it does not automatically discover every event.
- Ensure the caller of the HTTP endpoint has a valid route to the internal service. Localhost requires environment-specific forwarding.
- Reserve/isolate the endpoint. Configure operations are not matched to a particular test's request payload.

`SimulatorEndpointSetup.ValidateControllerRunning()` locates `External-Systems-SimulatorSite` and asserts that its controller instance is running. This check alone does not prove every HTTP route or response contract is correct.

## Current helper API

All of the following are static members of `SimulatorCommon` in the inspected source.

| Member                                                                                                                 | Purpose / result                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `ConfigureEndpoint(bodyToSend, endpointTopic, statusCode = HttpStatusCode.OK, actions = null, failIfNoReply = true)` | Adds one response; returns `List<EndpointConfig>?`                                                         |
| `GetEndpointStatistics(endpointTopic, customValidation = null, expectedCount = -1, failIfNoReply = true)`            | Retrieves evidence; optionally validates it; returns `List<EndpointStatistic>?`                            |
| `GetCurrentConfiguration(endpointTopic, failIfNoReply = true)`                                                       | Intended combined configuration/evidence query; returns `EndpointData?`, but has the workflow caveat below |
| `ClearConfiguration(endpointTopic = null, failIfNoReply = true, retainRunningConfig = true)`                         | Requests cleanup; returns `void`                                                                           |
| `ConfigureSimulator(config, failIfNoReply = true)`                                                                   | Updates global settings; returns `RunningConfig?`                                                          |
| `RunningConfig`                                                                                                      | Gets/sets shared runtime settings                                                                            |
| `RunningConfigRefreshInterval`                                                                                       | Helper refresh setting; do not rely on it as a stable snapshot of server state                               |

Use `SimulatorTopic` values for `endpointTopic`, not HTTP paths. For example, `SimulatorTopic.BatchManagerCreateBatch` evaluates to `CreateBatch`.

The current API is not the older `ConfigEndpoint` / `GetCurrentConfig` / `ClearConfig` API described in some local notes.

### Validation and failure behavior

- `ConfigureEndpoint()` generates a GUID and accepts status values strictly greater than `100` and less than `599` (despite the broader wording of its XML comment).
- Control requests retry when no reply is received. By default, exhausted no-reply handling marks the test **Inconclusive**, not a successful simulation or an ordinary assertion failure.
- A retried Configure can duplicate a stored response if a prior request succeeded but its reply was lost; the handler does not deduplicate by ID.
- `GetEndpointStatistics()` validates `expectedCount` only when no custom callback is supplied. If both are supplied, the custom callback takes precedence.
- With `NoStatistics`, `GetEndpointStatistics()` and `GetCurrentConfiguration()` return `null` before requesting endpoint data.
- `GetCurrentConfiguration()` uses combined retrieval, which returns `RunningConfig` rather than the promised arrays in the inspected workflow. Use explicit MessageBus configuration retrieval and `GetEndpointStatistics()` instead.
- `ClearConfiguration()` tries to retain global configuration by default, but returns without clearing in `NoStatistics`. Endpoint clearing also has the asynchronous workflow issue described in [MessageBus.md](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#clear).

## Recommended test lifecycle

Put setup in the initialize phases and **all teardown and cleanup in the cleanup phases**, not in `try`/`finally` blocks inside the test body. MSTest runs `[TestCleanup]` after every test, whether it passes or fails, so cleanup is guaranteed and the test method stays focused on arrange, act, and assert. This is the convention used by the repository's existing tests, which create a `ConfigurationEntryManager` in `[TestInitialize]` and call its `TearDown()` in `[TestCleanup]`.

| Phase                            | What to do                                                                                                                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `[ClassInitialize]` (optional) | Validate the controller and, if every test in the class needs the same routing, set it up once and keep the returned `ConfigurationEntryManager` in a static field                                          |
| `[TestInitialize]`             | Reserve an isolated endpoint, create a per-test `ConfigurationEntryManager`, apply only the required routing, then clear and verify the endpoint baseline                                                   |
| Test method                      | Confirm statistics mode, configure a single response, trigger and await the MES operation, and assert on the exact request, response, and MES result                                                          |
| `[TestCleanup]`                | Preserve required evidence first, restore entity state, remove unused overrides, then tear down routing with the retained manager. Use null-conditional calls because initialization may have failed part-way |
| `[ClassCleanup]` (if used)     | Tear down routing that was set up in `[ClassInitialize]`                                                                                                                                                    |

Cleanup phases are not a substitute for verification: after clearing, confirm deletion through explicit configuration/statistics retrieval (see [MessageBus.md](/Home/Development/Tooling/External-Systems-Simulator/MessageBus#clear)). Do not use a global Clear as routine setup or cleanup in a shared parallel test run.

## Example: isolated integration test

The following test class follows the lifecycle above. The MES operation under test (`batch.Create()`) makes the outbound `CreateBatch` request to the simulator, so the test asserts on the simulator's recorded evidence and the MES outcome. The request body field names are illustrative; use the fields your integration actually sends.

```csharp
[TestClass]
public class CreateBatchSimulatorTests
{
    private const string Topic = SimulatorTopic.BatchManagerCreateBatch;
    private ConfigurationEntryManager? _routing;

    [TestInitialize]
    public void TestInitialize()
    {
        SimulatorEndpointSetup.ValidateControllerRunning();

        _routing = new ConfigurationEntryManager();
        SimulatorEndpointSetup.SetupBatchManager(_routing);

        // Precondition: this endpoint is reserved for this test.
        SimulatorCommon.ClearConfiguration(Topic);
        // Verify the baseline is empty through explicit configuration/statistics retrieval.
    }

    [TestCleanup]
    public void TestCleanup()
    {
        // Runs after passing and failing tests. Capture failure evidence here before clearing.
        // Restore any MES entities changed by the test or by configured actions.

        SimulatorCommon.ClearConfiguration(Topic);
        // Verify deletion through explicit retrieval; see MessageBus.md for the clear-workflow limitation.

        _routing?.TearDown();
    }

    [TestMethod]
    public void CreateBatch_ConfiguredReply_IsRecordedAsEvidence()
    {
        // Arrange
        Assert.AreNotEqual(RunningMode.NoStatistics,
            SimulatorCommon.RunningConfig.RunningMode);

        CustomBatch batch = /* build the batch under test */;

        SimulatorCommon.ConfigureEndpoint(
            new JObject(new JProperty("AcceptedBatch", "{{BatchName}}")),
            Topic,
            HttpStatusCode.OK);

        // Act
        batch.Create();

        // Assert
        SimulatorCommon.GetEndpointStatistics(Topic, customValidation: stats =>
        {
            Assert.IsNotNull(stats);
            Assert.AreEqual(1, stats.Count);
            Assert.IsNull(stats[0].Error);
            Assert.AreEqual(200, stats[0].StatusCodeSent);

            var received = JObject.FromObject(stats[0].ReceivedBody!);
            Assert.AreEqual(batch.Name, (string?)received["BatchName"]);

            var reply = JObject.FromObject(stats[0].ReplySent!);
            Assert.AreEqual(batch.Name, (string?)reply["AcceptedBatch"]);
            return true;
        });

        // Also assert the MES outcome of creating the batch.
    }
}
```

Asynchronous business flows may require the project's established bounded wait/poll mechanism before retrieving evidence; the statistics helper itself does not poll for an expected count.

## Routing setup and teardown example

Prefer the per-test pattern shown above: create the `ConfigurationEntryManager` in `[TestInitialize]`, apply the narrowest relevant setup call (`SetupSAP()`, `SetupBatchManager()`, and so on), and call `TearDown()` in `[TestCleanup]`. This restores routing even when assertions fail and avoids leaking route changes between tests.

When every test in a class needs the same routes, set them up once per class and tear them down in `[ClassCleanup]`, as the repository's `SimulatorTestExamples` does:

```csharp
private static ConfigurationEntryManager? s_routing;

[ClassInitialize]
public static void ClassInitialize(TestContext context)
{
    s_routing = SimulatorEndpointSetup.SetupAll();
}

[TestInitialize]
public void TestInitialize()
{
    SimulatorCommon.ClearConfiguration();
}

[ClassCleanup]
public static void ClassCleanup()
{
    SimulatorCommon.ClearConfiguration();
    s_routing?.TearDown();
}
```

`SetupAll()` changes every route it covers for the whole class run, and `ClearConfiguration()` with no topic is a global Clear. Use this form only in a dedicated, non-parallel test class on a non-shared simulator; otherwise prefer the per-test, narrower setup.

The repository's `SimulatorTestExamples` is a reference class with its `[TestClass]` attribute commented out, not a guarantee that these examples execute in CI. Its direct HTTP examples also assume a port-forwarding arrangement. Adapt rather than copying those environment assumptions.

See [Actions.md](/Home/Development/Tooling/External-Systems-Simulator/Actions) for state-changing actions and [Troubleshooting.md](/Home/Development/Tooling/External-Systems-Simulator/Troubleshooting) for current limitations.
