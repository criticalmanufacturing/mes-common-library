-- The containers load the packages of dbo.T_AppInfo when they start. Without these rows they start without the files of IoTCustomAutomationConfiguration.
-- Without the rows of dbo.T_PackageInfo the same version can be installed again.
SET NOCOUNT ON;
DELETE FROM dbo.T_AppInfo WHERE LOWER(AppInfoId) IN (N'cmf.community.iotcustomautomationconfiguration', N'cmf.community.iotcustomautomationconfiguration.business', N'cmf.community.iotcustomautomationconfiguration.data', N'cmf.community.iotcustomautomationconfiguration.iot');
DELETE FROM dbo.T_PackageInfo WHERE LOWER(PackageId) IN (N'cmf.community.iotcustomautomationconfiguration', N'cmf.community.iotcustomautomationconfiguration.business', N'cmf.community.iotcustomautomationconfiguration.data', N'cmf.community.iotcustomautomationconfiguration.iot');
