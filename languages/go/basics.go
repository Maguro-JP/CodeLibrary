// Go basics (1.24). Run: go run basics.go
package main

import (
	"errors"
	"fmt"
	"slices"
	"strings"
)

func check(c bool, msg string) {
	if !c {
		panic(msg)
	}
}

// 1. Struct + method (Go にクラスは無く、型にメソッドを付ける)
type Item struct {
	Title string
	Price int
}

func (i Item) WithTax() int { return i.Price * 110 / 100 }

// 2. Interface は「実装宣言」不要。メソッドを持てば満たす (暗黙的実装)
type Pricer interface{ WithTax() int }

// 3. Errors are values (例外ではなく戻り値で返す)
var ErrNotFound = errors.New("not found")

func find(m map[string]int, k string) (int, error) {
	v, ok := m[k]
	if !ok {
		return 0, fmt.Errorf("find %q: %w", k, ErrNotFound)
	}
	return v, nil
}

// 4. Generics (1.18+)
func Map[T, U any](xs []T, f func(T) U) []U {
	out := make([]U, 0, len(xs))
	for _, x := range xs {
		out = append(out, f(x))
	}
	return out
}

func main() {
	// 5. Variables: := は宣言+代入 (関数内のみ)
	name := "Ada"
	var age int = 36
	check(fmt.Sprintf("%s:%d", name, age) == "Ada:36", "fmt")

	// 6. Slices & maps
	nums := []int{3, 1, 2}
	sorted := slices.Sorted(slices.Values(nums))
	check(slices.Equal(sorted, []int{1, 2, 3}), "sort")
	stock := map[string]int{"pen": 5}

	// 7. for は唯一のループ構文。range over int (1.22+)
	sum := 0
	for i := range 4 {
		sum += i
	}
	check(sum == 6, "range")

	// 8. Error handling (errors.Is で原因を判定)
	_, err := find(stock, "ink")
	check(errors.Is(err, ErrNotFound), "errors.Is")

	// 9. 定義した interface と generics を使う
	var p Pricer = Item{"pen", 100}
	check(p.WithTax() == 110, "interface")

	upper := Map([]string{"a", "b"}, strings.ToUpper)
	check(strings.Join(upper, "") == "AB", "generics")

	// 10. Goroutine + channel (並行処理)。defer は関数終了時に実行 (後片付けに使う)
	ch := make(chan int)
	go func() {
		defer close(ch)
		for _, n := range nums {
			ch <- n * n
		}
	}()
	total := 0
	for v := range ch {
		total += v
	}
	check(total == 14, "channel")

	fmt.Println("OK")
}
