@echo off
chcp 65001 >nul
title OpenCard WebP Cacher (UR / SSR / SR - 600MB Budget)
cd /d "%~dp0.."
echo === Starting OpenCard Rarity-First Local WebP Cacher (UR / SSR / SR) ===
npx.cmd tsx scripts/cache-local-webp.ts --budget-mb 600 --min-rarity 2 --concurrency 2 --gap-ms 1150
echo.
echo === Done! Press any key to close ===
pause
