-- Xuất chữ của sách (bài mở đầu + Bài 1 đang hiện) từ cơ sở dữ liệu thành source/en.json. Chỉ đọc.
--
--   ssh 224 'docker exec -i feedbackme-postgres-1 sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -At"' \
--     < export-source.sql | python3 -m json.tool --no-ensure-ascii --indent 1 > source/en.json
--
-- Đổi bài trên web (thêm hộp nguồn gốc, ảnh…) rồi muốn sách đổi theo thì xuất lại.
with wanted(n, id) as (
  values (0, 'd64b85a8-f39b-467b-b869-b4a920b2f9b7'),  -- Start here
         (1, '218916aa-92c8-405e-8f4c-aadc897a4d05')   -- Lesson 1 · When Gossip Spreads Fast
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
      'title', q.title,
      'questions', (select json_agg(json_build_object(
          'key', x.extra->>'manifestKey', 'type', x.type, 'prompt', x.prompt, 'explanation', x.explanation,
          'options', (select coalesce(json_agg(json_build_object('label', o.label, 'isCorrect', o."isCorrect") order by o."orderIndex"), '[]'::json)
                      from "QuestionOption" o where o."questionId" = x.id)
        ) order by x."orderIndex") from "QuizQuestion" x where x."quizId" = q.id)
    ))
    from "Quiz" q join wanted w on w.id = q."lessonId" where w.n = 1 and not q."isHidden")
);
