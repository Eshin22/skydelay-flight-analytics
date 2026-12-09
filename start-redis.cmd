@echo off
rem Starts a local Redis on localhost:6379 (no Docker, no admin rights needed).
rem First run downloads the portable Windows build (tporadowski/redis 5.0.14.1) into tools\redis.
setlocal
cd /d "%~dp0"
if not exist tools\redis\redis-server.exe (
  echo Downloading portable Redis for Windows...
  mkdir tools\redis 2>nul
  curl -L -o tools\redis.zip https://github.com/tporadowski/redis/releases/download/v5.0.14.1/Redis-x64-5.0.14.1.zip || exit /b 1
  tar -xf tools\redis.zip -C tools\redis || exit /b 1
  del tools\redis.zip
)
echo Redis starting on port 6379 - keep this window open, press Ctrl+C to stop.
tools\redis\redis-server.exe --port 6379 --maxmemory 128mb --maxmemory-policy allkeys-lru --save ""
