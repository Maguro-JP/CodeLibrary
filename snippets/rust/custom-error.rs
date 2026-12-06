// title: 独自エラー型と ? 演算子（外部クレート無しで、原因をたどれるエラーを作る）
// tags: error-handling, custom-error, question-mark, From, std::error::Error, source
// version: Rust 1.85+ (edition 2024)
// added: 2026-12-06
// 用途: 複数の種類の失敗（入出力、数値の変換、業務上の決まり違反）を1つの enum にまとめ、? 演算子で呼び出し元へ伝える。thiserror や anyhow を入れずに、標準ライブラリだけで書く形。
// 使い方: enum ConfigError を自分の失敗の種類に書き換え、Display、Error、From を同じ形で実装する。関数は Result<T, ConfigError> を返し、中では ? を使う。単体実行（rustc --edition 2024 custom-error.rs && ./custom-error）で動作確認できる。
use std::error::Error;
use std::fmt;
use std::num::ParseIntError;

/// 設定の読み込みで起こる失敗。呼び出し側が match で種類ごとに対処できるよう、enum にする。
#[derive(Debug)]
enum ConfigError {
    /// 入出力の失敗。元のエラーを持っておき、source() でたどれるようにする。
    Io(std::io::Error),
    /// 数値に変換できない。どのキーで失敗したかを一緒に持つ（元のエラーだけでは場所が分からないため）。
    InvalidNumber { key: String, source: ParseIntError },
    /// 必要なキーが無い。
    MissingKey(String),
    /// 値が決めた範囲の外にある。
    OutOfRange { key: String, value: u32, max: u32 },
}

// Display は「人が読む1行」。原因のエラーの文はここに混ぜず、source() に任せる（二重に表示されるのを避けるため）。
impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ConfigError::Io(_) => write!(f, "設定を読めませんでした"),
            ConfigError::InvalidNumber { key, .. } => write!(f, "{key} の値が数値ではありません"),
            ConfigError::MissingKey(key) => write!(f, "{key} がありません"),
            ConfigError::OutOfRange { key, value, max } => {
                write!(f, "{key} の値 {value} は上限 {max} を超えています")
            }
        }
    }
}

// Error を実装すると、Box<dyn Error> に入れたり、source() で原因をたどったりできる。
impl Error for ConfigError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            ConfigError::Io(source) => Some(source),
            ConfigError::InvalidNumber { source, .. } => Some(source),
            ConfigError::MissingKey(_) | ConfigError::OutOfRange { .. } => None,
        }
    }
}

// From を実装すると、? 演算子が std::io::Error を ConfigError に自動で変換する。
impl From<std::io::Error> for ConfigError {
    fn from(source: std::io::Error) -> Self {
        ConfigError::Io(source)
    }
}

/// "key=value" の行から、key の値を探す。
fn find_value<'a>(text: &'a str, key: &str) -> Result<&'a str, ConfigError> {
    text.lines()
        .filter_map(|line| line.split_once('='))
        .find(|(name, _)| name.trim() == key)
        .map(|(_, value)| value.trim())
        // Option を Result に変える。無いときのエラーをここで作る
        .ok_or_else(|| ConfigError::MissingKey(key.to_string()))
}

/// key の値を、上限つきの数値として読む。
fn read_number(text: &str, key: &str, max: u32) -> Result<u32, ConfigError> {
    let raw = find_value(text, key)?;
    // 追加の情報（どのキーか）を付けたいときは、From ではなく map_err でその場で包む
    let value: u32 = raw
        .parse()
        .map_err(|source| ConfigError::InvalidNumber { key: key.to_string(), source })?;
    if value > max {
        return Err(ConfigError::OutOfRange { key: key.to_string(), value, max });
    }
    Ok(value)
}

/// 読み込み元（ファイル、ネットワークなど）から設定を読み、ポート番号を返す。
fn load_port(mut reader: impl std::io::Read) -> Result<u32, ConfigError> {
    let mut text = String::new();
    // ここの ? は、From<std::io::Error> の実装を使って ConfigError::Io に変換する
    reader.read_to_string(&mut text)?;
    read_number(&text, "port", 65535)
}

/// エラーと、その原因を順にたどって1行にする（ログに出すときの形）。
fn describe(error: &dyn Error) -> String {
    let mut message = error.to_string();
    let mut current = error.source();
    while let Some(cause) = current {
        message.push_str(&format!(" (原因: {cause})"));
        current = cause.source();
    }
    message
}

/// 必ず失敗する読み込み元。入出力の失敗を再現するために使う。
struct BrokenReader;

impl std::io::Read for BrokenReader {
    fn read(&mut self, _buffer: &mut [u8]) -> std::io::Result<usize> {
        Err(std::io::Error::new(std::io::ErrorKind::PermissionDenied, "permission denied"))
    }
}

// main が Result を返すと、main の中でも ? が使える。Box<dyn Error> は、Error を実装した型なら何でも入る。
fn main() -> Result<(), Box<dyn Error>> {
    // 成功
    assert_eq!(load_port("host = localhost\nport = 8080\n".as_bytes())?, 8080);

    // キーが無い
    let error = load_port("host = localhost\n".as_bytes()).unwrap_err();
    assert!(matches!(&error, ConfigError::MissingKey(key) if key == "port"));
    assert_eq!(error.to_string(), "port がありません");
    assert!(error.source().is_none());

    // 数値ではない。map_err で付けたキーの名前と、元のエラーの両方が残る
    let error = load_port("port = eighty\n".as_bytes()).unwrap_err();
    assert!(matches!(&error, ConfigError::InvalidNumber { key, .. } if key == "port"));
    assert!(error.source().is_some());
    assert_eq!(describe(&error), "port の値が数値ではありません (原因: invalid digit found in string)");

    // 範囲の外
    let error = load_port("port = 70000\n".as_bytes()).unwrap_err();
    assert!(matches!(error, ConfigError::OutOfRange { value: 70000, max: 65535, .. }));

    // 入出力の失敗。? が From を使って変換している
    let error = load_port(BrokenReader).unwrap_err();
    assert!(matches!(error, ConfigError::Io(_)));
    assert_eq!(describe(&error), "設定を読めませんでした (原因: permission denied)");

    // 呼び出し側は、種類ごとに対処を分けられる
    let port = match load_port("host = localhost\n".as_bytes()) {
        Ok(port) => port,
        Err(ConfigError::MissingKey(_)) => 3000, // 無ければ既定値
        Err(other) => return Err(other.into()),  // それ以外は上へ伝える
    };
    assert_eq!(port, 3000);

    println!("OK");
    Ok(())
}
