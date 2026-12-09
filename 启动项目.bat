@echo off
chcp 936 >nul
title 雅彩官网 - 启动
cd /d "%~dp0"

echo ==========================================
echo             雅彩官网  启动器
echo ==========================================
echo.

netstat -ano | findstr /R /C:":3000 .*LISTENING" >nul
if not errorlevel 1 (
  echo [提示] 服务已经在运行了，直接打开浏览器。
  start "" http://localhost:3000
  echo.
  echo 想重启的话，先运行「停止项目.bat」
  echo.
  pause
  exit /b 0
)

echo [1/3] 检查 MySQL ...
tasklist /FI "IMAGENAME eq mysqld.exe" 2>nul | findstr /I "mysqld.exe" >nul
if errorlevel 1 (
  if exist "D:\MySQL\启动MySQL.bat" (
    echo       MySQL 未运行，正在启动，请稍等...
    start "" /MIN "D:\MySQL\启动MySQL.bat"
    timeout /t 8 /nobreak >nul
  ) else (
    echo       [警告] 没找到 D:\MySQL\启动MySQL.bat
    echo       请先手动启动 MySQL 再继续
    echo.
    pause
  )
) else (
  echo       MySQL 已在运行
)

echo [2/3] 检查 Node.js ...
where node >nul 2>nul
if errorlevel 1 (
  echo       [错误] 没检测到 Node.js
  echo       请先安装 Node.js 18 或更高版本：https://nodejs.org
  echo.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do set NODEVER=%%v
echo       Node.js %NODEVER%

echo [3/3] 启动网站服务 ...
echo.
echo   前台首页   http://localhost:3000
echo   后台管理   http://localhost:3000/admin-login.html
echo.
echo   这个黑窗口不要关，关掉就等于停止网站
echo   要停止请直接关闭窗口，或运行「停止项目.bat」
echo.

start "" http://localhost:3000
node src/app.js

echo.
echo 服务已停止
pause
