$ErrorActionPreference = 'Stop'
$p = 'src\app\page.tsx'
$t = [IO.File]::ReadAllText($p)

# 1) typeOut function before send()
if ($t -match 'function typeOut') {
  Write-Host 'TYPEOUT ALREADY'
} else {
  $anchor = '  async function send(text: string) {'
  $func = @'
  const typeTimer = useRef<number | null>(null);
  const typeFullRef = useRef("");

  function typeOut(full: string) {
    if (typeTimer.current) {
      window.clearInterval(typeTimer.current);
      typeTimer.current = null;
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { ...copy[copy.length - 1], text: typeFullRef.current };
        return copy;
      });
    }
    typeFullRef.current = full;
    setThinking(false);
    setMessages((m) => [...m, { role: "nexus", text: "" }]);
    const words = full.split(/(\s+)/);
    let i = 0;
    typeTimer.current = window.setInterval(() => {
      i += 2;
      const part = words.slice(0, i).join("");
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { ...copy[copy.length - 1], text: part };
        return copy;
      });
      if (i >= words.length) {
        if (typeTimer.current) window.clearInterval(typeTimer.current);
        typeTimer.current = null;
      }
    }, 45);
  }

'@
  if (-not $t.Contains($anchor)) { Write-Host 'ANCHOR NOT FOUND'; exit 1 }
  $t = $t.Replace($anchor, $func + $anchor)
  Write-Host 'TYPEOUT OK'
}

# 2) success path -> typeOut
$old = '      setMessages((m) => [...m, { role: "nexus", text: data.text }]);'
if ($t.Contains($old)) {
  $t = $t.Replace($old, '      typeOut(data.text);')
  Write-Host 'SEND OK'
} else {
  Write-Host 'SEND ANCHOR NOT FOUND'
}

# 3) all instant nexus messages -> typeOut
$rx = 'setMessages\(\(m\) => \[\s*\.\.\.m,\s*\{ role: "nexus", text: "([^"]*)" \},?\s*\]\);'
$cnt = [regex]::Matches($t, $rx).Count
if ($cnt -gt 0) {
  $t = [regex]::Replace($t, $rx, 'typeOut(''$1'');')
  Write-Host "FALLBACKS REPLACED: $cnt"
} else {
  Write-Host 'NO FALLBACKS FOUND'
}

[IO.File]::WriteAllText($p, $t)
Write-Host 'DONE'
