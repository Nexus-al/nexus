$ErrorActionPreference = 'Stop'
$p = 'src\app\api\chat\route.ts'
$t = [IO.File]::ReadAllText($p)

if ($t.Contains('"Nexus internal error: "')) {
  $old = '"Nexus internal error: " + detail,'
  $new = '"Хм, что-то отвалилось у меня внутри. Попробуй ещё раз 🙂",'
  $t = $t.Replace($old, $new)
  [IO.File]::WriteAllText($p, $t)
  Write-Host 'OK - friendly error message restored'
} else {
  Write-Host 'ALREADY DONE'
}
Get-Content $p -Tail 10 -Encoding UTF8

