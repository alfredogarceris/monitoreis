$ErrorActionPreference = 'Stop'
$ruleName = 'Monitoreis 7443'
$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if (-not $existing) {
    New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort 7443 -Action Allow -Profile Any -RemoteAddress LocalSubnet -Confirm:$false | Out-Null
}
Get-NetFirewallRule -DisplayName $ruleName | Select-Object DisplayName, Enabled, Direction, Action, Profile
