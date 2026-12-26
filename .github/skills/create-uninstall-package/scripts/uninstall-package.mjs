#!/usr/bin/env node
// Makes the package that uninstalls a root package. Needs only Node.
//   inventory <root folder>   reads what the package brings and writes <root>.Uninstall/uninstall.json; keeps what was decided there before
//   generate  <root folder>   writes the uninstall package from uninstall.json, and the rule that reactivates its rules and smart tables
//   check     <root folder>   says what uninstall.json lacks or has too much, compared with the package; exit code 1 when it differs
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

const die = text => { console.error(text); process.exit(2); };
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const write = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text.replace(/\n+$/, '') + '\n'); };
const SKIP = new Set(['node_modules', 'bin', 'obj', 'dist', '.git']);
/** Every file below a folder that passes the test. Links are not followed: they can lead nowhere, or round in circles. */
const files = (dir, test) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)) : []).flatMap(e => { const p = join(dir, e.name); return SKIP.has(e.name) ? [] : e.isDirectory() ? files(p, test) : e.isFile() && test(p) ? [p] : []; });
const unique = list => [...new Set(list)];

/** The root package of a folder with its names. The names of folders, classes and files come from the folder. */
function rootOf(dir) {
  if (!existsSync(join(dir, 'cmfpackage.json'))) die(`${dir} has no cmfpackage.json.`);
  const root = json(join(dir, 'cmfpackage.json'));
  if (root.packageType !== 'Root') die(`${root.packageId} is a ${root.packageType} package. Only a root package is installed, and only a root gets an uninstall package.`);
  const name = basename(dir), at = join(dir, `${name}.Uninstall`);
  if (!/^[\w.]+$/.test(name) || !/^[\w.-]+$/.test(root.packageId)) die('The folder and the package id may have only letters, digits, dots, dashes and _.');
  return { dir, name, id: root.packageId, version: root.version, mes: (root.dependencies ?? []).find(d => d.id === 'Cmf.Environment')?.version ?? die(`${root.packageId} does not depend on Cmf.Environment, so its MES version is not known.`), root, at, spec: join(at, 'uninstall.json') };
}

/** Every cmfpackage.json of the repository but those of uninstall packages. */
function packagesAround(dir) {
  let top = dir;
  while (!existsSync(join(top, '.git')) && dirname(top) !== top) top = dirname(top);
  return files(existsSync(join(top, '.git')) ? top : dirname(dir), p => basename(p) === 'cmfpackage.json' && !/\.Uninstall[\\/]/.test(p)).map(p => ({ path: p, ...json(p) }));
}

