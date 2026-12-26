# Try it on a running MES

Use an environment that may be broken, never production, and only with the OK of the person who owns it: every step
restarts the MES. Take a backup of the Online database first.

1. **State before.** With the root installed, write down for its objects: the rows of `dbo.T_AppInfo` and
   `dbo.T_PackageInfo`, the `UniversalState` of its rules, smart tables, task libraries and managers (2 active,
   4 terminated), its rows in `Control.T_ReplicationTables` (`T_ST_<table>` and `T_ST_<table>History`), `IsEnabled` of
   its actions, and its settings.
2. **Refusal.** Make one reason true (install a package that needs it, or let a controller use its library), and run
   the block of `01-check.sql` above `IF @reasons <> N''` with `SELECT @reasons` after it. Expect that reason, and only
   that one. A reason that is not true is a fault of the check: the first one took the package's own action groups for
   somebody else's.
3. **Uninstall.** Expect: no rows in the two lists, also none of the uninstall package itself; rules, tables, libraries
   and managers terminated; no replication rows; actions disabled; settings gone; no files of the package in the new
   host and UI containers; every other package as before.
4. **Install the same version again.** Compare everything with step 1. "Installation completed" proves nothing here.
5. **Uninstall once more**: it must run again and not say that it is installed already.
6. **Use the feature** once in the MES.

When a step fails, read the installer's log for the one-time rule that failed. A failed uninstall can be repeated after
the fault is corrected, with a higher version of the uninstall package.
