-- Danh sách bài hội thoại HSK 1-3, 5-9 chưa có video (chỉ đọc). HSK 4 không đụng.
SELECT coalesce(json_agg(x ORDER BY x.level, x.mo, x.lo), '[]') FROM (
 SELECT substring(c.slug from 'hsk-([0-9])-goc')::int AS level, c.slug, l.id AS lesson, l.title, m.title AS module,
   m."orderIndex" AS mo, l."orderIndex" AS lo,
   (SELECT (regexp_match(r.payload->>'html','<img[^>]+src="([^"]+)"'))[1] FROM "ContentItem" r
     WHERE r."lessonId"=l.id AND r."type"::text='richtext' AND r.payload->>'html' ~ '<img' ORDER BY r."orderIndex" LIMIT 1) AS image,
   (SELECT json_agg(json_build_object('title', d.payload->>'title', 'audio', d.payload->>'audioUrl', 'turns', d.payload::jsonb->'turns') ORDER BY d."orderIndex")
     FROM "ContentItem" d WHERE d."lessonId"=l.id AND d."type"::text='dialogue') AS dialogues
 FROM "Course" c JOIN "Module" m ON m."courseId"=c.id JOIN "Lesson" l ON l."moduleId"=m.id
 WHERE c.slug ~ '^hsk-[12356789]-goc$'
   AND EXISTS (SELECT 1 FROM "ContentItem" d WHERE d."lessonId"=l.id AND d."type"::text='dialogue')
   AND NOT EXISTS (SELECT 1 FROM "ContentItem" v WHERE v."lessonId"=l.id AND v."type"::text='video')
) x;
