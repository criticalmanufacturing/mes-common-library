# What becomes of each kind of object

From the source of MES 12.0 and from uninstalling 13 packages on MES 12.0.0, 2026-12-26. Check it again for another
major version.

| The package brings | The uninstall package | The way back |
| --- | --- | --- |
| Files for the host, the UI or Grafana (DLLs, pages, dashboards) | takes the package off `dbo.T_AppInfo`; the next container starts without them | the installation puts them back |
| Smart table | terminates it; its rows stay | `Reactivate<Name>` |
| Rule | terminates it, after the smart tables that use it | `Reactivate<Name>` |
| DEE action | disables it; versions and history stay | the installation makes a new, enabled version |
| Setting (`Config`) | removes it when its value is still that of the package | the installation creates it |
| Connect IoT task library | terminates it; refuses while a controller or workflow uses it | the installation registers it again |
| Connect IoT driver | nothing to end; refuses while a protocol uses it | the installation |
| Automation manager | terminates it; refuses while it runs controllers | `Reactivate<Name>` (not tried on an MES yet) |
| Automation controller, driver definition | refuses until people terminated them: they can run machines | by hand |

## Decide yourself

| The package brings | Usual answer |
| --- | --- |
| Entity type | `kept`, with its data. Add it to `instances`. Removing the type would drop what people entered |
| Property on an entity type of the MES (`EntityTypeProperty`) | `kept`, with its values: they are on objects that stay, and nothing reads them once the actions are disabled |
| Automation protocol | `kept`: other driver definitions can use it |
| Localized messages, lookup table values, name generators, features | `kept`: nothing runs because of them |
| Generic table | `kept`, with its data |
| Files in the Connect IoT repository (`.tgz`) | stay; the README says so by itself |
| One-time rule or SQL script | read it. What it changed on objects that existed before (a flag on an entity type) stays, under `kept` with the reason, because others can rely on it by now |
| Anything else | find the service that ends it, and whether another one brings it back, before you write code for it |

Ask the person when the answer loses data, stops something that others can use, or cannot be undone.
