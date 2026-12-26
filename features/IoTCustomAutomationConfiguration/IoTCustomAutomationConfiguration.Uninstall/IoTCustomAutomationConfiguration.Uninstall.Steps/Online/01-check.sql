-- Stops the installation, before anything is changed, when IoTCustomAutomationConfiguration is not installed or still in use.
SET NOCOUNT ON;
DECLARE @reasons nvarchar(1800) = N'';

-- After a removal that failed it is not listed any more, but its objects are still active: then the uninstall may be repeated.
IF NOT EXISTS (SELECT 1 FROM dbo.T_PackageInfo WHERE LOWER(PackageId) = N'cmf.community.iotcustomautomationconfiguration')
    AND NOT EXISTS (SELECT 1 FROM dbo.T_SmartTable WHERE UniversalState <> 4 AND LOWER(Name) IN (N'customautomationconfigurationmetadata'))
    AND NOT EXISTS (SELECT 1 FROM CoreDataModel.T_Rule WHERE UniversalState <> 4 AND LOWER(Name) IN (N'customautomationretrieveconfigurationdata'))
    AND NOT EXISTS (SELECT 1 FROM CoreDataModel.T_AutomationTasksLibrary WHERE UniversalState <> 4 AND LOWER(PackageName) IN (N'@criticalmanufacturing/connect-iot-custom-automationconfiguration-tasks'))
    SET @reasons += N' It is not installed.';

-- Controllers and workflows name the task packages that they use. 4: terminated.
SELECT @reasons += N' The automation controller ' + x.Name + N' uses its tasks.'
FROM (SELECT DISTINCT TOP 5 Name FROM CoreDataModel.T_AutomationController WHERE UniversalState <> 4 AND (TasksPackages LIKE N'%connect-iot-custom-automationconfiguration-tasks%' OR TasksLibraryPackages LIKE N'%connect-iot-custom-automationconfiguration-tasks%')) x;
SELECT @reasons += N' The automation workflow ' + x.Name + N' uses its tasks.'
FROM (SELECT DISTINCT TOP 5 Name FROM CoreDataModel.T_AutomationWorkflow WHERE UniversalState <> 4 AND (TasksPackages LIKE N'%connect-iot-custom-automationconfiguration-tasks%' OR TasksLibraryPackages LIKE N'%connect-iot-custom-automationconfiguration-tasks%')) x;

-- Actions that somebody else put into an action group, or that call this package.
SELECT @reasons += N' The action ' + x.Name + N' is in an action group that this package did not put it in.'
FROM (SELECT DISTINCT TOP 5 a.Name FROM Dee.T_Action a JOIN Dee.T_ActionGroup_Action g ON g.ActionId = a.ActionId JOIN Dee.T_ActionGroup n ON n.ActionGroupId = g.ActionGroupId WHERE LOWER(a.Name) IN (N'customautomationconfigurationnamegenerator', N'customautomationcreateconfigurationentities', N'customautomationcreateconfigurationmetadata', N'customautomationcreaterelatedentityrelationonconnectiotenable', N'customautomationretrieveconfigurationdata', N'customautomationupdateconfigurationentities') AND LOWER(a.Name + N'|' + n.Name) NOT IN (N'customautomationcreateconfigurationmetadata|businessobjects.automationprotocolcollection.createversion.post', N'customautomationcreateconfigurationentities|connectiotmanagement.connectiotmanagementorchestration.createautomationcontrollerinstance.post', N'customautomationcreateconfigurationentities|businessobjects.automationcontrollerinstance.createautomationcontrollerinstance.post', N'customautomationcreaterelatedentityrelationonconnectiotenable|entitytypemanagement.entitytypemanagementorchestration.fullupdateentitytype.post', N'customautomationupdateconfigurationentities|connectiotmanagement.connectiotmanagementorchestration.fullupdateautomationcontrollerinstance.pre', N'customautomationupdateconfigurationentities|connectiotmanagement.connectiotmanagementorchestration.fullupdateautomationcontrollerinstance.post')) x;
SELECT @reasons += N' The action ' + x.Name + N' uses its code.'
FROM (SELECT DISTINCT TOP 5 Name FROM Dee.T_Action WHERE IsEnabled = 1 AND ActionCode LIKE N'%Cmf.Community.IoTCustomAutomationConfiguration.%' AND LOWER(Name) NOT IN (N'customautomationconfigurationnamegenerator', N'customautomationcreateconfigurationentities', N'customautomationcreateconfigurationmetadata', N'customautomationcreaterelatedentityrelationonconnectiotenable', N'customautomationretrieveconfigurationdata', N'customautomationupdateconfigurationentities')) x;

-- People work with its entities. 4: terminated.
IF EXISTS (SELECT 1 FROM UserDataModel.T_CustomAutomationConfiguration WHERE UniversalState <> 4)
    SET @reasons += N' There are CustomAutomationConfiguration entities that are not terminated.';

IF @reasons <> N''
BEGIN
    SET @reasons = N'IoTCustomAutomationConfiguration was not uninstalled, and nothing was changed.' + @reasons;
    THROW 51000, @reasons, 1;
END;
