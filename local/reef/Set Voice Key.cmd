@echo off
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $folder = Join-Path $env:LOCALAPPDATA 'ReefRush'; New-Item -Path $folder -ItemType Directory -Force | Out-Null; $secret = Read-Host -AsSecureString 'New AssemblyAI API key'; if ($secret.Length -lt 12) { throw 'Key too short. Previous key kept.' }; $secret | Export-Clixml -LiteralPath (Join-Path $folder 'voice.xml'); Write-Host 'Encrypted key saved. Restart the Reef Rush server to load it.'"
pause
