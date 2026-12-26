# Uninstall IoTCustomAutomationConfiguration

`Cmf.Community.IoTCustomAutomationConfiguration.Uninstall` removes `Cmf.Community.IoTCustomAutomationConfiguration` from an MES. Install it like any other root package. It is made for the version of the feature in this folder.

## What it does

1. Checks that the feature is not in use. When it is, the installation stops with the reasons and nothing is changed.
2. Takes the feature off the list of packages that the containers load, and off the list of installed packages.
3. Ends what the feature brought, in one transaction, with the services of the MES:

  - Smart tables, terminated: `CustomAutomationConfigurationMetadata`.
  - Rules, terminated: `CustomAutomationRetrieveConfigurationData`.
  - DEE actions, disabled: `CustomAutomationConfigurationNameGenerator`, `CustomAutomationCreateConfigurationEntities`, `CustomAutomationCreateConfigurationMetadata`, `CustomAutomationCreateRelatedEntityRelationOnConnectIoTEnable`, `CustomAutomationRetrieveConfigurationData`, `CustomAutomationUpdateConfigurationEntities`.
  - Task libraries, terminated: `@criticalmanufacturing/connect-iot-custom-automationconfiguration-tasks`.

## When it refuses

- The feature is not installed.
- An automation controller or workflow uses its tasks.
- One of its DEE actions is in an action group that this package did not put it in, or another DEE action uses its code.
- There are `CustomAutomationConfiguration` entities that are not terminated.

## What stays

- The rows of its smart tables.
- The history and the versions of everything it ends.
- The entity types CustomAutomationConfiguration, CustomAutomationConfigurationValue and CustomAutomationConfigurationStructure with their data.
- The lookup table values, name generators, features and localized messages.
- ConnectIoTEnabled on the entity type Resource, because other packages can need it.
- Its `.tgz` files in the Connect IoT repository.

## Before you run it on a production system

- Make a backup. The MES restarts, as for every installation.
- Know the reasons for a refusal before you start: a refused installation ends as failed, and MES containers that restart after it wait for the next successful one. `Online/01-check.sql` only reads up to its last block, so its reasons can be read beforehand.
- To go back, install `Cmf.Community.IoTCustomAutomationConfiguration` again. The same version can be used. Use version 12001.0.1 or later: it reactivates the terminated rules and smart tables that were not purged. Earlier versions leave them terminated, and their installation still ends as completed.
