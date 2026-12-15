$ErrorActionPreference = 'Stop'
$p = 'src\app\page.tsx'
$t = [IO.File]::ReadAllText($p)

$bad = 'typeOut('''');'
$good = 'setMessages((m) => [...m, { role: "nexus", text: "" }]);'

if ($t.Contains($bad)) {
  $t = $t.Replace($bad, $good)
  [IO.File]::WriteAllText($p, $t)
  Write-Host 'FIXED'
} elseif ($t.Contains('text: "" }]);')) {
  Write-Host 'ALREADY DONE'
} else {
  Write-Host 'NOT FOUND'
}
Write-Host 'DONE'
