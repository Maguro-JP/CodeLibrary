// title: トークンバケットによるレート制限（待ち時間つきの判定、compareAndSet で同時実行に対応）
// tags: rate-limit, token-bucket, throttling, concurrency, sealed, record-pattern, virtual-threads
// version: Java 21+
// added: 2026-12-28
// 用途: API の呼び出しや重い処理を「1秒あたり N 回まで、瞬間的には M 回まで」に抑える。断るときは「あと何ミリ秒で通るか」を返すので、HTTP 429 の Retry-After や、呼び出し側の待ち時間にそのまま使える。
// 使い方: var bucket = new TokenBucket(10, 5.0);  // 最大10回ぶん溜まり、1秒に5回ぶん回復する
//         switch (bucket.tryAcquire()) { case Allowed a -> 実行; case Denied(Duration wait) -> wait だけ待つか断る; }
//         単体実行（java token-bucket.java）で動作確認できる。
// 設計の要点:
//   - 状態（残りのトークンと最後に見た時刻）を1つの record にまとめ、AtomicReference の compareAndSet で丸ごと差し替える。
//     ロックを使わないので、仮想スレッドが大量に同時に呼んでも、スレッドを止めずに正しい数だけ通す。
//   - 判定の結果は sealed interface にして、switch で「通った」「断られた」の両方を書かないとコンパイルできないようにする。
//   - 時計を引数で渡せる（テストで時間を進められる。実際に sleep しない）。
import java.time.Duration;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.LongSupplier;

// 単一ファイルの実行（java ファイル名）は、最初に書いたクラスの main を呼ぶので、動作確認を先頭に置く
public class TokenBucketDemo {
    static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }

    static boolean allowed(Decision decision) {
        return decision instanceof Allowed;
    }

    public static void main(String[] args) throws Exception {
        // 1. 溜まっている分だけ通り、使い切ると待ち時間つきで断られる
        AtomicLong clock = new AtomicLong(1_000);
        TokenBucket bucket = new TokenBucket(5, 2.0, clock::get); // 最大5、1秒に2回復
        for (int i = 0; i < 5; i++) check(allowed(bucket.tryAcquire()), "burst " + i);
        Decision sixth = bucket.tryAcquire();
        String message = switch (sixth) {
            case Allowed a -> "allowed";
            case Denied(Duration wait) -> "retry after " + wait.toMillis() + " ms";
        };
        check(message.equals("retry after 500 ms"), message);

        // 2. 断られても状態は変わらない。待ち時間が過ぎれば通る
        clock.addAndGet(Duration.ofMillis(499).toNanos());
        check(!allowed(bucket.tryAcquire()), "1 ms early");
        clock.addAndGet(Duration.ofMillis(1).toNanos());
        check(allowed(bucket.tryAcquire()), "after the wait");

        // 3. 長く放置しても、capacity より多くは溜まらない
        clock.addAndGet(Duration.ofHours(1).toNanos());
        check(bucket.tryAcquire(5) instanceof Allowed(double remaining) && remaining == 0.0, "capped at capacity");
        check(bucket.tryAcquire() instanceof Denied, "empty after taking all");

        // 4. まとめ取りは、足りなければ1つも減らさない
        clock.addAndGet(Duration.ofSeconds(1).toNanos()); // 2回復
        check(bucket.tryAcquire(3) instanceof Denied(Duration wait) && wait.toMillis() == 500, "needs one more token");
        check(allowed(bucket.tryAcquire(2)), "the two tokens are still there");

        // 5. 仮想スレッド 2,000 本が同時に呼んでも、通るのはちょうど capacity 回
        TokenBucket shared = new TokenBucket(100, 1.0, () -> 0L); // 時計を止めて、回復させない
        AtomicInteger passed = new AtomicInteger();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 2_000; i++) {
                executor.submit(() -> { if (allowed(shared.tryAcquire())) passed.incrementAndGet(); });
            }
        } // close() が全タスクの終了を待つ
        check(passed.get() == 100, "passed " + passed.get());

        // 6. 誤った引数は、その場で知らせる
        for (Runnable bad : new Runnable[] {
            () -> new TokenBucket(0, 1.0),
            () -> new TokenBucket(1, 0.0),
            () -> new TokenBucket(1, Double.NaN),
            () -> new TokenBucket(5, 1.0).tryAcquire(6),
            () -> new TokenBucket(5, 1.0).tryAcquire(0),
        }) {
            try {
                bad.run();
                throw new AssertionError("expected IllegalArgumentException");
            } catch (IllegalArgumentException expected) {
                // 期待どおり
            }
        }

        System.out.println("OK");
    }
}

/** 判定の結果。通ったか、断られたか（断られたときは、通るまでの待ち時間を持つ）。 */
sealed interface Decision permits Allowed, Denied {}
record Allowed(double remaining) implements Decision {}
record Denied(Duration retryAfter) implements Decision {}

final class TokenBucket {
    /** ある時点の状態。変更せず、新しい値を作って差し替える。 */
    private record State(double tokens, long atNanos) {}

    private final double capacity;
    private final double tokensPerNano;
    private final LongSupplier nanoClock;
    private final AtomicReference<State> state;

    TokenBucket(int capacity, double refillPerSecond) {
        this(capacity, refillPerSecond, System::nanoTime);
    }

    TokenBucket(int capacity, double refillPerSecond, LongSupplier nanoClock) {
        if (capacity <= 0) throw new IllegalArgumentException("capacity must be positive: " + capacity);
        if (!(refillPerSecond > 0) || Double.isInfinite(refillPerSecond)) {
            throw new IllegalArgumentException("refillPerSecond must be positive and finite: " + refillPerSecond);
        }
        this.capacity = capacity;
        this.tokensPerNano = refillPerSecond / 1_000_000_000.0;
        this.nanoClock = nanoClock;
        this.state = new AtomicReference<>(new State(capacity, nanoClock.getAsLong())); // 満杯から始める
    }

    Decision tryAcquire() {
        return tryAcquire(1);
    }

    /** permits 回ぶんをまとめて取る。足りなければ1つも取らずに断る（半端に減らさない）。 */
    Decision tryAcquire(int permits) {
        if (permits <= 0 || permits > capacity) {
            // capacity を超える要求は、いくら待っても通らない。黙って断り続けず、呼び出しの誤りとして知らせる
            throw new IllegalArgumentException("permits must be between 1 and " + (int) capacity + ": " + permits);
        }
        while (true) {
            State current = state.get();
            long now = nanoClock.getAsLong();
            // 時計が戻ったように見えても（別スレッドが先に進めた場合）、トークンを減らさない
            long elapsed = Math.max(0, now - current.atNanos());
            double refilled = Math.min(capacity, current.tokens() + elapsed * tokensPerNano);
            if (refilled < permits) {
                long waitNanos = (long) Math.ceil((permits - refilled) / tokensPerNano);
                return new Denied(Duration.ofNanos(waitNanos));
            }
            State next = new State(refilled - permits, Math.max(now, current.atNanos()));
            if (state.compareAndSet(current, next)) return new Allowed(next.tokens());
            // ほかのスレッドが先に差し替えた。最新の状態で計算し直す
        }
    }
}
