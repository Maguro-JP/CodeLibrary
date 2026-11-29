// C# basics (C# 14 / .NET 10). Run: dotnet run basics.cs  (.NET 10 は1ファイルを直接実行できる)
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

static void Check(bool c, string m) { if (!c) throw new Exception(m); }

// 1. Variables: var で型推論。string? は null を許す型 (nullable 参照型)
var name = "Ada";
int age = 36;
string? nick = null;
Check($"{name}:{age}" == "Ada:36", "interpolation");
Check((nick ?? "none") == "none" && nick?.Length is null, "null handling");

// 2. Collections (コレクション式 [ ] は C# 12+)
List<int> nums = [3, 1, 2];
var stock = new Dictionary<string, int> { ["pen"] = 5 };
Check(stock.TryGetValue("ink", out _) == false, "dictionary");

// 3. LINQ: コレクションに対する宣言的な問い合わせ
var sorted = nums.Order().ToList();
var sumSq = nums.Select(n => n * n).Sum();
Check(sorted.SequenceEqual([1, 2, 3]) && sumSq == 14, "linq");
Check(nums.Where(n => n % 2 == 1).Count() == 2, "where");

// 4. Control flow
var total = 0;
foreach (var n in nums) { if (n % 2 == 0) continue; total += n; }
Check(total == 4, "foreach");

// 5. record と with 式 (不変データのコピーを一部だけ変えて作る)
var item = new Item("pen", 100);
var cheaper = item with { Price = 80 };
Check(item.WithTax() == 110 && cheaper.Price == 80 && item == new Item("pen", 100), "record");

// 6. switch 式とパターンマッチ
Check(Area(new Rect(2, 3)) == 6.0, "switch");
Check(Describe(-5) == "negative" && Describe("hi") == "string(2)", "patterns");

// 7. Generics
Check(Largest(nums) == 3, "generics");

// 8. Class with primary constructor (C# 12+)
var acc = new Account("Ada");
acc.Deposit(5);
Check(acc.Label == "Ada:5", "class");

// 9. Exceptions
try { int.Parse("x"); Check(false, "unreachable"); }
catch (FormatException) { /* expected */ }

// 10. async / await
var results = await Task.WhenAll(Task.FromResult(1), Task.Run(() => 2));
Check(results.Sum() == 3, "async");

Console.WriteLine("OK");

static double Area(Shape s) => s switch
{
    Circle c => Math.PI * c.R * c.R,
    Rect(var w, var h) => w * h, // record の分解
    _ => throw new ArgumentException(),
};

static string Describe(object o) => o switch
{
    int i when i < 0 => "negative",
    int => "int",
    string { Length: var len } => $"string({len})",
    _ => "other",
};

static T Largest<T>(IEnumerable<T> xs) where T : IComparable<T> => xs.Max()!;

record Item(string Title, int Price) { public int WithTax() => Price * 110 / 100; }
abstract record Shape;
record Circle(double R) : Shape;
record Rect(double W, double H) : Shape;

class Account(string owner)
{
    public int Balance { get; private set; }
    public void Deposit(int n) => Balance += n;
    public string Label => $"{owner}:{Balance}";
}