/** What the package brings, as far as its files say. `decide`: what this script does not end, for a person to decide about. */
function inventory(r) {
  const around = packagesAround(r.dir), mine = p => !relative(r.dir, p).startsWith('..');
  const byId = new Map(around.filter(p => mine(p.path)).map(p => [p.packageId, p]));
  const children = (r.root.dependencies ?? []).filter(d => byId.has(d.id)).map(d => byId.get(d.id));
  const found = { smartTables: [], rules: [], actions: [], actionGroups: [], taskLibraries: [], drivers: [], settings: {}, managers: [], stopFirst: [], instances: [], decide: [] };
  for (const child of children) {
    const dir = dirname(child.path);
    for (const p of files(dir, p => basename(p) === 'package.json')) {
      const { name } = json(p);
      if (!name?.startsWith('@')) continue;
      if (name.includes('/connect-iot-driver-')) found.drivers.push(name); else if (/-tasks$/.test(name)) found.taskLibraries.push(name);
    }
    for (const p of files(join(dir, 'MasterData'), p => p.endsWith('.json'))) for (const [sheet, rows] of Object.entries(json(p))) {
      const all = rows && typeof rows === 'object' ? Object.values(rows).filter(x => x && typeof x === 'object') : [], names = all.map(x => x.Name).filter(Boolean);
      for (const x of all) if (x.ActionGroup && x.Action) found.actionGroups.push({ action: x.Action, group: x.ActionGroup });
      if (!all.length || !sheet.startsWith('<')) continue;
      if (sheet === '<ST>SmartTable') found.smartTables.push(...names);
      else if (sheet === '<DM>Rule') found.rules.push(...names);
      else if (sheet === '<SM>DEEAction') found.actions.push(...all.map(x => x.Action).filter(Boolean));
      else if (sheet === '<SM>Config') for (const x of all) found.settings[`${x.ParentPath}${x.Name}/`] = x.ValueType === 'Boolean' ? (/^(yes|true)$/i.test(x.Value) ? 'True' : 'False') : String(x.Value ?? '');   // as the MES stores it
      else if (sheet === '<DM>AutomationManager') found.managers.push(...names);
      else if (sheet === '<DM>AutomationController' || sheet === '<DM>AutomationDriverDefinition') found.stopFirst.push(...names.map(n => ({ type: sheet.slice(4), name: n })));
      else if (!all.every(x => x.ActionGroup)) found.decide.push(`${sheet}: ${unique(names).slice(0, 12).join(', ') || all.length + ' rows'} (${basename(p)})`);
    }
    for (const p of files(join(dir, 'DEEs', 'ProcessRules'), p => p.endsWith('.cs') && !basename(p).startsWith('Reactivate'))) found.decide.push(`one-time rule ${basename(p)}: read what it changed`);
    if (child.packageType === 'Database') found.decide.push(`SQL scripts of ${child.packageId}: read what they created`);
  }
  for (const key of ['smartTables', 'rules', 'actions', 'taskLibraries', 'drivers', 'managers', 'decide']) found[key] = unique(found[key]);
  const neededBy = around.filter(p => p.packageType === 'Root' && p.packageId !== r.id && (p.dependencies ?? []).some(d => d.id === r.id)).map(p => p.packageId);
  return { packages: [r.id, ...children.map(c => c.packageId)], neededBy, ...found };
}

const EMPTY = { packages: [], neededBy: [], smartTables: [], rules: [], actions: [], actionGroups: [], taskLibraries: [], drivers: [], settings: {}, managers: [], stopFirst: [], instances: [], kept: [] };
/** Only what has something in it, in one order. */
const tidy = spec => Object.fromEntries(Object.keys(EMPTY).filter(k => Object.keys(spec[k] ?? {}).length).map(k => [k, spec[k]]));

