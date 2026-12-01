// C++ basics (C++23). Run: g++ -std=c++23 -Wall -Wextra basics.cpp -o basics && ./basics
#include <algorithm>
#include <cassert>
#include <iostream>
#include <map>
#include <memory>
#include <numeric>
#include <optional>
#include <ranges>
#include <stdexcept>
#include <string>
#include <variant>
#include <vector>

// 1. struct + member function
struct Item {
    std::string title;
    int price;
    [[nodiscard]] int withTax() const { return price * 110 / 100; }
};

// 2. Class with RAII (コンストラクタで取得、デストラクタで解放 → 解放忘れを防ぐ)
class Counter {
public:
    explicit Counter(int start = 0) : value_(start) {}
    Counter& inc() { ++value_; return *this; }
    [[nodiscard]] int value() const { return value_; }
private:
    int value_;
};

// 3. Template (ジェネリクス) + concept (C++20: 型の条件)
template <typename T>
    requires std::totally_ordered<T>
std::optional<T> largest(const std::vector<T>& xs) {
    if (xs.empty()) return std::nullopt;
    return *std::ranges::max_element(xs);
}

// 4. variant + visit (型安全な union)
struct Circle { double r; };
struct Rect { double w, h; };
using Shape = std::variant<Circle, Rect>;
double area(const Shape& s) {
    struct Visitor {
        double operator()(const Circle& c) const { return 3.14159 * c.r * c.r; }
        double operator()(const Rect& r) const { return r.w * r.h; }
    };
    return std::visit(Visitor{}, s);
}

int main() {
    // 5. auto: 型推論
    auto name = std::string{"Ada"};
    const int age = 36;
    assert(name + ":" + std::to_string(age) == "Ada:36");

    // 6. vector と範囲 for
    std::vector<int> nums{3, 1, 2};
    int sum = 0;
    for (int n : nums) sum += n;
    assert(sum == 6 && std::accumulate(nums.begin(), nums.end(), 0) == 6);

    // 7. ranges (C++20): パイプでつなぐ
    auto squares = nums | std::views::transform([](int n) { return n * n; });
    assert(std::ranges::fold_left(squares, 0, std::plus{}) == 14); // fold_left は C++23

    auto sorted = nums;
    std::ranges::sort(sorted);
    assert((sorted == std::vector<int>{1, 2, 3}));

    // 8. map
    std::map<std::string, int> stock{{"pen", 5}};
    stock["ink"] += 2;                  // 無いキーは 0 で作られる
    assert(stock.contains("ink"));      // contains は C++20

    // 9. 参照 (&) で渡すとコピーしない
    auto& first = nums[0];
    first = 10;
    assert(nums[0] == 10);

    // 10. スマートポインタ: new/delete を直接書かない
    auto item = std::make_unique<Item>(Item{"pen", 100});
    assert(item->withTax() == 110);

    // 11. 定義したクラス・テンプレート・variant を使う
    assert(Counter{}.inc().inc().value() == 2);
    assert(largest(nums).value() == 10 && !largest(std::vector<int>{}).has_value());
    assert(area(Rect{2, 3}) == 6.0);

    // 12. 例外
    try {
        (void)std::stoi("x");
        assert(false);
    } catch (const std::invalid_argument&) { /* expected */ }

    std::cout << "OK\n";
}
