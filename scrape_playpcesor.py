#!/usr/bin/env python3
"""
抓取電腦玩物 (playpcesor.com) 所有文章內文，輸出成可匯入 NotebookLM 的文字檔。

用法：
    pip install requests beautifulsoup4
    python3 scrape_playpcesor.py

輸出（output/ 目錄）：
    urls.txt              所有文章網址（一行一個）
    articles_YYYY.txt     按年份分組的文章全文（方便分批上傳 NotebookLM）
    progress.json         斷點續傳紀錄（中斷後再執行會從上次繼續）

NotebookLM 匯入：
    1. 每個 articles_YYYY.txt 當一份「文字」來源上傳
    2. 或用 Google Drive 把 .txt 轉 Google 文件後匯入

注意：僅供個人知識庫使用，請勿公開分發抓取內容。
"""
import json
import re
import time
import xml.etree.ElementTree as ET
from pathlib import Path

import requests
from bs4 import BeautifulSoup

BASE = "https://www.playpcesor.com"
SITEMAP = f"{BASE}/sitemap.xml"
OUT = Path("output")
OUT.mkdir(exist_ok=True)
PROGRESS = OUT / "progress.json"
URLS_FILE = OUT / "urls.txt"

HEADERS = {"User-Agent": "Mozilla/5.0 (personal-notebooklm-builder)"}
SLEEP = 1.0  # 每篇間隔秒數，禮貌抓取


def get(url, retries=3):
    for i in range(retries):
        try:
            r = requests.get(url, headers=HEADERS, timeout=30)
            if r.status_code == 200:
                return r.text
            print(f"  HTTP {r.status_code}")
        except requests.RequestException as e:
            print(f"  error: {e}")
        time.sleep(2 ** i)
    return None


def fetch_sitemap_urls():
    """Blogger sitemap 可能是索引，遞迴展開所有子 sitemap。"""
    urls, seen, queue = [], set(), [SITEMAP]
    while queue:
        sm = queue.pop(0)
        if sm in seen:
            continue
        seen.add(sm)
        print(f"sitemap: {sm}")
        text = get(sm)
        if not text:
            continue
        text = re.sub(r'\sxmlns="[^"]+"', "", text, count=1)
        try:
            root = ET.fromstring(text)
        except ET.ParseError as e:
            print(f"  parse error: {e}")
            continue
        if root.tag.lower().endswith("sitemapindex"):
            for loc in root.findall(".//loc"):
                queue.append(loc.text.strip())
        else:
            for loc in root.findall(".//loc"):
                u = loc.text.strip()
                if re.search(r"/\d{4}/\d{2}/", u):
                    urls.append(u)
        time.sleep(SLEEP)
    return sorted(set(urls))


def extract_article(html):
    soup = BeautifulSoup(html, "html.parser")
    title_tag = soup.find(class_="post-title") or soup.find("meta", property="og:title")
    if title_tag and title_tag.name == "meta":
        title = title_tag.get("content", "")
    else:
        title = title_tag.get_text(strip=True) if title_tag else ""
    body = soup.find(class_="post-body") or soup.find("div", class_="entry-content")
    if not body:
        return None
    for tag in body(["script", "style", "iframe"]):
        tag.decompose()
    text = body.get_text("\n", strip=True)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return title, text


def year_of(url):
    m = re.search(r"/(\d{4})/", url)
    return m.group(1) if m else "unknown"


def main():
    if URLS_FILE.exists():
        urls = [u for u in URLS_FILE.read_text(encoding="utf-8").splitlines() if u]
        print(f"已有 {len(urls)} 個網址（{URLS_FILE}）")
    else:
        urls = fetch_sitemap_urls()
        URLS_FILE.write_text("\n".join(urls), encoding="utf-8")
        print(f"寫入 {len(urls)} 個網址 → {URLS_FILE}")

    done = set(json.loads(PROGRESS.read_text())) if PROGRESS.exists() else set()
    files = {}
    total = len(urls)
    try:
        for i, url in enumerate(urls, 1):
            if url in done:
                continue
            print(f"[{i}/{total}] {url}")
            html = get(url)
            if not html:
                continue
            result = extract_article(html)
            if not result:
                print("  no body")
                continue
            title, text = result
            y = year_of(url)
            if y not in files:
                files[y] = open(OUT / f"articles_{y}.txt", "a", encoding="utf-8")
            f = files[y]
            f.write(f"\n\n===== URL: {url}\n===== 標題: {title}\n\n{text}\n")
            f.flush()
            done.add(url)
            if i % 20 == 0:
                PROGRESS.write_text(json.dumps(sorted(done)))
            time.sleep(SLEEP)
    finally:
        for f in files.values():
            f.close()
        PROGRESS.write_text(json.dumps(sorted(done)))
    print(f"\n完成：{len(done)}/{total} 篇，輸出在 {OUT}/")


if __name__ == "__main__":
    main()
