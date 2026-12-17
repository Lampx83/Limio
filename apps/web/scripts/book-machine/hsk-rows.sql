-- Chỉ đọc. Từ vựng HSK theo bài, đầu vào của importers/hsk.ts (ledgerFromHskRows).
-- Chạy trên 224:  ssh 224 "docker exec -i feedbackme-postgres-1 psql -U feedbackme -d feedbackme -At" < hsk-rows.sql > hsk-rows.json
-- Chỉ tính bài và chương không ẩn, chỉ bài có khối vocab_list; lessonOrder đếm từ 1 trong từng khoá.
WITH v AS (
  SELECT c.id AS cid, c.slug AS course, m."orderIndex" AS mo, l."orderIndex" AS lo, l.id AS lid, l.title AS lt, ci."orderIndex" AS co, e.ord, e.item->>'term' AS term
  FROM "Course" c
  JOIN "Module" m ON m."courseId" = c.id
  JOIN "Lesson" l ON l."moduleId" = m.id
  JOIN "ContentItem" ci ON ci."lessonId" = l.id
  CROSS JOIN LATERAL jsonb_array_elements(ci.payload->'items') WITH ORDINALITY AS e(item, ord)
  WHERE c.slug ~ '^hsk-[1-9]-goc$' AND ci.type = 'vocab_list' AND jsonb_typeof(ci.payload->'items') = 'array'
    AND NOT m."isHidden" AND NOT l."isHidden"
), per AS (
  SELECT cid, course, mo, lo, lid, lt, coalesce(array_agg(term ORDER BY co, ord) FILTER (WHERE term IS NOT NULL), '{}') AS terms
  FROM v GROUP BY cid, course, mo, lo, lid, lt
)
SELECT coalesce(json_agg(json_build_object('course', course, 'lessonId', lid, 'lessonTitle', lt, 'lessonOrder', rn, 'terms', terms) ORDER BY course, rn), '[]'::json)
FROM (SELECT *, row_number() OVER (PARTITION BY cid ORDER BY mo, lo) AS rn FROM per) x;
