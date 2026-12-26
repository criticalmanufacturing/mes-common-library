-- The containers load the packages of dbo.T_AppInfo when they start. Without these rows they start without the files of IoTOPCUADynamicTags.
-- Without the rows of dbo.T_PackageInfo the same version can be installed again.
SET NOCOUNT ON;
DELETE FROM dbo.T_AppInfo WHERE LOWER(AppInfoId) IN (N'cmf.community.iotopcuadynamictags', N'cmf.community.iotopcuadynamictags.data', N'cmf.community.iotopcuadynamictags.database.pre');
DELETE FROM dbo.T_PackageInfo WHERE LOWER(PackageId) IN (N'cmf.community.iotopcuadynamictags', N'cmf.community.iotopcuadynamictags.data', N'cmf.community.iotopcuadynamictags.database.pre');
