# Uninstall IoTMESInteroperability

`Cmf.Community.IoTMESInteroperability.Uninstall` removes `Cmf.Community.IoTMESInteroperability` from an MES. Install it like any other root package. It is made for the version of the feature in this folder.

## What it does

1. Checks that the feature is not in use. When it is, the installation stops with the reasons and nothing is changed.
2. Takes the feature off the list of packages that the containers load, and off the list of installed packages.
3. Ends what the feature brought, in one transaction, with the services of the MES:

  - Smart tables, terminated: `IoTStateModelContext`, `IoTMetadataDefinition`.
  - Rules, terminated: `IoTAdjustResourceState`, `IoTCheckGetMaterialsFromPreviousSubResource`, `IoTCreateExternalDocuments`, `IoTCreateNewRecipe`, `IoTDetachConsumables`, `IoTMaterialOperation`, `IoTTerminateMaterial`, `NotifyMetadataChange`.
  - DEE actions, disabled: `IoTAdjustResourceState`, `IoTCheckGetMaterialsFromPreviousSubResource`, `IoTCreateExternalDocuments`, `IoTCreateNewRecipe`, `IoTDetachConsumables`, `IoTMaterialOperation`, `IoTTerminateMaterial`, `NotifyMetadataChange`.
  - Settings, removed when they still have the value of the package: `/IoT/IoTUtilities/DefaultRecipeType`, `/IoT/MaterialTracking/AllowTrackInWithoutMaterialId`.

## When it refuses

- The feature is not installed.
- `Cmf.Community.IoTOPCUADynamicTags` is installed: it needs this feature.
- One of its DEE actions is in an action group that this package did not put it in, or another DEE action uses its code.

## What stays

- The rows of its smart tables.
- The history and the versions of everything it ends.
- The localized messages.

## Before you run it on a production system

- Make a backup. The MES restarts, as for every installation.
- Know the reasons for a refusal before you start: a refused installation ends as failed, and MES containers that restart after it wait for the next successful one. `Online/01-check.sql` only reads up to its last block, so its reasons can be read beforehand.
- To go back, install `Cmf.Community.IoTMESInteroperability` again. The same version can be used. Use version 12001.0.1 or later: it reactivates the terminated rules and smart tables that were not purged. Earlier versions leave them terminated, and their installation still ends as completed.
