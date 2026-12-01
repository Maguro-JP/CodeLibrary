#!/usr/bin/env node
/**
 * 用途: 手元の MCP クライアント（Claude Code など）から、標準入出力でつなぐための入口。
 * 使い方: npm run build のあと node dist/stdio.js（開発中は node src/stdio.ts）
 */
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { defaultEngine } from "./corpus.ts";
import { createServerFor } from "./server.ts";

serveStdio(() => createServerFor(defaultEngine));
// 標準出力は MCP の通信に使うので、人向けの表示は標準エラーに出す
console.error("codelibrary-mcp-server: 標準入出力で待ち受けています");
