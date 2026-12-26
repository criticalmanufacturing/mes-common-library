using System;
using System.Collections.Generic;

namespace Cmf.Community.IoTMESInteroperability.Uninstall
{
    /// <summary>
    /// Runs once, in the MES, before the removal and in its own transaction. The installer does nothing for a package that is listed as
    /// installed. Without its rows this uninstall can be repeated when the removal fails, and used again after IoTMESInteroperability was installed again.
    /// </summary>
    public class AllowNextUninstallIoTMESInteroperability : DeeDevBase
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
            UseReference("Cmf.Foundation.Common.dll", "Cmf.Foundation.Common");

            Cmf.Foundation.Common.GenerateSQL.ExecuteNonQueryAsync(
                command => command.CommandText = "DELETE FROM dbo.T_PackageInfo WHERE LOWER(PackageId) IN (N'cmf.community.iotmesinteroperability.uninstall', N'cmf.community.iotmesinteroperability.uninstall.steps')",
                System.Threading.CancellationToken.None).GetAwaiter().GetResult();

            return Input;
            //---End DEE Code---
        }
    }
}
