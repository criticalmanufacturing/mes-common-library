using System;
using System.Collections.Generic;
using Cmf.Foundation.BusinessObjects.Abstractions;
using Cmf.Foundation.BusinessOrchestration.Abstractions;
using Cmf.Foundation.BusinessOrchestration.GenericServiceManagement.InputObjects;
using Cmf.Foundation.BusinessOrchestration.RuleManagement.InputObjects;
using Cmf.Foundation.Common.Abstractions;
using Cmf.Foundation.Common.Base;
using Microsoft.Extensions.DependencyInjection;

namespace Cmf.Community.IoTOPCUADynamicTags.Actions.ProcessRules.Baseline.Before
{
    /// <summary>
    /// Runs before the master data. Cmf.Community.IoTOPCUADynamicTags.Uninstall terminates the rules and smart tables of this feature, and loading master data does not
    /// reactivate a terminated object. This reactivates those that were not purged; purged ones are created again by the master data.
    /// </summary>
    public class ReactivateIoTOPCUADynamicTags : DeeDevBase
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
            UseReference("Cmf.Foundation.Common.dll", "Cmf.Foundation.Common.Abstractions");
            UseReference("Cmf.Foundation.BusinessObjects.dll", "Cmf.Foundation.BusinessObjects.Abstractions");
            UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.Abstractions");
            UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.GenericServiceManagement.InputObjects");
            UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.RuleManagement.InputObjects");

            string[] smartTableNames = { "CustomIoTOPCUADataCollectionContext", "CustomIoTOPCUAExecutionContext", "CustomIoTOPCUARecipeContext" };
            string[] ruleNames = { "CustomIoTOPCUADataCollectionContextST", "CustomIoTOPCUAExecutionContextST" };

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
            }

            IGenericServiceOrchestration genericOrchestration = serviceProvider.GetService<IGenericServiceOrchestration>();
            foreach (string name in new string[] { "DynamicTags_Manager" })
            {
                IAutomationManager manager = entityFactory.Create<IAutomationManager>();
                manager.Name = name;
                if (!manager.ObjectExists()) { continue; }
                manager.Load();
                if (manager.UniversalState == UniversalState.Terminated)
                {
                    genericOrchestration.UnterminateObject(new UnterminateObjectInput() { Object = manager, IgnoreLastServiceId = true });
                }
            }

            return Input;
            //---End DEE Code---
        }
    }
}
