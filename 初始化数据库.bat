@echo off
chcp 936 >nul
title 雅彩官网 - 初始化数据库
cd /d "%~dp0"

echo ==========================================
echo         数据库初始化（会清空原有数据）
echo ==========================================
echo.
echo 将重建 21 张表并写入演示数据，仅首次使用或想恢复演示数据时运行。
echo.
pause

echo.
echo 检查 MySQL ...
tasklist /FI "IMAGENAME eq mysqld.exe" 2>nul | findstr /I "mysqld.exe" >nul
if errorlevel 1 (
  if exist "D:\MySQL\启动MySQL.bat" (
    echo MySQL 未运行，正在启动...
    start "" /MIN "D:\MySQL\启动MySQL.bat"
    timeout /t 8 /nobreak >nul
  )
)

node scripts/init-db.js --seed

echo.
echo 完成。现在可以运行「启动项目.bat」
pause
