"""title: 同時実行数と全体の時間に上限を付けた非同期の一括実行（TaskGroup）
tags: asyncio, taskgroup, semaphore, timeout, concurrency, exceptiongroup
version: Python 3.12+
added: 2026-12-22
用途: 多数の非同期処理（通信など）を、同時に動かす数を絞りながら並行に走らせ、全体に制限時間を付ける。
      1つでも失敗したら残りを止める形と、失敗を集めて最後まで走らせる形の両方を示す。
使い方: await run_all(jobs, limit=5, timeout=10.0) または await run_settled(jobs, limit=5)。単体実行で動作確認できる。"""
import asyncio
from collections.abc import Awaitable, Callable


async def run_all[T](jobs: list[Callable[[], Awaitable[T]]], limit: int, timeout: float) -> list[T]:
    """全部成功したら結果を入力の順で返す。1つでも失敗したら、残りは TaskGroup が止める。
    失敗は ExceptionGroup にまとまって出てくるので、呼ぶ側は except* で種類ごとに受ける。
    制限時間を過ぎたら、走っている処理を止めて TimeoutError を出す。"""
    semaphore = asyncio.Semaphore(limit)  # 同時に動く数を limit 個までにする

    async def guarded(job: Callable[[], Awaitable[T]]) -> T:
        async with semaphore:
            return await job()

    async with asyncio.timeout(timeout):
        async with asyncio.TaskGroup() as group:
            tasks = [group.create_task(guarded(job)) for job in jobs]
    return [task.result() for task in tasks]


async def run_settled[T](jobs: list[Callable[[], Awaitable[T]]], limit: int) -> list[T | Exception]:
    """失敗しても止めずに全部を走らせ、結果か例外を入力の順で返す（JavaScript の Promise.allSettled に当たる）。
    例外を中で受けて値として返すので、TaskGroup は他の処理を止めない。"""
    semaphore = asyncio.Semaphore(limit)

    async def guarded(job: Callable[[], Awaitable[T]]) -> T | Exception:
        async with semaphore:
            try:
                return await job()
            except Exception as error:  # CancelledError は Exception ではないので、取り消しは握りつぶさない
                return error

    async with asyncio.TaskGroup() as group:
        tasks = [group.create_task(guarded(job)) for job in jobs]
    return [task.result() for task in tasks]


# ---- 動作確認 ----
async def _self_test() -> None:
    running = 0
    peak = 0
    finished: list[int] = []

    def job(value: int, delay: float = 0.01, fail: bool = False) -> Callable[[], Awaitable[int]]:
        async def work() -> int:
            nonlocal running, peak
            running += 1
            peak = max(peak, running)
            try:
                await asyncio.sleep(delay)
                if fail:
                    raise ValueError(f"job {value} failed")
                finished.append(value)
                return value * 10
            finally:
                running -= 1
        return work

    # 1. 全部成功: 結果は入力の順。同時に動いた数は limit を超えない
    results = await run_all([job(i, delay=0.01 * (5 - i)) for i in range(5)], limit=2, timeout=5)
    assert results == [0, 10, 20, 30, 40], results
    assert peak <= 2, peak

    # 2. 1つ失敗: 残りの遅い処理は止められ、終わらない。失敗は except* で受ける
    finished.clear()
    caught: list[str] = []
    try:
        await run_all([job(1, fail=True), job(2, delay=1.0), job(3, delay=1.0)], limit=3, timeout=5)
    except* ValueError as group:
        caught = [str(error) for error in group.exceptions]
    assert caught == ["job 1 failed"], caught
    assert finished == [], finished  # 遅い2つは取り消された

    # 3. 制限時間: 過ぎたら TimeoutError（ExceptionGroup ではない）
    try:
        await run_all([job(1, delay=1.0)], limit=1, timeout=0.05)
        raise AssertionError("TimeoutError が出ていません")
    except TimeoutError:
        pass

    # 4. 失敗を集めて最後まで: 成功と失敗が入力の順で並ぶ
    settled = await run_settled([job(1), job(2, fail=True), job(3)], limit=2)
    assert settled[0] == 10 and settled[2] == 30, settled
    assert isinstance(settled[1], ValueError), settled


if __name__ == "__main__":
    asyncio.run(_self_test())
    print("OK")
