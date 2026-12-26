using System;
using System.Collections.Generic;

namespace Cmf.Community.IoTOPCUADynamicTags.Uninstall
{
    /// <summary>
    /// Runs once, in the MES and in one transaction: ends what IoTOPCUADynamicTags brought, with the services of the MES.
    /// </summary>
    public class UninstallIoTOPCUADynamicTags : DeeDevBase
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
            UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.ConfigurationManagement.InputObjects");
            UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.DynamicExecutionEngineManagement.InputObjects");
            UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.GenericServiceManagement.InputObjects");
            UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.RuleManagement.InputObjects");
            UseReference("Cmf.Foundation.BusinessOrchestration.dll", "Cmf.Foundation.BusinessOrchestration.TableManagement.InputObjects");

            string[] smartTables = { "CustomIoTOPCUADataCollectionContext", "CustomIoTOPCUAExecutionContext", "CustomIoTOPCUARecipeContext" };
            string[] rules = { "CustomIoTOPCUADataCollectionContextST", "CustomIoTOPCUAExecutionContextST" };
            string[] actions = { "CustomIoTOPCUADataCollectionContextST", "CustomIoTOPCUAExecutionContextST" };
            string[] taskLibraries = { };
            Dictionary<string, string> configs = new Dictionary<string, string> ();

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
                var filters = new Cmf.Foundation.BusinessObjects.QueryObject.FilterCollection();
                filters.Add(new Cmf.Foundation.BusinessObjects.QueryObject.Filter() { Name = "PackageName", Operator = Cmf.Foundation.Common.FieldOperator.IsEqualTo, Value = packageName, LogicalOperator = Cmf.Foundation.Common.LogicalOperator.AND });
                filters.Add(new Cmf.Foundation.BusinessObjects.QueryObject.Filter() { Name = "UniversalState", Operator = Cmf.Foundation.Common.FieldOperator.IsNotEqualTo, Value = UniversalState.Terminated, LogicalOperator = Cmf.Foundation.Common.LogicalOperator.Nothing });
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
            }

            foreach (string name in new string[] { "DynamicTags_Manager" })
            {
                var managerFilters = new Cmf.Foundation.BusinessObjects.QueryObject.FilterCollection();
                managerFilters.Add(new Cmf.Foundation.BusinessObjects.QueryObject.Filter() { Name = "Name", Operator = Cmf.Foundation.Common.FieldOperator.IsEqualTo, Value = name, LogicalOperator = Cmf.Foundation.Common.LogicalOperator.AND });
                managerFilters.Add(new Cmf.Foundation.BusinessObjects.QueryObject.Filter() { Name = "UniversalState", Operator = Cmf.Foundation.Common.FieldOperator.IsNotEqualTo, Value = UniversalState.Terminated, LogicalOperator = Cmf.Foundation.Common.LogicalOperator.Nothing });
                foreach (object manager in genericOrchestration.GetObjectsByFilter(new GetObjectsByFilterInput() { Type = entityFactory.Create<IAutomationManager>(), Filter = managerFilters }).Instance)
                {
                    genericOrchestration.TerminateObject(new TerminateObjectInput() { Object = manager, IgnoreLastServiceId = true });
                }
            }

            return Input;
            //---End DEE Code---
        }
    }
}
