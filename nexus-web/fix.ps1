$ErrorActionPreference = 'Stop'
$p = 'src\app\api\chat\route.ts'
$t = [IO.File]::ReadAllText($p)

# 1) добавляем purpose при загрузке файла
if ($t.Contains('form.append("purpose"')) {
  Write-Host 'STEP1 already done'
} else {
  $a1 = 'form.append("file", new Blob([bytes], { type: "image/jpeg" }), "photo.jpg");'
  $i1 = $t.IndexOf($a1)
  if ($i1 -lt 0) { Write-Host 'ANCHOR1 NOT FOUND'; exit 1 }
  $ins = $a1 + "`r`n" + '  form.append("purpose", "general");'
  $t = $t.Remove($i1, $a1.Length).Insert($i1, $ins)
  Write-Host 'STEP1 OK'
}

# 2) фото передаём через attachments вместо image_url
if ($t.Contains('attachments: [fileId]')) {
  Write-Host 'STEP2 already done'
} else {
  $s = $t.IndexOf('const parts: unknown[] = [];')
  $m2 = 'out.push({ role: m.role, content: parts });'
  $e = $t.IndexOf($m2, $s)
  if ($s -lt 0 -or $e -lt 0) { Write-Host 'ANCHOR2 NOT FOUND'; exit 1 }
  $e += $m2.Length
  $repl = 'out.push({ role: m.role, content: m.content || "", attachments: [fileId] });'
  $t = $t.Remove($s, $e - $s).Insert($s, $repl)
  Write-Host 'STEP2 OK'
}

[IO.File]::WriteAllText($p, $t)
Write-Host 'DONE. Now file contains:'
Select-String -Path $p -Pattern 'purpose|attachments'
