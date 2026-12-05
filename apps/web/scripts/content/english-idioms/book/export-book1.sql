-- Xuất chữ của một Book (bài mở đầu + 5 bài) từ cơ sở dữ liệu thành source/book<N>.json. Chỉ đọc.
--
--   ssh 224 'docker exec -i feedbackme-postgres-1 sh -c "psql -qU \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -At"' < export-book1.sql
--
-- Thêm khoá "volume": {"number", "name"} vào đầu tệp rồi lưu. Book khác thì đổi số, tên và các mã bài.
with wanted(n, id) as (
  values (0, 'd64b85a8-f39b-467b-b869-b4a920b2f9b7'), (1, 'a351768c-9840-45a0-ad89-1bee461da80b'), (2, 'bea4ebb6-7207-410d-9e2b-ea025bf7c7a1'), (3, '7007916c-15cc-4d05-899e-e61a508e7684'), (4, '7de400a1-faa0-4084-8f08-40364520c082'), (5, '8f1ef221-9f38-4a64-9389-9729fe84dd2e')
)
select json_build_object(
  'lessons', (
    select json_agg(json_build_object(
      'id', l.id, 'title', l.title, 'description', l.description,
      'items', (select json_agg(json_build_object('id', c.id, 'payload', json_build_object('html', c.payload->>'html')) order by c."orderIndex")
                from "ContentItem" c where c."lessonId" = l.id and c.type = 'richtext' and not c."isHidden")
    ) order by w.n)
    from wanted w join "Lesson" l on l.id = w.id),
  'quizzes', (
    select json_agg(json_build_object(
      'lesson', w.n, 'title', q.title,
      'questions', (select json_agg(json_build_object(
          'key', x.extra->>'manifestKey', 'type', x.type, 'prompt', x.prompt, 'explanation', x.explanation,
          'options', (select coalesce(json_agg(json_build_object('label', o.label, 'isCorrect', o."isCorrect") order by o."orderIndex"), '[]'::json)
                      from "QuestionOption" o where o."questionId" = x.id)
        ) order by x."orderIndex") from "QuizQuestion" x where x."quizId" = q.id)
    ) order by w.n)
    from "Quiz" q join wanted w on w.id = q."lessonId" where w.n >= 1 and not q."isHidden")
);

