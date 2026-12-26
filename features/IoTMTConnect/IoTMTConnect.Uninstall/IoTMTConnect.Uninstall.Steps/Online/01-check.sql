-- Stops the installation, before anything is changed, when IoTMTConnect is not installed or still in use.
SET NOCOUNT ON;
DECLARE @reasons nvarchar(1800) = N'';

IF NOT EXISTS (SELECT 1 FROM dbo.T_PackageInfo WHERE LOWER(PackageId) = N'cmf.community.iotmtconnect')
    SET @reasons += N' It is not installed.';

-- A protocol names the package of its driver. 4: terminated.
SELECT @reasons += N' The automation protocol ' + x.Name + N' uses its driver.'
FROM (SELECT DISTINCT TOP 5 Name FROM CoreDataModel.T_AutomationProtocol WHERE UniversalState <> 4 AND Package LIKE N'%connect-iot-driver-mtconnect%') x;

IF @reasons <> N''
BEGIN
    SET @reasons = N'IoTMTConnect was not uninstalled, and nothing was changed.' + @reasons;
    THROW 51000, @reasons, 1;
END;
