-- Stops the installation, before anything is changed, when IoTDynamicEvents is not installed or still in use.
SET NOCOUNT ON;
DECLARE @reasons nvarchar(1800) = N'';

-- After a removal that failed it is not listed any more, but its objects are still active: then the uninstall may be repeated.
IF NOT EXISTS (SELECT 1 FROM dbo.T_PackageInfo WHERE LOWER(PackageId) = N'cmf.community.iotdynamicevents')
    AND NOT EXISTS (SELECT 1 FROM CoreDataModel.T_AutomationTasksLibrary WHERE UniversalState <> 4 AND LOWER(PackageName) IN (N'@criticalmanufacturing/connect-iot-controller-engine-custom-dynamic-events-tasks'))
    SET @reasons += N' It is not installed.';

-- Controllers and workflows name the task packages that they use. 4: terminated.
SELECT @reasons += N' The automation controller ' + x.Name + N' uses its tasks.'
FROM (SELECT DISTINCT TOP 5 Name FROM CoreDataModel.T_AutomationController WHERE UniversalState <> 4 AND (TasksPackages LIKE N'%connect-iot-controller-engine-custom-dynamic-events-tasks%' OR TasksLibraryPackages LIKE N'%connect-iot-controller-engine-custom-dynamic-events-tasks%')) x;
SELECT @reasons += N' The automation workflow ' + x.Name + N' uses its tasks.'
FROM (SELECT DISTINCT TOP 5 Name FROM CoreDataModel.T_AutomationWorkflow WHERE UniversalState <> 4 AND (TasksPackages LIKE N'%connect-iot-controller-engine-custom-dynamic-events-tasks%' OR TasksLibraryPackages LIKE N'%connect-iot-controller-engine-custom-dynamic-events-tasks%')) x;

IF @reasons <> N''
BEGIN
    SET @reasons = N'IoTDynamicEvents was not uninstalled, and nothing was changed.' + @reasons;
    THROW 51000, @reasons, 1;
END;
