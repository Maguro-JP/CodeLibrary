// title: os.Root によるパストラバーサル安全なファイルアクセス
// tags: security, filesystem, path-traversal, upload, os.Root
// version: Go 1.24+
// added: 2026-12-01
// 用途: 利用者が指定したパス（アップロード先、静的ファイル配信、展開先など）を、決めたディレクトリの外へ出さずに読み書きする。"../" や絶対パス、外を指すシンボリックリンクを OS レベルで拒否するため、文字列チェックの漏れが起きない。
// 使い方: s, err := OpenSafeStore("/var/app/data"); defer s.Close(); s.Write("user/a.txt", data); s.Read("user/a.txt")。単体実行（go run safe-root-fs.go）で動作確認できる。
package main

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

// SafeStore は os.Root を包み、ディレクトリ外へ出る操作をすべてエラーにする。
type SafeStore struct{ root *os.Root }

func OpenSafeStore(dir string) (*SafeStore, error) {
	r, err := os.OpenRoot(dir) // Go 1.24: openat 系でルート外への脱出を防ぐ
	if err != nil {
		return nil, err
	}
	return &SafeStore{root: r}, nil
}

func (s *SafeStore) Close() error { return s.root.Close() }

// Write は親ディレクトリを順に作ってから name に書き込む。
func (s *SafeStore) Write(name string, data []byte) error {
	if dir := filepath.Dir(name); dir != "." {
		if err := s.mkdirAll(dir); err != nil {
			return err
		}
	}
	f, err := s.root.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	_, werr := f.Write(data)
	return errors.Join(werr, f.Close())
}

func (s *SafeStore) Read(name string) ([]byte, error) {
	f, err := s.root.Open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	return io.ReadAll(f)
}

// mkdirAll は Root.Mkdir を1階層ずつ呼ぶ（各段でもルート外は拒否される）。
func (s *SafeStore) mkdirAll(dir string) error {
	if dir == "." || dir == string(filepath.Separator) {
		return nil
	}
	if err := s.mkdirAll(filepath.Dir(dir)); err != nil {
		return err
	}
	if err := s.root.Mkdir(dir, 0o755); err != nil && !errors.Is(err, os.ErrExist) {
		return err
	}
	return nil
}

func must(err error) {
	if err != nil {
		panic(err)
	}
}

func main() {
	base, err := os.MkdirTemp("", "saferoot")
	must(err)
	defer os.RemoveAll(base)
	inside := filepath.Join(base, "store")
	must(os.Mkdir(inside, 0o755))
	secret := filepath.Join(base, "secret.txt") // ルートの外にある秘密ファイル
	must(os.WriteFile(secret, []byte("TOP SECRET"), 0o600))
	// 外を指すシンボリックリンクを中に置く（攻撃者が仕込んだ想定）
	must(os.Symlink(secret, filepath.Join(inside, "evil-link")))
	must(os.Symlink(base, filepath.Join(inside, "evil-dir")))

	s, err := OpenSafeStore(inside)
	must(err)
	defer s.Close()

	// 1. 通常の読み書き（サブディレクトリ自動作成）
	must(s.Write("users/42/avatar.txt", []byte("hello")))
	got, err := s.Read("users/42/avatar.txt")
	must(err)
	if string(got) != "hello" {
		panic("読み戻した内容が違う")
	}
	// 中で完結する ".." は許可される
	if _, err := s.Read("users/42/../42/avatar.txt"); err != nil {
		panic("ルート内の .. が拒否された: " + err.Error())
	}

	// 2. 脱出の試みはすべて失敗すること
	attacks := []string{"../secret.txt", "users/../../secret.txt", secret, "evil-link", "evil-dir/secret.txt"}
	for _, p := range attacks {
		if b, err := s.Read(p); err == nil {
			panic(fmt.Sprintf("脱出できてしまった: %q -> %q", p, b))
		}
	}
	if err := s.Write("../planted.txt", []byte("x")); err == nil {
		panic("ルート外に書き込めてしまった")
	}
	if err := s.Write("evil-dir/planted.txt", []byte("x")); err == nil {
		panic("リンク経由でルート外に書き込めてしまった")
	}
	if _, err := os.Stat(filepath.Join(base, "planted.txt")); !errors.Is(err, os.ErrNotExist) {
		panic("ルート外にファイルが作られた")
	}
	fmt.Printf("拒否した攻撃パス: %d 件\n", len(attacks)+2)
	fmt.Println("OK")
}
