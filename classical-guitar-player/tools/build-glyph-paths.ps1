$ErrorActionPreference='Stop'
Add-Type -AssemblyName PresentationCore
$root=Split-Path $PSScriptRoot
$files=@{
 Leland=(Join-Path $root 'assets/Leland.otf')
}
$result=@{}
foreach($name in $files.Keys){
 $font=[System.Windows.Media.GlyphTypeface]::new([Uri]::new($files[$name]))
 $result[$name]=@{}
 foreach($code in @(0xE050,0xE0A2,0xE0A3,0xE0A4)){
  $geometry=$font.GetGlyphOutline($font.CharacterToGlyphMap[$code],40,40)
  $path=$geometry.ToString([Globalization.CultureInfo]::InvariantCulture) -replace '^F[01]',''
  $path=[regex]::Replace($path,'-?\d+\.\d+([Ee][+-]?\d+)?',{param($m) ([double]::Parse($m.Value,[Globalization.CultureInfo]::InvariantCulture)).ToString('0.###',[Globalization.CultureInfo]::InvariantCulture)})
  $result[$name][('E{0:X3}' -f ($code -band 0xFFF))]=@{
   d=$path
   center=($geometry.Bounds.Left+$geometry.Bounds.Width/2)
  }
 }
}
$json=$result | ConvertTo-Json -Depth 6 -Compress
[IO.File]::WriteAllText((Join-Path $root 'js/glyph-paths.js'),"window.GUITAR_GLYPH_PATHS=$json;",[Text.UTF8Encoding]::new($false))
