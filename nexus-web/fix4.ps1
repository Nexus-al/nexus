$ErrorActionPreference = 'Stop'
$p = 'src\app\api\chat\route.ts'
$t = [IO.File]::ReadAllText($p)

if ($t.Contains('attachments?: string[]')) {
  Write-Host 'ALREADY DONE'
} else {
  $a = 'type OutMessage = { role: string; content: unknown };'
  $i = $t.IndexOf($a)
  if ($i -lt 0) { Write-Host 'ANCHOR NOT FOUND'; exit 1 }
  $new = 'type OutMessage = { role: string; content: unknown; attachments?: string[] };'
  $t = $t.Remove($i, $a.Length).Insert($i, $new)
  [IO.File]::WriteAllText($p, $t)
  Write-Host 'OK - type updated'
}
Select-String -Path $p -Pattern 'OutMessage ='
