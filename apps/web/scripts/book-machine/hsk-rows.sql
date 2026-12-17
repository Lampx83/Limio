-- Chỉ đọc. Từ vựng và điểm ngữ pháp HSK theo bài, đầu vào của importers/hsk.ts (ledgerFromHskRows).
-- Chạy trên 224:  ssh 224 "docker exec -i feedbackme-postgres-1 psql -U feedbackme -d feedbackme -At" < hsk-rows.sql > hsk-rows.json
-- Chỉ tính chương, bài và khối không ẩn; chỉ bài có khối vocab_list hoặc mục «Ngữ pháp» (`<h2 id="muc-ngu-phap">`);
-- lessonOrder đếm từ 1 trong từng khoá. `grammar` là tiêu đề thô (HTML) của từng điểm ngữ pháp (mọi `<h3>` trong mục đó).
WITH lessons AS (
  SELECT c.id AS cid, c.slug AS course, m."orderIndex" AS mo, l."orderIndex" AS lo, l.id AS lid, l.title AS lt
  FROM "Course" c
  JOIN "Module" m ON m."courseId" = c.id
  JOIN "Lesson" l ON l."moduleId" = m.id
  WHERE c.slug ~ '^hsk-[1-9]-goc$' AND NOT m."isHidden" AND NOT l."isHidden"
), vocab AS (
  SELECT lid, coalesce(array_agg(term ORDER BY co, ord) FILTER (WHERE term IS NOT NULL), '{}') AS terms
  FROM (
    SELECT l.lid, ci."orderIndex" AS co, e.ord, e.item->>'term' AS term
    FROM lessons l
    JOIN "ContentItem" ci ON ci."lessonId" = l.lid
    CROSS JOIN LATERAL jsonb_array_elements(ci.payload->'items') WITH ORDINALITY AS e(item, ord)
    WHERE ci.type = 'vocab_list' AND NOT ci."isHidden" AND jsonb_typeof(ci.payload->'items') = 'array'
  ) v GROUP BY lid
), gram AS (
  SELECT lid, array_agg(title ORDER BY co, n) AS grammar
  FROM (
    SELECT l.lid, ci."orderIndex" AS co, g.n, g.m[1] AS title
    FROM lessons l
    JOIN "ContentItem" ci ON ci."lessonId" = l.lid
    -- đoạn mục Ngữ pháp: từ <h2 id="muc-ngu-phap"> đến <h2> kế tiếp; mỗi <h3> trong đó là một điểm (HSK 1–4 và 5–9 đặt id h3 khác nhau)
    CROSS JOIN LATERAL regexp_matches(split_part(split_part(ci.payload->>'html', '<h2 id="muc-ngu-phap"', 2), '<h2 ', 1), '<h3 [^>]*>((?:(?!</h3>).)*)</h3>', 'g') WITH ORDINALITY AS g(m, n)
    WHERE NOT ci."isHidden" AND jsonb_typeof(ci.payload->'html') = 'string' AND ci.payload->>'html' LIKE '%id="muc-ngu-phap"%'
  ) x GROUP BY lid
), per AS (
  SELECT l.*, coalesce(v.terms, '{}') AS terms, coalesce(g.grammar, '{}') AS grammar
  FROM lessons l LEFT JOIN vocab v ON v.lid = l.lid LEFT JOIN gram g ON g.lid = l.lid
  WHERE v.lid IS NOT NULL OR g.lid IS NOT NULL
)
SELECT coalesce(json_agg(json_build_object('course', course, 'lessonId', lid, 'lessonTitle', lt, 'lessonOrder', rn, 'terms', terms, 'grammar', grammar) ORDER BY course, rn), '[]'::json)
FROM (SELECT *, row_number() OVER (PARTITION BY cid ORDER BY mo, lo) AS rn FROM per) x;
