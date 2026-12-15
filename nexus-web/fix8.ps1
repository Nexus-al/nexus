$ErrorActionPreference = 'Stop'
$p = 'src\app\page.tsx'
$t = [IO.File]::ReadAllText($p)

$old = 'rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white/85'
$new = 'text-white/85'

if ($t.Contains($old)) {
  $t = $t.Replace($old, $new)
  [IO.File]::WriteAllText($p, $t)
  Write-Host 'NEXUS FRAME REMOVED'
} else {
  Write-Host 'ALREADY DONE'
}
Write-Host 'DONE'
