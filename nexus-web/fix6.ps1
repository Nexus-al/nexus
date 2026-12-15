$ErrorActionPreference = 'Stop'
$p = 'src\app\page.tsx'
$lines = [IO.File]::ReadAllLines($p)

# 1) import component
if (($lines | Where-Object { $_ -match 'import NexusThinking' })) {
  Write-Host 'IMPORT already done'
} else {
  $i = 0
  for ($k = 0; $k -lt $lines.Count; $k++) {
    if ($lines[$k] -match '"use client"') { $i = $k; break }
  }
  $lines = $lines[0..$i] + 'import NexusThinking from "./components/NexusThinking";' + $lines[($i+1)..($lines.Count-1)]
  Write-Host 'IMPORT OK'
}

# 2) replace thinking block
$idx = -1
for ($k = 0; $k -lt $lines.Count; $k++) {
  if ($lines[$k] -match '^\s*\{thinking && \(') { $idx = $k; break }
}
if ($idx -lt 0) { Write-Host 'ANCHOR NOT FOUND'; exit 1 }

$block = @(
'        {thinking && (',
'          <div className="flex justify-start">',
'            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/50">',
'              <NexusThinking />',
'            </div>',
'          </div>',
'        )}'
)
$lines = $lines[0..($idx-1)] + $block + $lines[($idx+7)..($lines.Count-1)]
Write-Host 'BLOCK REPLACED'

[IO.File]::WriteAllLines($p, $lines)
Write-Host 'DONE'
