#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""demo-kit 本地服务器：零第三方依赖，一条命令起一个可点击的演示界面。

用法：
    python3 serve.py               # 默认 http://127.0.0.1:8765
    python3 serve.py --port 9000   # 换端口
    python3 serve.py --no-open     # 不自动开浏览器

接口：
    GET /api/modules          场景列表
    GET /api/modules/<id>     单个场景的完整数据
    GET /api/anc              ANC 组织数据
    GET /api/health           健康检查

所有数据在每次请求时从磁盘读取，改完 JSON 刷新页面即可生效，不需要重启。
"""

import argparse
import json
import os
import re
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
MODULE_DIR = os.path.join(ROOT, "modules")
ANC_FILE = os.path.join(ROOT, "anc", "company.json")
SAFE_ID = re.compile(r"^[A-Za-z0-9_-]+$")


def read_json(path):
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


def list_modules():
    modules, warnings = [], []
    if not os.path.isdir(MODULE_DIR):
        return {"modules": [], "warnings": ["modules/ 目录不存在"]}
    for name in sorted(os.listdir(MODULE_DIR)):
        if not name.endswith(".json") or name.startswith("_"):
            continue
        path = os.path.join(MODULE_DIR, name)
        try:
            data = read_json(path)
        except Exception as exc:  # 单个文件写坏不能拖垮整个页面
            warnings.append("%s 解析失败：%s" % (name, exc))
            continue
        modules.append({
            "id": data.get("id") or name[:-5],
            "name": data.get("name") or name[:-5],
            "client": data.get("client") or "",
            "updated": data.get("updated") or "",
        })
    return {"modules": modules, "warnings": warnings}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        # 现场改完 JSON 必须能立刻看到，禁止缓存
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()

    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path

        if path == "/api/health":
            return self.send_json({"ok": True, "service": "fde-demo-kit"})

        if path == "/api/modules":
            return self.send_json(list_modules())

        match = re.fullmatch(r"/api/modules/([A-Za-z0-9_-]+)", path)
        if match:
            module_id = match.group(1)
            if not SAFE_ID.match(module_id):
                return self.send_json({"error": "非法模块名"}, 400)
            target = os.path.join(MODULE_DIR, module_id + ".json")
            if not os.path.isfile(target):
                return self.send_json({"error": "模块不存在：%s" % module_id}, 404)
            try:
                return self.send_json(read_json(target))
            except Exception as exc:
                return self.send_json({"error": "模块解析失败：%s" % exc}, 500)

        if path == "/api/anc":
            try:
                return self.send_json(read_json(ANC_FILE))
            except Exception as exc:
                return self.send_json({"error": "ANC 数据解析失败：%s" % exc}, 500)

        if path == "/":
            self.path = "/app/index.html"

        return super().do_GET()

    def log_message(self, fmt, *args):
        sys.stdout.write("  %s\n" % (fmt % args))
        sys.stdout.flush()


def main():
    parser = argparse.ArgumentParser(description="FDE 现场 Demo Kit")
    parser.add_argument("--port", type=int, default=8765, help="监听端口，默认 8765")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址，默认仅本机")
    parser.add_argument("--no-open", action="store_true", help="不自动打开浏览器")
    args = parser.parse_args()

    port = args.port
    httpd = None
    for candidate in range(port, port + 11):
        try:
            httpd = ThreadingHTTPServer((args.host, candidate), Handler)
            port = candidate
            break
        except OSError:
            continue
    if httpd is None:
        print("端口 %d-%d 都被占用，请用 --port 换一个。" % (args.port, args.port + 10))
        sys.exit(1)

    url = "http://%s:%d/" % ("127.0.0.1" if args.host in ("0.0.0.0", "") else args.host, port)
    print("")
    print("  FDE Demo Kit 已启动")
    print("  地址：%s" % url)
    print("  场景：%s" % url + "#business")
    print("  数据：改 modules/*.json 后刷新页面即可，无需重启")
    print("  停止：Ctrl+C")
    print("")

    if not args.no_open:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  已停止。")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