function readSpec(r) {
  if (!existsSync(r.spec)) die(`${r.spec} is not there. Run inventory first.`);
  const spec = json(r.spec);
  for (const k of Object.keys(spec)) if (!(k in EMPTY)) die(`${k} in ${r.spec} is not known.`);
  const all = { ...EMPTY, ...spec }, bad = [...['packages', 'neededBy', 'smartTables', 'rules', 'actions', 'taskLibraries', 'drivers', 'managers'].flatMap(k => all[k]), ...all.actionGroups.flatMap(g => [g.action, g.group]), ...Object.entries(all.settings).flat(),
    ...all.stopFirst.flatMap(s => [s.type, s.name]), ...all.instances.flatMap(i => [i.schema, i.entityType])].filter(n => typeof n !== 'string' || /['"\\\r\n%]/.test(n));
  if (bad.length) die(`These go into SQL and C# and may not have quotes, backslashes, % or line breaks: ${bad.join(', ')}`);
  return all;
}

const sql = list => list.map(x => `N'${x.toLowerCase()}'`).join(', '), cs = list => (list.length ? `{ ${list.map(x => `"${x}"`).join(', ')} }` : '{ }');
const indent = text => text.split('\n').map(l => (l ? ' '.repeat(12) + l : l)).join('\n');

function checkSql(r, s, ends) {
  const active = [['dbo.T_SmartTable', s.smartTables, 'Name'], ['CoreDataModel.T_Rule', s.rules, 'Name'], ['CoreDataModel.T_AutomationTasksLibrary', s.taskLibraries, 'PackageName'], ['CoreDataModel.T_AutomationManager', s.managers, 'Name']]
    .filter(([, l]) => l.length).map(([t, l, c]) => `    AND NOT EXISTS (SELECT 1 FROM ${t} WHERE UniversalState <> 4 AND LOWER(${c}) IN (${sql(l)}))`);
  const short = l => l.split('/').at(-1);
  const out = [`-- Stops the installation, before anything is changed, when ${r.name} is not installed or still in use.`, 'SET NOCOUNT ON;', "DECLARE @reasons nvarchar(1800) = N'';", '',
    ...(ends ? ['-- After a removal that failed it is not listed any more, but its objects are still active: then the uninstall may be repeated.'] : []),
    `IF NOT EXISTS (SELECT 1 FROM dbo.T_PackageInfo WHERE LOWER(PackageId) = N'${r.id.toLowerCase()}')`, ...active, "    SET @reasons += N' It is not installed.';", ''];
  if (s.neededBy.length) out.push('-- Other packages need it.', "SELECT @reasons += N' The package ' + x.PackageId + N' needs it.'", `FROM (SELECT DISTINCT PackageId FROM dbo.T_PackageInfo WHERE LOWER(PackageId) IN (${sql(s.neededBy)})) x;`, '');
  for (const l of s.taskLibraries) {
    out.push('-- Controllers and workflows name the task packages that they use. 4: terminated.');
    for (const [what, table] of [['controller', 'T_AutomationController'], ['workflow', 'T_AutomationWorkflow']])
      out.push(`SELECT @reasons += N' The automation ${what} ' + x.Name + N' uses its tasks.'`, `FROM (SELECT DISTINCT TOP 5 Name FROM CoreDataModel.${table} WHERE UniversalState <> 4 AND (TasksPackages LIKE N'%${short(l)}%' OR TasksLibraryPackages LIKE N'%${short(l)}%')) x;`);
    out.push('');
  }
  for (const l of s.drivers) out.push('-- A protocol names the package of its driver. 4: terminated.', "SELECT @reasons += N' The automation protocol ' + x.Name + N' uses its driver.'", `FROM (SELECT DISTINCT TOP 5 Name FROM CoreDataModel.T_AutomationProtocol WHERE UniversalState <> 4 AND Package LIKE N'%${short(l)}%') x;`, '');
  if (s.actions.length) {
    const own = s.actionGroups.length ? ` AND LOWER(a.Name + N'|' + n.Name) NOT IN (${sql(s.actionGroups.map(g => `${g.action}|${g.group}`))})` : '';
    out.push('-- Actions that somebody else put into an action group, or that call this package.', "SELECT @reasons += N' The action ' + x.Name + N' is in an action group that this package did not put it in.'",
      `FROM (SELECT DISTINCT TOP 5 a.Name FROM Dee.T_Action a JOIN Dee.T_ActionGroup_Action g ON g.ActionId = a.ActionId JOIN Dee.T_ActionGroup n ON n.ActionGroupId = g.ActionGroupId WHERE LOWER(a.Name) IN (${sql(s.actions)})${own}) x;`,
      "SELECT @reasons += N' The action ' + x.Name + N' uses its code.'", `FROM (SELECT DISTINCT TOP 5 Name FROM Dee.T_Action WHERE IsEnabled = 1 AND ActionCode LIKE N'%${r.id}.%' AND LOWER(Name) NOT IN (${sql(s.actions)})) x;`, '');
  }
  for (const { type, name } of s.stopFirst) out.push('-- Automation is ended by the people who run it, not by this package. 4: terminated.', `IF EXISTS (SELECT 1 FROM CoreDataModel.T_${type} WHERE Name = N'${name}' AND UniversalState <> 4)`, `    SET @reasons += N' The ${type} ${name} has to be terminated first.';`, '');
  for (const m of s.managers) out.push('-- The manager runs controllers. 4: terminated.', `IF EXISTS (SELECT 1 FROM CoreDataModel.T_AutomationControllerInstance i JOIN CoreDataModel.T_AutomationManager m ON m.AutomationManagerId = i.AutomationManagerId WHERE m.Name = N'${m}' AND i.UniversalState <> 4)`, `    SET @reasons += N' The automation manager ${m} runs controllers.';`, '');
  for (const { schema, entityType: e } of s.instances) out.push('-- People work with its entities. 4: terminated.', `IF EXISTS (SELECT 1 FROM ${schema}.T_${e} WHERE UniversalState <> 4)`, `    SET @reasons += N' There are ${e} entities that are not terminated.';`, '');
  return [...out, "IF @reasons <> N''", 'BEGIN', `    SET @reasons = N'${r.name} was not uninstalled, and nothing was changed.' + @reasons;`, '    THROW 51000, @reasons, 1;', 'END;'].join('\n');
}

const releaseSql = (r, s) => `-- The containers load the packages of dbo.T_AppInfo when they start. Without these rows they start without the files of ${r.name}.
-- Without the rows of dbo.T_PackageInfo the same version can be installed again.
SET NOCOUNT ON;
DELETE FROM dbo.T_AppInfo WHERE LOWER(AppInfoId) IN (${sql(s.packages)});
DELETE FROM dbo.T_PackageInfo WHERE LOWER(PackageId) IN (${sql(s.packages)});`;

/** A one-time rule as the MES and an IDE both take it. */
const rule = (namespace, name, summary, body, usings = '') => `using System;
using System.Collections.Generic;
${usings}
namespace ${namespace}
{
    /// <summary>
${summary.map(l => '    /// ' + l).join('\n')}
    /// </summary>
    public class ${name} : DeeDevBase
    {
        public override bool DeeTestCondition(Dictionary<string, object> Input)
        {
            //---Start DEE Condition Code---
            return true;
            //---End DEE Condition Code---
        }

        public override Dictionary<string, object> DeeActionCode(Dictionary<string, object> Input)
        {
            //---Start DEE Code---
${indent(body)}

            return Input;
            //---End DEE Code---
        }
    }
}`;

const allowNext = r => rule(`${r.id}.Uninstall`, `AllowNextUninstall${r.name}`, ['Runs once, in the MES, before the removal and in its own transaction. The installer does nothing for a package that is listed as',
  `installed. Without its rows this uninstall can be repeated when the removal fails, and used again after ${r.name} was installed again.`], `UseReference("Cmf.Foundation.Common.dll", "Cmf.Foundation.Common");

Cmf.Foundation.Common.GenerateSQL.ExecuteNonQueryAsync(
    command => command.CommandText = "DELETE FROM dbo.T_PackageInfo WHERE LOWER(PackageId) IN (${sql([r.id + '.Uninstall', r.id + '.Uninstall.Steps'])})",
    System.Threading.CancellationToken.None).GetAwaiter().GetResult();`);

const byFilter = (variable, property) => `var ${variable} = new Cmf.Foundation.BusinessObjects.QueryObject.FilterCollection();
    ${variable}.Add(new Cmf.Foundation.BusinessObjects.QueryObject.Filter() { Name = "${property}", Operator = Cmf.Foundation.Common.FieldOperator.IsEqualTo, Value = ${property === 'Name' ? 'name' : 'packageName'}, LogicalOperator = Cmf.Foundation.Common.LogicalOperator.AND });
    ${variable}.Add(new Cmf.Foundation.BusinessObjects.QueryObject.Filter() { Name = "UniversalState", Operator = Cmf.Foundation.Common.FieldOperator.IsNotEqualTo, Value = UniversalState.Terminated, LogicalOperator = Cmf.Foundation.Common.LogicalOperator.Nothing });`;

const uninstallRule = (r, s) => rule(`${r.id}.Uninstall`, `Uninstall${r.name}`, [`Runs once, in the MES and in one transaction: ends what ${r.name} brought, with the services of the MES.`], `UseReference("Cmf.Foundation.Common.dll", "Cmf.Foundation.Common.Abstractions");
UseReference("Cmf.Foundation.BusinessObjects.dll", "Cmf.Foundation.BusinessObjects.Abstractions");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.Abstractions");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.ConfigurationManagement.InputObjects");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.DynamicExecutionEngineManagement.InputObjects");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.GenericServiceManagement.InputObjects");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.RuleManagement.InputObjects");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.TableManagement.InputObjects");

string[] smartTables = ${cs(s.smartTables)};
string[] rules = ${cs(s.rules)};
string[] actions = ${cs(s.actions)};
string[] taskLibraries = ${cs(s.taskLibraries)};
Dictionary<string, string> configs = new Dictionary<string, string> ${Object.keys(s.settings).length ? `{ ${Object.entries(s.settings).map(([k, v]) => `{ "${k}", "${v}" }`).join(', ')} }` : '()'};

IServiceProvider serviceProvider = (IServiceProvider)Input["ServiceProvider"];
IEntityFactory entityFactory = serviceProvider.GetService<IEntityFactory>();
ITableOrchestration tableOrchestration = serviceProvider.GetService<ITableOrchestration>();
IRuleOrchestration ruleOrchestration = serviceProvider.GetService<IRuleOrchestration>();
IDynamicExecutionEngineOrchestration actionOrchestration = serviceProvider.GetService<IDynamicExecutionEngineOrchestration>();
IConfigurationOrchestration configurationOrchestration = serviceProvider.GetService<IConfigurationOrchestration>();
IGenericServiceOrchestration genericOrchestration = serviceProvider.GetService<IGenericServiceOrchestration>();

// Tables before rules: a rule that a table uses cannot be terminated. The rows stay.
foreach (string name in smartTables)
{
    ISmartTable table = entityFactory.Create<ISmartTable>();
    table.Name = name;
    if (!table.ObjectExists()) { continue; }
    table.Load(name);
    if (table.UniversalState != UniversalState.Terminated)
    {
        tableOrchestration.TerminateSmartTable(new TerminateSmartTableInput() { SmartTable = table, IgnoreLastServiceId = true });
    }
}
foreach (string name in rules)
{
    IRule rule = entityFactory.Create<IRule>();
    rule.Name = name;
    if (!rule.ObjectExists()) { continue; }
    rule.Load();
    if (rule.UniversalState != UniversalState.Terminated)
    {
        ruleOrchestration.TerminateRule(new TerminateRuleInput() { Rule = rule, IgnoreLastServiceId = true });
    }
}
// Disabled and not removed, so that their versions and history stay.
foreach (string name in actions)
{
    // The services report an error for a name that does not exist, and an earlier installation may have been incomplete.
    IAction known = entityFactory.Create<IAction>();
    known.Name = name;
    if (!known.ObjectExists()) { continue; }
    var action = actionOrchestration.GetActionByName(new GetActionByNameInput() { Name = name }).Action;
    if (action.IsEnabled)
    {
        actionOrchestration.DisableAction(new DisableActionInput() { Action = action, IgnoreLastServiceId = true });
    }
}
foreach (string packageName in taskLibraries)
{
    ${byFilter('filters', 'PackageName')}
    foreach (object library in genericOrchestration.GetObjectsByFilter(new GetObjectsByFilterInput() { Type = entityFactory.Create<IAutomationTasksLibrary>(), Filter = filters }).Instance)
    {
        genericOrchestration.TerminateObject(new TerminateObjectInput() { Object = library, IgnoreLastServiceId = true });
    }
}
// Only settings that still have the value of the package: a changed one is somebody's decision.
foreach (KeyValuePair<string, string> setting in configs)
{
    if (!configurationOrchestration.ConfigExists(new ConfigExistsInput() { Path = setting.Key }).ConfigExists) { continue; }
    IConfig config = configurationOrchestration.GetConfigByPath(new GetConfigByPathInput() { Path = setting.Key }).Config;
    if (string.Equals(Convert.ToString(config.Value), setting.Value, StringComparison.OrdinalIgnoreCase))
    {
        configurationOrchestration.RemoveConfig(new RemoveConfigInput() { Config = config, IgnoreLastServiceId = true });
    }
}${s.managers.length ? `

foreach (string name in new string[] ${cs(s.managers)})
{
    ${byFilter('managerFilters', 'Name')}
    foreach (object manager in genericOrchestration.GetObjectsByFilter(new GetObjectsByFilterInput() { Type = entityFactory.Create<IAutomationManager>(), Filter = managerFilters }).Instance)
    {
        genericOrchestration.TerminateObject(new TerminateObjectInput() { Object = manager, IgnoreLastServiceId = true });
    }
}` : ''}`);

const reactivateRule = (r, s) => rule(`${r.id}.Actions.ProcessRules.Baseline.Before`, `Reactivate${r.name}`, [`Runs before the master data. ${r.id}.Uninstall terminates the rules and smart tables of this feature, and loading master data does not`,
  'reactivate a terminated object. This reactivates those that were not purged; purged ones are created again by the master data.'], `UseReference("Cmf.Foundation.Common.dll", "Cmf.Foundation.Common.Abstractions");
UseReference("Cmf.Foundation.BusinessObjects.dll", "Cmf.Foundation.BusinessObjects.Abstractions");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.Abstractions");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.GenericServiceManagement.InputObjects");
UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.RuleManagement.InputObjects");

string[] smartTableNames = ${cs(s.smartTables)};
string[] ruleNames = ${cs(s.rules)};

IServiceProvider serviceProvider = (IServiceProvider)Input["ServiceProvider"];
IEntityFactory entityFactory = serviceProvider.GetService<IEntityFactory>();

List<ISmartTable> smartTables = new List<ISmartTable>();
foreach (string name in smartTableNames)
{
    ISmartTable table = entityFactory.Create<ISmartTable>();
    table.Name = name;
    if (table.ObjectExists()) { table.Load(name); smartTables.Add(table); }
}
List<IRule> rules = new List<IRule>();
foreach (string name in ruleNames)
{
    IRule rule = entityFactory.Create<IRule>();
    rule.Name = name;
    if (rule.ObjectExists()) { rule.Load(); rules.Add(rule); }
}

// The uninstall ends all of them in one transaction. When only some are terminated, somebody decided that: it stays so.
if (smartTables.Exists(table => table.UniversalState != UniversalState.Terminated) || rules.Exists(rule => rule.UniversalState != UniversalState.Terminated))
{
    return Input;
}

// Rules before tables: a table needs its rules.
IRuleOrchestration ruleOrchestration = serviceProvider.GetService<IRuleOrchestration>();
foreach (IRule rule in rules)
{
    ruleOrchestration.UnterminateRule(new UnterminateRuleInput() { Rule = rule, IgnoreLastServiceId = true });
}
foreach (ISmartTable table in smartTables)
{
    // MES 12.0 has no service that reactivates a smart table, so this reverts what dbo.P_TerminateSmartTable does: the state, and the
    // entries that replicate the table and its history. The trigger of the table writes its history with the current service.
    var context = Cmf.Foundation.Common.ApplicationContext.CallContext;
    string statement = string.Format(@"
        UPDATE dbo.T_SmartTable
        SET UniversalState = 2, ModifiedBy = N'{1}', ModifiedOn = GETUTCDATE(), LastServiceHistoryId = {2}, LastOperationHistorySeq = {3}
        WHERE SmartTableId = {0} AND UniversalState = 4;
        INSERT INTO Control.T_ReplicationTables (SchemaName, TableName, IsHistoryTable, IsRelationTable, [Order], Enabled)
        SELECT s.name, t.name, CASE WHEN t.name = N'T_ST_' + m.Name THEN 0 ELSE 1 END, 0, 40000, 1
        FROM dbo.T_SmartTable m
        JOIN sys.tables t ON t.name IN (N'T_ST_' + m.Name, N'T_ST_' + m.Name + N'History')
        JOIN sys.schemas s ON s.schema_id = t.schema_id AND s.name = N'UserDataModel'
        WHERE m.SmartTableId = {0}
            AND NOT EXISTS (SELECT 1 FROM Control.T_ReplicationTables r WHERE r.SchemaName = s.name AND r.TableName = t.name);",
        table.Id, Cmf.Foundation.Common.Utilities.DomainUserName.Replace("'", "''"), context.GetServiceHistoryId(), context.GetOperationHistorySequence());
    Cmf.Foundation.Common.GenerateSQL.ExecuteNonQueryAsync(command => command.CommandText = statement, System.Threading.CancellationToken.None).GetAwaiter().GetResult();
    Cmf.Foundation.BusinessObjects.CacheManager.CacheManagers.SmartTableCache.Invalidate(table.Name, table.Id);
}${s.managers.length ? `

IGenericServiceOrchestration genericOrchestration = serviceProvider.GetService<IGenericServiceOrchestration>();
foreach (string name in new string[] ${cs(s.managers)})
{
    IAutomationManager manager = entityFactory.Create<IAutomationManager>();
    manager.Name = name;
    if (!manager.ObjectExists()) { continue; }
    manager.Load();
    if (manager.UniversalState == UniversalState.Terminated)
    {
        genericOrchestration.UnterminateObject(new UnterminateObjectInput() { Object = manager, IgnoreLastServiceId = true });
    }
}` : ''}`, `using Cmf.Foundation.BusinessObjects.Abstractions;
using Cmf.Foundation.BusinessOrchestration.Abstractions;
using Cmf.Foundation.BusinessOrchestration.GenericServiceManagement.InputObjects;
using Cmf.Foundation.BusinessOrchestration.RuleManagement.InputObjects;
using Cmf.Foundation.Common.Abstractions;
using Cmf.Foundation.Common.Base;
using Microsoft.Extensions.DependencyInjection;
`);

function readme(r, s, ends) {
  const line = (what, list) => (list.length ? [`  - ${what}: ${list.map(x => `\`${x}\``).join(', ')}.`] : []), back = s.smartTables.length || s.rules.length;
  const keep = [...(s.smartTables.length ? ['the rows of its smart tables'] : []), ...(ends ? ['the history and the versions of everything it ends'] : []), ...s.kept, ...(s.taskLibraries.length || s.drivers.length ? ['its `.tgz` files in the Connect IoT repository'] : [])];
  return [`# Uninstall ${r.name}`, '', `\`${r.id}.Uninstall\` removes \`${r.id}\` from an MES. Install it like any other root package. It is made for the version of the feature in this folder.`, '',
    '## What it does', '', '1. Checks that the feature is not in use. When it is, the installation stops with the reasons and nothing is changed.',
    '2. Takes the feature off the list of packages that the containers load, and off the list of installed packages.', ends ? '3. Ends what the feature brought, in one transaction, with the services of the MES:' : '3. The feature brought no objects to the MES, so there is nothing else to end.', '',
    ...line('Smart tables, terminated', s.smartTables), ...line('Rules, terminated', s.rules), ...line('DEE actions, disabled', s.actions), ...line('Task libraries, terminated', s.taskLibraries), ...line('Automation managers, terminated', s.managers),
    ...line('Settings, removed when they still have the value of the package', Object.keys(s.settings).map(k => k.replace(/\/$/, ''))), '',
    '## When it refuses', '', '- The feature is not installed.', ...s.neededBy.map(n => `- \`${n}\` is installed: it needs this feature.`), ...(s.taskLibraries.length ? ['- An automation controller or workflow uses its tasks.'] : []), ...(s.drivers.length ? ['- An automation protocol uses its driver.'] : []),
    ...(s.actions.length ? ['- One of its DEE actions is in an action group that this package did not put it in, or another DEE action uses its code.'] : []), ...s.stopFirst.map(x => `- \`${x.name}\` (${x.type}) is not terminated.`), ...s.managers.map(m => `- The automation manager \`${m}\` runs controllers.`), ...s.instances.map(i => `- There are \`${i.entityType}\` entities that are not terminated.`),
    ...(keep.length ? ['', '## What stays', '', ...keep.map(x => `- ${x[0].toUpperCase()}${x.slice(1)}.`)] : []), '',
    '## Before you run it on a production system', '', '- Make a backup. The MES restarts, as for every installation.',
    '- Know the reasons for a refusal before you start: a refused installation ends as failed, and MES containers that restart after it wait for the next successful one. `Online/01-check.sql` only reads up to its last block, so its reasons can be read beforehand.',
    `- To go back, install \`${r.id}\` again. The same version can be used.${back ? ` Use version ${r.version} or later: it reactivates the terminated rules and smart tables that were not purged. Earlier versions leave them terminated, and their installation still ends as completed.` : ''}`].join('\n');
}

/** The rule runs from the data package, so that every installation of the feature has it. */
function addReactivation(r, s) {
  const data = packagesAround(r.dir).find(p => s.packages.includes(p.packageId) && p.packageType === 'Data' && !relative(r.dir, p.path).startsWith('..'));
  if (!data) die('It has rules or smart tables but no Data package, so there is no place for the rule that reactivates them.');
  const dir = dirname(data.path), { path, ...manifest } = data, before = 'DEEs/ProcessRules/Baseline/Before/*';
  write(join(dir, 'DEEs/ProcessRules/Baseline/Before', `Reactivate${r.name}.cs`), reactivateRule(r, s));
  if (manifest.contentToPack.some(c => c.source === before)) return;
  const at = manifest.contentToPack.findIndex(c => /ProcessRules\/.*Before/.test(c.source) || c.contentType === 'MasterData');
  manifest.contentToPack.splice(at < 0 ? manifest.contentToPack.length : at, 0, { source: before, target: 'DeeRules/ProcessRules/Baseline/Before/', contentType: 'ProcessRulesPre' });
  write(path, JSON.stringify(manifest, null, 2));
}

function generate(r) {
  const s = readSpec(r), steps = join(r.at, `${r.name}.Uninstall.Steps`), id = `${r.id}.Uninstall`;
  const ends = !!(s.smartTables.length || s.rules.length || s.actions.length || s.taskLibraries.length || s.managers.length || Object.keys(s.settings).length);
  write(join(steps, 'Online/01-check.sql'), checkSql(r, s, ends));
  write(join(steps, 'Online/02-release.sql'), releaseSql(r, s));
  write(join(steps, 'Rules', `AllowNextUninstall${r.name}.cs`), allowNext(r));
  if (ends) write(join(steps, 'Rules', `Uninstall${r.name}.cs`), uninstallRule(r, s));
  write(join(r.at, 'cmfpackage.json'), JSON.stringify({ packageId: id, version: r.version, description: `Uninstalls ${r.name} ${r.version}`, packageType: 'Root', isInstallable: true, isUniqueInstall: false,
    dependencies: [{ id: 'Cmf.Environment', version: r.mes, mandatory: false }, { id: `${id}.Steps`, version: r.version }] }, null, 2));
  write(join(steps, 'cmfpackage.json'), JSON.stringify({ packageId: `${id}.Steps`, version: r.version, description: `Steps that uninstall ${r.name} ${r.version}`, packageType: 'Generic', isInstallable: true, isUniqueInstall: true,
    steps: [{ title: 'Check that it is not in use', type: 'RunSql', contentPath: 'Online/*.sql', targetDatabase: '$(Product.Database.Online)' },
      { title: 'Allow the next uninstall', type: 'ProcessRules', contentPath: `Rules/AllowNextUninstall${r.name}.cs` }, ...(ends ? [{ title: 'End what it brought', type: 'ProcessRules', contentPath: `Rules/Uninstall${r.name}.cs` }] : [])],
    contentToPack: [{ source: 'Online/*', target: 'Online/' }, { source: 'Rules/*', target: 'Rules/' }] }, null, 2));
  write(join(r.at, 'README.md'), readme(r, s, ends));
  if (s.smartTables.length || s.rules.length) addReactivation(r, s);
  console.log(`${id} ${r.version} is written to ${r.at}`);
}

const [what, dir] = process.argv.slice(2);
if (!dir || !['inventory', 'generate', 'check'].includes(what)) die('Usage: uninstall-package.mjs inventory|generate|check <folder of a root package>');
const r = rootOf(resolve(dir));
if (what === 'generate') generate(r);
else {
  const { decide, ...found } = inventory(r), before = existsSync(r.spec) ? { ...EMPTY, ...json(r.spec) } : null;
  if (what === 'inventory') {
    write(r.spec, JSON.stringify(tidy({ ...EMPTY, ...found, ...(before && { instances: before.instances, kept: before.kept }) }), null, 2));
    console.log(`${r.spec} is written.`);
  } else {
    if (!before) die(`${r.spec} is not there. Run inventory first.`);
    const flat = v => (Array.isArray(v) ? v : Object.entries(v).map(e => e.join(' = '))).map(x => (typeof x === 'string' ? x : Object.values(x).join(' / '))).sort();
    const differs = Object.keys(EMPTY).filter(k => !['instances', 'kept'].includes(k)).flatMap(k => { const a = flat(found[k] ?? []), b = flat(before[k]); return [...a.filter(x => !b.includes(x)).map(x => `the package has it, uninstall.json does not: ${k}: ${x}`), ...b.filter(x => !a.includes(x)).map(x => `uninstall.json has it, the package does not: ${k}: ${x}`)]; });
    console.log(differs.join('\n') || 'uninstall.json has everything that this script finds.');
    if (differs.length) process.exitCode = 1;
  }
  if (decide.length) console.log(`\nNot ended by the uninstall package. Decide for each: write it under "kept", or end it by hand.\n${decide.map(d => '- ' + d).join('\n')}`);
}
