// title: 同じキーへの同時の読み込みを1回にまとめる、期限つきの非同期キャッシュ
// tags: cache, single-flight, cache stampede, async, ConcurrentDictionary, Lazy, TimeProvider, WaitAsync, TTL
// version: C# 14 / .NET 10
// added: 2026-12-26
// 用途: 期限が切れた瞬間に同じ問い合わせが DB や外部 API へ殺到する「キャッシュスタンピード」を防ぐ。同じキーの読み込みは常に1本だけ走り、ほかの呼び出しはその結果を待つ。失敗は覚えず、次の呼び出しでやり直す。
// 使い方: new SingleFlightCache<キー, 値>(読み込む関数, 期限) を1つ作って共有し、await cache.GetAsync(key, ct) で取り出す。期限切れの項目は次に同じキーを引いたときに消えるので、キーの種類が増え続ける用途には向かない。単体実行（dotnet run single-flight-cache.cs）で動作確認できる。
using System.Collections.Concurrent;

var clock = new ManualClock();
var ttl = TimeSpan.FromMinutes(5);

// 1. 同時に100件来ても、読み込みは1回だけ
var calls = 0;
var gate = new TaskCompletionSource();
var cache = new SingleFlightCache<string, int>(async key =>
{
    var number = Interlocked.Increment(ref calls);
    await gate.Task;
    return number;
}, ttl, clock);
var waiting = new Task<int>[100];
Parallel.For(0, waiting.Length, index => waiting[index] = cache.GetAsync("user:1")); // 100件とも、読み込みが終わる前に呼び終える

// 2. 待つのをやめた呼び出しがいても、読み込みとほかの呼び出しには影響しない
using (var cancel = new CancellationTokenSource())
{
    var impatient = cache.GetAsync("user:1", cancel.Token);
    cancel.Cancel();
    Check(await Throws<OperationCanceledException>(impatient), "待つのをやめられる");
}
gate.SetResult();
var values = await Task.WhenAll(waiting);
Check(calls == 1 && values.All(value => value == 1), "読み込みは1回だけ");

// 3. 期限の手前では覚えた値を返し、期限が来たら読み直す（時計を手で進めるので、試験は待たない）
clock.Advance(ttl - TimeSpan.FromTicks(1));
Check(await cache.GetAsync("user:1") == 1, "期限の手前では読み直さない");
clock.Advance(TimeSpan.FromTicks(1));
Check(await cache.GetAsync("user:1") == 2, "期限が来たら読み直す");
Check(await cache.GetAsync("user:2") == 3, "別のキーは別に読み込む");

// 4. 失敗は覚えない
var attempts = 0;
var flaky = new SingleFlightCache<string, string>(
    key => ++attempts == 1 ? throw new IOException("一時的な失敗") : Task.FromResult("成功"), ttl, clock);
Check(await Throws<IOException>(flaky.GetAsync("a")), "失敗は呼び出し側に伝わる");
Check(await flaky.GetAsync("a") == "成功" && attempts == 2, "次の呼び出しでやり直す");

Console.WriteLine("OK");

static void Check(bool ok, string name)
{
    if (!ok) throw new InvalidOperationException($"失敗: {name}");
}

static async Task<bool> Throws<TException>(Task task) where TException : Exception
{
    try { await task; return false; }
    catch (TException) { return true; }
}

public sealed class SingleFlightCache<TKey, TValue>(Func<TKey, Task<TValue>> load, TimeSpan ttl, TimeProvider? timeProvider = null)
    where TKey : notnull
{
    private readonly ConcurrentDictionary<TKey, Entry> entries = new();
    private readonly TimeProvider time = timeProvider ?? TimeProvider.System;

    public Task<TValue> GetAsync(TKey key, CancellationToken cancellationToken = default)
    {
        while (true)
        {
            // GetOrAdd は同時に呼ばれると Entry を余分に作ることがある。Lazy で包むので、読み込みが始まるのは登録された1つだけ
            var entry = entries.GetOrAdd(key, k => new Entry(self => LoadAsync(k, self)));
            var task = entry.Value.Value;
            var expired = task.IsCompletedSuccessfully && time.GetElapsedTime(entry.LoadedAt) >= ttl;
            // WaitAsync は「待つこと」だけを取り消す。共有している読み込み自体は止めない
            if (!expired) return task.WaitAsync(cancellationToken);
            // キーと Entry の両方が一致するときだけ消す。ほかの呼び出しが入れ直した新しい Entry は消さない
            entries.TryRemove(KeyValuePair.Create(key, entry));
        }
    }

    private async Task<TValue> LoadAsync(TKey key, Entry entry)
    {
        try
        {
            var value = await load(key).ConfigureAwait(false);
            entry.LoadedAt = time.GetTimestamp();
            return value;
        }
        catch
        {
            entries.TryRemove(KeyValuePair.Create(key, entry));
            throw;
        }
    }

    private sealed class Entry
    {
        public Entry(Func<Entry, Task<TValue>> start) => Value = new(() => start(this));
        public Lazy<Task<TValue>> Value { get; }
        public long LoadedAt { get; set; }
    }
}

/// <summary>手で進める時計。TimeProvider を受け取る形にしておくと、期限の試験で実際に待たなくてよい。</summary>
public sealed class ManualClock : TimeProvider
{
    private long ticks;
    public override long TimestampFrequency => TimeSpan.TicksPerSecond;
    public override long GetTimestamp() => Interlocked.Read(ref ticks);
    public void Advance(TimeSpan by) => Interlocked.Add(ref ticks, by.Ticks);
}
