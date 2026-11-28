# Generates custom PWA icons. Requires Windows PowerShell with System.Drawing.
Add-Type -AssemblyName System.Drawing

function New-Icon([int]$size, [string]$path, [bool]$maskable) {
    $bitmap = New-Object System.Drawing.Bitmap($size, $size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

    $green = [System.Drawing.Color]::FromArgb(18, 59, 50)
    $paper = [System.Drawing.Color]::FromArgb(247, 244, 236)
    $accent = [System.Drawing.Color]::FromArgb(168, 83, 43)

    $graphics.Clear($green)

    # Thin institutional frame. Maskable icons keep all detail inside the safe zone.
    $inset = [int]($size * 0.08)
    $frame = New-Object System.Drawing.Rectangle($inset, $inset, ($size - 2 * $inset), ($size - 2 * $inset))
    $pen = New-Object System.Drawing.Pen($paper, [Math]::Max(1, [int]($size * 0.006)))
    $graphics.DrawRectangle($pen, $frame)

    $fontSize = [int]($size * 0.28)
    $font = New-Object System.Drawing.Font('Georgia', $fontSize, [System.Drawing.FontStyle]::Bold)
    $brush = New-Object System.Drawing.SolidBrush($paper)
    $format = New-Object System.Drawing.StringFormat
    $format.Alignment = [System.Drawing.StringAlignment]::Center
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center
    $textRect = New-Object System.Drawing.RectangleF(0, [float]($size * -0.02), [float]$size, [float]$size)
    $graphics.DrawString('CCE', $font, $brush, $textRect, $format)

    $lineY = [int]($size * 0.70)
    $linePen = New-Object System.Drawing.Pen($accent, [Math]::Max(2, [int]($size * 0.018)))
    $graphics.DrawLine($linePen, [int]($size * 0.38), $lineY, [int]($size * 0.62), $lineY)

    $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose(); $bitmap.Dispose(); $font.Dispose(); $brush.Dispose(); $pen.Dispose(); $linePen.Dispose(); $format.Dispose()
    Write-Host "Created $path"
}

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$icons = Join-Path (Split-Path -Parent $root) 'public\icons'
New-Item -ItemType Directory -Force -Path $icons | Out-Null

New-Icon 192 (Join-Path $icons 'icon-192.png') $false
New-Icon 512 (Join-Path $icons 'icon-512.png') $false
New-Icon 192 (Join-Path $icons 'maskable-192.png') $true
New-Icon 512 (Join-Path $icons 'maskable-512.png') $true
