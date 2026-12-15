$ErrorActionPreference = 'Stop'
$p = 'src\app\page.tsx'
$t = [IO.File]::ReadAllText($p)

# 1) replace autoscroll effect with smart one
$old = @'
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking, listening]);
'@
$new = @'
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);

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
if ($t.Contains($old)) {
  $t = $t.Replace($old, $new)
  Write-Host 'SCROLL OK'
} elseif ($t -match 'stickRef') {
  Write-Host 'SCROLL ALREADY DONE'
} else {
  Write-Host 'SCROLL ANCHOR NOT FOUND'
  exit 1
}

# 2) attach ref and onScroll to the chat container
$cOld = '<div className="flex-1 space-y-3 overflow-y-auto pb-2">'
$cNew = '<div ref={scrollRef} onScroll={handleScroll} className="flex-1 space-y-3 overflow-y-auto pb-2">'
if ($t.Contains($cOld)) {
  $t = $t.Replace($cOld, $cNew)
  Write-Host 'CONTAINER OK'
} elseif ($t -match 'onScroll=\{handleScroll\}') {
  Write-Host 'CONTAINER ALREADY DONE'
} else {
  Write-Host 'CONTAINER ANCHOR NOT FOUND'
  exit 1
}

[IO.File]::WriteAllText($p, $t)
Write-Host 'DONE'
