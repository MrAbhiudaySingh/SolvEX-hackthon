# Starts the SolvEX API (Laravel, fast mode) and the UI (Vite) in two windows.
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File .\frontend\start.ps1
$root = Split-Path -Parent $PSScriptRoot
$php = 'C:\xampp\php\php.exe'
$server = Join-Path $root 'backend\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php'

Start-Process powershell -WorkingDirectory (Join-Path $root 'backend\public') -ArgumentList @(
  '-NoExit', '-Command',
  "& '$php' -d zend_extension=opcache -d opcache.enable_cli=1 -d opcache.revalidate_freq=2 -d realpath_cache_size=4096K -d realpath_cache_ttl=600 -S 127.0.0.1:8000 '$server'"
)
Start-Process powershell -WorkingDirectory (Join-Path $root 'frontend') -ArgumentList @('-NoExit', '-Command', 'npm run dev')
Start-Sleep -Seconds 4
Start-Process 'http://localhost:5173'
