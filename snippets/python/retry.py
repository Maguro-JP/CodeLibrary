"""title: 指数バックオフ付きリトライデコレーター
tags: retry, network, decorator
version: Python 3.12+
added: 2026-11-28
用途: 失敗しやすい処理（通信など）を、待ち時間を伸ばしながら再試行する。
使い方: @retry(times=3) を関数に付ける。単体実行で動作確認できる。"""
import functools, time

def retry(times: int = 3, base_delay: float = 0.1, exceptions: tuple[type[Exception], ...] = (Exception,)):
    def deco(fn):
        @functools.wraps(fn)
        def wrapper(*args, **kwargs):
            for attempt in range(times):
                try:
                    return fn(*args, **kwargs)
                except exceptions:
                    if attempt == times - 1:
                        raise
                    time.sleep(base_delay * 2 ** attempt)  # 指数バックオフ
        return wrapper
    return deco

if __name__ == "__main__":
    calls = {"n": 0}
    @retry(times=3, base_delay=0)
    def flaky() -> str:
        calls["n"] += 1
        if calls["n"] < 3:
            raise ConnectionError
        return "ok"
    assert flaky() == "ok" and calls["n"] == 3
    print("OK")
