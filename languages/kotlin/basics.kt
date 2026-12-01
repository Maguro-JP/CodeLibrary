// Kotlin basics (2.2). Run: kotlinc basics.kt -include-runtime -d basics.jar && java -jar basics.jar

// 1. data class: equals / toString / copy を自動生成
data class Item(val title: String, val price: Int) {
    fun withTax(): Int = price * 110 / 100
}

// 2. sealed interface: when の分岐漏れをコンパイラが検出
sealed interface Shape
data class Circle(val r: Double) : Shape
data class Rect(val w: Double, val h: Double) : Shape

fun area(s: Shape): Double = when (s) {
    is Circle -> Math.PI * s.r * s.r // is で判定すると自動でキャスト (スマートキャスト)
    is Rect -> s.w * s.h
}

// 3. 拡張関数: 既存の型にメソッドを足す
fun String.shout(): String = uppercase() + "!"

// 4. Generics
fun <T : Comparable<T>> largest(xs: List<T>): T? = xs.maxOrNull()

// 5. Class (private set で外からの書き換えを防ぐ)
class Account(private val owner: String) {
    var balance = 0
        private set
    fun deposit(n: Int) = apply { balance += n }
    val label get() = "$owner:$balance"
}

fun main() {
    // 6. val は再代入不可、var は可。基本は val
    val name = "Ada"
    var count = 0
    count++
    check("$name:$count" == "Ada:1")

    // 7. Null 安全: String? だけが null を持てる
    val nick: String? = null
    check(nick?.length == null && (nick ?: "none") == "none")

    // 8. Collections (listOf は読み取り専用)
    val nums = listOf(3, 1, 2)
    check(nums.sorted() == listOf(1, 2, 3))
    check(nums.map { it * it }.sum() == 14)          // it は引数が1つのラムダの暗黙名
    check(nums.groupBy { if (it % 2 == 0) "even" else "odd" }["odd"]!!.size == 2)
    val stock = mutableMapOf("pen" to 5)
    stock["ink"] = stock.getOrDefault("ink", 0) + 2
    check(stock["ink"] == 2)

    // 9. when は式として値を返す
    val size = when (nums.size) { 0 -> "empty"; in 1..3 -> "small"; else -> "large" }
    check(size == "small")

    // 10. for と範囲
    var sum = 0
    for (i in 0 until 4) sum += i
    check(sum == 6)

    // 11. 定義した型と関数を使う
    val item = Item("pen", 100)
    check(item.withTax() == 110 && item.copy(price = 80).price == 80)
    check(area(Rect(2.0, 3.0)) == 6.0)
    check("hi".shout() == "HI!")
    check(largest(nums) == 3 && largest(emptyList<Int>()) == null)
    check(Account("Ada").deposit(5).label == "Ada:5")

    // 12. 例外 / runCatching で Result として扱う
    val parsed = runCatching { "x".toInt() }
    check(parsed.isFailure)
    check("42".toIntOrNull() == 42 && "x".toIntOrNull() == null) // 例外を使わない変換

    println("OK")
}
