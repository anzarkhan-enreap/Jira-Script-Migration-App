# zip-project.ps1
# Run this from your app root directory.
# Creates jira-migration-v3.zip excluding node_modules, build, dist, and .git

$outputZip = "jira-migration-v3.zip"
$excludeDirs = @("node_modules", ".git", "build", "dist", ".vite")

# Remove existing zip if present
if (Test-Path $outputZip) {
    Remove-Item $outputZip -Force
    Write-Host "Removed existing $outputZip" -ForegroundColor Yellow
}

# Collect all files, excluding any path that contains an excluded directory name
$files = Get-ChildItem -Path . -Recurse -File | Where-Object {
    $filePath = $_.FullName
    $excluded = $false
    foreach ($dir in $excludeDirs) {
        if ($filePath -match "\\$dir\\") {
            $excluded = $true
            break
        }
    }
    -not $excluded
}

Write-Host "Found $($files.Count) files to zip..." -ForegroundColor Cyan

# Compress
$files | Compress-Archive -DestinationPath $outputZip -Force

$sizeMB = [math]::Round((Get-Item $outputZip).Length / 1MB, 2)
Write-Host "Done! Created $outputZip ($sizeMB MB)" -ForegroundColor Green