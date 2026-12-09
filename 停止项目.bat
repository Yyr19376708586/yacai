@echo off
chcp 936 >nul
title 雅彩官网 - 停止
cd /d "%~dp0"

echo 正在查找占用 3000 端口的进程...
set FOUND=0
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:":3000 .*LISTENING"') do (
  taskkill /F /PID %%p >nul 2>nul
  echo   已停止 PID %%p
  set FOUND=1
)

if "%FOUND%"=="0" (
  echo   没有找到正在运行的服务
) else (
  echo.
  echo 网站已停止
)

echo.
pause
