$ErrorActionPreference = 'SilentlyContinue'
Remove-Item Env:ELECTRON_RUN_AS_NODE
$app = 'C:\Users\ayuan\IDEProjects\a01\KARDSHELP'
Start-Process -FilePath "$app\node_modules\electron\dist\electron.exe" -ArgumentList '.' -WorkingDirectory $app
Write-Output 'started'
