---
name: create-uninstall-package
description: Create or update the package that uninstalls a CMF root package (`<Root>.Uninstall`), and the rule that reactivates the root's rules and smart tables when it is installed again. Use when somebody asks for an uninstall package, asks how to remove or roll back a customization from an MES, or changed the contents of a root package that already has a `<Root>.Uninstall` folder.
---

# Create an uninstall package

A root package gets one partner, `<RootId>.Uninstall`, with the same version. Installing the partner removes the root:
it checks that nothing uses it, takes it off the lists of the installer, and ends what it brought. A script reads the
package and writes the partner; you decide what the script cannot know. Treat every environment as production.

`scripts/uninstall-package.mjs` needs only Node. Run it from the repository; `<root>` is the folder of the root package.

## Steps

1. **Take the inventory**: `node <skill>/scripts/uninstall-package.mjs inventory <root>`. It writes
   `<root>/<Name>.Uninstall/uninstall.json` and prints what it does not end.
   Done when: the file is there, and you compared it with the package's master data, DEEs and one-time rules.
2. **Decide about every printed line**, with the person when it is theirs to say (`references/objects.md` has the
   usual answer per kind of object). Write each result into `uninstall.json`:
   - it stays → a short phrase under `kept`, with the reason ("the entity type X with its data");
   - people make entities of a type that the package brings → `instances`
     (`{"schema": "UserDataModel", "entityType": "X"}`): the uninstall refuses while there are active ones;
   - it existed before the package, or others can use it → `kept`. Remove it from the lists that end things.
   Done when: every printed line is in `uninstall.json` or was read and needs nothing.
3. **Generate**: `node <skill>/scripts/uninstall-package.mjs generate <root>`. It writes the partner with its README.
   For a root with rules or smart tables it also writes `Reactivate<Name>.cs` into its Data package.
   Change `uninstall.json` and generate again instead of editing the generated files.
4. **Raise the root's version** when `Reactivate<Name>.cs` is new or changed and the current version is published
   already. Then generate again: the partner takes the version of the root.
5. **Test the rule**: a feature with unit tests for its DEEs needs one for `Reactivate<Name>` too. Copy
   `ReactivateIoTMESInteroperabilityTests.cs` and change the names (`cmf-dee-unittests` has the conventions).
   Done when: `dotnet test` passes, and `cmf pack` packs the partner and its `.Steps` package.
6. **Try it on a running MES** of that version that may be broken, after a backup, with the person's OK
   (`references/test-on-an-mes.md`). Compiling is not enough: every fault of the first packages showed only there.
   Done when: the state after "install, uninstall, install again" is the state after the first install.
7. **Report** what goes, what stays, when it refuses, and what was not tried. The generated README says the first three.

## When the package changed later

`node <skill>/scripts/uninstall-package.mjs check <root>` lists what `uninstall.json` lacks or has too much. Run
`inventory` again (it keeps `kept` and `instances`; what you removed from the other lists comes back), then step 2.

## Gotchas

- **Terminated is not deleted.** Installing the root again loads its master data into a terminated rule or smart table,
  leaves it terminated, and still ends as completed. `Reactivate<Name>.cs` is what makes the way back work, so a
  version that was published without it can be uninstalled but not brought back.
- The reactivation only runs when **all** rules and smart tables of the root are terminated. Some of them: somebody
  decided that, and an upgrade must not switch them on again.
- Terminating a smart table also ends its replication to the data warehouse. A reactivation that only sets the state
  works in the MES and is missing in the reports.
- A refused uninstall counts as a failed installation, and an MES host that starts after it does not come up until the
  next successful one. Read the reasons first: everything in `Online/01-check.sql` above its last block only reads.
- Controllers name task packages without `@criticalmanufacturing/`. The check searches for the short name.
- The MES stores a Boolean setting as `True` or `False`, whatever the master data says. A setting with another value
  than the package's was changed by somebody and stays.
- The services report an error for an action or a setting that does not exist, so each is looked up first.
- The installer does nothing for a package that it lists as installed. The first one-time rule takes the uninstall
  package off that list, in its own transaction, so that a failed removal can be repeated. Commands in
  `Control.T_CommandQueue` are no way to do this: their database job can be switched off.
