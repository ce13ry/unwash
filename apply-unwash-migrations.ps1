$projectRef = 'nlukzsqqkhozwteupnnj'
$connection = Read-Host 'Paste your full Supabase connection URL' -AsSecureString
$previousLocation = Get-Location

try {
    Set-Location -LiteralPath $PSScriptRoot -ErrorAction Stop
    $env:MIGRATION_DATABASE_URL = [pscredential]::new('postgres', $connection).GetNetworkCredential().Password
    corepack pnpm --filter @unwash/api db:apply --project-ref $projectRef --confirm-rollout
    if ($LASTEXITCODE -ne 0) { throw 'Migration failed. Pause the rollout.' }
} finally {
    Remove-Item Env:\MIGRATION_DATABASE_URL -ErrorAction SilentlyContinue
    Set-Location -LiteralPath $previousLocation.Path
}
