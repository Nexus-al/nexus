$ErrorActionPreference = 'Stop'

# 1) green colors in NexusThinking.tsx
$p1 = 'src\app\components\NexusThinking.tsx'
$t1 = [IO.File]::ReadAllText($p1)
$t1 = $t1.Replace('#8b5cf6', '#22c55e')
$t1 = $t1.Replace('#06b6d4', '#4ade80')
$t1 = $t1.Replace('rgba(139, 92, 246, 0.8)', 'rgba(34, 197, 94, 0.8)')
$t1 = $t1.Replace('background: currentColor', 'background: #22c55e')
[IO.File]::WriteAllText($p1, $t1)
Write-Host 'COLORS OK'

# 2) remove frame around thinking bubble in page.tsx
$p2 = 'src\app\page.tsx'
$lines = [IO.File]::ReadAllLines($p2)
$idx = -1
for ($k = 0; $k -lt $lines.Count; $k++) {
  if ($lines[$k] -match '^\s*\{thinking && \(') { $idx = $k; break }
}
if ($idx -lt 0) { Write-Host 'ANCHOR NOT FOUND'; exit 1 }

if (-not ($lines[$idx+2] -match 'rounded-2xl')) {
  Write-Host 'ALREADY DONE'
} else {
  $block = @(
'        {thinking && (',
'          <div className="flex justify-start py-2">',
'            <NexusThinking />',
'          </div>',
'        )}'
  )
  $lines = $lines[0..($idx-1)] + $block + $lines[($idx+7)..($lines.Count-1)]
  [IO.File]::WriteAllLines($p2, $lines)
  Write-Host 'FRAME REMOVED'
}
Write-Host 'DONE'
