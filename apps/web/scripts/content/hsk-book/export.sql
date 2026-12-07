-- Xuất (chỉ đọc) nội dung một Chủ đề của khoá HSK thành JSON cho build-book.ts.
-- Chạy: psql -At -v course="'hsk-1-goc'" -v module=1 -f export.sql > chu-de-1.json
-- Cột type ép sang text vì enum ContentType trên prod mới hơn client Prisma ở máy dev.
select json_build_object(
  'module', m.title,
  'lessons', (select json_agg(json_build_object(
      'title', l.title, 'description', l.description,
      'items', (select json_agg(json_build_object('type', ci."type"::text, 'payload', ci.payload) order by ci."orderIndex")
                from "ContentItem" ci where ci."lessonId" = l.id)) order by l."orderIndex")
    from "Lesson" l where l."moduleId" = m.id))
from "Module" m join "Course" c on c.id = m."courseId"
where c.slug = :course and m."orderIndex" = :module;
