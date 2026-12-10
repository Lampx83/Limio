-- Bản xuất CHỈ ĐỌC khoá English Idioms cho trang «Mỗi thành ngữ có gì» (xem-lessons.json). Chạy trên 224:
--   docker exec -i feedbackme-postgres-1 psql -U feedbackme -d feedbackme -At < dump.sql > xem-lessons.json
select json_agg(t order by t."moduleOrder", t."order") from (
  select l.id, l.title, l.description, l."orderIndex" as "order", m.title as module, m."orderIndex" as "moduleOrder",
    coalesce((select json_agg(json_build_object('type', c.type, 'order', c."orderIndex", 'hidden', c."isHidden", 'payload', c.payload) order by c."orderIndex")
              from "ContentItem" c where c."lessonId" = l.id), '[]') as items,
    coalesce((select json_agg(json_build_object('title', q.title, 'hidden', q."isHidden", 'questions',
        coalesce((select json_agg(json_build_object('type', qq.type, 'prompt', qq.prompt, 'explanation', qq.explanation, 'options',
            coalesce((select json_agg(json_build_object('label', o.label, 'ok', o."isCorrect") order by o."orderIndex") from "QuestionOption" o where o."questionId" = qq.id), '[]'))
          order by qq."orderIndex") from "QuizQuestion" qq where qq."quizId" = q.id), '[]')))
      from "Quiz" q where q."lessonId" = l.id), '[]') as quizzes
  from "Lesson" l join "Module" m on m.id = l."moduleId" join "Course" co on co.id = m."courseId"
  where co.slug = 'english-idioms'
) t;
