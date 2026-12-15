# Tạo bộ icon PWA từ một ảnh chụp.
# Cách dùng (PowerShell, đứng ở thư mục dự án):
#   powershell -ExecutionPolicy Bypass -File scripts\make-icons-from-photo.ps1 -Photo "duong\dan\anh.jpg" -CenterX 1010 -CenterY 860 -Size 640
# CenterX/CenterY: tâm vùng cắt (pixel trên ảnh gốc); Size: cạnh hình vuông cắt ra.
# Icon maskable cắt rộng hơn 1,35 lần để mặt nằm trong vùng an toàn khi Android bo tròn icon.
param(
  [Parameter(Mandatory = $true)][string]$Photo,
  [int]$CenterX = 1010,
  [int]$CenterY = 860,
  [int]$Size = 640
)
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile((Resolve-Path $Photo))
$out = Join-Path (Get-Location) 'public\icons'

function Save-Crop([int]$cropSize, [int]$px, [string]$name) {
  $x = [Math]::Max(0, [Math]::Min($src.Width - $cropSize, $CenterX - [int]($cropSize / 2)))
  $y = [Math]::Max(0, [Math]::Min($src.Height - $cropSize, $CenterY - [int]($cropSize / 2)))
  $bmp = New-Object System.Drawing.Bitmap $px, $px
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $dest = New-Object System.Drawing.Rectangle 0, 0, $px, $px
  $srcRect = New-Object System.Drawing.Rectangle $x, $y, $cropSize, $cropSize
  $g.DrawImage($src, $dest, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  $bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

$wide = [int]($Size * 1.35)
Save-Crop $Size 192 'icon-192.png'
Save-Crop $Size 512 'icon-512.png'
Save-Crop $wide 512 'icon-maskable-512.png'
Save-Crop $Size 180 'apple-touch-icon.png'
Save-Crop $Size 64 'favicon-64.png'
$src.Dispose()

# favicon.svg bọc ảnh PNG 64px (giữ nguyên đường dẫn trong index.html)
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $out 'favicon-64.png')))
$svg = "<svg xmlns=`"http://www.w3.org/2000/svg`" xmlns:xlink=`"http://www.w3.org/1999/xlink`" viewBox=`"0 0 64 64`"><clipPath id=`"r`"><rect width=`"64`" height=`"64`" rx=`"14`"/></clipPath><image clip-path=`"url(#r)`" width=`"64`" height=`"64`" href=`"data:image/png;base64,$b64`"/></svg>"
[IO.File]::WriteAllText((Join-Path $out 'favicon.svg'), $svg, (New-Object Text.UTF8Encoding $false))
Remove-Item (Join-Path $out 'favicon-64.png')
Write-Output "Da tao icon trong $out"
