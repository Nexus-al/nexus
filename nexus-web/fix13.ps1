$ErrorActionPreference = 'Stop'
$p = 'src\app\page.tsx'
$t = [IO.File]::ReadAllText($p)

$old = @'
  useEffect(() => {
    if (stickRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, thinking, listening]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }
'@
$new = @'
  useEffect(() => {
    if (!stickRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, thinking, listening]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }
'@
if ($t.Contains($old)) {
  $t = $t.Replace($old, $new)
  [IO.File]::WriteAllText($p, $t)
  Write-Host 'SCROLL FIXED'
} elseif ($t.Contains('el.scrollTop = el.scrollHeight')) {
  Write-Host 'ALREADY DONE'
} else {
  Write-Host 'ANCHOR NOT FOUND'
  exit 1
}
Write-Host 'DONE'
