-- SQL basics (標準 SQL / SQLite で検証)。Run: python3 run.py basics.sql

-- 1. テーブル作成 (DDL)
CREATE TABLE users (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  team  TEXT
);
CREATE TABLE orders (
  id      INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount  INTEGER NOT NULL
);

-- 2. 挿入 (DML)
INSERT INTO users (id, name, team) VALUES (1, 'Ada', 'core'), (2, 'Bob', 'core'), (3, 'Cy', NULL);
INSERT INTO orders (user_id, amount) VALUES (1, 100), (1, 250), (2, 80);

-- 3. 絞り込み・並べ替え・件数制限
-- expect: Ada
SELECT name FROM users WHERE team = 'core' ORDER BY name LIMIT 1;

-- 4. NULL は = ではなく IS NULL で判定
-- expect: Cy
SELECT name FROM users WHERE team IS NULL;

-- 5. 集計 (GROUP BY / HAVING)
-- expect: 1,350
SELECT user_id, SUM(amount) AS total FROM orders GROUP BY user_id HAVING SUM(amount) > 100;

-- 6. 結合: LEFT JOIN は右側に無い行も残す
-- expect: Cy,0
SELECT u.name, COALESCE(SUM(o.amount), 0) AS total
FROM users u LEFT JOIN orders o ON o.user_id = u.id
GROUP BY u.id ORDER BY total LIMIT 1;

-- 7. CTE (WITH 句) で段階的に書く
-- expect: Ada
WITH totals AS (
  SELECT user_id, SUM(amount) AS total FROM orders GROUP BY user_id
)
SELECT u.name FROM totals t JOIN users u ON u.id = t.user_id ORDER BY t.total DESC LIMIT 1;

-- 8. ウィンドウ関数: 行を潰さずに順位や累計を付ける
-- expect: 1,250,1
SELECT user_id, amount, RANK() OVER (PARTITION BY user_id ORDER BY amount DESC) AS rnk
FROM orders ORDER BY user_id, rnk LIMIT 1;

-- 9. CASE 式
-- expect: big
SELECT CASE WHEN MAX(amount) >= 200 THEN 'big' ELSE 'small' END FROM orders;

-- 10. 更新・削除は必ず WHERE を付ける (付け忘れると全行が対象)
UPDATE users SET team = 'ops' WHERE id = 3;
DELETE FROM orders WHERE amount < 90;
-- expect: 2
SELECT COUNT(*) FROM orders;
