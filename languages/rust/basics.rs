// Rust basics (edition 2024). Run: rustc --edition 2024 basics.rs && ./basics
use std::collections::HashMap;
use std::fmt;

// 1. Struct + impl
#[derive(Debug, Clone, PartialEq)]
struct Item {
    title: String,
    price: u32,
}

impl Item {
    fn new(title: &str, price: u32) -> Self {
        Self { title: title.to_string(), price }
    }
    fn with_tax(&self) -> u32 {
        self.price * 110 / 100
    }
}

// 2. Trait (共通の振る舞い)
impl fmt::Display for Item {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}({})", self.title, self.price)
    }
}

// 3. Enum with data + match (分岐漏れはコンパイルエラー)
enum Shape {
    Circle(f64),
    Rect { w: f64, h: f64 },
}
fn area(s: &Shape) -> f64 {
    match s {
        Shape::Circle(r) => std::f64::consts::PI * r * r,
        Shape::Rect { w, h } => w * h,
    }
}

// 4. Result + ? 演算子 (エラーを呼び出し元へ伝播)
fn parse_sum(a: &str, b: &str) -> Result<i32, std::num::ParseIntError> {
    Ok(a.parse::<i32>()? + b.parse::<i32>()?)
}

// 5. Generics with trait bound
fn largest<T: PartialOrd + Copy>(xs: &[T]) -> Option<T> {
    let mut it = xs.iter().copied();
    let mut max = it.next()?;
    for x in it {
        if x > max {
            max = x;
        }
    }
    Some(max)
}

fn main() {
    // 6. Variables: 既定で不変。変更するなら mut
    let name = "Ada";
    let mut count = 0;
    count += 1;
    assert_eq!(format!("{name}:{count}"), "Ada:1");

    // 7. Ownership & borrowing (所有権: 値の持ち主は1人。& で借りる)
    let s = String::from("hi");
    let len = calc_len(&s); // 借用なので s はこの後も使える
    assert_eq!(len, 2);
    let moved = s; // 所有権が移動。以降 s は使えない
    assert_eq!(moved, "hi");

    // 8. Vec & iterators
    let nums = vec![3, 1, 2];
    let squares: Vec<i32> = nums.iter().map(|n| n * n).collect();
    assert_eq!(squares, vec![9, 1, 4]);
    assert_eq!(nums.iter().sum::<i32>(), 6);

    // 9. HashMap
    let mut stock: HashMap<&str, u32> = HashMap::new();
    *stock.entry("pen").or_insert(0) += 5;
    assert_eq!(stock.get("pen"), Some(&5));

    // 10. Option (null の代わり)
    assert_eq!(stock.get("ink").copied().unwrap_or(0), 0);
    if let Some(v) = largest(&nums) {
        assert_eq!(v, 3);
    }

    // 11. 定義した型と関数を使う
    let item = Item::new("pen", 100);
    assert_eq!(item.with_tax(), 110);
    assert_eq!(item.to_string(), "pen(100)");

    assert_eq!(area(&Shape::Rect { w: 2.0, h: 3.0 }), 6.0);
    assert!(area(&Shape::Circle(1.0)) > 3.14);

    assert_eq!(parse_sum("1", "2"), Ok(3));
    assert!(parse_sum("1", "x").is_err());

    println!("OK");
}

fn calc_len(s: &str) -> usize {
    s.len()
}
