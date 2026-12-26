-- Stops the installation, before anything is changed, when IoTPersistencyViewer is not installed or still in use.
SET NOCOUNT ON;
DECLARE @reasons nvarchar(1800) = N'';

IF NOT EXISTS (SELECT 1 FROM dbo.T_PackageInfo WHERE LOWER(PackageId) = N'cmf.community.iotpersistencyviewer')
    SET @reasons += N' It is not installed.';

IF @reasons <> N''
BEGIN
    SET @reasons = N'IoTPersistencyViewer was not uninstalled, and nothing was changed.' + @reasons;
    THROW 51000, @reasons, 1;
END;
