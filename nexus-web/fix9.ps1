$ErrorActionPreference = 'Stop'

# 1) CSS animations into globals.css
$css = 'src\app\globals.css'
$block = @'

/* nexus message animations */
.nx-up { animation: nx-up 0.35s cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes nx-up {
  from { opacity: 0; transform: translateY(28px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
.nx-fade { animation: nx-fade 0.45s ease-out both; }
@keyframes nx-fade {
  from { opacity: 0; transform: translateY(10px); }
  to   { opacity: 1; transform: translateY(0); }
}
'@
$t = [IO.File]::ReadAllText($css)
if ($t -match 'nx-up') {
  Write-Host 'CSS ALREADY DONE'
} else {
  [IO.File]::AppendAllText($css, $block)
  Write-Host 'CSS OK'
}

# 2) add animation classes to message wrappers in page.tsx
$p = 'src\app\page.tsx'
$t2 = [IO.File]::ReadAllText($p)
$old = '"flex " + (m.role === "user" ? "justify-end" : "justify-start")'
$new = '"flex " + (m.role === "user" ? "justify-end nx-up" : "justify-start nx-fade")'
if ($t2.Contains($old)) {
  $t2 = $t2.Replace($old, $new)
  [IO.File]::WriteAllText($p, $t2)
  Write-Host 'CLASSES OK'
} else {
  Write-Host 'ANCHOR NOT FOUND'
  exit 1
}
Write-Host 'DONE'
