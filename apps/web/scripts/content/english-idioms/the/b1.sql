-- Nội dung 5 bài của Book 1 (chạy trên 224): docker exec -i feedbackme-postgres-1 psql -U feedbackme -d feedbackme -At < b1.sql > b1-live.json
SELECT json_agg(json_build_object('lesson', c."lessonId", 'type', c.type, 'order', c."orderIndex", 'payload', c.payload) ORDER BY c."lessonId", c."orderIndex")
FROM "ContentItem" c WHERE c."lessonId" IN ('a351768c-9840-45a0-ad89-1bee461da80b','bea4ebb6-7207-410d-9e2b-ea025bf7c7a1','7007916c-15cc-4d05-899e-e61a508e7684','7de400a1-faa0-4084-8f08-40364520c082','8f1ef221-9f38-4a64-9389-9729fe84dd2e');
