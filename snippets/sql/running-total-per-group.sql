-- title: グループごとの累計（SUM OVER と PARTITION BY）
-- tags: window-function, running-total, cumulative-sum, partition-by, rows-between, moving-average
-- version: 標準 SQL（SQLite 3.25+ / PostgreSQL / MySQL 8+）
-- added: 2026-12-12
-- 用途: 明細の行を残したまま、グループ（利用者、店舗、口座など）ごとに、日付順の累計を横に付ける。残高の推移、売上の積み上げ、全体に占める割合、直近N件の移動平均に使う。
-- 使い方: sales を自分のテーブルに、store を「グループにする列」、sold_on を「並べる列」、amount を「足す列」に置き換える。単体実行（python3 languages/sql/run.py snippets/sql/running-total-per-group.sql）で動作確認できる。

CREATE TABLE sales (
  id      INTEGER PRIMARY KEY,
  store   TEXT    NOT NULL,
  sold_on TEXT    NOT NULL,  -- 日付は 'YYYY-MM-DD' の文字列で持つと、文字列の順がそのまま日付の順になる
  amount  INTEGER NOT NULL
);

INSERT INTO sales (id, store, sold_on, amount) VALUES
  (1, 'tokyo', '2026-12-01', 100),
  (2, 'tokyo', '2026-12-02', 50),
  (3, 'tokyo', '2026-12-02', 30),  -- 同じ日に2件ある（下の「落とし穴」で使う）
  (4, 'tokyo', '2026-12-03', 20),
  (5, 'osaka', '2026-12-01', 70),
  (6, 'osaka', '2026-12-03', 10);

-- 基本形。PARTITION BY でグループを分け、ORDER BY の順に足していく。
-- ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW は「グループの先頭から、この行まで」。
-- 並べる列に同じ値があるときは、id のような重ならない列を ORDER BY の最後に足して、順番を1つに決める。
CREATE VIEW running AS
SELECT
  id, store, sold_on, amount,
  SUM(amount) OVER (
    PARTITION BY store
    ORDER BY sold_on, id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS running_total
FROM sales;

-- 行は6件のまま残る（GROUP BY と違い、明細が消えない）
-- expect: 6
SELECT COUNT(*) FROM running;

-- tokyo は 100 → 150 → 180 → 200 と積み上がる
-- expect: 100,150,180,200
SELECT group_concat(running_total, ',') FROM (SELECT running_total FROM running WHERE store = 'tokyo' ORDER BY sold_on, id);

-- osaka は tokyo と別に、0 から数え直す
-- expect: 70,80
SELECT group_concat(running_total, ',') FROM (SELECT running_total FROM running WHERE store = 'osaka' ORDER BY sold_on, id);

-- 落とし穴: ROWS BETWEEN を書かずに ORDER BY だけにすると、既定の範囲は RANGE になり、
-- 並べる列の値が同じ行（ここでは 12-02 の2件）がまとめて足される。150 → 180 ではなく、どちらも 180 になる。
-- expect: 100,180,180,200
SELECT group_concat(running_total, ',') FROM (
  SELECT SUM(amount) OVER (PARTITION BY store ORDER BY sold_on) AS running_total, sold_on, id
  FROM sales WHERE store = 'tokyo' ORDER BY sold_on, id
);

-- 応用1: グループの合計に占める割合。ORDER BY を書かない OVER は、グループ全体が範囲になる。
-- expect: 50,75,90,100
SELECT group_concat(percent, ',') FROM (
  SELECT running_total * 100 / SUM(amount) OVER (PARTITION BY store) AS percent
  FROM running WHERE store = 'tokyo' ORDER BY sold_on, id
);

-- 応用2: 直近2件の移動平均。範囲の始まりを「1つ前の行」に変えるだけで書ける。
-- expect: 100.0,75.0,40.0,25.0
SELECT group_concat(moving_average, ',') FROM (
  SELECT AVG(amount) OVER (
    PARTITION BY store ORDER BY sold_on, id
    ROWS BETWEEN 1 PRECEDING AND CURRENT ROW
  ) AS moving_average, sold_on, id
  FROM sales WHERE store = 'tokyo' ORDER BY sold_on, id
);

-- 応用3: 日ごとにまとめてから累計する。集計（GROUP BY）の結果にも、ウィンドウ関数を重ねられる。
-- expect: 100,180,200
SELECT group_concat(running_total, ',') FROM (
  SELECT SUM(SUM(amount)) OVER (ORDER BY sold_on) AS running_total, sold_on
  FROM sales WHERE store = 'tokyo' GROUP BY sold_on ORDER BY sold_on
);
