# Table Cast launcher: starts the game server and a Cloudflare tunnel, then shows the link to send.
# Closing the window (or pressing Stop) shuts both down. "Restart game" restarts only the game server,
# so the Cloudflare link stays the same, and saved rooms come back by themselves.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$port = 3700
$root = $PSScriptRoot
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$urlFile = Join-Path $logDir 'public-url.txt' # the server reads this for its invite links
function Clear-PublicUrl { Remove-Item $urlFile -Force -ErrorAction SilentlyContinue }
Clear-PublicUrl
$cf = 'C:\Program Files (x86)\cloudflared\cloudflared.exe'
if (-not (Test-Path $cf)) { $c = Get-Command cloudflared -ErrorAction SilentlyContinue; if ($c) { $cf = $c.Source } }

function Test-Port { try { $t = New-Object Net.Sockets.TcpClient; $t.Connect('127.0.0.1', $port); $t.Close(); $true } catch { $false } }
function Set-Clip($text) { try { [Windows.Forms.Clipboard]::SetText($text); $true } catch { $false } } # another program may hold the clipboard

# --- the game server (reuse one that is already running) ---
function Start-GameServer {
  $env:PORT = "$port"
  Start-Process node -ArgumentList 'server.js' -WorkingDirectory $root -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $logDir 'server.log') -RedirectStandardError (Join-Path $logDir 'server-err.log')
}
# Stops our server, and any other node program listening on the game's port.
function Stop-GameServer {
  $ids = @()
  if ($script:server -and -not $script:server.HasExited) { $ids += $script:server.Id }
  try { $ids += @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction Stop | ForEach-Object { $_.OwningProcess }) } catch {}
  foreach ($id in ($ids | Select-Object -Unique)) {
    try { if ((Get-Process -Id $id -ErrorAction Stop).ProcessName -eq 'node') { Stop-Process -Id $id -Force -ErrorAction Stop } } catch {}
  }
}
$script:server = $null
$script:reused = Test-Port
if (-not $script:reused) { $script:server = Start-GameServer }

# This PC's address on the home network (the network card that reaches the internet)
$lan = $null
try { $lan = Get-NetIPConfiguration -ErrorAction Stop | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { $_.IPv4Address.IPAddress } | Select-Object -First 1 } catch {}

