// title: std::expected で、例外を使わずに失敗の理由つきで処理をつなぐ
// tags: expected, error-handling, and_then, transform, or_else, transform_error, from_chars, monadic
// version: C++23（GCC 13 で確認）
// added: 2026-12-24
// 用途: 設定や入力の読み取りのように「失敗が普通に起こる」処理を、例外なしで書く。戻り値の型に失敗の理由が入るので、呼ぶ側は見落としにくい。and_then でつなぐと、途中で失敗した時点で残りは飛ばされ、最初の理由がそのまま届く。
// 使い方: 失敗しうる関数の戻り値を std::expected<値, ConfigError> にし、失敗は std::unexpected(...) で返す。呼ぶ側は .and_then(次の処理) でつなぎ、最後に if (result) で確かめて *result か result.error() を使う。単体実行（g++ -std=c++23 expected-pipeline.cpp && ./a.out）で動作確認できる。
#include <charconv>
#include <expected>
#include <iostream>
#include <map>
#include <string>
#include <string_view>
#include <system_error>

enum class Reason { missing, not_a_number, out_of_range };

struct ConfigError {
    Reason reason;
    std::string key;
    std::string detail;
    bool operator==(const ConfigError&) const = default;
};

template <class T>
using Result = std::expected<T, ConfigError>;

using Settings = std::map<std::string, std::string, std::less<>>;

// 1段目: 値を探す
Result<std::string> find_value(const Settings& settings, std::string_view key) {
    const auto it = settings.find(key);
    if (it == settings.end()) {
        return std::unexpected(ConfigError{Reason::missing, std::string(key), "設定がありません"});
    }
    return it->second;
}

// 2段目: 整数に直す。std::stoi と違い、例外を投げず、"80abc" のような余りも見逃さない
Result<int> parse_int(std::string_view key, std::string_view text) {
    int value = 0;
    const char* const end = text.data() + text.size();
    const auto [stopped, code] = std::from_chars(text.data(), end, value);
    if (code == std::errc::result_out_of_range) {
        return std::unexpected(ConfigError{Reason::out_of_range, std::string(key), std::string(text)});
    }
    if (code != std::errc{} || stopped != end) {
        return std::unexpected(ConfigError{Reason::not_a_number, std::string(key), std::string(text)});
    }
    return value;
}

// 3段目: 範囲を確かめる
Result<int> check_range(std::string_view key, int value, int low, int high) {
    if (value < low || value > high) {
        return std::unexpected(ConfigError{Reason::out_of_range, std::string(key), std::to_string(value)});
    }
    return value;
}

// 3つをつなぐ。and_then は「成功したときだけ、失敗しうる次の処理へ進む」
Result<int> read_int(const Settings& settings, std::string_view key, int low, int high) {
    return find_value(settings, key)
        .and_then([&](const std::string& text) { return parse_int(key, text); })
        .and_then([&](int value) { return check_range(key, value, low, high); });
}

// 無いときだけ既定値にする。書き間違いまで既定値で隠さないよう、ほかの失敗はそのまま返す
Result<int> read_int_or(const Settings& settings, std::string_view key, int low, int high, int fallback) {
    return read_int(settings, key, low, high).or_else([&](const ConfigError& error) -> Result<int> {
        if (error.reason == Reason::missing) return fallback;
        return std::unexpected(error);
    });
}

// ---- 自己検証。assert は -DNDEBUG で消えるので使わない ----
int failures = 0;
void check(bool ok, std::string_view name) {
    if (ok) return;
    ++failures;
    std::cerr << "失敗: " << name << '\n';
}

int main() {
    const Settings settings{
        {"port", "8080"}, {"typo", "80abc"}, {"empty", ""}, {"huge", "99999999999"}, {"zero", "0"}, {"max", "65535"}};
    const auto port = [&](std::string_view key) { return read_int(settings, key, 1, 65535); };
    const auto fails_with = [&](std::string_view key, Reason reason) {
        const auto result = port(key);
        return !result && result.error().reason == reason && result.error().key == key;
    };

    check(port("port") == 8080, "読み取れる");
    check(port("max") == 65535, "上限ちょうどは通る");
    check(fails_with("nothing", Reason::missing), "無い設定");
    check(fails_with("typo", Reason::not_a_number), "数字のあとに余りがある");
    check(fails_with("empty", Reason::not_a_number), "空の値");
    check(fails_with("huge", Reason::out_of_range), "int に入らない");
    check(fails_with("zero", Reason::out_of_range), "範囲の外");

    // 失敗したら、後ろの処理は呼ばれない
    bool called = false;
    const auto skipped = port("typo").and_then([&](int value) -> Result<int> { called = true; return value; });
    check(!called && !skipped, "失敗のあとの処理は飛ばされる");

    // 既定値は「無い」ときだけ使う
    check(read_int_or(settings, "nothing", 1, 65535, 3000) == 3000, "無ければ既定値");
    check(!read_int_or(settings, "typo", 1, 65535, 3000), "書き間違いは既定値で隠さない");

    // transform は「失敗しない変換」、transform_error は「失敗の理由だけを変換」（例: 画面に出す文）
    const auto message = [](const ConfigError& error) { return error.key + ": " + error.detail; };
    const auto url = port("port")
        .transform([](int value) { return "http://localhost:" + std::to_string(value); })
        .transform_error(message);
    check(url == "http://localhost:8080", "transform");
    const auto text = port("typo").transform_error(message);
    check(!text && text.error() == "typo: 80abc", "transform_error");

    if (failures > 0) return 1;
    std::cout << "OK\n";
}
