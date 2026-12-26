# Uninstall IoTDataPlatformHelperSuite

`Cmf.Community.IoTDataPlatformHelperSuite.Uninstall` removes `Cmf.Community.IoTDataPlatformHelperSuite` from an MES. Install it like any other root package. It is made for the version of the feature in this folder.

## What it does

1. Checks that the feature is not in use. When it is, the installation stops with the reasons and nothing is changed.
2. Takes the feature off the list of packages that the containers load, and off the list of installed packages.
3. Ends what the feature brought, in one transaction, with the services of the MES:

  - Task libraries, terminated: `@criticalmanufacturing/connect-iot-controller-engine-custom-dataplatform-tasks`, `@criticalmanufacturing/connect-iot-controller-engine-custom-dataplatform-python-tasks`.

## When it refuses

- The feature is not installed.
- An automation controller or workflow uses its tasks.

## What stays

- The history and the versions of everything it ends.
- Its `.tgz` files in the Connect IoT repository.

## Before you run it on a production system

- Make a backup. The MES restarts, as for every installation.
- Know the reasons for a refusal before you start: a refused installation ends as failed, and MES containers that restart after it wait for the next successful one. `Online/01-check.sql` only reads up to its last block, so its reasons can be read beforehand.
- To go back, install `Cmf.Community.IoTDataPlatformHelperSuite` again. The same version can be used.
