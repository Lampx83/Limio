-- Phần «thành ngữ» của mọi bài từ Lesson 6 (Book 2 trở đi), cho short loại ảnh (chạy trên 224 qua the/gui_224.py).
SELECT json_agg(json_build_object('lesson', (regexp_match(l.title, '^Lesson ([0-9]+) '))[1]::int, 'html', c.payload->>'html')
                ORDER BY l.id, c."orderIndex")
FROM "ContentItem" c JOIN "Lesson" l ON l.id = c."lessonId" JOIN "Module" m ON m.id = l."moduleId" JOIN "Course" co ON co.id = m."courseId"
WHERE co.slug = 'english-idioms' AND c.type = 'richtext' AND c.payload->>'html' LIKE '%<h3 id="muc-%'
  AND NOT m."isHidden" AND NOT l."isHidden" AND NOT c."isHidden"               -- bài cũ đã cất vẫn còn trong khoá, trùng số bài
  AND l.title ~ '^Lesson [0-9]+ ' AND (regexp_match(l.title, '^Lesson ([0-9]+) '))[1]::int >= 6;
