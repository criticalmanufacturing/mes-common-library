-- Stops the installation, before anything is changed, when IoTMESInteroperability is not installed or still in use.
SET NOCOUNT ON;
DECLARE @reasons nvarchar(1800) = N'';

-- After a removal that failed it is not listed any more, but its objects are still active: then the uninstall may be repeated.
IF NOT EXISTS (SELECT 1 FROM dbo.T_PackageInfo WHERE LOWER(PackageId) = N'cmf.community.iotmesinteroperability')
    AND NOT EXISTS (SELECT 1 FROM dbo.T_SmartTable WHERE UniversalState <> 4 AND LOWER(Name) IN (N'iotstatemodelcontext', N'iotmetadatadefinition'))
    AND NOT EXISTS (SELECT 1 FROM CoreDataModel.T_Rule WHERE UniversalState <> 4 AND LOWER(Name) IN (N'iotadjustresourcestate', N'iotcheckgetmaterialsfromprevioussubresource', N'iotcreateexternaldocuments', N'iotcreatenewrecipe', N'iotdetachconsumables', N'iotmaterialoperation', N'iotterminatematerial', N'notifymetadatachange'))
    SET @reasons += N' It is not installed.';

-- Other packages need it.
SELECT @reasons += N' The package ' + x.PackageId + N' needs it.'
FROM (SELECT DISTINCT PackageId FROM dbo.T_PackageInfo WHERE LOWER(PackageId) IN (N'cmf.community.iotopcuadynamictags')) x;

-- Actions that somebody else put into an action group, or that call this package.
SELECT @reasons += N' The action ' + x.Name + N' is in an action group that this package did not put it in.'
FROM (SELECT DISTINCT TOP 5 a.Name FROM Dee.T_Action a JOIN Dee.T_ActionGroup_Action g ON g.ActionId = a.ActionId JOIN Dee.T_ActionGroup n ON n.ActionGroupId = g.ActionGroupId WHERE LOWER(a.Name) IN (N'iotadjustresourcestate', N'iotcheckgetmaterialsfromprevioussubresource', N'iotcreateexternaldocuments', N'iotcreatenewrecipe', N'iotdetachconsumables', N'iotmaterialoperation', N'iotterminatematerial', N'notifymetadatachange')) x;
SELECT @reasons += N' The action ' + x.Name + N' uses its code.'
FROM (SELECT DISTINCT TOP 5 Name FROM Dee.T_Action WHERE IsEnabled = 1 AND ActionCode LIKE N'%Cmf.Community.IoTMESInteroperability.%' AND LOWER(Name) NOT IN (N'iotadjustresourcestate', N'iotcheckgetmaterialsfromprevioussubresource', N'iotcreateexternaldocuments', N'iotcreatenewrecipe', N'iotdetachconsumables', N'iotmaterialoperation', N'iotterminatematerial', N'notifymetadatachange')) x;

IF @reasons <> N''
BEGIN
    SET @reasons = N'IoTMESInteroperability was not uninstalled, and nothing was changed.' + @reasons;
    THROW 51000, @reasons, 1;
END;
