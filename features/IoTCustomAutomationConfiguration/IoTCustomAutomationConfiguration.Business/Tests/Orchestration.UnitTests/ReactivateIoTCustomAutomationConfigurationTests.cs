using System;
using System.Collections.Generic;
using Cmf.Community.IoTCustomAutomationConfiguration.Actions.ProcessRules.Baseline.Before;
using Cmf.Foundation.BaseTestsUtils;
using Cmf.Foundation.BusinessObjects.Abstractions;
using Cmf.Foundation.BusinessOrchestration.Abstractions;
using Cmf.Foundation.BusinessOrchestration.RuleManagement.InputObjects;
using Cmf.Foundation.Common.Abstractions;
using Cmf.Foundation.Common.Base;
using Moq;
using Xunit;

namespace Cmf.Community.IoTCustomAutomationConfiguration.Tests.Actions;

/// <summary>
/// The reactivation of the smart tables themselves runs in the database and is not covered here.
/// </summary>
public class ReactivateIoTCustomAutomationConfigurationTests : ActionBaseTests
{
    private readonly Mock<IRuleOrchestration> _ruleOrchestration = new();
    private readonly List<Mock<IRule>> _rules = new();

    [Fact]
    public void DeeTestCondition_AlwaysReturnsTrue()
    {
        Assert.True(new ReactivateIoTCustomAutomationConfiguration().DeeTestCondition(new Dictionary<string, object>()));
    }

    [Fact]
    public void DeeActionCode_WhenNothingExistsYet_DoesNothing()
    {
        var input = CreateInput(table: null, rule: _ => null);

        var result = new ReactivateIoTCustomAutomationConfiguration().DeeActionCode(input);

        Assert.Same(input, result);
        VerifyReactivated(Times.Never());
    }

    [Fact]
    public void DeeActionCode_WhenEveryExistingRuleIsTerminated_ReactivatesEachOnce()
    {
        new ReactivateIoTCustomAutomationConfiguration().DeeActionCode(CreateInput(table: null, rule: _ => UniversalState.Terminated));

        Assert.NotEmpty(_rules);
        foreach (var rule in _rules)
        {
            _ruleOrchestration.Verify(o => o.UnterminateRule(It.Is<UnterminateRuleInput>(i => i.Rule == rule.Object)), Times.Once);
        }
    }

    [Fact]
    public void DeeActionCode_WhenASmartTableIsActive_LeavesTerminatedRulesAlone()
    {
        new ReactivateIoTCustomAutomationConfiguration().DeeActionCode(CreateInput(table: UniversalState.Active, rule: _ => UniversalState.Terminated));

        VerifyReactivated(Times.Never());
    }

    [Fact]
    public void DeeActionCode_WhenARuleIsActive_LeavesTheTerminatedOnesAlone()
    {
        new ReactivateIoTCustomAutomationConfiguration().DeeActionCode(CreateInput(table: UniversalState.Terminated, rule: index => index == 0 ? UniversalState.Active : UniversalState.Terminated));

        VerifyReactivated(Times.Never());
    }

    private void VerifyReactivated(Times times) => _ruleOrchestration.Verify(o => o.UnterminateRule(It.IsAny<UnterminateRuleInput>()), times);

    // A state of null: the object does not exist.
    private Dictionary<string, object> CreateInput(UniversalState? table, Func<int, UniversalState?> rule)
    {
        var entityFactory = new Mock<IEntityFactory>();
        entityFactory.Setup(factory => factory.Create<ISmartTable>()).Returns(() =>
        {
            var mock = new Mock<ISmartTable>();
            mock.Setup(t => t.ObjectExists()).Returns(table.HasValue);
            mock.SetupGet(t => t.UniversalState).Returns(table ?? UniversalState.Created);
            return mock.Object;
        });
        entityFactory.Setup(factory => factory.Create<IRule>()).Returns(() =>
        {
            var state = rule(_rules.Count);
            var mock = new Mock<IRule>();
            mock.Setup(r => r.ObjectExists()).Returns(state.HasValue);
            mock.SetupGet(r => r.UniversalState).Returns(state ?? UniversalState.Created);
            _rules.Add(mock);
            return mock.Object;
        });
        var serviceProvider = new Mock<IServiceProvider>();
        serviceProvider.Setup(provider => provider.GetService(typeof(IEntityFactory))).Returns(entityFactory.Object);
        serviceProvider.Setup(provider => provider.GetService(typeof(IRuleOrchestration))).Returns(_ruleOrchestration.Object);
        return new Dictionary<string, object> { ["ServiceProvider"] = serviceProvider.Object };
    }
}
