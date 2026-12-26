-- Stops the installation, before anything is changed, when IoTOPCUADynamicTags is not installed or still in use.
SET NOCOUNT ON;
DECLARE @reasons nvarchar(1800) = N'';

-- After a removal that failed it is not listed any more, but its objects are still active: then the uninstall may be repeated.
IF NOT EXISTS (SELECT 1 FROM dbo.T_PackageInfo WHERE LOWER(PackageId) = N'cmf.community.iotopcuadynamictags')
    AND NOT EXISTS (SELECT 1 FROM dbo.T_SmartTable WHERE UniversalState <> 4 AND LOWER(Name) IN (N'customiotopcuadatacollectioncontext', N'customiotopcuaexecutioncontext', N'customiotopcuarecipecontext'))
    AND NOT EXISTS (SELECT 1 FROM CoreDataModel.T_Rule WHERE UniversalState <> 4 AND LOWER(Name) IN (N'customiotopcuadatacollectioncontextst', N'customiotopcuaexecutioncontextst'))
    AND NOT EXISTS (SELECT 1 FROM CoreDataModel.T_AutomationManager WHERE UniversalState <> 4 AND LOWER(Name) IN (N'dynamictags_manager'))
    SET @reasons += N' It is not installed.';

-- Actions that somebody else put into an action group, or that call this package.
SELECT @reasons += N' The action ' + x.Name + N' is in an action group that this package did not put it in.'
FROM (SELECT DISTINCT TOP 5 a.Name FROM Dee.T_Action a JOIN Dee.T_ActionGroup_Action g ON g.ActionId = a.ActionId JOIN Dee.T_ActionGroup n ON n.ActionGroupId = g.ActionGroupId WHERE LOWER(a.Name) IN (N'customiotopcuadatacollectioncontextst', N'customiotopcuaexecutioncontextst')) x;
SELECT @reasons += N' The action ' + x.Name + N' uses its code.'
FROM (SELECT DISTINCT TOP 5 Name FROM Dee.T_Action WHERE IsEnabled = 1 AND ActionCode LIKE N'%Cmf.Community.IoTOPCUADynamicTags.%' AND LOWER(Name) NOT IN (N'customiotopcuadatacollectioncontextst', N'customiotopcuaexecutioncontextst')) x;

-- Automation is ended by the people who run it, not by this package. 4: terminated.
IF EXISTS (SELECT 1 FROM CoreDataModel.T_AutomationController WHERE Name = N'DynamicTags_Controller' AND UniversalState <> 4)
    SET @reasons += N' The AutomationController DynamicTags_Controller has to be terminated first.';

-- Automation is ended by the people who run it, not by this package. 4: terminated.
IF EXISTS (SELECT 1 FROM CoreDataModel.T_AutomationDriverDefinition WHERE Name = N'DynamicTags_DriverDefinition' AND UniversalState <> 4)
    SET @reasons += N' The AutomationDriverDefinition DynamicTags_DriverDefinition has to be terminated first.';

-- The manager runs controllers. 4: terminated.
IF EXISTS (SELECT 1 FROM CoreDataModel.T_AutomationControllerInstance i JOIN CoreDataModel.T_AutomationManager m ON m.AutomationManagerId = i.AutomationManagerId WHERE m.Name = N'DynamicTags_Manager' AND i.UniversalState <> 4)
    SET @reasons += N' The automation manager DynamicTags_Manager runs controllers.';

IF @reasons <> N''
BEGIN
    SET @reasons = N'IoTOPCUADynamicTags was not uninstalled, and nothing was changed.' + @reasons;
    THROW 51000, @reasons, 1;
END;
