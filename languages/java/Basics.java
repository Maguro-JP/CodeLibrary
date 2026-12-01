// Java basics (21 LTS). Run: java Basics.java  (単一ファイルは javac 不要)
import java.util.*;
import java.util.stream.*;

public class Basics {
    static void check(boolean c, String m) { if (!c) throw new AssertionError(m); }

    // 1. record: 不変のデータクラス (getter/equals/toString 自動生成)
    record Item(String title, int price) {
        int withTax() { return price * 110 / 100; }
    }

    // 2. sealed interface + record で「閉じた型の集合」を表す
    sealed interface Shape permits Circle, Rect {}
    record Circle(double r) implements Shape {}
    record Rect(double w, double h) implements Shape {}

    // 3. switch のパターンマッチ (21)
    static double area(Shape s) {
        return switch (s) {
            case Circle c -> Math.PI * c.r() * c.r();
            case Rect(double w, double h) -> w * h; // record 分解
        };
    }

    // 4. Generics
    static <T extends Comparable<T>> Optional<T> max(List<T> xs) {
        return xs.stream().max(Comparator.naturalOrder());
    }

    // 5. Functional interface (ラムダを受け取る型)
    interface Greeter { String greet(String who); }

    public static void main(String[] args) {
        // 6. var: 型推論 (ローカル変数のみ)
        var name = "Ada";
        int age = 36;
        check((name + ":" + age).equals("Ada:36"), "concat");
        // 文字列比較は == ではなく equals
        check(new String("a").equals("a"), "equals");

        // 7. Collections (List.of は不変)
        var nums = List.of(3, 1, 2);
        var sorted = nums.stream().sorted().toList();
        check(sorted.equals(List.of(1, 2, 3)), "sort");

        var stock = new HashMap<String, Integer>();
        stock.merge("pen", 5, Integer::sum);
        check(stock.getOrDefault("ink", 0) == 0, "map");

        // 8. Streams
        int sumSq = nums.stream().mapToInt(n -> n * n).sum();
        check(sumSq == 14, "stream");
        var byParity = nums.stream().collect(Collectors.groupingBy(n -> n % 2 == 0 ? "even" : "odd"));
        check(byParity.get("odd").size() == 2, "groupingBy");

        // 9. 定義した record / switch / generics を使う
        check(new Item("pen", 100).withTax() == 110, "record");
        check(area(new Rect(2, 3)) == 6.0, "switch pattern");
        check(max(nums).orElseThrow() == 3, "generics");

        // 10. Lambda + functional interface
        Greeter g = who -> "Hello, " + who + "!";
        check(g.greet("Bob").equals("Hello, Bob!"), "lambda");

        // 11. Text block
        String json = """
            {"name": "Ada"}
            """;
        check(json.contains("Ada"), "text block");

        // 12. Exceptions
        try { Integer.parseInt("x"); check(false, "unreachable"); }
        catch (NumberFormatException e) { /* expected */ }

        System.out.println("OK");
    }
}
