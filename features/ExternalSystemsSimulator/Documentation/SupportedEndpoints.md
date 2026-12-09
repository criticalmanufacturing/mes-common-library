# Supported endpoints

[External-Systems-Simulator](/Home/Development/Tooling/External-Systems-Simulator) · Configuration: [Configuration.md](/Home/Development/Tooling/External-Systems-Simulator/Configuration)

## Reading this catalogue

Current Implementation defines **46 Automation Events**, all using `POST`, with a driver timeout of `60000` ms.

- **Event name:** exact identifier for MessageBus topics and stored state.
- **HTTP path:** exact `DeviceEventId` called by MES or an HTTP test client.
- **Base URL:** the helper default is `http://externalsystemssimulatormanager:8080`, an internal service address. Localhost is not automatically mapped to it.
- **Default:** HTTP 200 and `{}` for most events. `SubstrateMapAPI` and `SDMPORecover` use Document-backed baseline responses selected by `DocumentName` inside each Automation Event's `ExtendedData` JSON. Creating a Document alone does not select it; the event reference must be configured and deployed. See [Document-backed defaults](/Home/Development/Tooling/External-Systems-Simulator/Configuration#document-backed-defaults). Overrides can change the selected response.

For example, event `CreateBatch` is controlled through `ExternalSystemsSimulator.Configure.CreateBatch` but accepts HTTP calls at `/api/BatchManager/CreateBatch/`.

## SAP (9)

| Event name                | HTTP path                           |
| ------------------------- | ----------------------------------- |
| `BOMProductTreeStatus`  | `/api/SAP/BOMProductTreeStatus/`  |
| `CloseProductionOrder`  | `/api/SAP/CloseProductionOrder/`  |
| `CreateMetadata`        | `/api/SAP/CreateMetadata/`        |
| `OpenProductionOrder`   | `/api/SAP/OpenProductionOrder/`   |
| `ProductMasterData`     | `/api/SAP/ProductMasterData/`     |
| `RemoveProductionOrder` | `/api/SAP/RemoveProductionOrder/` |
| `ReportLossAndBonus`    | `/api/SAP/ReportLossAndBonus/`    |
| `ReportProductionOrder` | `/api/SAP/ReportProductionOrder/` |
| `ShipLot`               | `/api/SAP/ShipLot/`               |

## Batch Manager (13)

| Event name               | HTTP path                                   |
| ------------------------ | ------------------------------------------- |
| `AbandoningBatch`      | `/api/BatchManager/AbandoningBatch/`      |
| `CancellingBatch`      | `/api/BatchManager/CancellingBatch/`      |
| `CommittingBatch`      | `/api/BatchManager/CommittingBatch/`      |
| `CompletingBatch`      | `/api/BatchManager/CompletingBatch/`      |
| `CreateBatch`          | `/api/BatchManager/CreateBatch/`          |
| `DataCollectionUpload` | `/api/BatchManager/DataCollectionUpload/` |
| `MaterialLoadBatch`    | `/api/BatchManager/MaterialLoadBatch/`    |
| `MaterialUnloadBatch`  | `/api/BatchManager/MaterialUnloadBatch/`  |
| `StagingBatch`         | `/api/BatchManager/StagingBatch/`         |
| `StoppingBatch`        | `/api/BatchManager/StoppingBatch/`        |
| `TrackingOutBatch`     | `/api/BatchManager/TrackingOutBatch/`     |
| `UnstagingBatch`       | `/api/BatchManager/UnstagingBatch/`       |
| `UpdateBatch`          | `/api/BatchManager/UpdateBatch/`          |

No automatic batch state transition is configured by these event defaults. Configure a `LogEvent` action explicitly if the scenario requires one.

## PLM (3)

| Event name                 | HTTP path                            |
| -------------------------- | ------------------------------------ |
| `AcknowledgeWorkPackage` | `/api/PLM/AcknowledgeWorkPackage/` |
| `GeneratePackage`        | `/api/PLM/GeneratePackage/`        |
| `ProcesssedWorkPackage`  | `/api/PLM/ProcessedWorkPackage/`   |

## GSWR (5)

| Event name                      | HTTP path                                  |
| ------------------------------- | ------------------------------------------ |
| `ExperimentDefinitionCreated` | `/api/GSWR/ExperimentDefinitionCreated/` |
| `ExperimentCreated`           | `/api/GSWR/ExperimentCreated/`           |
| `ExperimentStepStart`         | `/api/GSWR/ExperimentStepStart/`         |
| `ExperimentStepCompleted`     | `/api/GSWR/ExperimentStepCompleted/`     |
| `ExperimentClosed`            | `/api/GSWR/ExperimentClosed/`            |

## SDM (3)

| Event name       | HTTP path                      | Default-body note                                   |
| ---------------- | ------------------------------ | --------------------------------------------------- |
| `SDMPOIssue`   | `/api/Material/SDMPOIssue/`  | `{}`                                              |
| `SDMAssign`    | `/api/SDMAssign/`            | `{}`                                              |
| `SDMPORecover` | `/api/Material/SDMPORecover` | `ExtendedData.DocumentName`: `SDMPORecoverData` |

## Other integrations and maps (13)

| Event name                      | HTTP path                                       | Default-body note                                      |
| ------------------------------- | ----------------------------------------------- | ------------------------------------------------------ |
| `NotifySubconValidator`       | `/api/SubconValidator/NotifySubconValidator/` | `{}`                                                 |
| `SamplingSystem`              | `/api/SamplingSystem/`                        | `{}`                                                 |
| `MaterialSyncMaps`            | `/api/MaterialSyncMaps/`                      | `{}`                                                 |
| `GetLotDetails`               | `/api/MAM/GetLotDetails/`                     | `{}`                                                 |
| `Dispatching`                 | `/api/Dispatching/`                           | `{}`                                                 |
| `CTSSyncMaps`                 | `/api/CTSSyncMaps/`                           | `{}`                                                 |
| `BlueprintSystem`             | `/api/BlueprintSystem/`                       | `{}`                                                 |
| `BarTender`                   | `/api/BarTender/`                             | `{}`                                                 |
| `SubstrateMapAPI`             | `/api/SubstrateMapAPI/`                       | `ExtendedData.DocumentName`: `SubstrateMapAPIData` |
| `HostGetEquipConstDefinition` | `/api/HostGetEquipConstDefinition/`           | `{}`                                                 |
| `ContainerMapUpdate`          | `/api/Carrier/ContainerMapUpdate/`            | `{}`                                                 |
| `HostGetEquipConstValue`      | `/api/HostGetEquipConstValue/`                | `{}`                                                 |
| `SyncCarrierMaps`             | `/api/Container/SyncCarrierMaps/`             | `{}`                                                 |

`SubstrateMapAPIData` returns a structured map response containing XML with request-value interpolation, including `substrate.type` and `substrate.id`.