# --- the tunnel (cloudflared writes its link to stderr) ---
$tunnel = $null
$cfLog = Join-Path $logDir 'tunnel.log'
if (Test-Path $cf) {
  Remove-Item $cfLog -ErrorAction SilentlyContinue
  $tunnel = Start-Process $cf -ArgumentList 'tunnel', '--url', "http://localhost:$port" -WindowStyle Hidden -PassThru `
    -RedirectStandardError $cfLog -RedirectStandardOutput (Join-Path $logDir 'tunnel-out.log')
}

# --- the window ---
function New-Color($hex) { [Drawing.ColorTranslator]::FromHtml($hex) }
$ink = New-Color '#1d2433'
$form = New-Object Windows.Forms.Form
$form.Text = 'Table Cast'; $form.ClientSize = New-Object Drawing.Size(644, 300)
$form.StartPosition = 'CenterScreen'; $form.FormBorderStyle = 'FixedDialog'; $form.MaximizeBox = $false
$form.BackColor = New-Color '#efe9dc'; $form.ForeColor = $ink
$font = New-Object Drawing.Font('Segoe UI', 11)
$bold = New-Object Drawing.Font('Segoe UI', 11, [Drawing.FontStyle]::Bold)

$title = New-Object Windows.Forms.Label
$title.Location = '0,0'; $title.Size = '644,56'; $title.TextAlign = 'MiddleCenter'; $title.Text = 'Table Cast'
$title.Font = New-Object Drawing.Font('Segoe UI', 20, [Drawing.FontStyle]::Bold)
$title.BackColor = New-Color '#e8b84a'
$form.Controls.Add($title)

$status = New-Object Windows.Forms.Label
$status.Location = '16,68'; $status.Size = '612,26'; $status.Font = $bold; $status.Text = 'Starting the game...'
$form.Controls.Add($status)

$link = New-Object Windows.Forms.TextBox
$link.Location = '16,100'; $link.Size = '612,30'; $link.ReadOnly = $true; $link.BackColor = [Drawing.Color]::White; $link.ForeColor = $ink
$link.Font = New-Object Drawing.Font('Consolas', 12); $link.Text = 'Waiting for the link...'
$form.Controls.Add($link)

$local = New-Object Windows.Forms.Label
$local.Location = '16,142'; $local.Size = '612,54'; $local.Font = $font
$local.Text = "On this PC: http://localhost:$port" + $(if ($lan) { "`nOn your home Wi-Fi: http://${lan}:$port" } else { '' })
$form.Controls.Add($local)

function New-Btn($text, $x, $back) {
  $b = New-Object Windows.Forms.Button
  $b.Text = $text; $b.Location = New-Object Drawing.Point($x, 216); $b.Size = '144,56'; $b.Font = $bold
  $b.FlatStyle = 'Flat'; $b.FlatAppearance.BorderSize = 0; $b.BackColor = New-Color $back; $b.ForeColor = $ink
  $form.Controls.Add($b); $b
}
$copy = New-Btn 'Copy link' 16 '#e8b84a'
$open = New-Btn 'Open game' 172 '#8fd6a0'
$restart = New-Btn 'Restart game' 328 '#9cc4ee'
$stop = New-Btn 'Stop' 484 '#f0a39b'
$copy.Enabled = $false

$script:url = $null
$script:holdUntil = $null
$script:restartedAt = $null
$copy.Add_Click({
  if (-not $script:url) { return }
  $status.Text = if (Set-Clip $script:url) { 'Link copied! Paste it to your friends.' } else { 'Could not copy. Select the link and press Ctrl+C.' }
  $script:holdUntil = (Get-Date).AddSeconds(4)
})
$open.Add_Click({ Start-Process "http://localhost:$port" })
$stop.Add_Click({ $form.Close() })
# Restart only the game server (to pick up code changes); the tunnel and its link keep running.
$restart.Add_Click({
  $restart.Enabled = $false
  $status.Text = 'Restarting the game (the link stays the same)...'; $form.Refresh()
  Stop-GameServer
  for ($i = 0; $i -lt 20 -and (Test-Port); $i++) { Start-Sleep -Milliseconds 250 }
  try { $script:server = Start-GameServer; $script:reused = $false; $script:restartedAt = Get-Date }
  catch { $status.Text = 'Could not start the game: ' + $_.Exception.Message; $script:holdUntil = (Get-Date).AddSeconds(8) }
  $restart.Enabled = $true
})

$timer = New-Object Windows.Forms.Timer
$timer.Interval = 500
$script:ticks = 0
$timer.Add_Tick({
  $script:ticks++
  if ($tunnel -and -not $script:url -and (Test-Path $cfLog)) {
    $m = Select-String -Path $cfLog -Pattern 'https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($m) {
      $script:url = $m.Matches[0].Value
      $link.Text = $script:url; $copy.Enabled = $true
      try { [IO.File]::WriteAllText($urlFile, $script:url) } catch {}
      [void](Set-Clip $script:url)
    }
  }
  if ($script:holdUntil -and (Get-Date) -lt $script:holdUntil) { return } # keep a message on screen for a moment
  $up = Test-Port
  if ($tunnel -and $tunnel.HasExited) {
    Clear-PublicUrl; $copy.Enabled = $false; $link.Text = 'No link right now'
    $status.Text = 'The link stopped working. Close this window and start again.'; return
  }
  if ($script:server -and $script:server.HasExited -and -not $up) { $status.Text = 'The game stopped. See logs\server-err.log'; return }
  if ($up -and $script:restartedAt -and ((Get-Date) - $script:restartedAt).TotalSeconds -lt 6) { $status.Text = 'Restarted, same link. Everybody comes back by themselves.'; return }
  if (-not $tunnel) {
    $link.Text = 'cloudflared was not found: home Wi-Fi only'
    $status.Text = if ($up) { 'Running on your home Wi-Fi.' } else { 'Starting the game...' }
    return
  }
  if ($up -and $script:url -and $script:reused) { $status.Text = 'Running (it was already on). Press Restart game for the newest version.' }
  elseif ($up -and $script:url) { $status.Text = 'Running! The link is copied. Keep this window open.' }
  elseif ($script:ticks -gt 60 -and -not $script:url) { $status.Text = 'Still waiting for the link. Is the internet working?' }
  else { $status.Text = if ($up) { 'The game is on. Getting the link...' } else { 'Starting the game...' } }
})
$timer.Start()

$form.Add_FormClosing({
  $timer.Stop()
  Clear-PublicUrl
  if ($tunnel -and -not $tunnel.HasExited) { try { Stop-Process -Id $tunnel.Id -Force } catch {} }
  Stop-GameServer
})
[void]$form.ShowDialog()
